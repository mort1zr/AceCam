import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTextos } from '../../../compartido/lib/idioma.jsx'
import { DataTable } from '../../components/ui'
import { useAuth } from '../../context/AuthContext.js'
import { db } from '../../lib/firebase.js'
import { loadAdminDirectory } from '../../lib/services/firestoreAdminDirectory.js'
import { savePlatformOrganization } from '../../lib/services/platformOrganizations.js'
import AdminInvitations from './AdminInvitations.jsx'
import AdminInvite from './AdminInvite.jsx'
import AdminMemberActions from './AdminMemberActions.jsx'

const copy = {
  es: {
    locale: 'es-PE', organizations: 'Organizaciones', users: 'Usuarios', name: 'Nombre', plan: 'Plan',
    members: 'Miembros', used: 'Análisis usados', email: 'Correo', org: 'Organización', role: 'Rol',
    created: 'Fecha de alta', error: 'No pudimos cargar los datos de administración.',
    add: 'Crear organización', edit: 'Editar', archive: 'Archivar', restore: 'Reactivar', status: 'Estado',
    archived: 'Archivada', active: 'Activa', actions: 'Acciones', save: 'Guardar', cancel: 'Cancelar',
    suspended: 'Suspendido', memberActive: 'Activo',
    confirmArchive: 'Se conservará el historial y se bloquearán las nuevas invitaciones y análisis.',
    confirmRestore: 'La organización podrá volver a invitar y analizar según su plan.',
    saveError: 'No pudimos guardar los cambios. Vuelve a intentarlo.',
    plans: { free: 'Sin plan', prueba: 'Prueba de Básico', basico: 'Básico', pro: 'Pro', ultra: 'Ultra' },
    roles: { coach: 'Entrenador', admin: 'Administrador de equipo' },
  },
  en: {
    locale: 'en', organizations: 'Organizations', users: 'Users', name: 'Name', plan: 'Plan',
    members: 'Members', used: 'Analyses used', email: 'Email', org: 'Organization', role: 'Role',
    created: 'Joined on', error: 'We could not load the administration data.',
    add: 'Create organization', edit: 'Edit', archive: 'Archive', restore: 'Reactivate', status: 'Status',
    archived: 'Archived', active: 'Active', actions: 'Actions', save: 'Save', cancel: 'Cancel',
    suspended: 'Suspended', memberActive: 'Active',
    confirmArchive: 'History is retained and new invitations and analyses are blocked.',
    confirmRestore: 'The organization can invite members and analyze videos again within its plan.',
    saveError: 'We could not save the changes. Try again.',
    plans: { free: 'No plan', prueba: 'Basic trial', basico: 'Basic', pro: 'Pro', ultra: 'Ultra' },
    roles: { coach: 'Coach', admin: 'Team administrator' },
  },
}

export default function AdminDirectory({ view = 'all' }) {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [page, setPage] = useState(1)
  const selectedId = params.get('org') ?? ''
  const planFilter = params.get('plan') ?? ''
  const stateFilter = params.get('estado') ?? ''
  const filterChange = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
    setPage(1)
  }
  const t = useTextos(copy)
  const { user } = useAuth()
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [editor, setEditor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState(false)
  useEffect(() => {
    let active = true
    loadAdminDirectory(db).then(
      data => { if (active) setResult(data) },
      () => { if (active) setResult({ failed: true }) },
    )
    return () => { active = false }
  }, [attempt])

  function retry() {
    setResult(null)
    setAttempt(current => current + 1)
  }

  function openEditor(row) {
    setSaveError(false)
    setEditor(row)
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setSaveError(false)
    try {
      await savePlatformOrganization(db, user.uid, editor.confirm
        ? { id: editor.id, archived: !editor.archived }
        : { id: editor.id, name: editor.name, plan: editor.plan })
      setEditor(null)
      retry()
    } catch {
      setSaveError(true)
    } finally {
      setBusy(false)
    }
  }

  const selected = result?.organizations?.find(row => row.id === selectedId)
  const organizationRows = (result?.organizations ?? []).filter(row =>
    (!planFilter || row.effectivePlan === planFilter) && (!stateFilter || (stateFilter === 'archivada' ? row.archived : !row.archived)) &&
    `${row.name} ${row.id}`.toLowerCase().includes(search.toLowerCase()))
  const userRows = (result?.users ?? []).filter(row =>
    (!planFilter || row.plan === planFilter) && (!roleFilter || row.role === roleFilter) &&
    (!stateFilter || (stateFilter === 'suspendido' ? row.suspended : !row.suspended)) &&
    `${row.email} ${row.displayName ?? ''} ${row.organization}`.toLowerCase().includes(search.toLowerCase()))
  const filteredRows = view === 'users' ? userRows : organizationRows
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / 20))
  const currentPage = Math.min(page, pageCount)
  const slice = rows => rows.slice((currentPage - 1) * 20, currentPage * 20)
  const control = 'admin-button disabled:opacity-50'
  const archiveLabel = row => row.archived ? t.restore : t.archive

  const date = new Intl.DateTimeFormat(t.locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const month = result?.period
    ? new Intl.DateTimeFormat(t.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(result.period + '-01T00:00:00Z'))
    : ''
  const organizations = [
    { key: 'name', label: t.name, render: (name, row) => <button className="underline text-left" onClick={() => filterChange('org', row.id)} aria-label={`Ver organización ${name}`}>{name}</button> },
    { key: 'plan', label: t.plan, render: plan => Object.hasOwn(t.plans, plan) ? t.plans[plan] : (plan || '—') },
    { key: 'members', label: t.members, align: 'right' },
    { key: 'analyses', label: month ? `${t.used} · ${month}` : t.used, align: 'right' },
    { key: 'archived', label: t.status, render: archived => archived ? t.archived : t.active },
    { key: 'actions', label: t.actions, render: (_, row) => (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={Boolean(editor)} className={control} onClick={() => openEditor(row)}
          aria-label={`${t.edit} ${row.name}`}>{t.edit}</button>
        <button type="button" disabled={Boolean(editor)} className={control} onClick={() => openEditor({ ...row, confirm: true })}
          aria-label={`${archiveLabel(row)} ${row.name}`}>{archiveLabel(row)}</button>
      </div>
    ) },
  ]
  const users = [
    { key: 'email', label: t.email, render: (email, row) => <><strong className="block">{row.displayName}</strong>{email}</> },
    { key: 'plan', label: 'Plan de su organización', render: value => t.plans[value] ?? 'Sin datos' },
    { key: 'organization', label: t.org },
    { key: 'role', label: t.role, render: role => Object.hasOwn(t.roles, role) ? t.roles[role] : (role || '—') },
    { key: 'createdAt', label: t.created, render: value => {
      const created = value?.toDate?.()
      return Number.isFinite(created?.getTime()) ? date.format(created) : '—'
    } },
    { key: 'suspended', label: t.status, render: (value, row) => <>{value ? t.suspended : t.memberActive}{row.suspensionReason && <p className="admin-muted mt-1">{row.suspensionReason}</p>}</> },
    { key: 'actions', label: t.actions, render: (_, member) => (
      <AdminMemberActions db={db} uid={user.uid} member={member} labels={t.roles} onSaved={retry} />
    ) },
  ]

  if (result?.failed) return <DataTable caption={t.organizations} columns={organizations} error={t.error} onRetry={retry} />
  return (
    <div className="grid min-w-0 gap-5">
      <div><h2 className="font-display text-2xl font-bold">{view === 'users' ? t.users : t.organizations}</h2><p className="admin-muted">Administra organizaciones y accesos. Las acciones sensibles requieren confirmación.</p></div>
      <div className="admin-toolbar">
        <label>{view === 'users' ? 'Buscar usuario, correo u organización' : 'Buscar organización'}<input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
        <label>Filtrar por plan<select value={planFilter} onChange={event => filterChange('plan', event.target.value)}><option value="">Todos los planes</option>{Object.entries(t.plans).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <label>Filtrar por estado<select value={stateFilter} onChange={event => filterChange('estado', event.target.value)}><option value="">Todos los estados</option><option value="activo">Activo</option><option value={view === 'users' ? 'suspendido' : 'archivada'}>{view === 'users' ? 'Suspendido' : 'Archivada'}</option></select></label>
        {view === 'users' && <label>Filtrar por rol<select value={roleFilter} onChange={event => { setRoleFilter(event.target.value); setPage(1) }}><option value="">Todos los roles</option>{Object.entries(t.roles).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>}
        <button className={control} disabled={!result || busy || Boolean(editor)} onClick={retry}>Actualizar</button>
      </div>
      {selected && <section className="admin-card admin-detail" aria-label={`Detalle de ${selected.name}`}>
        <div className="flex justify-between gap-3"><h2>{selected.name}</h2><button className={control} onClick={() => filterChange('org', '')}>Cerrar detalle</button></div>
        <dl className="admin-grid"><div><dt>Plan vigente</dt><dd>{t.plans[selected.effectivePlan]}</dd><dt className="admin-muted mt-2">Plan asignado</dt><dd>{t.plans[selected.plan]}</dd></div><div><dt>Propietario</dt><dd>{result.users.find(member => member.id === selected.ownerId)?.email ?? selected.ownerId ?? 'Sin propietario asignado'}</dd></div><div><dt>Consumo mensual</dt><dd>{selected.analyses ?? 'Sin datos'} / {selected.limit}</dd></div><div><dt>Estado</dt><dd>{selected.archived ? t.archived : t.active}</dd></div></dl>
        <h3 className="mt-5 font-semibold">Miembros</h3><ul className="admin-list mt-3">{result.users.filter(member => member.orgId === selected.id).map(member => <li key={member.id}>{member.displayName || member.email} · {t.roles[member.role]} · {member.suspended ? t.suspended : t.memberActive}</li>)}</ul>
        <p className="admin-muted mt-4">El plan asignado no acredita un pago en Stripe. Consulta Privacidad para las constancias y solicitudes.</p>
      </section>}
      <p role="status" className="admin-muted">{filteredRows.length} resultados · Página {currentPage} de {pageCount}</p>
      {view !== 'users' && !editor && <button type="button" disabled={!result} className={`${control} justify-self-start`}
        onClick={() => openEditor({ name: '', plan: 'free' })}>{t.add}</button>}
      {editor && (
        <form onSubmit={save} className="grid max-w-lg gap-3 rounded-xl border border-line bg-surface p-4">
          <h2 className="font-semibold">{editor.confirm ? `${archiveLabel(editor)} ${editor.name}` : editor.id ? `${t.edit} ${editor.name}` : t.add}</h2>
          {editor.confirm ? <p>{editor.archived ? t.confirmRestore : t.confirmArchive}</p> : (
            <>
              <label className="grid gap-1">{t.name}
                <input className={control} disabled={busy} required minLength={2} maxLength={120} value={editor.name}
                  onChange={event => setEditor({ ...editor, name: event.target.value })} />
              </label>
              <label className="grid gap-1">{t.plan}
                <select className={`${control} bg-surface`} disabled={busy} value={editor.plan}
                  onChange={event => setEditor({ ...editor, plan: event.target.value })}>
                  {Object.entries(t.plans).map(([plan, label]) => <option key={plan} value={plan}>{label}</option>)}
                </select>
              </label>
            </>
          )}
          {saveError && <p role="alert">{t.saveError}</p>}
          <div className="flex gap-2">
            <button type="submit" className={control} disabled={busy}>{editor.confirm ? archiveLabel(editor) : t.save}</button>
            <button type="button" className={control} disabled={busy} onClick={() => setEditor(null)}>{t.cancel}</button>
          </div>
        </form>
      )}
      {view !== 'users' && <DataTable caption={t.organizations} columns={organizations} rows={slice(organizationRows)} loading={!result} />}
      {view !== 'users' && result && <AdminInvitations organizations={result.organizations} orgId={selectedId} />}
      {view !== 'users' && result && <AdminInvite db={db} uid={user.uid} organizations={result.organizations} />}
      {view !== 'organizations' && <DataTable caption={t.users} columns={users} rows={slice(userRows)} loading={!result} />}
      {pageCount > 1 && <div className="flex gap-3"><button className={control} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button><button className={control} disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</button></div>}
    </div>
  )
}
