import { afterEach, describe, expect, it, vi } from 'vitest'
import { notifyMatchQueued, setWorkerWake } from './workerWake.js'
import { createAzureVideoClient } from './azureVideos.js'

afterEach(() => setWorkerWake(null))

describe('despertar al worker al encolar', () => {
  it('sin registrar no hace nada; registrado, avisa', () => {
    expect(() => notifyMatchQueued()).not.toThrow()
    const wake = vi.fn(async () => true)
    setWorkerWake(wake)
    notifyMatchQueued()
    expect(wake).toHaveBeenCalledTimes(1)
  })

  it('un aviso que falla nunca rompe el encolado', async () => {
    setWorkerWake(() => { throw new Error('sin red') })
    expect(() => notifyMatchQueued()).not.toThrow()
    setWorkerWake(async () => { throw new Error('sin red') })
    expect(() => notifyMatchQueued()).not.toThrow()
    await new Promise(resolve => setTimeout(resolve, 0))
  })

  it('el cliente de Azure llama a /api/videos/wake-worker con la sesión y no lanza errores', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"woken":true}', { status: 202 }))
    const client = createAzureVideoClient({ apiUrl: 'https://api.example', getToken: async () => 'tok', fetchImpl })
    expect(await client.wakeWorker()).toBe(true)
    const [url, options] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://api.example/api/videos/wake-worker')
    expect(options).toMatchObject({ method: 'POST', keepalive: true, headers: { Authorization: 'Bearer tok' } })
    const failing = createAzureVideoClient({ apiUrl: 'https://api.example', getToken: async () => 'tok', fetchImpl: async () => { throw new Error('red') } })
    expect(await failing.wakeWorker()).toBe(false)
    const noSession = createAzureVideoClient({ apiUrl: 'https://api.example', getToken: async () => null, fetchImpl })
    expect(await noSession.wakeWorker()).toBe(false)
  })
})
