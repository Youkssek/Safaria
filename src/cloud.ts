import { createClient, type RealtimeChannel, type User } from '@supabase/supabase-js'
import { create } from 'zustand'
import { SUPABASE_KEY, SUPABASE_URL } from './config'
import { normalizeCountry } from './countries'
import { eq, merge } from './merge'
import { isSample, seedTrip } from './seed'
import { useStore } from './store'
import type { Trip } from './types'

export const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null
export const cloudEnabled = !!supabase

export interface CloudTrip {
  id: string
  name: string
  owner_email: string
  mine: boolean
  updated_at: string
}

type Status = 'idle' | 'saving' | 'saved' | 'offline' | 'error'
interface CloudState {
  ready: boolean // la session a été lue
  user: User | null
  /** L'utilisateur a choisi de continuer sans compte sur cet appareil. */
  local: boolean
  tripId: string | null
  mine: boolean
  status: Status
  trips: CloudTrip[] | null
  /** Message à afficher une fois (accès retiré…). */
  notice: string | null
}

const LS_TRIP = 'safaria-cloud-trip'
const LS_LOCAL = 'safaria-local-only'
const LS_BASE = 'safaria-sync-base'
const LS_PHOTOS = 'safaria-photo-queue'

/** Compte enregistré sur l'appareil. Sans réseau, Supabase ne peut pas renouveler une session expirée et la dit absente. */
function storedUser(): User | null {
  try {
    const ref = new URL(SUPABASE_URL).hostname.split('.')[0]
    return JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) ?? 'null')?.user ?? null
  } catch {
    return null
  }
}
const initialUser = cloudEnabled ? storedUser() : null

export const useCloud = create<CloudState>(() => ({
  ready: !cloudEnabled || !!initialUser,
  user: initialUser,
  local: localStorage.getItem(LS_LOCAL) === '1',
  tripId: localStorage.getItem(LS_TRIP),
  mine: true,
  status: 'idle',
  trips: null,
  notice: null,
}))
const set = useCloud.setState
const get = useCloud.getState

let applyingRemote = false // vrai pendant qu'on applique une version venue du serveur
/**
 * Dernière version du voyage connue du serveur. Gardée sur l'appareil : comparée au voyage affiché,
 * elle dit ce qui reste à envoyer, même si l'application a été fermée hors-ligne.
 */
let base: { id: string; rev: string; trip: Trip } | null = null
try {
  base = JSON.parse(localStorage.getItem(LS_BASE) ?? 'null')
} catch {}
if (base && base.id !== localStorage.getItem(LS_TRIP)) base = null

function setBase(b: typeof base) {
  base = b
  try {
    b ? localStorage.setItem(LS_BASE, JSON.stringify(b)) : localStorage.removeItem(LS_BASE)
  } catch {
    localStorage.removeItem(LS_BASE) // stockage plein : la base reste en mémoire
  }
}
const current = () => useStore.getState().trip
const isDirty = () => !!base && !eq(base.trip, current())
const normalize = (t: Trip): Trip => ({ ...t, steps: (t.steps ?? []).map(normalizeCountry) })

let timer: ReturnType<typeof setTimeout> | undefined
let channel: RealtimeChannel | undefined

function applyRemote(data: Trip) {
  applyingRemote = true
  useStore.setState({ trip: normalize(data) })
  applyingRemote = false
}

const failed = () => set({ status: navigator.onLine ? 'error' : 'offline' })

let running: Promise<void> | null = null
let again = false
/** Envoie et reçoit les modifications, une synchronisation à la fois. */
function sync(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await syncOnce().catch(failed)
    } while (again)
  })().finally(() => (running = null))
  return running
}

async function syncOnce() {
  const { tripId: id, user } = get()
  if (!supabase || !id || !user) return
  if (!navigator.onLine) return failed()
  for (let i = 0; i < 6; i++) {
    if (isDirty()) {
      // N'écrit que si le serveur a toujours la version qu'on connaît ; sinon on fusionne d'abord
      set({ status: 'saving' })
      const sent = current()
      const { data, error } = await supabase.from('trips').update({ data: sent }).eq('id', id).eq('updated_at', base!.rev).select('updated_at').maybeSingle()
      if (get().tripId !== id) return
      if (error) return failed()
      if (data) {
        setBase({ id, rev: data.updated_at, trip: sent })
        if (isDirty()) continue
        return set({ status: 'saved' })
      }
    }
    const { data: row, error } = await supabase.from('trips').select('data, updated_at, owner').eq('id', id).maybeSingle()
    if (get().tripId !== id) return
    if (error) return failed()
    if (!row) return revoke()
    set({ mine: row.owner === user.id })
    if (row.updated_at !== base?.rev) {
      const remote = normalize(row.data)
      const merged = base ? merge(base.trip, current(), remote) : remote
      if (!eq(merged, current())) applyRemote(merged)
      setBase({ id, rev: row.updated_at, trip: remote })
    }
    if (!isDirty()) return set({ status: 'saved' })
  }
  failed()
}

function schedulePush() {
  set({ status: navigator.onLine ? 'saving' : 'offline' })
  clearTimeout(timer)
  timer = setTimeout(sync, 1200)
}

/** À appeler avant de remplacer le voyage de l'appareil, pour ne pas perdre ce qui n'est pas encore envoyé. */
async function flush() {
  if (isDirty()) await sync()
  if (isDirty()) throw new Error('Des modifications ne sont pas encore envoyées. Réessayez avec du réseau.')
}

function listen() {
  channel?.unsubscribe()
  channel = undefined
  const { tripId } = get()
  if (!supabase || !tripId) return
  channel = supabase
    .channel('trip-' + tripId)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, () => void sync())
    .subscribe()
}

export async function refreshTrips() {
  if (!supabase || !get().user) return
  const { data } = await supabase.from('trips').select('id, owner, owner_email, updated_at, name:data->>name').order('updated_at', { ascending: false })
  set({ trips: (data ?? []).map((t: any) => ({ id: t.id, name: t.name ?? 'Voyage', owner_email: t.owner_email, mine: t.owner === get().user!.id, updated_at: t.updated_at })) })
}

/** Ouvre un voyage en ligne : il remplace celui affiché sur l'appareil. */
export async function openTrip(id: string) {
  if (!supabase) return
  await flush()
  const { data, error } = await supabase.from('trips').select('data, updated_at, owner').eq('id', id).maybeSingle()
  if (error || !data) throw new Error('Impossible d’ouvrir ce voyage. Vérifiez votre connexion.')
  localStorage.setItem(LS_TRIP, id)
  useStore.setState({ selectedId: null, country: null })
  applyRemote(data.data)
  setBase({ id, rev: data.updated_at, trip: normalize(data.data) })
  set({ tripId: id, mine: data.owner === get().user?.id, status: 'saved' })
  listen()
}

/** Envoie le voyage de l'appareil comme nouveau voyage en ligne. */
export async function createTrip(trip: Trip = useStore.getState().trip) {
  if (!supabase) return
  await flush()
  const { data, error } = await supabase.from('trips').insert({ data: trip }).select('id, updated_at').single()
  if (error) throw error
  localStorage.setItem(LS_TRIP, data.id)
  applyRemote(trip)
  setBase({ id: data.id, rev: data.updated_at, trip: normalize(trip) })
  set({ tripId: data.id, mine: true, status: 'saved' })
  listen()
  for (const st of trip.steps) for (const p of st.photos ?? []) queuePhoto('add', p)
  await refreshTrips()
}

export async function deleteTrip(id: string) {
  if (!supabase) return
  await supabase.from('trips').delete().eq('id', id)
  if (get().tripId === id) closeTrip()
  await refreshTrips()
}

/** L'accès a été retiré (ou le voyage supprimé) : on efface la copie gardée sur cet appareil. */
async function revoke() {
  const photos = useStore.getState().trip.steps.flatMap((s) => s.photos ?? [])
  closeTrip()
  applyRemote(seedTrip())
  useStore.setState({ selectedId: null, country: null })
  set({ notice: 'Vous n\u2019avez plus accès à ce voyage : il a été retiré de cet appareil.' })
  const { dropLocalPhoto } = await import('./photos')
  for (const id of photos) await dropLocalPhoto(id).catch(() => {})
  void refreshTrips()
}

function closeTrip() {
  localStorage.removeItem(LS_TRIP)
  channel?.unsubscribe()
  channel = undefined
  clearTimeout(timer)
  setBase(null)
  set({ tripId: null, status: 'idle' })
}

export const signIn = (email: string, password: string) => supabase!.auth.signInWithPassword({ email, password })
export const signUp = (email: string, password: string) =>
  supabase!.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
export const resetPassword = (email: string) => supabase!.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })

/** Déconnexion : le voyage en ligne est retiré de cet appareil (il reste sur le compte). */
export async function signOut() {
  await flush()
  const { error } = await supabase!.auth.signOut()
  if (error) throw new Error('Déconnexion impossible sans réseau.')
  const hadTrip = !!get().tripId
  closeTrip()
  if (hadTrip) applyRemote(seedTrip())
}

export function continueLocal(on: boolean) {
  on ? localStorage.setItem(LS_LOCAL, '1') : localStorage.removeItem(LS_LOCAL)
  set({ local: on })
}

// ----- Partage -----
export async function listMembers(): Promise<string[]> {
  const { data } = await supabase!.from('trip_members').select('email').eq('trip_id', get().tripId!)
  return (data ?? []).map((m) => m.email)
}
export const addMember = (email: string) => supabase!.from('trip_members').insert({ trip_id: get().tripId!, email: email.trim().toLowerCase() })
export const removeMember = (email: string) => supabase!.from('trip_members').delete().eq('trip_id', get().tripId!).eq('email', email)

// ----- Photos -----
const path = (id: string) => `${get().tripId}/${id}.jpg`
const online = () => !!supabase && !!get().user && !!get().tripId

/** Envois et suppressions de photos en attente : gardés sur l'appareil jusqu'à ce qu'ils aboutissent. */
type PhotoJob = { op: 'add' | 'del'; trip: string; id: string }
const photoJobs = (): PhotoJob[] => {
  try {
    return JSON.parse(localStorage.getItem(LS_PHOTOS) ?? '[]')
  } catch {
    return []
  }
}
const same = (a: PhotoJob, b: PhotoJob) => a.trip === b.trip && a.id === b.id
const setPhotoJobs = (l: PhotoJob[]) => localStorage.setItem(LS_PHOTOS, JSON.stringify(l))

export function queuePhoto(op: PhotoJob['op'], id: string) {
  const trip = get().tripId
  if (!supabase || !get().user || !trip) return
  const job = { op, trip, id }
  setPhotoJobs([...photoJobs().filter((j) => !same(j, job)), job])
  void flushPhotos()
}

let sendingPhotos = false
async function flushPhotos() {
  if (!supabase || !get().user || !navigator.onLine || sendingPhotos) return
  sendingPhotos = true
  try {
    const { getLocalPhoto } = await import('./photos')
    const tried: PhotoJob[] = []
    for (let job; (job = photoJobs().find((j) => !tried.some((t) => same(t, j) && t.op === j.op))); ) {
      tried.push(job)
      const bucket = supabase.storage.from('photos')
      const file = `${job.trip}/${job.id}.jpg`
      const blob = job.op === 'add' ? await getLocalPhoto(job.id) : undefined
      const { error } = blob ? await bucket.upload(file, blob, { contentType: 'image/jpeg', upsert: true }) : job.op === 'del' ? await bucket.remove([file]) : { error: null }
      if (!error) setPhotoJobs(photoJobs().filter((j) => !(same(j, job) && j.op === job.op)))
    }
  } catch {
    // réseau coupé en cours de route : on reprendra au prochain passage
  } finally {
    sendingPhotos = false
  }
}
export async function downloadPhoto(id: string): Promise<Blob | undefined> {
  if (!online()) return undefined
  const { data } = await supabase!.storage.from('photos').download(path(id))
  return data ?? undefined
}

// ----- Démarrage -----
export function initCloud() {
  if (!supabase) return
  useStore.subscribe((s, prev) => {
    if (s.trip !== prev.trip && !applyingRemote && get().tripId && get().user) schedulePush()
  })
  if (get().tripId && !navigator.onLine) set({ status: 'offline' })
  let connected: string | undefined
  supabase.auth.onAuthStateChange((event, session) => {
    // Sans réseau : la session est toujours sur l'appareil, on reste connecté
    if (!session && event !== 'SIGNED_OUT' && storedUser()) return
    set({ ready: true, user: session?.user ?? null })
    if (!session) connected = undefined
    else if (session.user.id !== connected) {
      connected = session.user.id
      // setTimeout : Supabase déconseille d'appeler son API depuis ce rappel
      setTimeout(async () => {
        await sync()
        listen()
        void flushPhotos()
        await refreshTrips()
        // Nouvel appareil ou reconnexion : on ouvre le dernier voyage du compte plutôt que l'exemple
        const last = get().trips?.[0]
        if (!get().tripId && last && isSample(current())) await openTrip(last.id).catch(() => {})
      })
    }
  })
  const wake = () => {
    void sync()
    void flushPhotos()
  }
  window.addEventListener('online', wake)
  window.addEventListener('offline', () => get().tripId && set({ status: 'offline' }))
  window.addEventListener('focus', wake)
  // Téléphone : l'application peut être fermée sans prévenir dès qu'elle passe en arrière-plan
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? wake() : isDirty() && void sync()))
  // Vérifie régulièrement que l'accès est toujours valable (un invité retiré n'est pas prévenu en direct)
  setInterval(() => document.visibilityState === 'visible' && wake(), 30_000)
}
