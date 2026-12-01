import { collection, doc, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore'
import { APPLICATION_STATUS as STATUS, COLLECTIONS } from './schema.js'

const transitions = new Map([
  [STATUS.new, [STATUS.inReview, STATUS.discarded]],
  [STATUS.inReview, [STATUS.analyzed, STATUS.contacted, STATUS.discarded]],
  [STATUS.analyzed, [STATUS.contacted, STATUS.discarded]],
  [STATUS.contacted, [STATUS.discarded]],
  [STATUS.discarded, [STATUS.inReview]],
])

export function nextApplicationStates(status) {
  return transitions.get(status) ?? []
}

const reviewState = data => ({ status: data.status, reviewerId: data.reviewerId ?? null, discardReason: data.discardReason ?? null })

async function changeReview(db, { uid, orgId }, application, changes, kind, reason = '') {
  const reference = doc(db, COLLECTIONS.applications, application.id)
  const eventRef = doc(collection(db, COLLECTIONS.applications, application.id, 'history'))
  return runTransaction(db, async transaction => {
    const current = (await transaction.get(reference)).data()
    if (current?.orgId !== orgId || current.status !== application.status || (current.reviewerId ?? null) !== (application.reviewerId ?? null)) throw new Error('application/status-conflict')
    if (kind === 'estado' && !nextApplicationStates(current.status).includes(changes.status)) throw new Error('application/status-transition')
    const before = reviewState(current)
    const after = { ...before, ...changes }
    transaction.set(eventRef, { kind, actorId: uid, createdAt: serverTimestamp(), before, after, reason: reason.trim() })
    transaction.update(reference, { ...changes, reviewedBy: uid, updatedAt: serverTimestamp(), lastEventId: eventRef.id })
  })
}

export function updateApplicationStatus(db, session, application, nextStatus, reason = '') {
  if ((nextStatus === STATUS.discarded || application.status === STATUS.discarded) && reason.trim().length < 5) throw new Error('Escribe un motivo de al menos 5 caracteres.')
  if (reason.length > 500) throw new Error('Usa hasta 500 caracteres para el motivo.')
  return changeReview(db, session, application, { status: nextStatus, discardReason: nextStatus === STATUS.discarded ? reason.trim() : null }, 'estado', reason)
}

export function assignApplicationReviewer(db, session, application, release = false) {
  return changeReview(db, session, application, { reviewerId: release ? null : session.uid }, 'responsable')
}

export function updateApplicationNotes(db, { id }, internalNotes) {
  return updateDoc(doc(db, COLLECTIONS.applications, id), {
    internalNotes: String(internalNotes ?? '').slice(0, 2000),
    updatedAt: serverTimestamp(),
  })
}
