// API de videos en Azure (PCIT-224, historia PCIT-222). Corre en Azure Container Apps.
// Variables de entorno:
//   AZURE_STORAGE_ACCOUNT     cuenta de almacenamiento (acecamvideosfba600)
//   AZURE_STORAGE_CONTAINER   contenedor de videos (por defecto, videos)
//   AZURE_CLIENT_ID           identidad administrada de la app (firma los enlaces, sin claves)
//   FIREBASE_PROJECT_ID       proyecto de Firebase (acecam-e93a2)
//   FIREBASE_SERVICE_ACCOUNT  JSON de la cuenta de servicio de solo lectura de Firestore (secreto)
//   ALLOWED_ORIGIN            origen exacto de la web (https://acecam-e93a2.web.app)
//   GITHUB_WORKER_TOKEN       token de GitHub que solo lanza workflows de Actions (secreto). Sin él, no hay
//                             POST /api/videos/wake-worker (ver wakeWorker.js)
//   GITHUB_WORKER_REPO        repositorio del workflow del worker (mort1zr/AceCam)
//   PORT                      por defecto, 8080

import { createServer } from 'node:http'
import { DefaultAzureCredential } from '@azure/identity'
import { BlobServiceClient } from '@azure/storage-blob'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { sendResponse, toRequest } from './bridge.js'
import { createAzureVideoHandler } from './http.js'
import { createAzureVideoImportStore } from './importStore.js'
import { createSasSigner } from './sas.js'
import { createAzureYouTubeImportHandler, YOUTUBE_IMPORT_PATH } from './youtubeImport.js'
import { createGitHubWorkflowDispatcher, createWakeWorkerHandler, WAKE_WORKER_PATH } from './wakeWorker.js'

function required(name) {
  const value = process.env[name]
  if (!value) throw new Error(`Falta la variable de entorno ${name}.`)
  return value
}

const account = required('AZURE_STORAGE_ACCOUNT')
if (!/^[a-z0-9]{3,24}$/.test(account)) throw new Error('AZURE_STORAGE_ACCOUNT no es un nombre de cuenta válido.')
const projectId = required('FIREBASE_PROJECT_ID')
const origin = required('ALLOWED_ORIGIN')
const firebase = initializeApp({
  credential: cert(JSON.parse(required('FIREBASE_SERVICE_ACCOUNT'))),
  projectId,
})
const serviceClient = new BlobServiceClient(
  `https://${account}.blob.core.windows.net`,
  new DefaultAzureCredential({ managedIdentityClientId: process.env.AZURE_CLIENT_ID }),
)
const container = process.env.AZURE_STORAGE_CONTAINER || 'videos'
const verifyIdToken = token => getAuth(firebase).verifyIdToken(token)
const handler = createAzureVideoHandler({
  verifyIdToken,
  db: getFirestore(firebase),
  signer: createSasSigner({ serviceClient, container }),
  origin,
})

let handleYouTube
if (process.env.ACECAM_YOUTUBE_IMPORT_ENABLED === 'true') {
  const importApp = initializeApp({
    credential: cert(JSON.parse(required('FIREBASE_SERVICE_ACCOUNT_YOUTUBE_IMPORT'))),
    projectId,
  }, 'youtube-import')
  const db = getFirestore(importApp)
  handleYouTube = createAzureYouTubeImportHandler({
    origin,
    requestOrigin: 'http://localhost',
    verifyIdToken,
    db,
    store: createAzureVideoImportStore({ db, container: serviceClient.getContainerClient(container) }),
    ytDlp: required('ACECAM_YT_DLP'),
    ffprobe: required('ACECAM_FFPROBE'),
  })
}

// Despertar al worker del modelo (wakeWorker.js). Sin GITHUB_WORKER_TOKEN, la ruta no existe.
let handleWake
if (process.env.GITHUB_WORKER_TOKEN) {
  handleWake = createWakeWorkerHandler({
    origin,
    verifyIdToken,
    db: getFirestore(firebase),
    dispatch: createGitHubWorkflowDispatcher({
      token: process.env.GITHUB_WORKER_TOKEN,
      repository: required('GITHUB_WORKER_REPO'),
    }),
  })
}

createServer(async (incoming, outgoing) => {
  const started = Date.now()
  let status = 500
  try {
    if (incoming.url === '/healthz') {
      status = 200
      outgoing.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok')
      return
    }
    const isYouTube = incoming.url?.split('?')[0] === YOUTUBE_IMPORT_PATH
    const isWake = incoming.url?.split('?')[0] === WAKE_WORKER_PATH
    if ((isYouTube && !handleYouTube) || (isWake && !handleWake)) {
      status = 404
      outgoing.writeHead(status).end()
      return
    }
    const controller = new AbortController()
    outgoing.once('close', () => { if (!outgoing.writableEnded) controller.abort() })
    const request = await toRequest(incoming, { maxBytes: isYouTube ? 8192 : undefined, signal: controller.signal })
    if (!request) {
      status = 413
      outgoing.writeHead(413).end()
      return
    }
    const response = await (isYouTube ? handleYouTube : isWake ? handleWake : handler)(request)
    status = response.status
    if (!outgoing.destroyed) await sendResponse(outgoing, response)
  } catch (error) {
    console.error(`Error en la API de videos: ${error?.message}`)
    if (!outgoing.headersSent) outgoing.writeHead(500, { 'Content-Type': 'application/json' }).end('{"error":"interno"}')
  } finally {
    // Registro de accesos sin datos personales: método, ruta, estado y duración.
    console.log(JSON.stringify({ method: incoming.method, path: incoming.url?.split('?')[0], status, ms: Date.now() - started }))
  }
}).listen(Number(process.env.PORT || 8080), () => console.log('API de videos lista'))
