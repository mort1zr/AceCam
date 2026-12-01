import { useEffect, useState } from 'react'
import { addApplicationComment, loadApplicationActivity } from '../../lib/services/applicationActivity.js'
import { assignApplicationReviewer } from '../../lib/applicationStatus.js'

export default function SeguimientoPostulacion({ db, session, application, activityService }) {
  const [data, setData] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true;
    (activityService?.load ?? loadApplicationActivity)(db, session.orgId, application.id).then(value => { if (active) setData(value) }, () => { if (active) setError('No se pudo cargar el seguimiento.') })
    return () => { active = false }
  }, [db, session.orgId, application.id, attempt, activityService])
  const refresh = () => { setData(null); setError(''); setAttempt(value => value + 1) }
  async function save(event) {
    event.preventDefault()
    if (busy || !text.trim()) return
    setBusy(true); setError('')
    try { await (activityService?.add ?? addApplicationComment)(db, session.uid, application.id, text); setText(''); setNotice('Comentario guardado.'); refresh() }
    catch { setError('No se pudo guardar el comentario. Tu texto se conserva.') }
    finally { setBusy(false) }
  }
  async function assign(release) {
    if (busy) return
    setBusy(true); setError('')
    try { await (activityService?.assign ?? assignApplicationReviewer)(db, session, application, release); refresh() }
    catch { setError('No se pudo cambiar el responsable. La postulación puede haber cambiado en otra sesión.') }
    finally { setBusy(false) }
  }
  const name = uid => data?.names[uid] || uid || 'Sin asignar'
  const canClaim = !application.reviewerId || application.reviewerId === session.uid || session.role === 'admin'
  return <section className="rec-seguimiento grid gap-5" aria-label="Seguimiento de la postulación">
    <div className="flex flex-wrap gap-3 items-center justify-between"><p>Responsable: <strong>{name(application.reviewerId)}</strong></p><div className="flex gap-2">
      {application.reviewerId === session.uid ? <button className="players-button-secondary" disabled={busy} onClick={() => assign(true)}>Liberar revisión</button> : <button className="players-button-secondary" disabled={busy || !canClaim} onClick={() => assign(false)}>Asignarme revisión</button>}
      <button className="players-button-secondary" disabled={busy} onClick={refresh}>Actualizar seguimiento</button>
    </div></div>
    {application.internalNotes && <details><summary>Notas anteriores</summary><p className="whitespace-pre-wrap">{application.internalNotes}</p></details>}
    {error && <p role="alert" className="players-field-error">{error}</p>}{notice && <p role="status">{notice}</p>}
    <form onSubmit={save} className="grid gap-3"><label htmlFor={`comment-${application.id}`}>Comentario para el equipo</label><textarea id={`comment-${application.id}`} maxLength={2000} rows={3} value={text} disabled={busy} onChange={event => setText(event.target.value)} className="rec-notas" placeholder="Añade tu evaluación o el próximo paso." /><button className="players-button-secondary justify-self-start" disabled={busy || !text.trim()}>{busy ? 'Guardando…' : 'Añadir comentario'}</button></form>
    {!data && !error && <p role="status">Consultando seguimiento…</p>}
    {data && <><section><h3 className="rec-etiqueta">Comentarios del equipo</h3><ul className="rec-timeline">{data.comments.map(row => <li key={row.id}><strong>{name(row.authorId)}</strong><time>{row.createdAt?.toDate?.().toLocaleString('es-PE') ?? 'Sin fecha'}</time><p className="whitespace-pre-wrap">{row.text}</p></li>)}</ul>{!data.comments.length && <p className="rec-nota">Todavía no hay comentarios.</p>}</section>
      <section><h3 className="rec-etiqueta">Historial de revisión</h3><ul className="rec-timeline">{data.history.map(row => <li key={row.id}><strong>{name(row.actorId)}</strong><time>{row.createdAt?.toDate?.().toLocaleString('es-PE') ?? 'Sin fecha'}</time><p>{row.kind === 'estado' ? `${row.before.status} → ${row.after.status}` : `Responsable: ${name(row.after.reviewerId)}`}</p>{row.reason && <p>Motivo: {row.reason}</p>}</li>)}</ul>{!data.history.length && <p className="rec-nota">No hay decisiones registradas. Los cambios antiguos no se reconstruyen.</p>}</section><p className="rec-nota">Se muestran los últimos 50 comentarios y 50 cambios. Actualiza para consultar lo que añadió otro entrenador.</p></>}
  </section>
}
