import { IdiomaProvider, useTextos } from '../../compartido/lib/idioma.jsx'
import AdminHeader, { AdminNavigation } from '../pages/admin/AdminHeader.jsx'
import { MemoryRouter } from 'react-router'
import AdminOverview from '../pages/admin/AdminOverview.jsx'

const demo = () => Promise.resolve({
  period: '2026-12', observedAt: Date.now(),
  organizations: [
    { id: 'demo-a', name: 'Academia de demostración', effectivePlan: 'pro', analyses: 142, limit: 150 },
    { id: 'demo-b', name: 'Club de demostración', effectivePlan: 'prueba', analyses: 4, limit: 15, trialEnd: new Date(Date.now() + 3 * 86400000) },
    { id: 'demo-c', name: 'Universidad de demostración', effectivePlan: 'ultra', analyses: 38, limit: 500 },
  ], users: Array.from({ length: 12 }, (_, index) => ({ id: `demo-${index}`, suspended: index === 0 })),
  invites: [{ id: 'demo-invite' }, { id: 'demo-invite-2' }],
  audit: [{ id: 'demo-audit', entity: 'orgs', targetId: 'Academia de demostración', actorId: 'Operador de demostración', createdAt: { toDate: () => new Date() } }],
})
function Preview() {
  const t = useTextos({ es: { title: 'Administración de AceCam', demo: 'Vista previa con datos ficticios' }, en: { title: 'AceCam Administration', demo: 'Preview with sample data' } })
  return <MemoryRouter initialEntries={['/admin']}><div className="admin-shell min-h-dvh bg-bg text-text">
    <AdminHeader user={{ displayName: 'Admin de demostración', email: 'admin@example.test' }} authorized demo onLogout={() => {}} />
    <main className="mx-auto max-w-6xl px-5 py-6 grid gap-5"><div><h1 className="font-display text-3xl font-bold">{t.title}</h1><p className="admin-muted">{t.demo}</p></div><AdminNavigation /><AdminOverview loadData={demo} /></main>
  </div></MemoryRouter>
}
export default function AdminPreview() { return <IdiomaProvider><Preview /></IdiomaProvider> }
