import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { countryName, normalizeCountry } from './countries'
import { deletePhoto } from './photos'
import { seedTrip } from './seed'
import type { Step, Trip } from './types'

interface State {
  trip: Trip
  selectedId: string | null
  /** Vue par pays : nom du pays affiché, ou null pour tout le voyage. */
  country: string | null
  setCountry: (c: string | null) => void
  addCountry: (code: string) => void
  removeCountry: (code: string) => void
  /** Onglet sur lequel ouvrir la fiche de l'étape. */
  editorTab: 'step' | 'transport' | 'todo'
  select: (id: string | null, tab?: 'step' | 'transport' | 'todo') => void
  setTrip: (patch: Partial<Trip>) => void
  /** `at` = position dans l'itinéraire ; sans elle, la ville se range après la dernière ville de son pays. */
  addStep: (s: Omit<Step, 'id' | 'nights' | 'mode' | 'notes'>, opts?: { nights?: number; mode?: Step['mode']; at?: number }) => void
  updateStep: (id: string, patch: Partial<Step>) => void
  removeStep: (id: string) => void
  moveStep: (from: number, to: number) => void
  replaceTrip: (t: Trip) => void
}

/** Position par défaut d'une nouvelle ville : après la dernière ville du même pays, sinon en fin de voyage. */
export function defaultPosition(steps: Step[], p: { country: string; countryCode?: string }) {
  const last = steps.map((x) => (p.countryCode && x.countryCode ? x.countryCode === p.countryCode : x.country === p.country)).lastIndexOf(true)
  return last === -1 ? steps.length : last + 1
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      trip: seedTrip(),
      selectedId: null,
      country: null,
      setCountry: (country) => set({ country }),
      addCountry: (code) =>
        set((s) => ({
          trip: { ...s.trip, countries: [...new Set([...(s.trip.countries ?? []), code])] },
          country: countryName(code) ?? code,
        })),
      removeCountry: (code) => set((s) => ({ trip: { ...s.trip, countries: (s.trip.countries ?? []).filter((c) => c !== code) }, country: null })),
      editorTab: 'step',
      select: (selectedId, tab = 'step') => set({ selectedId, editorTab: tab }),
      setTrip: (patch) => set((s) => ({ trip: { ...s.trip, ...patch } })),
      // Une ville se range avec les autres villes de son pays ; un pays nouveau se place à la fin.
      addStep: (p, opts) =>
        set((s) => {
          const step: Step = { ...normalizeCountry(p), id: crypto.randomUUID(), nights: opts?.nights ?? 1, mode: opts?.mode ?? 'bus', notes: '' }
          const steps = [...s.trip.steps]
          steps.splice(opts?.at ?? defaultPosition(steps, step), 0, step)
          return { trip: { ...s.trip, steps }, country: s.country ? step.country : null }
        }),
      updateStep: (id, patch) =>
        set((s) => ({ trip: { ...s.trip, steps: s.trip.steps.map((x) => (x.id === id ? { ...x, ...patch } : x)) } })),
      removeStep: (id) =>
        set((s) => {
          s.trip.steps.find((x) => x.id === id)?.photos?.forEach((p) => void deletePhoto(p))
          return { trip: { ...s.trip, steps: s.trip.steps.filter((x) => x.id !== id) }, selectedId: null }
        }),
      moveStep: (from, to) =>
        set((s) => {
          const steps = [...s.trip.steps]
          const [x] = steps.splice(from, 1)
          steps.splice(to, 0, x)
          return { trip: { ...s.trip, steps } }
        }),
      replaceTrip: (trip) => set({ trip: { ...trip, steps: trip.steps.map(normalizeCountry) }, selectedId: null, country: null }),
    }),
    {
      name: 'safaria-trip',
      partialize: (s) => ({ trip: s.trip }),
      version: 2,
      // v1 : ajout du code pays (drapeaux, infos utiles)
      migrate: (persisted: any) => {
        const codes: Record<string, string> = { Cambodge: 'KH', Vietnam: 'VN', Laos: 'LA', Thaïlande: 'TH', Chine: 'CN', France: 'FR' }
        for (const st of persisted?.trip?.steps ?? []) st.countryCode ??= codes[st.country]
        // v2 : un seul nom par pays (d'après son code), y compris dans le budget
        const t = persisted?.trip
        if (t) {
          const renamed: Record<string, string> = {}
          t.steps = (t.steps ?? []).map((st: Step) => {
            const n = normalizeCountry(st)
            if (n.country !== st.country) renamed[st.country] = n.country
            return n
          })
          if (t.budget) {
            for (const [from, to] of Object.entries(renamed)) {
              if (t.budget.countries?.[from]) {
                t.budget.countries[to] = { ...t.budget.countries[from], ...t.budget.countries[to] }
                delete t.budget.countries[from]
              }
              for (const e of t.budget.extras ?? []) if (e.country === from) e.country = to
            }
          }
        }
        return persisted
      },
    },
  ),
)
