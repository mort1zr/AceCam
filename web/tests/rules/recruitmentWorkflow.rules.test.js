import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { updateApplicationStatus, assignApplicationReviewer } from '../../src/panel/lib/applicationStatus.js'
import { addApplicationComment } from '../../src/panel/lib/services/applicationActivity.js'
import { createApplicationAnalysisService } from '../../src/panel/lib/services/applicationAnalysis.js'
import { importGoogleFormApplications } from '../../src/panel/lib/services/googleFormsRecruitment.js'
import { recordGoogleFormsSync } from '../../src/panel/lib/services/googleFormsSource.js'
import { usagePeriod } from '../../src/panel/lib/usage.js'
let env
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-acecam-recruitment', firestore: { host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').at(-1) || 8080), rules: readFileSync(new URL('../../../firebase/firestore.rules', import.meta.url), 'utf8') } })
})
afterAll(() => env?.cleanup())
const link = 'https://youtu.be/l7ShweLhjEs'
const session = uid => ({ uid, orgId: uid === 'other' ? 'org-b' : 'org-a' })
const dbFor = uid => env.authenticatedContext(uid).firestore()
const application = async (db, id = 'app') => ({ ...(await getDoc(doc(db, 'applications', id))).data(), id })
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    await Promise.all([
      setDoc(doc(db, 'orgs/org-a'), { ownerId: 'coach', name: 'Club', plan: 'pro' }),
      setDoc(doc(db, 'orgs/org-b'), { ownerId: 'other', name: 'Otro', plan: 'pro' }),
      ...[['coach', 'coach', 'org-a'], ['member', 'coach', 'org-a'], ['admin', 'admin', 'org-a'], ['other', 'coach', 'org-b']].map(([id, role, orgId]) => setDoc(doc(db, 'users', id), { role, orgId })),
      setDoc(doc(db, 'players/player'), { orgId: 'org-a', createdBy: 'coach' }),
      setDoc(doc(db, 'applications/app'), { orgId: 'org-a', fullName: 'Persona Demo', status: 'nueva', playerId: 'player', videoLinks: [link], createdAt: new Date() }),
      setDoc(doc(db, 'orgs/org-a/recruitmentIntegrations/googleForms'), { formUrl: 'https://forms.gle/demo', spreadsheetId: 'sheet', sheetId: 1 }),
    ])
  })
})

it('descarta y reabre con motivo e historial, rechazando cambios directos y de otro equipo', async () => {
  const db = dbFor('coach')
  await assertFails(updateDoc(doc(db, 'applications/app'), { status: 'descartada', updatedAt: serverTimestamp() }))
  expect(() => updateApplicationStatus(db, session('coach'), { id: 'app', status: 'nueva' }, 'descartada')).toThrow(/motivo/)
  await assertSucceeds(updateApplicationStatus(db, session('coach'), await application(db), 'descartada', 'No cumple los requisitos'))
  let current = await application(db)
  expect(current.discardReason).toBe('No cumple los requisitos')
  const event = (await getDoc(doc(db, 'applications/app/history', current.lastEventId))).data()
  expect(event).toMatchObject({ actorId: 'coach', before: { status: 'nueva' }, after: { status: 'descartada' } })
  await assertFails(updateDoc(doc(db, 'applications/app/history', current.lastEventId), { reason: 'Alterar historial' }))
  await assertSucceeds(updateApplicationStatus(db, session('coach'), current, 'en revisión', 'Reconsiderar la candidatura'))
  current = await application(db)
  expect(current.discardReason).toBe(null)
  await assertFails(updateApplicationStatus(dbFor('other'), session('other'), current, 'analizada'))
})

it('protege la revisión asignada y detecta cambios de otra sesión', async () => {
  const db = dbFor('coach')
  const initial = await application(db)
  await assertSucceeds(assignApplicationReviewer(db, session('coach'), initial))
  await expect(updateApplicationStatus(db, session('coach'), initial, 'en revisión')).rejects.toThrow(/conflict/)
  await assertFails(assignApplicationReviewer(dbFor('member'), session('member'), await application(dbFor('member'))))
  const adminDb = dbFor('admin')
  await assertSucceeds(assignApplicationReviewer(adminDb, session('admin'), await application(adminDb)))
  expect((await application(db)).reviewerId).toBe('admin')
})

it('conserva comentarios concurrentes y no permite suplantar al autor ni editarlos', async () => {
  const a = await addApplicationComment(dbFor('coach'), 'coach', 'app', 'Buena movilidad')
  await addApplicationComment(dbFor('member'), 'member', 'app', 'Revisar técnica')
  expect((await getDocs(collection(dbFor('coach'), 'applications/app/comments'))).size).toBe(2)
  await assertFails(updateDoc(a, { text: 'Sobrescribir' }))
  await assertFails(addApplicationComment(dbFor('member'), 'coach', 'app', 'Autor falso'))
  await assertFails(getDocs(collection(dbFor('other'), 'applications/app/comments')))
})

it('importa YouTube solo al confirmarlo y conserva postulación, cuota e idempotencia', async () => {
  const db = dbFor('coach')
  const importer = vi.fn(async ({ matchId }) => `orgs/org-a/matches/${matchId}/video.mp4`)
  importer.supportsYouTube = true
  const service = createApplicationAnalysisService({ db, ...session('coach'), role: 'coach', applicationId: 'app', uploadVideo: vi.fn(), importVideo: importer, maxBytes: 100 })
  expect(importer).not.toHaveBeenCalled()
  const match = await service.enqueueLink(link, 'abajo', '2026-11-01')
  expect(match).toMatchObject({ applicationId: 'app', sourceUrl: link, status: 'en cola', playerId: 'player' })
  await service.enqueueLink(link, 'abajo', '2026-11-01')
  expect(importer).toHaveBeenCalledOnce()
  const usage = (await getDoc(doc(db, 'orgs/org-a/usage', usagePeriod()))).data()
  expect(usage.analyses).toBe(1)
  expect((await application(db)).status).toBe('nueva')
  await expect(service.enqueueLink('https://youtu.be/abcdefghijk', 'abajo', '2026-11-01')).rejects.toMatchObject({ code: 'analysis/application' })
})

it('las reglas rechazan asociar un enlace ajeno aunque la escritura incluya una cuota válida', async () => {
  const db = dbFor('coach'), batch = writeBatch(db)
  batch.set(doc(db, 'matches/forged'), { orgId: 'org-a', playerId: 'player', playerPosition: 'abajo', opponent: 'Prueba', matchDate: '2026-11-01', videoPath: 'orgs/org-a/matches/forged/video.mp4', applicationId: 'app', sourceUrl: 'https://youtu.be/abcdefghijk', status: 'en cola', createdBy: 'coach', createdAt: serverTimestamp() })
  batch.set(doc(db, 'orgs/org-a/usage', usagePeriod()), { analyses: 1, lastMatchId: 'forged', updatedAt: serverTimestamp() })
  await assertFails(batch.commit())
})

it('distingue enlaces completados de existentes y conserva la fecha original', async () => {
  const db = dbFor('coach')
  const row = { number: 2, submittedAt: '46336.5', sourceSubmittedDate: '2026-11-10', contact: { fullName: 'Persona Google', birthDate: '2000-01-01', city: 'Lima', email: 'demo@example.test', graduationYear: 2027, guardian: null } }
  const input = { ...session('coach'), source: { spreadsheetId: 'sheet', sheetId: 1 }, rows: [row] }
  expect(await importGoogleFormApplications(db, input)).toMatchObject({ imported: 1, completedLinks: 0 })
  expect(await importGoogleFormApplications(db, { ...input, rows: [{ ...row, contact: { ...row.contact, videoLinks: [link] } }] })).toMatchObject({ imported: 0, existing: 0, completedLinks: 1 })
  expect(await importGoogleFormApplications(db, input)).toMatchObject({ imported: 0, existing: 1, completedLinks: 0 })
  const report = { imported: 1, existing: 0, completedLinks: 1, invalidRows: [], failed: [] }
  await assertSucceeds(recordGoogleFormsSync(db, 'org-a', 'coach', report))
  await assertFails(recordGoogleFormsSync(dbFor('member'), 'org-a', 'member', report))
})
