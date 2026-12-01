import { useTextos } from '../../../compartido/lib/idioma.jsx'
import Icon from '../../../landing/components/Icon.jsx'
import { Link } from 'react-router'
import { loadAdminDirectory } from '../../lib/services/firestoreAdminDirectory.js'
import { loadPendingInvites, loadPlatformAnalyses } from '../../lib/services/platformOperations.js'
import { loadPlatformAudit } from '../../lib/services/platformAudit.js'
import { useAdminData } from './useAdminData.js'

const copy = {
  es: {
    title: 'Resumen de la plataforma', loading: 'Consultando el resumen…', retry: 'Reintentar', update: 'Actualizar', error: 'No pudimos consultar el resumen.',
    users: 'Usuarios', organizations: 'Organizaciones activas', analyses: 'Análisis del mes', suspended: 'Suspendidos', incomplete: 'Datos incompletos',
    plansTitle: 'Distribución de planes', attention: 'Por revisar', recent: 'Actividad reciente', audit: 'Ver auditoría', help: 'Acerca de estos datos',
    explanation: 'Se cuentan usuarios con ficha de organización y el consumo mensual en UTC. El gráfico excluye organizaciones archivadas y considera sin plan las pruebas vencidas.',
    stripe: 'Stripe · Prueba', payments: 'El plan asignado no acredita un pago.',
    invitations: 'Invitaciones pendientes', inviteError: 'No se pudieron consultar las invitaciones', failures: 'Análisis fallidos', sample: 'En los últimos registros consultados',
    queue: 'Cola de análisis', queueHint: 'Ver tiempos de espera', privacy: 'Solicitudes de privacidad', privacyHint: 'Consultar seguimiento',
    noAlerts: 'Sin alertas de cuota o vencimiento.', noActivity: 'Sin cambios recientes.', activityError: 'Actividad no disponible.', by: 'Por', noDate: 'Sin fecha',
    quotaLabel: (name, used, limit) => `${name}: ${used} de ${limit} análisis utilizados.`, quota: 'Cuota de análisis', expired: 'Prueba vencida', trial: days => `Prueba: ${days} días restantes`, orgCount: 'organizaciones',
    plans: { free: 'Sin plan', prueba: 'Prueba de Básico', basico: 'Básico', pro: 'Pro', ultra: 'Ultra' }, entities: { orgs: 'Organización', users: 'Usuario', invites: 'Invitación' },
  },
  en: {
    title: 'Platform overview', loading: 'Loading overview…', retry: 'Retry', update: 'Refresh', error: 'We could not load the overview.',
    users: 'Users', organizations: 'Active organizations', analyses: 'Analyses this month', suspended: 'Suspended users', incomplete: 'Incomplete data',
    plansTitle: 'Plan distribution', attention: 'Needs attention', recent: 'Recent activity', audit: 'View audit log', help: 'About these figures',
    explanation: 'Counts include users with an organization profile and monthly usage in UTC. The chart excludes archived organizations and treats expired trials as no plan.',
    stripe: 'Stripe · Test', payments: 'An assigned plan is not proof of payment.',
    invitations: 'Pending invitations', inviteError: 'Invitations unavailable', failures: 'Failed analyses', sample: 'In the latest records loaded',
    queue: 'Analysis queue', queueHint: 'View waiting times', privacy: 'Privacy requests', privacyHint: 'View follow-up',
    noAlerts: 'No quota or trial alerts.', noActivity: 'No recent changes.', activityError: 'Activity unavailable.', by: 'By', noDate: 'No date',
    quotaLabel: (name, used, limit) => `${name}: ${used} of ${limit} analyses used.`, quota: 'Analysis quota', expired: 'Trial expired', trial: days => `Trial: ${days} days left`, orgCount: 'organizations',
    plans: { free: 'No plan', prueba: 'Basic trial', basico: 'Basic', pro: 'Pro', ultra: 'Ultra' }, entities: { orgs: 'Organization', users: 'User', invites: 'Invitation' },
  },
}
async function load() {
  const { db } = await import('../../lib/firebase.js')
  const directory = await loadAdminDirectory(db)
  const [invites, audit, analyses] = await Promise.allSettled([loadPendingInvites(db), loadPlatformAudit(db), loadPlatformAnalyses(db)])
  return { ...directory, analyses: analyses.status === 'fulfilled' ? analyses.value.rows : null, observedAt: Date.now(), invites: invites.status === 'fulfilled' ? invites.value : null, audit: audit.status === 'fulfilled' ? audit.value : null }
}

function Action({ to, icon, title, detail, count, label, warning }) {
  return <li><Link to={to} className="admin-action" aria-label={label}>
    <span className="admin-action-icon" data-warning={warning || undefined}><Icon name={icon} size={19} /></span>
    <span className="min-w-0 flex-1"><strong className="block font-medium">{title}</strong>{detail && <span className="admin-muted block">{detail}</span>}</span>
    {count != null && <span className="admin-pill">{count}</span>}<Icon name="arrow" size={17} />
  </Link></li>
}

export default function AdminOverview({ loadData = load }) {
  const t = useTextos(copy)
  const { data, loading, error, retry } = useAdminData(loadData)
  if (loading) return <p role="status">{t.loading}</p>
  if (error) return <div role="alert">{t.error} <button className="admin-button" onClick={retry}>{t.retry}</button></div>
  const organizations = data.organizations
  const active = organizations.filter(row => !row.archived)
  const usageKnown = organizations.every(row => row.analyses != null)
  const alerts = active.flatMap(row => {
    const items = []
    if (row.limit > 0 && row.analyses != null && row.analyses >= row.limit * .8) items.push({ detail: `${t.quota}: ${row.analyses} / ${row.limit}`, icon: 'warning', label: t.quotaLabel(row.name, row.analyses, row.limit) })
    const days = row.trialEnd ? Math.ceil((row.trialEnd.getTime() - data.observedAt) / 86400000) : null
    if (days != null && days <= 7) items.push({ detail: days <= 0 ? t.expired : t.trial(days), icon: 'clock' })
    return items.map(item => ({ ...item, id: row.id, title: row.name }))
  })
  return <div className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-2xl font-bold">{t.title}</h2><span className="admin-muted inline-flex items-center gap-2"><Icon name="clock" size={14} />{data.period} · UTC</span></div><button className="admin-button gap-2" onClick={retry}><Icon name="refresh" size={17} />{t.update}</button></div>
    <div className="admin-grid">{[
      [t.users, data.users.length, '/admin/usuarios', 'users'], [t.organizations, active.length, '/admin/organizaciones', 'building'],
      [t.analyses, usageKnown ? organizations.reduce((sum, row) => sum + row.analyses, 0) : t.incomplete, '/admin/analisis', 'play'],
      [t.suspended, data.users.filter(row => row.suspended).length, '/admin/usuarios?estado=suspendido', 'shield'],
    ].map(([label, value, to, icon]) => <Link key={to} to={to} className="admin-card admin-stat"><div className="flex items-center justify-between gap-3"><span className="admin-stat-icon"><Icon name={icon} size={22} /></span><Icon name="arrow" size={17} /></div><p className="admin-metric mt-3">{value}</p><p className="admin-muted">{label}</p></Link>)}</div>
    <div className="admin-split"><section className="admin-card"><h2 className="admin-section-title"><Icon name="percent" size={20} />{t.plansTitle}<span className="admin-pill ml-auto">{active.length}</span></h2><ul className="admin-list">{Object.entries(t.plans).map(([plan, name]) => {
      const count = active.filter(row => row.effectivePlan === plan).length
      return <li key={plan}><div className="flex justify-between"><Link to={`/admin/organizaciones?plan=${plan}`}>{name}</Link><strong>{count}</strong></div><progress aria-label={`${name}: ${count} ${t.orgCount}`} value={count} max={Math.max(1, active.length)} /></li>
    })}</ul><details className="admin-help"><summary>{t.help}</summary><p>{t.explanation}</p><p>{t.payments}</p></details><span className="admin-muted inline-flex items-center gap-2 text-xs"><Icon name="shield" size={14} />{t.stripe}</span></section>
    <section className="admin-card"><h2 className="admin-section-title"><Icon name="warning" size={20} />{t.attention}</h2><ul className="admin-list">{alerts.map((alert, index) => <Action key={`${alert.id}:${index}`} to={`/admin/organizaciones?org=${encodeURIComponent(alert.id)}`} icon={alert.icon} title={alert.title} detail={alert.detail} label={alert.label} warning />)}
      <Action to="/admin/organizaciones" icon="inbox" title={data.invites ? t.invitations : t.inviteError} count={data.invites ? `${data.invites.length}${data.invites.length === 100 ? '+' : ''}` : null} />
      <Action to="/admin/analisis?estado=error" icon="fault" title={t.failures} detail={data.analyses ? `${t.sample} (${data.analyses.length})` : null} count={data.analyses ? data.analyses.filter(row => row.status === 'error').length : null} />
      <Action to="/admin/analisis?estado=en%20cola" icon="clock" title={t.queue} />
      <Action to="/admin/privacidad" icon="shield" title={t.privacy} />
    </ul>{alerts.length === 0 && <p className="admin-muted mt-3">{t.noAlerts}</p>}</section></div>
    <section className="admin-card"><div className="flex justify-between items-start gap-3"><h2 className="admin-section-title"><Icon name="history" size={20} />{t.recent}</h2><Link to="/admin/auditoria" className="admin-muted inline-flex gap-2 items-center">{t.audit}<Icon name="arrow" size={16} /></Link></div>{data.audit ? <ul className="admin-list">{data.audit.slice(0, 5).map(row => {
      const actor = data.users.find(user => user.id === row.actorId)
      return <li key={row.id} className="flex items-start gap-3"><span className="admin-action-icon"><Icon name={row.entity === 'users' ? 'users' : row.entity === 'invites' ? 'inbox' : 'building'} size={18} /></span><div className="min-w-0 flex-1"><strong className="block font-medium truncate" title={row.targetId}>{t.entities[row.entity] ?? row.entity} · {row.targetId}</strong><p className="admin-muted truncate" title={row.actorId}>{t.by} {actor?.displayName || actor?.email || row.actorId}</p></div><span className="admin-muted text-xs">{row.createdAt?.toDate?.().toLocaleString() ?? t.noDate}</span></li>
    })}{!data.audit.length && <li className="admin-muted">{t.noActivity}</li>}</ul> : <p role="status">{t.activityError}</p>}</section>
  </div>
}
