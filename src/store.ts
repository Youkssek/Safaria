import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { deletePhoto } from './photos'
import { seedTrip } from './seed'
import type { Step, Trip } from './types'

interface State {
  trip: Trip
  selectedId: string | null
  /** Vue par pays : nom du pays affiché, ou null pour tout le voyage. */
  country: string | null
  setCountry: (c: string | null) => void
  select: (id: string | null) => void
  setTrip: (patch: Partial<Trip>) => void
  addStep: (s: Omit<Step, 'id' | 'nights' | 'mode' | 'notes'>) => void
  updateStep: (id: string, patch: Partial<Step>) => void
  removeStep: (id: string) => void
  moveStep: (from: number, to: number) => void
  replaceTrip: (t: Trip) => void
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      trip: seedTrip(),
      selectedId: null,
      country: null,
      setCountry: (country) => set({ country }),
      select: (selectedId) => set({ selectedId }),
      setTrip: (patch) => set((s) => ({ trip: { ...s.trip, ...patch } })),
      addStep: (p) =>
        set((s) => {
          const step: Step = { ...p, id: crypto.randomUUID(), nights: 1, mode: 'bus', notes: '' }
          return { trip: { ...s.trip, steps: [...s.trip.steps, step] }, selectedId: step.id }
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
      replaceTrip: (trip) => set({ trip, selectedId: null, country: null }),
    }),
    {
      name: 'safaria-trip',
      partialize: (s) => ({ trip: s.trip }),
      version: 1,
      // v1 : ajout du code pays (drapeaux, infos utiles)
      migrate: (persisted: any) => {
        const codes: Record<string, string> = { Cambodge: 'KH', Vietnam: 'VN', Laos: 'LA', Thaïlande: 'TH', Chine: 'CN', France: 'FR' }
        for (const st of persisted?.trip?.steps ?? []) st.countryCode ??= codes[st.country]
        return persisted
      },
    },
  ),
)
