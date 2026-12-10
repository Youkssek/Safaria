import { downloadPhoto, removePhoto, uploadPhoto } from './cloud'

/** Photos stockées dans IndexedDB (le stockage simple du navigateur est trop petit pour des images). */
const open = () =>
  new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open('safaria-photos', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('photos')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })

const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open()
  return new Promise<T>((res, rej) => {
    const rq = fn(db.transaction('photos', mode).objectStore('photos'))
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
}

export const getLocalPhoto = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id))

/** Photo de l'appareil ; à défaut, elle est téléchargée depuis le compte puis gardée sur l'appareil. */
export async function getPhoto(id: string): Promise<Blob | undefined> {
  const local = await getLocalPhoto(id)
  if (local) return local
  const remote = await downloadPhoto(id).catch(() => undefined)
  if (remote) await run('readwrite', (s) => s.put(remote, id))
  return remote
}

/** Efface seulement la copie de l'appareil. */
export const dropLocalPhoto = (id: string) => run('readwrite', (s) => s.delete(id))

export async function deletePhoto(id: string) {
  await run('readwrite', (s) => s.delete(id))
  void removePhoto(id).catch(() => {})
}

/** Réduit l'image (1600 px max, JPEG) puis l'enregistre ; renvoie son identifiant. */
export async function addPhoto(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.85))
  const id = crypto.randomUUID()
  await run('readwrite', (s) => s.put(blob, id))
  void uploadPhoto(id, blob).catch(() => {})
  return id
}
