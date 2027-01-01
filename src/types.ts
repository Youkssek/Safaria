export type Mode = 'train' | 'bus' | 'car' | 'moto' | 'bike' | 'walk' | 'boat' | 'plane'

export interface Step {
  id: string
  name: string
  country: string
  countryCode?: string // ISO 3166-1 alpha-2
  lat: number
  lng: number
  nights: number
  /** Transport utilisé pour arriver à cette étape depuis la précédente. */
  mode: Mode
  /** Durée saisie à la main (minutes) ; remplace l'estimation. */
  durationOverrideMin?: number
  /** Billet / réservation du trajet pour arriver à cette étape. */
  ticket?: Ticket
  lodging?: Lodging
  /** Identifiants des photos (stockées à part, dans IndexedDB). */
  photos?: string[]
  /** Lieux à voir / choses à faire. */
  wishlist?: Wish[]
  notes: string
}

/** Gare, station de bus, port ou aéroport. Sans lat/lng, il n'est pas affiché sur la carte. */
export interface Station {
  name: string
  address?: string
  lat?: number
  lng?: number
}

export interface Ticket {
  booked: boolean
  from?: Station
  to?: Station
  departAt?: string // AAAA-MM-JJTHH:MM
  operator?: string
  ref?: string
  url?: string
  price?: number
  currency?: string
}

export interface Lodging {
  name?: string
  address?: string
  booked: boolean
  ref?: string
  url?: string
  pricePerNight?: number
  currency?: string
}

/** Ville d'où l'on part pour rejoindre la première étape. */
export interface Origin {
  name: string
  lat: number
  lng: number
}

export interface Wish {
  id: string
  name: string
  lat?: number
  lng?: number
  url?: string
  /** Lieu (monument, plage, adresse…) ou activité (excursion, cours…). */
  kind?: 'place' | 'activity'
  address?: string
  notes?: string
  at?: string // AAAA-MM-JJTHH:MM
  price?: number // total
  currency?: string
  booked?: boolean // réservé et payé
  done: boolean
}

export const CATS = { lodging: 'Hébergement', food: 'Nourriture', transport: 'Transports', activities: 'Activités', misc: 'Divers' } as const
export type Cat = keyof typeof CATS

/** Budget par jour et par personne-voyage, dans la devise du voyage. */
export type CountryBudget = Partial<Record<Exclude<Cat, 'transport'>, number>>

export interface Expense {
  id: string
  label: string
  amount: number
  currency?: string
  category: Cat
  country?: string
  paid: boolean
}

export interface Budget {
  currency: string
  total?: number
  countries: Record<string, CountryBudget>
  extras: Expense[]
}

export interface Trip {
  name: string
  budget?: Budget
  /** Codes des pays ajoutés à la main, y compris ceux qui n'ont pas encore de ville. */
  countries?: string[]
  origin?: Origin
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
