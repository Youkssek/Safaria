export type Mode = 'train' | 'bus' | 'car' | 'moto' | 'bike' | 'walk' | 'boat' | 'plane'

export interface Step {
  id: string
  name: string
  country: string
  lat: number
  lng: number
  nights: number
  /** Transport utilisé pour arriver à cette étape depuis la précédente. */
  mode: Mode
  /** Durée saisie à la main (minutes) ; remplace l'estimation. */
  durationOverrideMin?: number
  /** Billet / réservation du trajet pour arriver à cette étape. */
  ticket?: Ticket
  notes: string
}

export interface Ticket {
  booked: boolean
  departAt?: string // AAAA-MM-JJTHH:MM
  operator?: string
  ref?: string
  url?: string
  price?: number
  currency?: string
}

export interface Trip {
  name: string
  startDate: string // AAAA-MM-JJ
  steps: Step[]
}

export interface Leg {
  km: number
  minutes: number
  coords: [number, number][] // [lng, lat]
  /** true si le tracé suit réellement la route (sinon ligne droite). */
  routed: boolean
}

export const MODES: Record<Mode, { label: string; icon: string; kmh: number; road: boolean; color: string }> = {
  train: { label: 'Train', icon: '🚆', kmh: 50, road: true, color: '#7b3fa0' },
  bus: { label: 'Bus', icon: '🚌', kmh: 45, road: true, color: '#c2410c' },
  car: { label: 'Voiture / taxi', icon: '🚗', kmh: 55, road: true, color: '#1d4ed8' },
  moto: { label: 'Moto / tuk-tuk', icon: '🛵', kmh: 40, road: true, color: '#b45309' },
  bike: { label: 'Vélo', icon: '🚲', kmh: 15, road: true, color: '#15803d' },
  walk: { label: 'Marche', icon: '🥾', kmh: 4.5, road: true, color: '#4d7c0f' },
  boat: { label: 'Bateau', icon: '⛴️', kmh: 25, road: false, color: '#0e7490' },
  plane: { label: 'Avion', icon: '✈️', kmh: 700, road: false, color: '#64748b' },
}
