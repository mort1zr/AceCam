import Icon from '../../../landing/components/Icon.jsx'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { DataTable } from '../../components/ui'
import { db } from '../../lib/firebase.js'
import { loadPlatformAnalyses } from '../../lib/services/platformOperations.js'
const millis = value => value?.toDate?.().getTime()
const duration = row => {
  const start = row.status === 'en cola' ? millis(row.createdAt) : millis(row.startedAt)
  const end = ['listo', 'error'].includes(row.status) ? millis(row.finishedAt) : row.observedAt
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Sin datos'
  const minutes = Math.max(0, Math.floor((end - start) / 60000))
  return minutes < 1 ? 'Menos de 1 min' : `${minutes} min`
}
const date = value => value?.toDate?.().toLocaleString('es-PE') ?? '—'
export default function AdminAnalyses() {
  const [params] = useSearchParams()
  const [pages, setPages] = useState([])
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState(() => ['en cola', 'procesando', 'listo', 'error'].includes(params.get('estado')) ? params.get('estado') : '')
  useEffect(() => {
    let active = true
    loadPlatformAnalyses(db).then(page => { if (active) setPages([page]) }, () => { if (active) setError('No pudimos consultar la cola.') }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [attempt])
  function refresh() { setBusy(true); setError(''); setAttempt(value => value + 1) }
  async function more() {
    setBusy(true); setError('')
    try { const page = await loadPlatformAnalyses(db, pages.at(-1)?.cursor); setPages(current => [...current, page]) }
    catch { setError('No se pudo cargar la siguiente página. Puedes reintentar.') }
    finally { setBusy(false) }
  }
  const rows = [...new Map(pages.flatMap(page => page.rows).map(row => [row.id, row])).values()]
  const filtered = rows.filter(row => (!status || row.status === status) && `${row.id} ${row.orgId} ${row.playerId}`.toLowerCase().includes(search.toLowerCase()))
  const columns = [{ key: 'id', label: 'Análisis' }, { key: 'orgId', label: 'Organización (ID)' }, { key: 'playerId', label: 'Jugador (ID)' }, { key: 'status', label: 'Estado', render: value => <span className="admin-pill">{value}</span> }, { key: 'elapsed', label: 'Espera / procesamiento', render: (_, row) => duration(row) }, { key: 'createdAt', label: 'Enviado', render: date }, { key: 'startedAt', label: 'Inicio', render: date }, { key: 'finishedAt', label: 'Fin', render: date }, { key: 'errorMessage', label: 'Detalle del error' }]
  return <section className="grid gap-5"><div><h2 className="font-display text-2xl font-bold admin-section-title"><Icon name="play" size={23} />Centro de análisis</h2><p className="admin-muted">Supervisión de solo lectura. Se consultan 50 registros por página, del más reciente al más antiguo.</p></div>
    <div className="admin-grid">{['en cola', 'procesando', 'listo', 'error'].map(value => <button className="admin-card text-left" key={value} onClick={() => setStatus(value)} aria-pressed={status === value}><span>{value}</span><p className="admin-metric">{rows.filter(row => row.status === value).length}</p><span className="admin-muted">En los registros cargados</span></button>)}</div>
    <div className="admin-toolbar"><label>Buscar por ID de análisis, organización o jugador<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label><label>Estado del análisis<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Todos</option>{['en cola', 'procesando', 'listo', 'error'].map(value => <option key={value}>{value}</option>)}</select></label><button className="admin-button" disabled={busy} onClick={refresh}>Actualizar</button></div>
    {error && <p role="alert">{error} <button className="admin-button" disabled={busy} onClick={pages.length ? more : refresh}>Reintentar</button></p>}
    <p role="status" className="admin-muted">{filtered.length} resultados de {rows.length} registros cargados. Los filtros se aplican a esos registros.</p>
    <DataTable caption="Cola de análisis de la plataforma" columns={columns} rows={filtered} loading={busy && !pages.length} emptyTitle="No hay análisis con estos filtros" />
    {pages.at(-1)?.more && <button className="admin-button justify-self-start" disabled={busy} onClick={more}>{busy ? 'Consultando…' : 'Cargar 50 más'}</button>}
  </section>
}
