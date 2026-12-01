import { db } from '../../lib/firebase.js'
import { loadPendingInvites } from '../../lib/services/platformOperations.js'
import { useAdminData } from './useAdminData.js'
const load = () => loadPendingInvites(db)
export default function AdminInvitations({ organizations, orgId }) {
  const { data, loading, error, retry } = useAdminData(load)
  const rows = data?.filter(row => !orgId || row.orgId === orgId) ?? []
  return <section className="admin-card"><h2>Invitaciones pendientes</h2><p className="admin-muted">Hasta 100 invitaciones consultadas. {orgId ? 'Solo para la organización seleccionada.' : 'De todas las organizaciones.'}</p>
    {loading && <p role="status">Consultando invitaciones…</p>}
    {error && <p role="alert">{error} <button className="admin-button" onClick={retry}>Reintentar invitaciones</button></p>}
    <ul className="admin-list mt-3">{rows.map(row => <li key={row.id}><strong>{row.email}</strong><p className="admin-muted">{organizations.find(org => org.id === row.orgId)?.name ?? row.orgId} · {row.role === 'admin' ? 'Administrador de equipo' : 'Entrenador'}</p></li>)}</ul>
    {!loading && !error && !rows.length && <p>No hay invitaciones pendientes en los datos consultados.</p>}
  </section>
}
