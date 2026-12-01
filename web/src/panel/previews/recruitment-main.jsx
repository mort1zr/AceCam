import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import DetallePostulacion from '../components/recruitment/DetallePostulacion.jsx'
import AnalisisPostulacion from '../components/recruitment/AnalisisPostulacion.jsx'
import '../../index.css'
import '../pages/jugadores.css'
const timestamp = () => ({ toDate: () => new Date(), toMillis: () => Date.now() })
const activity = { names: { demo: 'Entrenador de demostración' }, comments: [], history: [] }
const listeners = new Set(); let matches = []
const service = { supportsLinks: true, subscribe: fn => { listeners.add(fn); fn(matches); return () => listeners.delete(fn) }, enqueueLink: async (url) => { matches = [{ id: 'demo-match', sourceUrl: url, status: 'en cola' }]; listeners.forEach(fn => fn(matches)) } }
export default function Preview() {
  const [application, setApplication] = useState({ id: 'demo-application', fullName: 'Valentina de demostración', playerId: 'demo-player', source: 'google-forms', sourceSubmittedDate: '2026-11-30', importedAt: timestamp(), createdAt: timestamp(), birthDate: '2004-02-15', city: 'Lima', academy: 'Academia de demostración', email: 'demo@example.test', graduationYear: 2027, utr: 7.5, status: 'nueva', message: 'Postulación ficticia para revisar la interfaz. No corresponde a una persona real.', videoPaths: [], videoCount: 0, videoLinks: ['https://youtu.be/l7ShweLhjEs'] })
  const activityService = { load: async () => ({ ...activity }), add: async (_db, uid, _id, text) => { activity.comments.unshift({ id: String(Date.now()), authorId: uid, text, createdAt: timestamp() }) }, assign: async (_db, _session, app, release) => { setApplication({ ...app, reviewerId: release ? null : 'demo' }) } }
  return <main className="players-page min-h-dvh bg-bg text-text mx-auto max-w-6xl p-5"><header className="players-page-heading"><div><p className="players-eyebrow">AceCam · Vista previa</p><h1>Reclutamiento</h1><p>Datos ficticios. Las acciones solo modifican esta demostración; no descargan ni analizan videos.</p></div></header><DetallePostulacion application={application} enFicha session={{ uid: 'demo', orgId: 'demo-org', role: 'admin' }} activityService={activityService} onProfile={() => {}} onSaveStatus={async (app, status, reason) => { activity.history.unshift({ id: String(Date.now()), kind: 'estado', actorId: 'demo', createdAt: timestamp(), before: { status: app.status }, after: { status }, reason }); setApplication({ ...app, status, discardReason: status === 'descartada' ? reason : null }) }} renderVideos={onBack => <AnalisisPostulacion application={application} serviceOverride={service} canAnalyze={application.status !== 'descartada'} onBack={onBack} />} /></main>
}
createRoot(document.getElementById('root')).render(<Preview />)
