import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { changePlatformMemberSuspension } from '../../src/panel/lib/services/platformMembers.js'
import { createPrivacyRequest, advancePrivacyRequest } from '../../src/panel/lib/services/platformPrivacy.js'
let env
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-acecam', firestore: {
    host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').at(-1) || 8080),
    rules: readFileSync(new URL('../../../firebase/firestore.rules', import.meta.url), 'utf8'),
  } })
})
afterAll(() => env?.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore()
    await Promise.all([
      setDoc(doc(db, 'platformAdmins', 'operator'), {}),
      setDoc(doc(db, 'orgs', 'club'), { ownerId: 'owner', name: 'Club', plan: 'pro' }),
      setDoc(doc(db, 'users', 'coach'), { orgId: 'club', role: 'coach' }),
      setDoc(doc(db, 'users', 'owner'), { orgId: 'club', role: 'coach' }),
      setDoc(doc(db, 'users', 'operator'), { orgId: 'club', role: 'coach' }),
      setDoc(doc(db, 'matches', 'match'), { orgId: 'club', createdBy: 'coach', status: 'error', createdAt: new Date() }),
    ])
  })
})
const dbFor = uid => env.authenticatedContext(uid).firestore()
it('permite supervisar análisis al operador sin dar acceso global a entrenadores', async () => {
  await assertSucceeds(getDocs(collection(dbFor('operator'), 'matches')))
  await assertFails(getDocs(collection(dbFor('coach'), 'matches')))
  await assertFails(updateDoc(doc(dbFor('operator'), 'matches', 'match'), { status: 'listo' }))
})
it('guarda el motivo y la auditoría atómicamente, sin suspender propietarios ni operadores', async () => {
  const db = dbFor('operator')
  await assertSucceeds(changePlatformMemberSuspension(db, 'operator', { id: 'coach', expectedSuspended: false, suspended: true, reason: 'Uso indebido confirmado' }))
  const member = (await getDoc(doc(db, 'users', 'coach'))).data()
  expect(member.suspensionReason).toBe('Uso indebido confirmado')
  const audit = (await getDoc(doc(db, 'platformAudit', member.platformAuditId))).data()
  expect(audit.after.suspensionReason).toBe(member.suspensionReason)
  await assertFails(changePlatformMemberSuspension(db, 'operator', { id: 'owner', expectedSuspended: false, suspended: true, reason: 'No se permite esta acción' }))
  await assertFails(changePlatformMemberSuspension(db, 'operator', { id: 'operator', expectedSuspended: false, suspended: true, reason: 'No se permite esta acción' }))
  await assertFails(updateDoc(doc(db, 'users', 'coach'), { suspensionReason: 'Cambio sin auditoría' }))
})
it('aceptación propia e inmutable; no permite falsificar constancias ajenas o fechas', async () => {
  const db = dbFor('coach')
  const acceptance = { termsVersion: 'terms-2026-11-05', privacyVersion: 'privacy-2026-11-24', acceptedAt: serverTimestamp() }
  await assertFails(setDoc(doc(db, 'legalAcceptances', 'owner'), acceptance))
  await assertFails(setDoc(doc(db, 'legalAcceptances', 'coach'), { ...acceptance, acceptedAt: new Date('2020-01-01') }))
  await assertSucceeds(setDoc(doc(db, 'legalAcceptances', 'coach'), acceptance))
  await assertFails(updateDoc(doc(db, 'legalAcceptances', 'coach'), { privacyVersion: 'otra' }))
  await assertSucceeds(getDocs(collection(dbFor('operator'), 'legalAcceptances')))
  await assertFails(getDocs(collection(db, 'legalAcceptances')))
})
it('solo operadores gestionan solicitudes y no pueden saltarse estados ni alterar su contenido', async () => {
  const input = { subjectId: 'coach', type: 'eliminación', note: 'Solicitud recibida y verificada' }
  await assertFails(createPrivacyRequest(dbFor('coach'), 'coach', input))
  const db = dbFor('operator')
  const ref = await assertSucceeds(createPrivacyRequest(db, 'operator', input))
  await assertFails(updateDoc(ref, { status: 'resuelta', updatedBy: 'operator', updatedAt: serverTimestamp() }))
  await assertSucceeds(advancePrivacyRequest(db, 'operator', ref.id, 'en atención'))
  await assertFails(updateDoc(ref, { note: 'Descripción alterada' }))
  await assertSucceeds(advancePrivacyRequest(db, 'operator', ref.id, 'resuelta'))
  await assertFails(getDoc(doc(dbFor('coach'), 'privacyRequests', ref.id)))
})
