import { createClient, type RealtimeChannel, type User } from '@supabase/supabase-js'
import { create } from 'zustand'
import { SUPABASE_KEY, SUPABASE_URL } from './config'
import { normalizeCountry } from './countries'
import { seedTrip } from './seed'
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

export const useCloud = create<CloudState>(() => ({
  ready: !cloudEnabled,
  user: null,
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
let dirty = false // modifications locales pas encore envoyées
let lastSaved = '' // updated_at de notre dernier envoi
let timer: ReturnType<typeof setTimeout> | undefined
let channel: RealtimeChannel | undefined

function applyRemote(data: Trip) {
  applyingRemote = true
  useStore.setState({ trip: { ...data, steps: (data.steps ?? []).map(normalizeCountry) } })
  applyingRemote = false
}

async function push() {
  const { tripId, user } = get()
  if (!supabase || !tripId || !user || !dirty) return
  dirty = false
  set({ status: 'saving' })
  const { data, error } = await supabase.from('trips').update({ data: useStore.getState().trip }).eq('id', tripId).select('updated_at').single()
  if (error) {
    // PGRST116 : aucune ligne modifiée, donc le voyage n'existe plus ou l'accès a été retiré
    if (error.code === 'PGRST116') return revoke()
    dirty = true
    set({ status: navigator.onLine ? 'error' : 'offline' })
    return
  }
  lastSaved = data.updated_at
  if (!dirty) set({ status: 'saved' })
}

function schedulePush() {
  dirty = true
  set({ status: 'saving' })
  clearTimeout(timer)
  timer = setTimeout(push, 1200)
}

async function pull() {
  const { tripId } = get()
  if (!supabase || !tripId) return
  const { data, error } = await supabase.from('trips').select('data, updated_at, owner').eq('id', tripId).maybeSingle()
  if (error) return set({ status: navigator.onLine ? 'error' : 'offline' })
  if (!data) return revoke()
  set({ mine: data.owner === get().user?.id })
  if (dirty) return push() // on a travaillé hors-ligne : notre version part au serveur
  if (data.updated_at !== lastSaved) {
    lastSaved = data.updated_at
    applyRemote(data.data)
  }
  set({ status: 'saved' })
}

function listen() {
  channel?.unsubscribe()
  channel = undefined
  const { tripId } = get()
  if (!supabase || !tripId) return
  channel = supabase
    .channel('trip-' + tripId)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, (p) => {
      const row = p.new as { data: Trip; updated_at: string }
      if (row.updated_at === lastSaved || dirty) return // notre propre envoi, ou on est en train de modifier
      lastSaved = row.updated_at
      applyRemote(row.data)
    })
    .subscribe()
}

export async function refreshTrips() {
  if (!supabase || !get().user) return
  const { data } = await supabase.from('trips').select('id, owner, owner_email, updated_at, name:data->>name').order('updated_at', { ascending: false })
  set({ trips: (data ?? []).map((t: any) => ({ id: t.id, name: t.name ?? 'Voyage', owner_email: t.owner_email, mine: t.owner === get().user!.id, updated_at: t.updated_at })) })
}

/** Ouvre un voyage en ligne : il remplace celui affiché sur l'appareil. */
export async function openTrip(id: string) {
  dirty = false
  lastSaved = ''
  localStorage.setItem(LS_TRIP, id)
  set({ tripId: id })
  useStore.setState({ selectedId: null, country: null })
  await pull()
  listen()
}

/** Envoie le voyage de l'appareil comme nouveau voyage en ligne. */
export async function createTrip(trip: Trip = useStore.getState().trip) {
  if (!supabase) return
  const { data, error } = await supabase.from('trips').insert({ data: trip }).select('id, updated_at').single()
  if (error) throw error
  lastSaved = data.updated_at
  dirty = false
  localStorage.setItem(LS_TRIP, data.id)
  applyRemote(trip)
  set({ tripId: data.id, mine: true, status: 'saved' })
  listen()
  void uploadLocalPhotos()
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
  dirty = false
  set({ tripId: null, status: 'idle' })
}

export const signIn = (email: string, password: string) => supabase!.auth.signInWithPassword({ email, password })
export const signUp = (email: string, password: string) =>
  supabase!.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
export const resetPassword = (email: string) => supabase!.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })

/** Déconnexion : le voyage en ligne est retiré de cet appareil (il reste sur le compte). */
export async function signOut() {
  if (dirty) await push()
  const hadTrip = !!get().tripId
  closeTrip()
  await supabase?.auth.signOut()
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

export async function uploadPhoto(id: string, blob: Blob) {
  if (online()) await supabase!.storage.from('photos').upload(path(id), blob, { contentType: 'image/jpeg', upsert: true })
}
export async function downloadPhoto(id: string): Promise<Blob | undefined> {
  if (!online()) return undefined
  const { data } = await supabase!.storage.from('photos').download(path(id))
  return data ?? undefined
}
export async function removePhoto(id: string) {
  if (online()) await supabase!.storage.from('photos').remove([path(id)])
}
async function uploadLocalPhotos() {
  const { getLocalPhoto } = await import('./photos')
  for (const s of useStore.getState().trip.steps)
    for (const id of s.photos ?? []) {
      const b = await getLocalPhoto(id)
      if (b) await uploadPhoto(id, b).catch(() => {})
    }
}

// ----- Démarrage -----
export function initCloud() {
  if (!supabase) return
  useStore.subscribe((s, prev) => {
    if (s.trip !== prev.trip && !applyingRemote && get().tripId && get().user) schedulePush()
  })
  supabase.auth.onAuthStateChange((_e, session) => {
    const before = get().user?.id
    set({ ready: true, user: session?.user ?? null })
    if (session?.user && session.user.id !== before) {
      // setTimeout : Supabase déconseille d'appeler son API depuis ce rappel
      setTimeout(async () => {
        await refreshTrips()
        if (get().tripId) {
          await pull()
          listen()
        }
      })
    }
  })
  window.addEventListener('online', () => (dirty ? push() : pull()))
  window.addEventListener('focus', () => get().user && !dirty && pull())
  window.addEventListener('beforeunload', () => dirty && push())
  // Vérifie régulièrement que l'accès est toujours valable (un invité retiré n'est pas prévenu en direct)
  setInterval(() => get().user && get().tripId && !dirty && document.visibilityState === 'visible' && pull(), 30_000)
}
