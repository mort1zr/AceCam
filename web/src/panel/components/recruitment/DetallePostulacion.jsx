import { useState } from 'react'
import Icon from '../../../landing/components/Icon.jsx'
import SeguimientoPostulacion from './SeguimientoPostulacion.jsx'
import { StatusBadge } from '../ui'
import { nextApplicationStates } from '../../lib/applicationStatus.js'
import { playerAge } from '../../lib/players.js'
import { applicationReference } from '../../lib/publicApplications.js'
import { APPLICATION_STATUS } from '../../lib/schema.js'
import './bandeja.css'

const estados = Object.values(APPLICATION_STATUS)
const etiquetaEstado = (estado) => estado[0].toUpperCase() + estado.slice(1)
const corta = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' })

export function fechaCorta(createdAt) {
  const ms = createdAt?.toMillis?.()
  return Number.isFinite(ms) ? corta.format(new Date(ms)).replace('.', '') : null
}

export const iniciales = (nombre) =>
  String(nombre ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((palabra) => palabra[0]).join('').toUpperCase() || '?'

function ocultarTelefono(telefono) {
  const texto = String(telefono ?? '').trim()
  if (!texto) return null
  const total = (texto.match(/\d/g) ?? []).length
  let visto = 0
  return texto.replace(/\d/g, (digito) => {
    visto += 1
    return visto <= 3 || visto > total - 3 ? digito : '•'
  })
}

function enlaceSeguro(valor) {
  try {
    const url = new URL(valor)
    return url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function CambiarEstado({ application, onSave }) {
  const [pendiente, setPendiente] = useState('')
  const [reason, setReason] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const siguientes = nextApplicationStates(application.status)
  const elegido = siguientes.includes(pendiente) ? pendiente : ''

  async function guardar() {
    if (!elegido || guardando) return
    setGuardando(true)
    setError('')
    try {
      await onSave(application, elegido, reason)
      setPendiente('')
    } catch (fallo) {
      setError(fallo.message === 'application/status-conflict'
        ? 'La postulación cambió en otra sesión. Revisa el estado actual.'
        : 'No se pudo guardar el estado. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="rec-bloque">
      <h3 className="rec-etiqueta">Cambiar estado</h3>
      <div className="rec-estados" role="group" aria-label={`Estado de ${application.fullName}`}>
        {estados.map((estado) => {
          const actual = estado === application.status
          const permitido = siguientes.includes(estado)
          return (
            <button
              key={estado}
              type="button"
              aria-pressed={actual || estado === elegido}
              aria-current={actual ? 'true' : undefined}
              data-pendiente={estado === elegido || undefined}
              disabled={!permitido || guardando}
              title={actual ? 'Estado actual' : permitido ? undefined : 'Transición no disponible'}
              onClick={() => setPendiente(estado === elegido ? '' : estado)}
            >
              {etiquetaEstado(estado)}
            </button>
          )
        })}
      </div>
      <p className="rec-nota rec-ayuda">El estado refleja tu evaluación. Cambiarlo no inicia análisis de video.</p>
      {elegido && (
        <div className="rec-guardar">
          <p>{application.status === 'descartada' ? 'Reabrir y pasar a' : 'Pasar a'} <strong>{elegido}</strong>.</p>
          {(elegido === 'descartada' || application.status === 'descartada') && <label className="grid gap-1">{elegido === 'descartada' ? 'Motivo del descarte' : 'Motivo de reapertura'}<textarea required minLength={5} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>}
          <button type="button" className="players-button-primary" disabled={guardando || ((elegido === 'descartada' || application.status === 'descartada') && reason.trim().length < 5)} aria-label={`Guardar estado de ${application.fullName}`} onClick={guardar}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" className="players-button-secondary" disabled={guardando} onClick={() => setPendiente('')}>Cancelar</button>
        </div>
      )}
      {error && <p className="players-field-error" role="alert">{error}</p>}
    </div>
  )
}

function Dato({ etiqueta, valor }) {
  return (
    <div>
      <dt>{etiqueta}</dt>
      <dd>{valor ?? 'Sin datos'}</dd>
    </div>
  )
}

export default function DetallePostulacion({ application, enFicha, bloqueado, onSaveStatus, onAssign, onProfile, renderVideos, db, session, children, activityService }) {
  const [section, setSection] = useState('perfil')
  const edad = playerAge(application.birthDate)
  const enlaces = (application.videoLinks ?? []).map((valor) => ({ valor, url: enlaceSeguro(valor) })).filter((enlace) => enlace.url)
  const archivos = application.videoCount ?? 0
  const guardian = application.guardian
  const correo = String(application.email ?? '').trim()
  const telefono = ocultarTelefono(guardian?.phone)
  const postulo = application.source === 'google-forms' ? application.sourceSubmittedDate?.split('-').reverse().join('/') : fechaCorta(application.createdAt)
  const ranking = application.nationalRanking == null ? null : `#${application.nationalRanking} nacional`
  const manos = [application.dominantHand, application.backhand].filter(Boolean).join(' · ')

  return (
    <article className="rec-detalle" aria-label={`Postulación de ${application.fullName}`}>
      <header className="rec-cabeza">
        <span className="rec-avatar" aria-hidden="true">{iniciales(application.fullName)}</span>
        <div>
          <h2>{application.fullName}</h2>
          <p>{[postulo && `Postuló el ${postulo}`, application.city, application.source === 'google-forms' ? 'Google Forms' : 'AceCam', `Ref. ${applicationReference(application.id)}`].filter(Boolean).join(' · ')}</p>
        </div>
        <StatusBadge status={application.status} />
      </header>

      {application.source === 'google-forms' && <p className="rec-nota">{!postulo && 'Fecha original no disponible. '}Importada el {(application.importedAt ?? application.createdAt)?.toDate?.().toLocaleString('es-PE') ?? 'Sin fecha disponible'}</p>}
      <div className="rec-acciones">
        {application.playerId ? (
          enFicha && (
            <button type="button" className="players-button-primary" aria-label={`Ver ficha de ${application.fullName}`} onClick={onProfile}>Ver ficha</button>
          )
        ) : (
          <button type="button" className="players-button-primary" aria-label={`Crear o vincular jugador para ${application.fullName}`} disabled={bloqueado} onClick={onAssign}>Crear jugador</button>
        )}
        {application.playerId && !enFicha && <span className="rec-vinculado">Jugador vinculado</span>}
        {enlaces.length + archivos > 0 && renderVideos && (
          <button type="button" className="players-button-secondary" aria-label={`Ver videos de ${application.fullName}`} onClick={() => setSection('videos')}>
            Ver videos ({enlaces.length + archivos})
          </button>
        )}
      </div>

      {children}

      <div className="rec-detail-tabs" role="group" aria-label="Secciones de la postulación">{[['perfil', 'Perfil', 'users'], ['videos', 'Videos', 'play'], ['seguimiento', 'Seguimiento', 'history']].map(([id, label, icon]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}><Icon name={icon} size={17} />{label}{id === 'videos' && <span>{enlaces.length + archivos}</span>}</button>)}</div>
      {section === 'seguimiento' && <><CambiarEstado key={application.id + application.status} application={application} onSave={onSaveStatus} />{application.discardReason && <p className="rec-nota">Motivo del descarte: {application.discardReason}</p>}<SeguimientoPostulacion activityService={activityService} db={db} session={session} application={application} /></>}
      {section === 'videos' && (renderVideos ? renderVideos(() => setSection('perfil')) : <p className="rec-nota">No hay videos disponibles.</p>)}
      {section === 'perfil' && <>
      <div className="rec-columnas">
        <div className="rec-bloque">
          <h3 className="rec-etiqueta">Datos deportivos</h3>
          <dl>
            <Dato etiqueta="Edad" valor={edad == null ? null : `${edad} años`} />
            <Dato etiqueta="Academia" valor={application.academy || null} />
            <Dato etiqueta="UTR" valor={application.utr} />
            <Dato etiqueta="Ranking nacional" valor={ranking} />
            <Dato etiqueta="Mano / revés" valor={manos || null} />
            <Dato etiqueta="Graduación" valor={application.graduationYear} />
          </dl>
        </div>
        <div className="rec-bloque">
          <h3 className="rec-etiqueta">Contacto</h3>
          <dl>
            <Dato etiqueta="Correo del jugador" valor={correo ? <a className="underline break-all" href={`mailto:${encodeURIComponent(correo)}`}>{correo}</a> : null} />
            {guardian && <Dato etiqueta="Apoderado" valor={guardian.name || null} />}
            {guardian && <Dato etiqueta="Teléfono" valor={telefono} />}
          </dl>
          <p className="rec-nota">{guardian?.phone ? 'El teléfono del apoderado se muestra parcialmente.' : 'Usa el correo para contactar al postulante.'}</p>
        </div>
      </div>

      {application.message && (
        <div className="rec-bloque rec-separado">
          <h3 className="rec-etiqueta">Mensaje del jugador</h3>
          <blockquote>“{application.message}”</blockquote>
        </div>
      )}

      <div className="rec-bloque rec-separado"><h3 className="rec-etiqueta">Videos</h3><p className="rec-nota">{enlaces.length + archivos ? (enlaces.length + archivos) + ' videos disponibles. Revísalos en la sección Videos.' : 'No adjuntó videos.'}</p></div>
      </>}
    </article>
  )
}
