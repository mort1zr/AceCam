import { collection, getDocsFromServer, limit, orderBy, query, startAfter, where } from 'firebase/firestore'

export async function loadPlatformAnalyses(db, cursor) {
  const snapshot = await getDocsFromServer(query(collection(db, 'matches'), orderBy('createdAt', 'desc'),
    ...(cursor ? [startAfter(cursor)] : []), limit(50)))
  const observedAt = Date.now()
  // El panel operativo no necesita enlaces de reproducción ni estadísticas personales.
  return { rows: snapshot.docs.map(record => {
    const { orgId, playerId, status, createdAt, startedAt, finishedAt, errorMessage } = record.data()
    return { id: record.id, orgId, playerId, status, createdAt, startedAt, finishedAt, errorMessage, observedAt }
  }), cursor: snapshot.docs.at(-1), more: snapshot.size === 50 }
}

export async function loadPendingInvites(db) {
  const snapshot = await getDocsFromServer(query(collection(db, 'invites'), where('status', '==', 'pendiente'), limit(100)))
  return snapshot.docs.map(record => ({ ...record.data(), id: record.id }))
}
