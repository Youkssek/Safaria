/** Suggestions « à voir » et « à faire » tirées des guides Wikivoyage. */
export interface Tip {
  kind: 'see' | 'do'
  name: string
  desc?: string
  lat?: number
  lng?: number
  url?: string
}

const KIND: Record<string, Tip['kind']> = { voir: 'see', see: 'see', faire: 'do', do: 'do' }

/** Découpe « {{modèle | a=1 | b=2 }} » en tenant compte des accolades et crochets imbriqués. */
function templates(text: string) {
  const out: { name: string; args: Record<string, string> }[] = []
  for (let i = text.indexOf('{{'); i !== -1; i = text.indexOf('{{', i + 2)) {
    let depth = 0
    let j = i
    for (; j < text.length; j++) {
      if (text.startsWith('{{', j)) (depth++, j++)
      else if (text.startsWith('}}', j) && (j++, --depth === 0)) break
    }
    if (depth !== 0) break
    const parts: string[] = []
    let cur = ''
    let nest = 0
    for (const ch of text.slice(i + 2, j - 1)) {
      if (ch === '{' || ch === '[') nest++
      if (ch === '}' || ch === ']') nest--
      if (ch === '|' && nest === 0) (parts.push(cur), (cur = ''))
      else cur += ch
    }
    parts.push(cur)
    const args: Record<string, string> = {}
    for (const p of parts.slice(1)) {
      const k = p.indexOf('=')
      if (k > 0) args[p.slice(0, k).trim().toLowerCase()] = p.slice(k + 1).trim()
    }
    out.push({ name: parts[0].trim().toLowerCase(), args })
  }
  return out
}

/** Retire la syntaxe wiki pour ne garder que du texte lisible. */
const plain = (s?: string) =>
  s
    ?.replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\S+\s+([^\]]*)\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim() || undefined

export function parseTips(wikitext: string): Tip[] {
  const tips: Tip[] = []
  for (const t of templates(wikitext)) {
    const kind = KIND[t.name] ?? (t.name === 'listing' ? KIND[t.args.type?.toLowerCase()] : undefined)
    const a = t.args
    const name = plain(a.nom ?? a.name)
    if (!kind || !name) continue
    const lat = parseFloat(a.latitude ?? a.lat)
    const lng = parseFloat(a.longitude ?? a.long)
    const desc = plain(a.description ?? a.content)
    tips.push({
      kind,
      name,
      desc: desc && desc.length > 220 ? desc.slice(0, 217) + '…' : desc,
      lat: isFinite(lat) ? lat : undefined,
      lng: isFinite(lng) ? lng : undefined,
      url: /^https?:\/\//.test(a.url ?? '') ? a.url : undefined,
    })
  }
  return tips
}

const api = (lang: string, q: string) => fetch(`https://${lang}.wikivoyage.org/w/api.php?format=json&origin=*&${q}`).then((r) => r.json())

/** Cherche le guide de l'étape (par nom, sinon le plus proche à moins de 20 km), en français puis en anglais. */
export async function fetchGuide(name: string, lat: number, lng: number): Promise<{ title: string; url: string; tips: Tip[] } | null> {
  let fallback: { title: string; url: string; tips: Tip[] } | null = null
  for (const lang of ['fr', 'en']) {
    const byName = await api(lang, `action=query&list=prefixsearch&pssearch=${encodeURIComponent(name)}&pslimit=1`)
    const near = byName.query?.prefixsearch?.[0]
      ? null
      : await api(lang, `action=query&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=20000&gslimit=1`)
    const title: string | undefined = byName.query?.prefixsearch?.[0]?.title ?? near?.query?.geosearch?.[0]?.title
    if (!title) continue
    const page = await api(lang, `action=parse&page=${encodeURIComponent(title)}&prop=wikitext&redirects=1`)
    const tips = parseTips(page.parse?.wikitext?.['*'] ?? '')
    const guide = { title: page.parse?.title ?? title, url: `https://${lang}.wikivoyage.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, tips }
    if (tips.length >= 3) return guide
    if (!fallback || tips.length > fallback.tips.length) fallback = guide
  }
  return fallback
}
