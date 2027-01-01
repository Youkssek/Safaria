import { eq } from './merge'
import type { Mode, Trip } from './types'

const s = (name: string, lat: number, lng: number, nights: number, mode: Mode, country = 'Cambodge', countryCode = 'KH') => ({
  id: crypto.randomUUID(),
  name,
  country,
  countryCode,
  lat,
  lng,
  nights,
  mode,
  notes: '',
})

const SAMPLE_NAME = 'Exemple : Cambodge'

export const seedTrip = (): Trip => ({
  name: SAMPLE_NAME,
  startDate: '2027-01-25',
  steps: [
    s('Phnom Penh', 11.5564, 104.9282, 3, 'plane'),
    s('Kampong Kes', 10.59286, 104.24839, 2, 'train'),
    s('Sihanoukville', 10.6268, 103.5116, 1, 'train'),
    s('Koh Rong Sanloem', 10.5795, 103.3005, 3, 'boat'),
    s('Koh Rong', 10.7153, 103.2376, 4, 'boat'),
    s('Battambang', 13.0957, 103.2022, 1, 'bus'),
    s('Angkor', 13.4125, 103.867, 3, 'bus'),
    s('Kampong Phluk', 13.2105, 103.974, 0, 'moto'),
    s('Preah Vihear', 14.3906, 104.6803, 2, 'car'),
    s('Kratie', 12.4881, 106.0188, 2, 'bus'),
    s('Môndól Kiri', 12.455, 107.1878, 3, 'bus'),
    s('Pak Nhai', 13.955, 107.345, 0, 'bus'),
    s('Lệ Thanh', 13.752, 107.489, 0, 'moto', 'Viêt Nam', 'VN'),
  ],
})

/** Vrai si c'est le voyage d'exemple, sans aucune modification (les identifiants sont tirés au hasard). */
export function isSample(t: Trip) {
  const bare = (x: Trip) => ({ ...x, name: '', steps: x.steps.map((st) => ({ ...st, id: '' })) })
  return [SAMPLE_NAME, 'Cambodge 2027'].includes(t.name) && eq(bare(t), bare(seedTrip()))
}
