import { fetchGuide } from './guide'

/** Infos récupérées sur internet, mises en cache une journée dans le navigateur. */
async function cached<T>(key: string, load: () => Promise<T>, hours = 24): Promise<T> {
  const k = 'safaria-info:' + key
  let old: { t: number; v: T } | null = null
  try {
    const s = (old = JSON.parse(localStorage.getItem(k) ?? 'null'))
    if (s && Date.now() - s.t < hours * 3600e3) return s.v
  } catch {}
  let v: T
  try {
    v = await load()
  } catch (e) {
    if (old) return old.v // hors-ligne : mieux vaut une info un peu ancienne que rien
    throw e
  }
  try {
    localStorage.setItem(k, JSON.stringify({ t: Date.now(), v }))
  } catch {}
  return v
}

export const getRates = () =>
  cached<Record<string, number>>('rates', async () => (await (await fetch('https://open.er-api.com/v6/latest/EUR')).json()).rates)

// Une requête Wikipédia à la fois, pour ne pas se faire limiter.
let wikiQueue: Promise<unknown> = Promise.resolve()
const queued = <T>(fn: () => Promise<T>) => {
  const p = wikiQueue.then(fn, fn)
  wikiQueue = p.catch(() => {})
  return p
}

export interface Poi {
  id: string
  title: string
  desc?: string
  lat: number
  lng: number
  url: string
  thumb?: string
}

/** Lieux remarquables dans un rayon de 10 km (articles Wikipédia géolocalisés, en français puis en anglais). */
export const getPois = (lat: number, lng: number) =>
  cached<Poi[]>(`pois:${lat.toFixed(2)},${lng.toFixed(2)}`, async () => {
    const q = (lang: string) =>
      queued(() =>
        fetch(
          `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${lat}%7C${lng}&ggsradius=10000&ggslimit=40&prop=coordinates%7Cpageimages%7Cdescription%7Cinfo&colimit=40&pilimit=40&pithumbsize=240&inprop=url`,
        ).then((r) => r.json()),
      ).then((j: any) =>
        Object.values(j.query?.pages ?? {})
          .filter((p: any) => p.coordinates?.[0])
          .sort((a: any, b: any) => a.index - b.index)
          .map((p: any): Poi => ({
            id: `${lang}:${p.pageid}`,
            title: p.title,
            desc: p.description,
            lat: p.coordinates[0].lat,
            lng: p.coordinates[0].lon,
            url: p.fullurl,
            thumb: p.thumbnail?.source,
          })),
      )
    const out = await q('fr')
    if (out.length < 8)
      for (const p of await q('en').catch(() => [] as Poi[]))
        if (!out.some((o) => Math.abs(o.lat - p.lat) < 0.002 && Math.abs(o.lng - p.lng) < 0.002)) out.push(p)
    return out.slice(0, 30)
  }, 24 * 7)

const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Guide Wikivoyage de l'étape : lieux à voir et activités. */
export const getGuide = (name: string, lat: number, lng: number) =>
  cached(`guide:${name}:${lat.toFixed(2)},${lng.toFixed(2)}`, () => queued(() => fetchGuide(name, lat, lng)), 24 * 7)

/** Liens vers les sites qui listent les vrais trajets des compagnies. */
export function transportLinks(from: { name: string; lat: number; lng: number }, to: { name: string; lat: number; lng: number }) {
  const r = (s: string) => encodeURIComponent(s.replace(/\s+/g, '-'))
  return [
    { label: 'Rome2Rio', url: `https://www.rome2rio.com/map/${r(from.name)}/${r(to.name)}` },
    { label: '12Go', url: `https://12go.asia/fr/travel/${slug(from.name)}/${slug(to.name)}` },
    {
      label: 'Google Maps',
      url: `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=transit`,
    },
  ]
}
