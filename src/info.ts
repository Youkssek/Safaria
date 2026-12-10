/** Infos récupérées sur internet, mises en cache une journée dans le navigateur. */
async function cached<T>(key: string, load: () => Promise<T>, hours = 24): Promise<T> {
  const k = 'safaria-info:' + key
  try {
    const s = JSON.parse(localStorage.getItem(k) ?? 'null')
    if (s && Date.now() - s.t < hours * 3600e3) return s.v
  } catch {}
  const v = await load()
  localStorage.setItem(k, JSON.stringify({ t: Date.now(), v }))
  return v
}

export interface CountryInfo {
  capital?: string
  currency?: string
  phone?: string
  languages: string[]
}

export const getCountry = (code: string) =>
  cached<CountryInfo>('country:' + code, async () => {
    const r = await fetch('https://countries.trevorblades.com/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: `{ country(code:"${code}"){ capital currency phone languages{ native name } } }` }),
    })
    const c = (await r.json()).data.country
    return {
      capital: c.capital,
      currency: c.currency?.split(',')[0],
      phone: c.phone,
      languages: c.languages.map((l: any) => (l.native && l.native !== l.name ? `${l.name} (${l.native})` : l.name)),
    }
  }, 24 * 30)

/** Taux de change du jour : 1 EUR = x devise. */
export const getRates = () =>
  cached<Record<string, number>>('rates', async () => (await (await fetch('https://open.er-api.com/v6/latest/EUR')).json()).rates)

export interface Wiki {
  title: string
  extract: string
  url: string
  thumb?: string
}

// Une requête Wikipédia à la fois, pour ne pas se faire limiter.
let wikiQueue: Promise<unknown> = Promise.resolve()
const queued = <T>(fn: () => Promise<T>) => {
  const p = wikiQueue.then(fn, fn)
  wikiQueue = p.catch(() => {})
  return p
}

/** Résumé Wikipédia (en français) de l'article dont le titre commence par ce nom. */
export const getWiki = (name: string) =>
  cached<Wiki | null>('wiki:' + name, () => queued(async () => {
    const q = (gen: string) =>
      fetch(
        `https://fr.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&${gen}&prop=extracts%7Cpageimages%7Cinfo&exintro=1&explaintext=1&exsentences=4&pithumbsize=320&inprop=url`,
      ).then((r) => r.json())
    const n = encodeURIComponent(name)
    let j = await q(`generator=prefixsearch&gpssearch=${n}&gpslimit=1`)
    if (!j.query?.pages) j = await q(`generator=search&gsrsearch=${n}&gsrlimit=1`)
    const p: any = Object.values(j.query?.pages ?? {})[0]
    return p ? { title: p.title, extract: p.extract ?? '', url: p.fullurl, thumb: p.thumbnail?.source } : null
  }), 24 * 30)

const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const adviceUrl = (countryFr: string) =>
  `https://www.diplomatie.gouv.fr/fr/conseils-aux-voyageurs/conseils-par-pays-destination/${slug(countryFr)}/`
export const wikivoyageUrl = (name: string) => `https://fr.wikivoyage.org/wiki/${encodeURIComponent(name.replace(/ /g, '_'))}`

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
