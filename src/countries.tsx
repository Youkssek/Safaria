const names = new Intl.DisplayNames(['fr'], { type: 'region', fallback: 'none' })
const SKIP = new Set(['EU', 'UN', 'EZ', 'ZZ', 'XA', 'XB', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'QO', 'CQ'])

/** Nom français officiel d'un pays d'après son code ISO : une seule orthographe par pays. */
export function countryName(code?: string): string | undefined {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return undefined
  try {
    return names.of(code.toUpperCase()) ?? undefined
  } catch {
    return undefined
  }
}

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const ALL_COUNTRIES = [...A]
  .flatMap((a) => [...A].map((b) => a + b))
  .filter((c) => !SKIP.has(c) && countryName(c))
  .map((code) => ({ code, name: countryName(code)! }))
  .sort((x, y) => x.name.localeCompare(y.name, 'fr'))

/** Aligne le nom du pays sur son code (« Vietnam » et « Viêt Nam » deviennent le même pays). */
export function normalizeCountry<T extends { country: string; countryCode?: string }>(x: T): T {
  const code = x.countryCode?.toUpperCase()
  return { ...x, countryCode: code, country: countryName(code) ?? x.country }
}

/** Drapeau en image : les drapeaux en caractères ne s'affichent pas sous Windows. */
export function Flag({ code }: { code?: string }) {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return <span className="flag none" aria-hidden />
  return <img className="flag" src={`https://flagcdn.com/w40/${code.toLowerCase()}.png`} alt="" />
}
