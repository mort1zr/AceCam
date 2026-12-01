import Icon from '../../../landing/components/Icon.jsx'
import { useState } from 'react'
import { DataTable } from '../../components/ui'
import { useAuth } from '../../context/AuthContext.js'
import { db } from '../../lib/firebase.js'
import { advancePrivacyRequest, createPrivacyRequest, loadPrivacy } from '../../lib/services/platformPrivacy.js'
import { useAdminData } from './useAdminData.js'
const load = () => loadPrivacy(db)
const date = value => value?.toDate?.().toLocaleString('es-PE') ?? '—'
export default function AdminPrivacy() {
  const { user } = useAuth()
  const { data, error, loading, retry } = useAdminData(load)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [status, setStatus] = useState('')
  async function save(event) {
    event?.preventDefault()
    setBusy(true); setFailure('')
    try {
      if (confirm) await advancePrivacyRequest(db, user.uid, confirm.id, confirm.status === 'pendiente' ? 'en atención' : 'resuelta')
      else await createPrivacyRequest(db, user.uid, form)
      setForm(null); setConfirm(null); retry()
    } catch (err) { setFailure(err.message || 'No se pudo guardar la solicitud.') }
    finally { setBusy(false) }
  }
  return <section className="grid gap-5"><div><h2 className="font-display text-2xl font-bold admin-section-title"><Icon name="shield" size={23} />Privacidad y aceptación</h2><p className="admin-muted">Constancias de registros nuevos y seguimiento de solicitudes recibidas por el equipo.</p></div>
    <div className="admin-card"><h2>Aceptación de documentos</h2><p className="admin-muted">La ausencia de un registro significa «sin constancia disponible», no rechazo. No se atribuye aceptación retroactiva a cuentas anteriores. Los documentos siguen en revisión.</p><div className="mt-3 flex gap-4"><a className="underline" href="/terminos" target="_blank" rel="noopener noreferrer">Términos de uso</a><a className="underline" href="/privacidad" target="_blank" rel="noopener noreferrer">Política de privacidad</a></div></div>
    <DataTable caption="Últimas 100 constancias de aceptación" columns={[{ key: 'id', label: 'Usuario (UID)' }, { key: 'termsVersion', label: 'Versión de términos' }, { key: 'privacyVersion', label: 'Versión de privacidad' }, { key: 'acceptedAt', label: 'Aceptó el', render: date }]} rows={data?.acceptances} loading={loading} error={error} onRetry={retry} emptyTitle="No hay constancias disponibles" />
    <div className="admin-toolbar"><label>Estado de la solicitud<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Todas</option>{['pendiente', 'en atención', 'resuelta'].map(value => <option key={value}>{value}</option>)}</select></label><button className="admin-button" disabled={busy || loading} onClick={() => { setConfirm(null); setForm({ subjectId: '', type: 'acceso', note: '' }); setFailure('') }}>Registrar solicitud recibida</button><button className="admin-button" disabled={busy || loading} onClick={retry}>Actualizar</button></div>
    {form && <form className="admin-card grid gap-3" onSubmit={save}><h2>Nueva solicitud</h2><label>Usuario solicitante (UID)<input required value={form.subjectId} onChange={event => setForm({ ...form, subjectId: event.target.value })} /></label><label>Tipo<select value={form.type} onChange={event => setForm({ ...form, type: event.target.value })}>{['acceso', 'rectificación', 'eliminación', 'oposición'].map(value => <option key={value}>{value}</option>)}</select></label><label>Descripción y referencia de la solicitud<textarea required maxLength={1000} value={form.note} onChange={event => setForm({ ...form, note: event.target.value })} /></label><p className="admin-muted">Verifica la identidad y la solicitud recibida antes de registrarla. Evita incluir información sensible innecesaria.</p><div className="flex gap-3"><button disabled={busy} className="admin-button">Guardar solicitud</button><button disabled={busy} type="button" className="admin-button" onClick={() => setForm(null)}>Cancelar</button></div></form>}
    {confirm && <div className="admin-card" role="region" aria-label="Confirmar cambio de solicitud"><h2>{confirm.status === 'pendiente' ? 'Iniciar atención' : 'Marcar como resuelta'}</h2><p>Esta acción registra el seguimiento. No borra datos ni ejecuta solicitudes automáticamente. Confirma la resolución solo cuando hayas completado la gestión por los canales autorizados.</p><div className="mt-3 flex gap-3"><button className="admin-button" disabled={busy} onClick={save}>Confirmar estado</button><button className="admin-button" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button></div></div>}
    {failure && <p role="alert">{failure}</p>}
    <DataTable caption="Últimas 100 solicitudes registradas" columns={[{ key: 'subjectId', label: 'Usuario' }, { key: 'type', label: 'Tipo' }, { key: 'note', label: 'Descripción' }, { key: 'createdAt', label: 'Recibida', render: date }, { key: 'createdBy', label: 'Registrada por' }, { key: 'updatedBy', label: 'Última gestión por' }, { key: 'status', label: 'Estado' }, { key: 'actions', label: 'Acciones', render: (_, row) => row.status !== 'resuelta' && <button className="admin-button" disabled={busy} onClick={() => { setForm(null); setConfirm(row) }}>{row.status === 'pendiente' ? 'Atender' : 'Resolver'}</button> }]} rows={data?.requests.filter(row => !status || row.status === status)} loading={loading} error={error} onRetry={retry} emptyTitle="No hay solicitudes con este estado" />
  </section>
}
