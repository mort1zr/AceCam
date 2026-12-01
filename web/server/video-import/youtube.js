import { execFile } from 'node:child_process'
import { delimiter, dirname, isAbsolute } from 'node:path'
import { promisify } from 'node:util'
import { parseYouTubeUrl } from '../../src/panel/lib/videoSources.js'
import { awaitWithAbort } from '../../src/panel/lib/videoImportProtocol.js'
import { createPublicVideoDownloader } from './download.js'
import { invalidSource, validateLimit, VideoImportError } from './errors.js'

export function isGoogleVideoUrl(value) {
  try {
    const url = new URL(value)
    return typeof value === 'string' && value.length <= 4096 && url.protocol === 'https:' && !url.username && !url.password && !url.hash && !url.port && url.hostname.endsWith('.googlevideo.com')
  } catch { return false }
}

export function readYouTubeMetadata(output, expectedId, maxBytes) {
  validateLimit(maxBytes)
  let info
  try { info = JSON.parse(output) } catch { throw new VideoImportError('youtube-service', 'No pudimos consultar el video de YouTube.') }
  // Sin sesión, YouTube suele dejar `availability` vacío aunque el video sea público. La consulta
  // va sin cookies ni cuenta, así que un video privado o con restricción falla antes en yt-dlp;
  // se rechaza todo valor informado que no sea "public".
  if (!info || info.id !== expectedId || info.extractor_key !== 'Youtube' || (info._type && info._type !== 'video') || (info.availability != null && info.availability !== 'public')) throw new VideoImportError('youtube-unavailable', 'El video debe ser público y estar disponible sin iniciar sesión.')
  if (info.is_live === true || !['not_live', 'was_live'].includes(info.live_status)) throw new VideoImportError('youtube-live', 'Usa un video terminado, no una transmisión en directo o programada.')
  if (info.has_drm === true || info.ext !== 'mp4' || info.protocol !== 'https' || typeof info.vcodec !== 'string' || !info.vcodec || info.vcodec === 'none' || info.requested_formats?.length || info.fragments?.length || !isGoogleVideoUrl(info.url) || !Number.isFinite(info.duration) || info.duration <= 0) throw new VideoImportError('youtube-format', 'No encontramos un archivo MP4 compatible para este video.')
  if (info.filesize != null && (!Number.isSafeInteger(info.filesize) || info.filesize <= 0 || info.filesize > maxBytes)) throw new VideoImportError('size', 'El video supera el límite o su tamaño no es válido.')
  // Do not return titles, cookies, headers, tracking details or the full extractor payload.
  return { videoId: info.id, mediaUrl: info.url, durationSeconds: info.duration, declaredBytes: info.filesize ?? null }
}

/**
 * Formato a pedir a YouTube. Los MP4 con audio y video que ofrece hoy YouTube son de 360p, por debajo
 * del mínimo de AceCam (720p), así que se pide solo el video H.264 en MP4 entre 720p y 1080p: el
 * análisis no usa el audio y el worker lo descarta al generar processed.mp4. Primero el de mayor
 * resolución que quepa en el límite (1080p si cabe; si no, 720p). Si ninguno cabe, se elige el más
 * liviano para que el límite de tamaño devuelva su propio error en vez de "formato no disponible".
 */
export function youTubeFormat(maxBytes) {
  validateLimit(maxBytes)
  const video = 'bestvideo[ext=mp4][protocol=https][vcodec^=avc1][height>=720][height<=1080]'
  return `${video}[filesize<=?${maxBytes}]/${video.replace('bestvideo', 'worstvideo')}`
}

/** Metadata only; configured executables are not installed or executed by the preview. */
/**
 * Primera línea de error de yt-dlp para el registro del servidor, sin enlaces (que pueden
 * llevar tokens) y acotada. Nunca llega al usuario.
 */
export function youTubeDiagnostic(stderr) {
  const lines = String(stderr ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const line = lines.find(item => item.startsWith('ERROR:')) ?? lines.at(-1) ?? ''
  return line.replace(/https?:\/\/\S+/g, '<url>').slice(0, 300)
}

function metadataDiagnostic(output) {
  try {
    const info = JSON.parse(output)
    return {
      availability: info?.availability ?? null, liveStatus: info?.live_status ?? null, formatId: info?.format_id ?? null,
      ext: info?.ext ?? null, protocol: info?.protocol ?? null, height: info?.height ?? null, fps: info?.fps ?? null,
      filesize: info?.filesize ?? null,
    }
  } catch {
    return { json: false }
  }
}

export function createYtDlpResolver({ executable, nodeExecutable = process.execPath, timeoutMs = 30_000, execute = promisify(execFile), log = console }) {
  if (typeof executable !== 'string' || !isAbsolute(executable) || !isAbsolute(nodeExecutable) || !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) throw new TypeError('Configure absolute yt-dlp/Node paths and a bounded metadata timeout.')
  const environment = { PATH: [dirname(executable), dirname(nodeExecutable)].join(delimiter) }
  for (const key of ['SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL']) if (process.env[key]) environment[key] = process.env[key]

  return async function resolve({ url, maxBytes, signal }) {
    validateLimit(maxBytes)
    const source = parseYouTubeUrl(url)
    if (!source) throw invalidSource()
    const bounded = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(timeoutMs)])
    try {
      bounded.throwIfAborted()
      const { stdout } = await awaitWithAbort(execute(executable, [
        '--ignore-config', '--no-config-locations', '--no-plugin-dirs',
        '--no-cookies', '--no-cookies-from-browser', '--no-cache-dir',
        '--no-remote-components', '--no-js-runtimes', '--js-runtimes', `node:${nodeExecutable}`,
        '--use-extractors', '^youtube$', '--no-playlist', '--no-check-formats',
        '--simulate', '--dump-single-json', '--no-progress', '--no-warnings',
        '--proxy', '', '--retries', '0', '--extractor-retries', '0', '--socket-timeout', '10',
        '--format', youTubeFormat(maxBytes),
        '--', source.url,
      ], { signal: bounded, timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024, windowsHide: true, env: environment }), bounded)
      bounded.throwIfAborted()
      try {
        return readYouTubeMetadata(stdout, source.videoId, maxBytes)
      } catch (error) {
        // Qué dato de YouTube no cumplió (sin títulos, enlaces ni cookies), para el registro.
        log.warn?.(JSON.stringify({ evento: 'youtube', codigo: error?.code, ...metadataDiagnostic(stdout) }))
        throw error
      }
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      if (bounded.aborted || error?.killed) throw new VideoImportError('timeout', 'La consulta de YouTube tardó demasiado.')
      if (error instanceof VideoImportError) throw error
      if (error?.code === 'ENOENT') throw new VideoImportError('youtube-service', 'El servicio de YouTube aún no está disponible.')
      const stderr = typeof error?.stderr === 'string' ? error.stderr : ''
      const classified = classifyYtDlpError(stderr)
      log.warn?.(JSON.stringify({ evento: 'youtube', codigo: classified.code, detalle: youTubeDiagnostic(stderr) }))
      throw classified
    }
  }
}

/** Classification only; extractor messages/URLs never reach the user. */
function classifyYtDlpError(stderr) {
  if (/requested format.*not available/i.test(stderr)) return new VideoImportError('youtube-format', 'No encontramos un MP4 compatible para este video.')
  // YouTube pide "Sign in to confirm you're not a bot" a muchas IP de servidores en la nube.
  if (/not a bot/i.test(stderr)) return new VideoImportError('youtube-blocked', 'YouTube bloqueó la consulta desde el servidor.')
  if (/private video|video (?:is )?unavailable|not available|sign in|members.only|age.restrict|removed|deleted/i.test(stderr)) return new VideoImportError('youtube-unavailable', 'El video no está disponible públicamente sin iniciar sesión.')
  return new VideoImportError('youtube-service', 'No pudimos consultar YouTube. Prueba más tarde o usa un archivo.')
}

/** User URLs never select a transport or change its domain policy. */
export function createVideoSourceDownloader({ directDownload, resolveYouTube, mediaTransport = {}, timeoutMs = 90_000, log = console }) {
  if (typeof directDownload !== 'function' || (resolveYouTube !== undefined && typeof resolveYouTube !== 'function') || !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) throw new TypeError('A direct downloader and bounded source resolution are required.')
  const mediaDownload = resolveYouTube && createPublicVideoDownloader({
    resolve: mediaTransport.resolve, request: mediaTransport.request,
    allowedHostSuffixes: ['googlevideo.com'], requireVideoExtension: false,
  })
  const download = async input => {
    const source = parseYouTubeUrl(input.url)
    if (!source) return directDownload(input)
    if (!resolveYouTube) throw new VideoImportError('youtube-service', 'La importación de YouTube aún no está disponible.')
    validateLimit(input.maxBytes)
    const signal = AbortSignal.any([...(input.signal ? [input.signal] : []), AbortSignal.timeout(timeoutMs)])
    try {
      signal.throwIfAborted()
      const metadata = await awaitWithAbort(resolveYouTube({ url: source.url, maxBytes: input.maxBytes, signal }), signal)
      if (metadata?.videoId !== source.videoId || !isGoogleVideoUrl(metadata?.mediaUrl)) throw new VideoImportError('youtube-format', 'No encontramos un archivo de video compatible.')
      if (metadata.declaredBytes != null && (!Number.isSafeInteger(metadata.declaredBytes) || metadata.declaredBytes <= 0 || metadata.declaredBytes > input.maxBytes)) throw new VideoImportError('size', 'El video supera el límite permitido.')
      signal.throwIfAborted()
      try {
        return await mediaDownload({ ...input, url: metadata.mediaUrl, signal })
      } catch (error) {
        // YouTube respondió, pero falló la descarga del archivo (sin el enlace firmado).
        if (!signal.aborted) log.warn?.(JSON.stringify({ evento: 'youtube', etapa: 'descarga', codigo: error?.code ?? 'desconocido', detalle: youTubeDiagnostic(error?.message) }))
        throw error
      }
    } catch (error) {
      if (input.signal?.aborted) throw input.signal.reason
      if (signal.aborted) throw new VideoImportError('timeout', 'La importación de YouTube tardó demasiado.')
      throw error
    }
  }
  return Object.assign(download, { supportsYouTube: Boolean(resolveYouTube) })
}
