import { addDoc, collection, doc, getDocsFromServer, limit, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore'

export async function loadPrivacy(db) {
  const [acceptances, requests] = await Promise.all([
    getDocsFromServer(query(collection(db, 'legalAcceptances'), orderBy('acceptedAt', 'desc'), limit(100))),
    getDocsFromServer(query(collection(db, 'privacyRequests'), orderBy('createdAt', 'desc'), limit(100))),
  ])
  return { acceptances: acceptances.docs.map(row => ({ ...row.data(), id: row.id })), requests: requests.docs.map(row => ({ ...row.data(), id: row.id })) }
}

export async function createPrivacyRequest(db, uid, { subjectId, type, note }) {
  if (!subjectId?.trim() || subjectId.includes('/') || !['acceso', 'rectificación', 'eliminación', 'oposición'].includes(type) || !note?.trim() || note.length > 1000) throw new Error('Completa el usuario, el tipo y una descripción de hasta 1000 caracteres.')
  return addDoc(collection(db, 'privacyRequests'), { subjectId: subjectId.trim(), type, note: note.trim(), status: 'pendiente', createdBy: uid, createdAt: serverTimestamp() })
}

export async function advancePrivacyRequest(db, uid, id, status) {
  const reference = doc(db, 'privacyRequests', id)
  await runTransaction(db, async transaction => {
    const current = (await transaction.get(reference)).data()
    const expected = current?.status === 'pendiente' ? 'en atención' : current?.status === 'en atención' ? 'resuelta' : null
    if (status !== expected) throw new Error('La solicitud cambió. Actualiza la pantalla.')
    transaction.update(reference, { status, updatedBy: uid, updatedAt: serverTimestamp() })
  })
}
