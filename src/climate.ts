export interface MonthClimate {
  tmax: number
  tmin: number
  rain: number // mm par mois
  rainDays: number // jours avec ≥ 1 mm
}

const YEARS = [2021, 2025] as const
const mem = new Map<string, Promise<MonthClimate[]>>()

/** Moyennes mensuelles sur 5 ans (2021-2025), d'après les relevés Open-Meteo. */
export function getClimate(lat: number, lng: number): Promise<MonthClimate[]> {
  const k = `safaria-climate:${lat.toFixed(1)},${lng.toFixed(1)}`
  let p = mem.get(k)
  if (!p) {
    const saved = localStorage.getItem(k)
    p = saved ? Promise.resolve(JSON.parse(saved)) : load(lat, lng).then((c) => {
          try {
            localStorage.setItem(k, JSON.stringify(c))
          } catch {}
          return c
        })
    p.catch(() => mem.delete(k))
    mem.set(k, p)
  }
  return p
}

async function load(lat: number, lng: number): Promise<MonthClimate[]> {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&start_date=${YEARS[0]}-01-01&end_date=${YEARS[1]}-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`
  const r = await fetch(url)
  if (!r.ok) throw new Error('climate ' + r.status)
  const d = (await r.json()).daily
  const nYears = YEARS[1] - YEARS[0] + 1
  const acc = Array.from({ length: 12 }, () => ({ tmax: 0, tmin: 0, rain: 0, rainDays: 0, n: 0 }))
  d.time.forEach((t: string, i: number) => {
    if (d.temperature_2m_max[i] == null) return
    const a = acc[+t.slice(5, 7) - 1]
    a.tmax += d.temperature_2m_max[i]
    a.tmin += d.temperature_2m_min[i]
    a.rain += d.precipitation_sum[i] ?? 0
    if ((d.precipitation_sum[i] ?? 0) >= 1) a.rainDays++
    a.n++
  })
  return acc.map((a) => ({
    tmax: +(a.tmax / a.n).toFixed(1),
    tmin: +(a.tmin / a.n).toFixed(1),
    rain: Math.round(a.rain / nYears),
    rainDays: Math.round(a.rainDays / nYears),
  }))
}

export const RATINGS = [
  { label: 'Favorable', bg: '#bbf7d0', fg: '#14532d' },
  { label: 'Correct', bg: '#fef08a', fg: '#713f12' },
  { label: 'Peu favorable', bg: '#fdba74', fg: '#7c2d12' },
  { label: 'Défavorable', bg: '#fca5a5', fg: '#7f1d1d' },
]

/** 0 = favorable … 3 = défavorable. Règle simple : pluie et chaleur/froid. */
export function rate(m: MonthClimate): number {
  if (m.rain > 300 || m.tmax < 0 || m.tmax > 38) return 3
  if (m.rain > 150 || m.tmax < 10 || m.tmax > 35) return 2
  if (m.rain > 60 || m.tmax < 18 || m.tmax > 32) return 1
  return 0
}
