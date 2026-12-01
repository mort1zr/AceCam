import { useEffect, useMemo, useRef, useState } from 'react'
import { useAnalysisQueue } from '../../hooks/useAnalysisQueue.js'
import { useUnidades } from '../../hooks/useUnidades.js'
import { analysisErrorMessage } from '../../lib/analysis.js'
import { MATCH_STATUS } from '../../lib/schema.js'
import { createApplicationAnalysisService } from '../../lib/services/applicationAnalysis.js'
import { reportMetrics } from '../../lib/services/firestoreMatchesService.js'
import { convertirVelocidad, etiquetaVelocidad } from '../../lib/unidades.js'
import { parseYouTubeUrl } from '../../lib/videoSources.js'
import Icon from '../../../landing/components/Icon.jsx'
import TennisProgress from '../analysis/TennisProgress.jsx'
import { StatusBadge } from '../ui'

const number = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 })

function Resultado({ match }) {
  const units = useUnidades()
  const metrics = reportMetrics(match)
  const duration = match.statistics?.durationSeconds
  const speed = (value) => value == null ? 'Sin datos' : `${number.format(convertirVelocidad(value, units))} ${etiquetaVelocidad(units)}`
  const values = [
    ['Video analizado', Number.isFinite(duration) && duration >= 0 ? `${number.format(duration)} s` : 'Sin datos'],
    ['Golpes medidos', metrics.measuredShots ?? 'Sin datos'],
    ['Velocidad media de golpe', speed(metrics.averageShotSpeed)],
    ['Velocidad máxima de golpe', speed(metrics.maxShotSpeed)],
    ['Distancia recorrida', metrics.distanceMeters == null ? 'Sin datos' : `${number.format(metrics.distanceMeters)} m`],
  ]
  return (
    <dl className="mt-2 grid gap-2 sm:grid-cols-2">
      {values.map(([label, value]) => <div key={label}><dt className="text-sm text-muted">{label}</dt><dd>{value}</dd></div>)}
    </dl>
  )
}

function Video({ index, path, url, match, service, canAnalyze }) {
  const [position, setPosition] = useState('')
  const [matchDate, setMatchDate] = useState('')
  const [progress, setProgress] = useState(null)
  const controller = useRef(null)
  const active = useRef(true)
  const submitting = useRef(false)
  useEffect(() => { active.current = true; return () => { active.current = false; controller.current?.abort() } }, [])
  const youtube = parseYouTubeUrl(url)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || !canAnalyze) return
    submitting.current = true
    controller.current = new AbortController()
    setSaving(true)
    setError('')
    try {
      if (match?.status === MATCH_STATUS.error) await service.retry(match.id)
      else if (url) await service.enqueueLink(url, position, matchDate, { signal: controller.current.signal, onProgress: value => { if (active.current) setProgress(value) } })
      else await service.enqueue(path, position, matchDate)
    } catch (failure) {
      if (active.current && failure.name !== 'AbortError') setError(failure.code ? analysisErrorMessage(failure) : failure.message)
    } finally {
      submitting.current = false
      if (active.current) { setSaving(false); setProgress(null) }
    }
  }

  return (
    <section className="mt-3 rounded-lg border border-line p-3">
      <h3 className="mb-2 font-semibold">Video {index + 1}</h3>
      {youtube && <a href={youtube.url} target="_blank" rel="noopener noreferrer" className="rec-youtube-preview"><img src={`https://i.ytimg.com/vi/${youtube.videoId}/hqdefault.jpg`} alt="Vista previa del video de YouTube" loading="lazy" referrerPolicy="no-referrer" /><span><Icon name="play" size={20} />Abrir en YouTube</span></a>}
      {url && <a className="rec-nota underline break-all" href={url} target="_blank" rel="noopener noreferrer">{url.replace('https://', '')}</a>}
      {!url && <p className="rec-nota">Archivo enviado por el postulante.</p>}
      {!match && url && !service.supportsLinks && <p role="status" className="rec-nota">La importación de YouTube no está disponible en esta sesión. Puedes abrir el video sin analizarlo.</p>}
      {saving && <div role="status"><p>{progress?.phase === 'saving' ? 'Guardando en la cola…' : 'Preparando el video…'}</p><TennisProgress label="Importación del video" value={progress?.percent > 0 ? progress.percent : null} /><button type="button" className="players-button-secondary" onClick={() => controller.current?.abort()}>Cancelar importación</button></div>}
      {match && <StatusBadge status={match.status} />}
      {match?.status === MATCH_STATUS.ready && <Resultado match={match} />}
      {match?.status === MATCH_STATUS.error && <p className="my-2 text-sm" role="alert">
        {match.errorMessage || 'No se pudo analizar el video.'}
      </p>}
      {canAnalyze && (!url || youtube) && (match || !url || service.supportsLinks) && (!match || match.status === MATCH_STATUS.error) && (
        <form onSubmit={submit} className="players-field mt-2">
          {!match && (
            <label>
              Posición del postulante en el video {index + 1}
              <select required value={position} onChange={(event) => setPosition(event.target.value)} disabled={saving}>
                <option value="">Elige una posición</option>
                <option value="arriba">Arriba de la cancha</option>
                <option value="abajo">Abajo de la cancha</option>
              </select>
            </label>
          )}
          {!match && <label>Fecha del video<input type="date" required value={matchDate} onChange={event => setMatchDate(event.target.value)} disabled={saving} /></label>}
          <button type="submit" className="players-button-primary mt-2" disabled={saving || (!match && (!position || !matchDate))}>
            {saving ? 'Guardando…' : match ? 'Reintentar' : 'Analizar video'}
          </button>
        </form>
      )}
      {error && <p role="alert" className="players-field-error mt-2">{error}</p>}
    </section>
  )
}

export default function AnalisisPostulacion({ db, orgId, uid, role, application, canAnalyze, onBack, uploadVideo, importVideo, maxBytes, serviceOverride }) {
  const applicationId = application.id
  const service = useMemo(() => serviceOverride ?? createApplicationAnalysisService({ db, orgId, uid, role, applicationId, uploadVideo, importVideo, maxBytes }),
    [db, orgId, uid, role, applicationId, uploadVideo, importVideo, maxBytes, serviceOverride])
  const queue = useAnalysisQueue(service)
  return (
    <section className="players-form-panel" aria-label={`Videos de ${application.fullName}`}>
      <button className="players-button-secondary mb-3" type="button" onClick={onBack}>Volver a la bandeja</button>
      <h2 className="font-semibold">Videos de {application.fullName}</h2>
      {!canAnalyze && <p>{application.status === 'descartada' ? 'Reabre la candidatura en Seguimiento antes de iniciar un análisis.' : 'Vincula una ficha disponible para tu sesión antes de analizar el video.'}</p>}
      {queue.loading && <p role="status">Consultando los análisis…</p>}
      {queue.error && <p role="alert">{queue.error} <button type="button" className="underline" onClick={queue.retry}>Reintentar consulta</button></p>}
      {!queue.loading && !queue.error && application.videoPaths.map((path, index) => (
        <Video key={path} index={index} path={path} service={service} canAnalyze={canAnalyze}
          match={queue.rows.find((item) => item.videoPath === path)} />
      ))}
      {!queue.loading && !queue.error && application.videoLinks.map((url, index) => <Video key={url} index={application.videoPaths.length + index} url={url} service={service} canAnalyze={canAnalyze}
        match={queue.rows.find(item => item.sourceUrl === url)} />)}
      {application.videoPaths.length + application.videoLinks.length === 0 && <p className="rec-nota">No adjuntó videos.</p>}
      <p className="rec-nota mt-3">Abrir el video o revisar la candidatura no inicia análisis. Solo se consume cuota al confirmar «Analizar video». El estado de la candidatura se gestiona en Seguimiento.</p>
    </section>
  )
}
