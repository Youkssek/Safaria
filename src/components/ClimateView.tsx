import { useEffect, useState } from 'react'
import { RATINGS, getClimate, rate, type MonthClimate } from '../climate'
import { addDays } from '../geo'
import { Flag } from '../countries'
import { useStore } from '../store'

const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']

export function ClimateView() {
  const { trip, select, country } = useStore()
  const [data, setData] = useState<Record<string, MonthClimate[] | 'error'>>({})

  const sig = trip.steps.map((s) => `${s.id}:${s.lat.toFixed(1)},${s.lng.toFixed(1)}`).join('|')
  useEffect(() => {
    let live = true
    ;(async () => {
      // l'une après l'autre, pour ménager le service gratuit
      for (const s of trip.steps) {
        const v = await getClimate(s.lat, s.lng).catch(() => 'error' as const)
        if (!live) return
        setData((d) => ({ ...d, [s.id]: v }))
      }
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  let day = 0
  return (
    <div className="page">
      <h2>Climat par étape{country && ` · ${country}`}</h2>
      <p className="hint">
        Moyennes mensuelles 2021-2025 (source : Open-Meteo). Dans chaque case : température maximale moyenne et pluie du mois. Les cases
        encadrées sont les mois où vous êtes sur place.
      </p>
      <div className="legend">
        {RATINGS.map((r) => (
          <span key={r.label} style={{ background: r.bg, color: r.fg }}>
            {r.label}
          </span>
        ))}
      </div>
      <div className="table-wrap">
        <table className="climate">
          <thead>
            <tr>
              <th>Étape</th>
              {MONTHS.map((m) => (
                <th key={m}>{m}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trip.steps.map((s, i) => {
              const from = addDays(trip.startDate, day)
              day += s.nights
              const to = addDays(trip.startDate, day)
              const stay = new Set<number>()
              for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) stay.add(d.getMonth())
              if (country && s.country !== country) return null
              const c = data[s.id]
              return (
                <tr key={s.id}>
                  <th onClick={() => select(s.id)}>
                    <span className="num">{i + 1}</span> <Flag code={s.countryCode} /> {s.name}
                  </th>
                  {!c && <td colSpan={12} className="hint">Chargement…</td>}
                  {c === 'error' && <td colSpan={12} className="hint">Données indisponibles pour le moment</td>}
                  {Array.isArray(c) &&
                    c.map((m, k) => {
                      const r = RATINGS[rate(m)]
                      return (
                        <td
                          key={k}
                          className={stay.has(k) ? 'stay' : ''}
                          style={{ background: r.bg, color: r.fg }}
                          title={`${MONTHS[k]} : ${r.label}\nMax ${m.tmax} °C, min ${m.tmin} °C\n${m.rain} mm de pluie, ${m.rainDays} jours de pluie`}
                        >
                          <b>{Math.round(m.tmax)}°</b>
                          <small>{m.rain} mm</small>
                        </td>
                      )
                    })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
