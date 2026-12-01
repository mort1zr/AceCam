import { describe, expect, it, vi } from 'vitest'
import { createGitHubWorkflowDispatcher, createWakeWorkerHandler, WAKE_WORKER_PATH } from './wakeWorker.js'

const ORIGIN = 'https://acecam-e93a2.web.app'
const URL_WAKE = `http://localhost${WAKE_WORKER_PATH}`

function fakeDb({ users = {}, queued = {} } = {}) {
  const calls = []
  return {
    calls,
    doc: path => ({ get: async () => ({ data: () => users[path.split('/')[1]] }) }),
    collection: name => {
      const filters = []
      const query = {
        where(field, op, value) { filters.push([field, op, value]); return query },
        limit(n) { filters.push(['limit', n]); return query },
        async get() {
          calls.push({ name, filters: [...filters] })
          const org = filters.find(([field]) => field === 'orgId')?.[2]
          return { empty: !queued[org] }
        },
      }
      return query
    },
  }
}

const users = {
  coach: { orgId: 'org-a', role: 'coach' },
  admin: { orgId: 'org-a', role: 'admin' },
  suspendido: { orgId: 'org-a', role: 'coach', suspended: true },
  visor: { orgId: 'org-a', role: 'viewer' },
  otro: { orgId: 'org-b', role: 'coach' },
}

function setup({ dispatch = vi.fn(async () => {}), queued = { 'org-a': true }, now = () => 1_000_000 } = {}) {
  const db = fakeDb({ users, queued })
  const handle = createWakeWorkerHandler({
    origin: ORIGIN, db, dispatch, now, log: { error: vi.fn() },
    verifyIdToken: async token => { if (token === 'malo') throw new Error('token'); return { uid: token } },
  })
  const post = (token, headers = {}) => handle(new Request(URL_WAKE, {
    method: 'POST', headers: { Origin: ORIGIN, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: '{}',
  }))
  return { handle, post, dispatch, db }
}

describe('POST /api/videos/wake-worker', () => {
  it('lanza el worker si un miembro activo avisa y su organización tiene un partido en cola', async () => {
    const { post, dispatch, db } = setup()
    const response = await post('coach')
    expect(response.status).toBe(202)
    expect(await response.json()).toEqual({ woken: true })
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(db.calls).toEqual([{ name: 'matches', filters: [['orgId', '==', 'org-a'], ['status', '==', 'en cola'], ['limit', 1]] }])
  })

  it('no lanza nada si la organización no tiene partidos en cola', async () => {
    const { post, dispatch } = setup({ queued: {} })
    const response = await post('admin')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ woken: false, motivo: 'sin-cola' })
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('como mucho un aviso por minuto, y uno a la vez', async () => {
    let time = 1_000_000
    let release
    const dispatch = vi.fn(() => new Promise(resolve => { release = resolve }))
    const { post } = setup({ dispatch, now: () => time })
    const first = post('coach')
    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1))
    const concurrent = post('admin')
    release()
    expect((await first).status).toBe(202)
    expect(await (await concurrent).json()).toEqual({ woken: false, motivo: 'reciente' })
    time += 59_000
    expect(await (await post('coach')).json()).toEqual({ woken: false, motivo: 'reciente' })
    time += 2_000
    const later = post('coach')
    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(2))
    release()
    expect((await later).status).toBe(202)
  })

  it('rechaza sin sesión, con token inválido, suspendido, sin rol de equipo u otro origen', async () => {
    const { post, dispatch } = setup()
    expect((await post(null)).status).toBe(401)
    expect((await post('malo')).status).toBe(401)
    expect((await post('suspendido')).status).toBe(403)
    expect((await post('visor')).status).toBe(403)
    expect((await post('sin-ficha')).status).toBe(403)
    expect((await post('coach', { Origin: 'https://otro-sitio.test' })).status).toBe(403)
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('la organización sale de la ficha del usuario, no del cuerpo', async () => {
    const { post, db } = setup({ queued: { 'org-a': true } })
    expect((await post('otro')).status).toBe(200)
    expect(db.calls[0].filters[0]).toEqual(['orgId', '==', 'org-b'])
  })

  it('responde el preflight de CORS y rechaza otros métodos', async () => {
    const { handle } = setup()
    const preflight = await handle(new Request(URL_WAKE, { method: 'OPTIONS', headers: { Origin: ORIGIN } }))
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS')
    expect((await handle(new Request(URL_WAKE, { method: 'GET', headers: { Origin: ORIGIN } }))).status).toBe(405)
  })

  it('si GitHub rechaza el aviso responde 502 sin detalles y permite reintentar', async () => {
    const dispatch = vi.fn().mockRejectedValueOnce(new Error('GitHub respondió 401')).mockResolvedValueOnce()
    const { post } = setup({ dispatch })
    const failed = await post('coach')
    expect(failed.status).toBe(502)
    expect(await failed.json()).toEqual({ error: 'github' })
    expect((await post('coach')).status).toBe(202)
  })
})

describe('createGitHubWorkflowDispatcher', () => {
  it('lanza worker.yml en main con la API REST de GitHub', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }))
    await createGitHubWorkflowDispatcher({ token: 'tok', repository: 'mort1zr/AceCam', fetchImpl })()
    const [url, options] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://api.github.com/repos/mort1zr/AceCam/actions/workflows/worker.yml/dispatches')
    expect(options.method).toBe('POST')
    expect(options.headers.Authorization).toBe('Bearer tok')
    expect(JSON.parse(options.body)).toEqual({ ref: 'main' })
  })

  it('falla si GitHub no responde 204 y exige configuración válida', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 403 }))
    await expect(createGitHubWorkflowDispatcher({ token: 'tok', repository: 'mort1zr/AceCam', fetchImpl })()).rejects.toThrow('403')
    expect(() => createGitHubWorkflowDispatcher({ token: '', repository: 'mort1zr/AceCam' })).toThrow()
    expect(() => createGitHubWorkflowDispatcher({ token: 'tok', repository: 'sin-barra' })).toThrow()
    expect(() => createGitHubWorkflowDispatcher({ token: 'tok', repository: 'a/b', workflow: '../x' })).toThrow()
  })
})
