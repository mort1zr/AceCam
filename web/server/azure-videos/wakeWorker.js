// POST /api/videos/wake-worker: despierta al worker del modelo en GitHub Actions.
//
// GitHub no respeta el horario programado del workflow "Worker del modelo" (hubo huecos de
// 10 horas), así que la web avisa aquí al encolar un partido (web/src/panel/lib/workerWake.js).
// Solo lanza el workflow si quien avisa es miembro activo (entrenador o administrador) y su
// organización tiene un partido "en cola", y como mucho una vez por minuto por instancia.
// El token de GitHub (secreto de Actions WORKER_TOKEN, en la app GITHUB_WORKER_TOKEN) solo puede lanzar workflows de este repositorio.
//
// Respuestas: 202 lanzado · 200 sin cola o lanzado hace poco · 401 sin sesión · 403 sin permiso
//             · 502 GitHub rechazó el aviso. Siempre sin datos personales en el cuerpo.

export const WAKE_WORKER_PATH = '/api/videos/wake-worker'
const QUEUED = 'en cola'

/** Lanza el workflow del worker con la API REST de GitHub (workflow_dispatch). */
export function createGitHubWorkflowDispatcher({ token, repository, workflow = 'worker.yml', ref = 'main', fetchImpl = (...args) => globalThis.fetch(...args) }) {
  if (typeof token !== 'string' || !token) throw new TypeError('Falta el token de GitHub del worker.')
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? '')) throw new TypeError('GITHUB_WORKER_REPO debe ser "dueño/repositorio".')
  if (!/^[A-Za-z0-9_.-]+\.ya?ml$/.test(workflow)) throw new TypeError('Workflow inválido.')
  const url = `https://api.github.com/repos/${repository}/actions/workflows/${workflow}/dispatches`
  return async function dispatch() {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'acecam-videos-api', 'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref }),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.status !== 204) throw new Error(`GitHub respondió ${response.status} al lanzar el worker.`)
  }
}

export function createWakeWorkerHandler({ origin, verifyIdToken, db, dispatch, cooldownMs = 60_000, now = Date.now, log = console }) {
  const allowed = new URL(origin).origin
  if (allowed !== origin || typeof verifyIdToken !== 'function' || !db || typeof dispatch !== 'function') {
    throw new TypeError('Hacen falta el origen exacto de la web, Firebase Auth, Firestore y el lanzador del worker.')
  }
  const cors = {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
  const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cors },
  })
  let lastDispatch = -Infinity
  let inFlight = null

  return async function handle(request) {
    if (new URL(request.url).pathname !== WAKE_WORKER_PATH) return reply(404, { error: 'ruta' })
    if (request.headers.has('origin') && request.headers.get('origin') !== allowed) return reply(403, { error: 'origen' })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST') return reply(405, { error: 'metodo' })

    const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{1,8192})$/)?.[1]
    if (!token) return reply(401, { error: 'sesion' })
    let uid
    try {
      uid = (await verifyIdToken(token)).uid
    } catch {
      return reply(401, { error: 'sesion' })
    }
    if (typeof uid !== 'string' || !uid || uid.includes('/')) return reply(401, { error: 'sesion' })

    const profile = (await db.doc(`users/${uid}`).get()).data()
    if (!profile || profile.suspended === true || !['admin', 'coach'].includes(profile.role) ||
        typeof profile.orgId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(profile.orgId)) {
      return reply(403, { error: 'permiso' })
    }
    const queued = await db.collection('matches').where('orgId', '==', profile.orgId).where('status', '==', QUEUED).limit(1).get()
    if (queued.empty) return reply(200, { woken: false, motivo: 'sin-cola' })

    // Un solo aviso a la vez y como mucho uno por minuto: el worker procesa toda la cola.
    if (inFlight) {
      await inFlight.catch(() => {})
      return reply(200, { woken: false, motivo: 'reciente' })
    }
    if (now() - lastDispatch < cooldownMs) return reply(200, { woken: false, motivo: 'reciente' })
    inFlight = dispatch()
    try {
      await inFlight
      lastDispatch = now()
      return reply(202, { woken: true })
    } catch (error) {
      log.error?.(`No se pudo lanzar el worker: ${error?.message}`)
      return reply(502, { error: 'github' })
    } finally {
      inFlight = null
    }
  }
}
