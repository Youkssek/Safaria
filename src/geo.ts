import { countryName } from './countries'
import { MODES, type Leg, type Step } from './types'

type Pt = { lat: number; lng: number }

const R = 6371
const rad = (d: number) => (d * Math.PI) / 180

export function haversineKm(a: [number, number], b: [number, number]) {
  const dLat = rad(b[1] - a[1])
  const dLng = rad(b[0] - a[0])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const cache = new Map<string, Promise<Leg>>()
const key = (a: Pt, b: Step) => `${a.lat},${a.lng}>${b.lat},${b.lng}:${MODES[b.mode].road ? 'road' : 'line'}`

function straight(a: Pt, b: Step): Leg {
  const coords: [number, number][] = [
    [a.lng, a.lat],
    [b.lng, b.lat],
  ]
  return { km: haversineKm(coords[0], coords[1]), minutes: 0, coords, routed: false }
}

/** Tracé entre deux étapes. Suit la route (OSRM) pour les modes terrestres, ligne droite sinon. */
export function getLeg(a: Pt, b: Step): Promise<Leg> {
  const k = key(a, b)
  let p = cache.get(k)
  if (!p) {
    p = fetchLeg(a, b)
    cache.set(k, p)
  }
  return p.then((leg) => withDuration(leg, b))
}

async function fetchLeg(a: Pt, b: Step): Promise<Leg> {
  if (!MODES[b.mode].road) return straight(a, b)
  // Un tracé déjà calculé est gardé sur l'appareil : il reste affiché hors-ligne
  const saved = 'safaria-leg:' + key(a, b)
  try {
    const hit = localStorage.getItem(saved)
    if (hit) return JSON.parse(hit)
  } catch {}
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=simplified&geometries=geojson`
    const r = await fetch(url)
    const j = await r.json()
    const route = j.routes?.[0]
    if (!route) throw new Error('no route')
    const leg: Leg = { km: route.distance / 1000, minutes: 0, coords: route.geometry.coordinates, routed: true }
    try {
      localStorage.setItem(saved, JSON.stringify(leg))
    } catch {}
    return leg
  } catch {
    cache.delete(key(a, b)) // on réessaiera au prochain rendu
    return straight(a, b)
  }
}

function withDuration(leg: Leg, to: Step): Leg {
  const m = MODES[to.mode]
  const est = (leg.km / m.kmh) * 60 + (to.mode === 'plane' ? 120 : 0)
  return { ...leg, minutes: to.durationOverrideMin ?? est }
}

export interface Place {
  name: string
  country: string
  countryCode?: string
  detail: string
  lat: number
  lng: number
}

async function photon(q: string, _cc?: string): Promise<Place[]> {
  const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5&lang=fr`)
  const j = await r.json()
  return (j.features ?? []).map((f: any) => ({
    name: f.properties.name ?? q,
    country: countryName(f.properties.countrycode) ?? f.properties.country ?? '',
    countryCode: f.properties.countrycode?.toUpperCase(),
    detail: [f.properties.state, f.properties.country].filter(Boolean).join(', '),
    lat: f.geometry.coordinates[1],
    lng: f.geometry.coordinates[0],
  }))
}

/** Nominatim comprend les caractères chinois, le pinyin et les noms locaux. */
async function nominatim(q: string, cc?: string): Promise<Place[]> {
  const r = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=5&addressdetails=1&namedetails=1&accept-language=fr,en${cc ? `&countrycodes=${cc.toLowerCase()}` : ''}`,
  )
  const j = await r.json()
  return j.map((x: any) => {
    const local = x.namedetails?.name
    const name = x.name || String(x.display_name).split(',')[0]
    return {
      name: local && local !== name ? `${name} (${local})` : name,
      country: countryName(x.address?.country_code) ?? x.address?.country ?? '',
      countryCode: x.address?.country_code?.toUpperCase(),
      detail: [x.address?.state ?? x.address?.province, x.address?.country].filter(Boolean).join(', '),
      lat: +x.lat,
      lng: +x.lon,
    }
  })
}

/** Position d'une adresse saisie à la main (premier résultat), ou null si elle est introuvable. */
export async function geocode(address: string, cc?: string): Promise<Place | null> {
  const tries = cc ? [cc, undefined] : [undefined]
  for (const c of tries) {
    const r = await nominatim(address, c)
    if (r[0]) return r[0]
  }
  return null
}

/** Gares, stations, ports autour d'une ville, du plus proche au plus loin (100 km maximum). */
export async function searchStations(q: string, city: { name: string; lat: number; lng: number; countryCode?: string }) {
  const find = async (text: string) => {
    const cc = city.countryCode ? `&countrycodes=${city.countryCode.toLowerCase()}` : ''
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=8&addressdetails=1&accept-language=fr,en${cc}`,
    )
    if (!r.ok) throw new Error('search ' + r.status)
    return ((await r.json()) as any[])
      .map((x) => {
        const a = x.address ?? {}
        const lat = +x.lat
        const lng = +x.lon
        return {
          name: (x.name || String(x.display_name).split(',')[0]) as string,
          address: [[a.house_number, a.road].filter(Boolean).join(' '), a.suburb ?? a.quarter ?? a.neighbourhood, a.city ?? a.town ?? a.state]
            .filter(Boolean)
            .join(', '),
          lat,
          lng,
          km: haversineKm([city.lng, city.lat], [lng, lat]),
        }
      })
      .filter((s) => s.km < 100)
      .sort((x, y) => x.km - y.km)
  }
  const near = await find(`${q}, ${city.name}`)
  return near.length ? near : find(q)
}

/** Pays d'un point de la carte (pour les étapes ajoutées au clic). */
export async function reverseCountry(lat: number, lng: number): Promise<{ country: string; countryCode?: string }> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&zoom=3&accept-language=fr`)
    const j = await r.json()
    return { country: countryName(j.address?.country_code) ?? j.address?.country ?? '', countryCode: j.address?.country_code?.toUpperCase() }
  } catch {
    return { country: '' }
  }
}

export const flag = (code?: string) =>
  code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🏳️'

/**
 * Interroge les deux services et appelle onResults à chaque réponse :
 * le plus rapide s'affiche tout de suite, l'autre complète la liste.
 */
export function searchPlaces(q: string, onResults: (p: Place[]) => void, onError: () => void, cc?: string) {
  const out: Place[] = []
  let failed = 0
  for (const service of [nominatim, photon])
    service(q, cc)
      .then((list) => {
        for (const p of list)
          if ((!cc || p.countryCode === cc) && !out.some((o) => haversineKm([o.lng, o.lat], [p.lng, p.lat]) < 3)) out.push(p)
        onResults(out.slice(0, 8))
      })
      .catch(() => ++failed === 2 && onError())
}

export function fmtDuration(min: number) {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h} h ${m ? m + ' min' : ''}`.trim() : `${m} min`
}

export function addDays(iso: string, days: number) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return d
}

export const fmtDate = (d: Date) => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
