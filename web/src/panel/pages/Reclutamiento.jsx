import { useEffect, useMemo, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { Link } from 'react-router'
import { EmptyState, ErrorState, StatusBadge } from '../components/ui'
import DetallePostulacion, { iniciales } from '../components/recruitment/DetallePostulacion.jsx'
import PlayerProfile from '../components/players/PlayerProfile.jsx'
import AnalisisPostulacion from '../components/recruitment/AnalisisPostulacion.jsx'
import AsignarJugador from '../components/recruitment/AsignarJugador.jsx'
import EnlacesPostulacion from '../components/recruitment/EnlacesPostulacion.jsx'
import { incluyeSeccion, usePlanVista } from '../context/PlanVistaContext.js'
import { usePlayers } from '../hooks/usePlayers.js'
import { updateApplicationStatus } from '../lib/applicationStatus.js'
import { matchesRecruitmentFilters, recruitmentDate, recruitmentLinks } from '../lib/recruitmentView.js'
import Icon from '../../landing/components/Icon.jsx'
import { playerAge } from '../lib/players.js'
import { applicationReference } from '../lib/publicApplications.js'
import { APPLICATION_STATUS, COLLECTIONS } from '../lib/schema.js'
import { createFirestorePlayersService } from '../lib/services/firestorePlayersService.js'
import './jugadores.css'
import { EsqueletoBandeja } from '../components/dashboard/EsqueletoDashboard.jsx'
import '../components/dashboard/esqueleto.css'
import '../components/recruitment/bandeja.css'
import PelotaTitulo from '../components/layout/PelotaTitulo.jsx'

const states = Object.values(APPLICATION_STATUS)
const PAGE_SIZE = 10
const normalize = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const statusLabel = (state) => state[0].toUpperCase() + state.slice(1)

function resumenLinea(row) {
  const edad = playerAge(row.birthDate)
  return [edad == null ? null : `${edad} años`, row.academy, row.utr == null ? null : `UTR ${row.utr}`].filter(Boolean).join(' · ')
}

function Estadisticas({ rows }) {
  const ahora = new Date()
  const month = String(ahora.getFullYear()) + '-' + String(ahora.getMonth() + 1).padStart(2, '0')
  const esteMes = rows.filter(row => recruitmentDate(row)?.startsWith(month)).length
  const sinRevisar = rows.filter((row) => row.status === APPLICATION_STATUS.new).length
  const videos = rows.reduce((total, row) => total + row.videoLinks.length + row.videoCount, 0)
  return (
    <dl className="rec-stats" aria-label="Resumen de postulaciones">
      <div><dt>Este mes</dt><dd>{esteMes}</dd></div>
      <div><dt>Sin revisar</dt><dd data-resalta={sinRevisar > 0 || undefined}>{sinRevisar}</dd></div>
      <div><dt>Videos recibidos</dt><dd>{videos}</dd></div>
    </dl>
  )
}

function Bandeja({ db, orgId, uid, role, children, uploadVideo, importVideo, maxBytes }) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [page, setPage] = useState(1)
  const [assignmentId, setAssignmentId] = useState('')
  const [profileId, setProfileId] = useState('')
  const [filters, setFilters] = useState({ academy: '', minAge: '', maxAge: '', graduation: '', minUtr: '', video: '', reviewer: '' })
  const filterChange = event => { setFilters(current => ({ ...current, [event.target.name]: event.target.value })); setPage(1); setSelectedId('') }
  const playerService = useMemo(() => createFirestorePlayersService({ db, orgId, actorId: uid, role }), [db, orgId, uid, role])
  const roster = usePlayers(playerService)

  useEffect(() => {
    let active = true
    const unsubscribe = onSnapshot(
      query(collection(db, COLLECTIONS.applications), where('orgId', '==', orgId)),
      (snapshot) => {
        if (!active) return
        const rows = snapshot.docs
          .map((doc) => {
            const { orgId, fullName, city, graduationYear, status, createdAt, playerId,
              birthDate, academy, guardian, dominantHand, backhand, utr, nationalRanking,
              email, message, videoLinks, videoPaths, internalNotes, source, sourceSubmittedDate, importedAt, reviewerId, discardReason, updatedAt } = doc.data()
            const paths = Array.isArray(videoPaths) ? [...new Set(videoPaths.filter(path => typeof path === 'string'))] : []
            return { id: doc.id, orgId, fullName, city, graduationYear, status, createdAt, playerId,
              birthDate, academy, guardian, dominantHand, backhand, utr, nationalRanking,
              email, message, internalNotes, source, sourceSubmittedDate, importedAt, reviewerId, discardReason, updatedAt,
              videoLinks: recruitmentLinks(videoLinks),
              videoPaths: paths,
              videoCount: paths.length,
              hasVideo: paths.length + recruitmentLinks(videoLinks).length > 0 }
          })
          .filter((row) => row.orgId === orgId)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        setResult({ rows })
      },
      () => {
        if (active) setResult({ error: 'No se pudieron cargar las postulaciones de tu organización.' })
      },
    )
    return () => {
      active = false
      unsubscribe()
    }
  }, [db, orgId, attempt])

  const term = normalize(search.trim())
  const rows = result?.rows ?? []
  const profile = roster.rows.find(({ id }) => id === profileId)
  const filtered = rows.filter((row) =>
    (!status || row.status === status) && matchesRecruitmentFilters(row, filters) &&
    [row.fullName, row.city, applicationReference(row.id)].some((value) => normalize(value).includes(term)),
  )
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selected = pageRows.find(({ id }) => id === selectedId) ?? pageRows[0]
  const assignment = selected && selected.id === assignmentId ? selected : null
  const countByStatus = (state) => rows.filter((row) => row.status === state).length

  async function saveStatus(application, nextStatus, reason) {
    setNotice('')
    await updateApplicationStatus(db, { uid, orgId }, application, nextStatus, reason)
    setNotice(`Se guardó el estado de ${application.fullName}: ${nextStatus}.`)
  }

  function assigned({ alreadyLinked }) {
    setNotice(alreadyLinked ? 'Esta postulación ya tiene un jugador vinculado.' : 'Jugador vinculado a la postulación.')
    setAssignmentId('')
  }

  if (profile) return <PlayerProfile key={profile.id} player={profile} service={playerService} onBack={() => setProfileId('')} />


  const tabs = [{ value: '', label: 'Todas', count: rows.length }, ...states.map((state) => ({ value: state, label: statusLabel(state), count: countByStatus(state) }))]

  return (
    <>
      <div className="rec-barra-superior">
<details className="rec-integraciones"><summary><Icon name="inbox" size={18} />Formularios y sincronización</summary>{children}</details>
        {result?.rows && <Estadisticas rows={rows} />}
      </div>
      {rows.length > 0 && (
        <div className="rec-filtros">
          <div className="rec-tabs" role="group" aria-label="Filtrar por estado de postulación">
            {tabs.map((tab) => (
              <button key={tab.value || 'todas'} type="button" aria-pressed={status === tab.value} onClick={() => { setStatus(tab.value); setPage(1); setSelectedId('') }}>
                {tab.label} <span>{tab.count}</span>
              </button>
            ))}
          </div>
          <div className="players-field rec-buscar">
            <label className="sr-only" htmlFor="application-search">Buscar por nombre, ciudad o referencia</label>
            <input id="application-search" type="search" placeholder="Nombre, ciudad o referencia" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          </div>
        </div>
      )}
      {rows.length > 0 && <details className="rec-advanced"><summary><Icon name="percent" size={17} />Más filtros</summary><div className="rec-filter-grid">
        <label>Academia<input name="academy" value={filters.academy} onChange={filterChange} /></label>
        <label>Edad mínima<input type="number" min="0" max="120" name="minAge" value={filters.minAge} onChange={filterChange} /></label>
        <label>Edad máxima<input type="number" min="0" max="120" name="maxAge" value={filters.maxAge} onChange={filterChange} /></label>
        <label>Graduación<input type="number" min="1900" max="2100" name="graduation" value={filters.graduation} onChange={filterChange} /></label>
        <label>UTR mínimo<input type="number" min="0" max="20" step="0.1" name="minUtr" value={filters.minUtr} onChange={filterChange} /></label>
        <label>Video<select name="video" value={filters.video} onChange={filterChange}><option value="">Todos</option><option value="con">Con video o enlace</option><option value="sin">Sin video</option></select></label>
        <label>Responsable<select name="reviewer" value={filters.reviewer} onChange={filterChange}><option value="">Todos</option><option value="sin">Sin asignar</option><option value={uid}>Asignadas a mí</option></select></label>
        <button type="button" className="players-button-secondary" onClick={() => { setFilters({ academy: '', minAge: '', maxAge: '', graduation: '', minUtr: '', video: '', reviewer: '' }); setSearch(''); setStatus(''); setPage(1); setSelectedId('') }}>Limpiar filtros</button>
      </div></details>}
      <p className="players-notice" role="status">{notice}</p>
      {!result ? <EsqueletoBandeja /> : result.error ? (
        <ErrorState
          description={result.error}
          onRetry={() => {
            setResult(null)
            setAttempt((value) => value + 1)
          }}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={rows.length > 0 ? 'No hay coincidencias' : 'Aún no llegan postulaciones'}
          description={rows.length > 0 ? 'Prueba otro nombre, ciudad o estado.' : 'Aquí aparecerán las postulaciones de tu organización.'}
        />
      ) : (
        <div className="rec-layout">
          <div className="rec-columna">
            <ul className="rec-lista" aria-label="Postulaciones">
              {pageRows.map((row) => (
                <li key={row.id}>
                  <button type="button" className="rec-item" aria-pressed={row.id === selected.id} aria-label={`Postulación de ${row.fullName}`} onClick={() => setSelectedId(row.id)}>
                    <span className="rec-avatar" aria-hidden="true">{iniciales(row.fullName)}</span>
                    <span className="rec-item-texto">
                      <span className="rec-item-fila">
                        <strong>{row.fullName}</strong>
                        <time>{recruitmentDate(row)?.split('-').reverse().join('/') ?? 'Sin fecha'}</time>
                      </span>
                      <span className="rec-item-meta">{resumenLinea(row) || row.city}</span>
                      <span className="rec-item-pie">
                        <StatusBadge status={row.status} />
                        {row.hasVideo && <span className="rec-video">{row.videoCount ? 'Video adjunto' : 'Enlace de video'}</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {pageCount > 1 && (
              <nav className="rec-pager" aria-label="Páginas de postulaciones">
                <span role="status">{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} de {filtered.length}</span>
                <span>
                  <button type="button" className="players-button-secondary" aria-label="Anterior" disabled={currentPage === 1} onClick={() => { setPage(currentPage - 1); setSelectedId('') }}>‹</button>
                  <button type="button" className="players-button-secondary" aria-label="Siguiente" disabled={currentPage === pageCount} onClick={() => { setPage(currentPage + 1); setSelectedId('') }}>›</button>
                </span>
              </nav>
            )}
          </div>
          <DetallePostulacion
            key={selected.id}
            application={selected}
            enFicha={roster.rows.some(({ id }) => id === selected.playerId)}
            bloqueado={Boolean(assignment)}
            onSaveStatus={saveStatus}
            onAssign={() => setAssignmentId(selected.id)}
            db={db} session={{ uid, orgId, role }}
            renderVideos={onBack => <AnalisisPostulacion db={db} orgId={orgId} uid={uid} role={role} application={selected} canAnalyze={selected.status !== 'descartada' && roster.rows.some(({ id }) => id === selected.playerId)} onBack={onBack} uploadVideo={uploadVideo} importVideo={importVideo} maxBytes={maxBytes} />}
            onProfile={() => setProfileId(selected.playerId)}
          >
            {assignment && (assignment.playerId ? (
              <div className="players-form-panel">
                <p role="status">Esta postulación ya tiene un jugador vinculado.</p>
                <button type="button" className="players-button-secondary" onClick={() => setAssignmentId('')}>Volver a la bandeja</button>
              </div>
            ) : (
              <AsignarJugador key={assignment.id} application={assignment} roster={roster} service={playerService}
                onAssigned={assigned} onCancel={() => setAssignmentId('')} />
            ))}
          </DetallePostulacion>
        </div>
      )}
    </>
  )
}

export default function Reclutamiento({ db, session, uploadVideo, importVideo, maxBytes }) {
  const { plan } = usePlanVista()
  const { uid, orgId, role } = session ?? {}
  const allowed = incluyeSeccion(plan, 'reclutamiento')
  return (
    <section className="players-page" aria-labelledby="recruitment-title">
      <header className="players-page-heading">
        <div>
          <p className="players-eyebrow">Postulaciones de tu organización</p>
          <h1 id="recruitment-title">Reclutamiento<PelotaTitulo /></h1>
          <p>Consulta las postulaciones y su estado.</p>
        </div>
      </header>
      {plan == null ? (
        <p role="status">La bandeja estará disponible cuando se confirme el plan de tu organización.</p>
      ) : !allowed ? (
        <aside className="players-demo-notice">
          <strong>Reclutamiento está disponible desde el plan Pro.</strong>
          <Link to="/configuracion?seccion=plan">Ver mi plan</Link>
        </aside>
      ) : db && uid && orgId && ['coach', 'admin'].includes(role) ? (
        <div className="space-y-4" key={JSON.stringify([db.app?.options?.projectId, uid, orgId, role])}>
          <Bandeja db={db} orgId={orgId} uid={uid} role={role} uploadVideo={uploadVideo} importVideo={importVideo} maxBytes={maxBytes}>
            <EnlacesPostulacion db={db} orgId={orgId} uid={uid} role={role} />
          </Bandeja>
        </div>
      ) : (
        <p role="status">La bandeja se habilitará cuando tu sesión de equipo esté disponible.</p>
      )}
    </section>
  )
}
