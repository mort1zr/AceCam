import Icon from '../../../landing/components/Icon.jsx'
import { useEffect, useState } from 'react'
import { DataTable } from '../../components/ui'
import { db } from '../../lib/firebase.js'
import { loadPlatformAudit } from '../../lib/services/platformAudit.js'

const labels = {
  name: 'Nombre', plan: 'Plan', archived: 'Archivada', role: 'Rol',
  suspended: 'Suspendido', suspensionReason: 'Motivo del cambio de acceso', orgId: 'Organización', status: 'Estado',
}
const entities = { orgs: 'Organización', users: 'Usuario', invites: 'Invitación' }
const date = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' })
const display = value => typeof value === 'boolean' ? (value ? 'Sí' : 'No') : (value ?? '—')

function Changes({ before, after }) {
  return (
    <dl className="space-y-1">
      {Object.entries(after ?? {}).filter(([field, value]) => before?.[field] !== value).map(([field, value]) => (
        <div key={field}>
          <dt className="font-medium">{labels[field] ?? field}</dt>
          <dd>{before && <>{display(before[field])} → </>}{display(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

const columns = [
  { key: 'createdAt', label: 'Fecha', render: value => value?.toDate ? date.format(value.toDate()) : '—' },
  { key: 'actorId', label: 'Responsable (UID)', render: value => <span className="break-all">{value}</span> },
  { key: 'targetId', label: 'Entidad', render: (value, row) => <>{entities[row.entity]}<br /><span className="break-all">{value}</span></> },
  { key: 'after', label: 'Cambios', render: (value, row) => <Changes before={row.before} after={value} /> },
]

export default function AdminAudit() {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [search, setSearch] = useState('')
  const [entity, setEntity] = useState('')
  useEffect(() => {
    let active = true
    loadPlatformAudit(db).then(
      rows => { if (active) setResult({ rows }) },
      () => { if (active) setResult({ error: 'No pudimos cargar la bitácora.' }) },
    )
    return () => { active = false }
  }, [attempt])
  return (
    <section className="grid gap-5"><div><h2 className="font-display text-2xl font-bold admin-section-title"><Icon name="history" size={23} />Auditoría</h2><p className="admin-muted">Historial de solo lectura: responsable, entidad y valores anteriores y nuevos.</p></div><div className="admin-toolbar"><label>Buscar responsable, entidad o cambio<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label><label>Tipo de entidad<select value={entity} onChange={event => setEntity(event.target.value)}><option value="">Todas</option>{Object.entries(entities).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label></div><p className="admin-muted">Los filtros se aplican a los últimos 100 cambios consultados.</p><DataTable caption="Últimos 100 cambios administrativos" columns={columns} rows={result?.rows?.filter(row => (!entity || row.entity === entity) && JSON.stringify([row.actorId, row.targetId, row.before, row.after]).toLowerCase().includes(search.toLowerCase()))}
      loading={!result} error={result?.error} emptyTitle="Todavía no hay cambios registrados"
      onRetry={() => { setResult(null); setAttempt(current => current + 1) }} /></section>
  )
}
