import { addDoc, collection, getDocsFromServer, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore'

export async function loadApplicationActivity(db, orgId, applicationId) {
  const [history, comments, members] = await Promise.all([
    getDocsFromServer(query(collection(db, 'applications', applicationId, 'history'), orderBy('createdAt', 'desc'), limit(50))),
    getDocsFromServer(query(collection(db, 'applications', applicationId, 'comments'), orderBy('createdAt', 'desc'), limit(50))),
    getDocsFromServer(query(collection(db, 'users'), where('orgId', '==', orgId))),
  ])
  const names = Object.fromEntries(members.docs.map(row => [row.id, row.data().displayName || row.data().email || row.id]))
  return { history: history.docs.map(row => ({ ...row.data(), id: row.id })), comments: comments.docs.map(row => ({ ...row.data(), id: row.id })), names }
}

export function addApplicationComment(db, uid, applicationId, text) {
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 2000) throw new Error('Escribe un comentario de hasta 2000 caracteres.')
  return addDoc(collection(db, 'applications', applicationId, 'comments'), { text: text.trim(), authorId: uid, createdAt: serverTimestamp() })
}
