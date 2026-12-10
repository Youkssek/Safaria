import { useEffect, useState } from 'react'
import { fmtDate } from '../geo'
import { Flag } from '../countries'
import { useStore } from '../store'
import { arrivals, dayDate, daysBetween, isoDate, stepColor, stepTint } from '../trip'

const WEEK = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

export function CalendarView() {
  const { trip, updateStep, setTrip, select } = useStore()
  const arr = arrivals(trip.steps)
  const total = trip.steps.reduce((n, s) => n + s.nights, 0)
  const [drag, setDrag] = useState<{ id: string; arr: number } | null>(null)

  // Glisser la poignée de fin de séjour pour allonger ou raccourcir.
  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-day]')
      if (cell) updateStep(drag.id, { nights: Math.max(1, +cell.dataset.day! - drag.arr + 1) })
    }
    const stop = () => setDrag(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
  }, [drag, updateStep])

  const start = dayDate(trip, 0)
  const end = dayDate(trip, total)
  const months: Date[] = []
  for (let m = new Date(start.getFullYear(), start.getMonth(), 1, 12); m <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12)) months.push(m)

  const cell = (date: Date) => {
    const idx = daysBetween(trip.startDate, isoDate(date))
    if (idx < 0 || idx > total) return <div key={idx} className="day out">{date.getDate()}</div>
    const si = trip.steps.findIndex((s, i) => s.nights > 0 && arr[i] <= idx && idx < arr[i] + s.nights)
    const s = trip.steps[si]
    const arriving = trip.steps.map((x, i) => ({ x, i })).filter(({ i }) => arr[i] === idx)
    const lastNight = s && idx === arr[si] + s.nights - 1
    return (
      <div
        key={idx}
        data-day={idx}
        className={`day in ${s ? '' : 'end'}`}
        style={s ? { background: stepTint(si), borderColor: stepColor(si) } : undefined}
        onClick={() => s && !drag && select(s.id)}
        title={s ? `${s.name} — cliquer pour ouvrir` : 'Fin du voyage'}
      >
        <span className="d">{date.getDate()}</span>
        {arriving.map(({ x, i }) => (
          <span key={x.id} className="chip" style={{ background: stepColor(i) }}>
            {i + 1}. {x.name}
            {x.nights === 0 && ' (passage)'}
          </span>
        ))}
        {idx === total && <span className="chip endchip">Fin du voyage</span>}
        {lastNight && (
          <span
            className="handle"
            title="Glisser pour changer la date de départ de cette étape"
            style={{ background: stepColor(si) }}
            onPointerDown={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDrag({ id: s.id, arr: arr[si] })
            }}
            onClick={(e) => e.stopPropagation()}
          >
            ⇔
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="page calendar-page">
      <div className="cal-list">
        <h2>Calendrier</h2>
        <p className="hint">Changez une date de départ ou le nombre de nuits : les étapes suivantes se décalent toutes seules. Dans le calendrier, glissez la poignée ⇔ en fin de séjour.</p>
        <table>
          <thead>
            <tr>
              <th>Étape</th>
              <th>Arrivée</th>
              <th>Nuits</th>
              <th>Départ</th>
            </tr>
          </thead>
          <tbody>
            {trip.steps.map((s, i) => {
              const a = isoDate(dayDate(trip, arr[i]))
              return (
                <tr key={s.id}>
                  <th onClick={() => select(s.id)}>
                    <span className="num" style={{ background: stepColor(i) }}>{i + 1}</span> <Flag code={s.countryCode} /> {s.name}
                  </th>
                  <td data-label="Arrivée">
                    {i === 0 ? (
                      <input type="date" value={trip.startDate} onChange={(e) => e.target.value && setTrip({ startDate: e.target.value })} aria-label="Date de départ du voyage" />
                    ) : (
                      fmtDate(dayDate(trip, arr[i]))
                    )}
                  </td>
                  <td data-label="Nuits">
                    <div className="nights">
                      <button onClick={() => updateStep(s.id, { nights: Math.max(0, s.nights - 1) })} aria-label="Une nuit de moins">−</button>
                      <span>{s.nights}</span>
                      <button onClick={() => updateStep(s.id, { nights: s.nights + 1 })} aria-label="Une nuit de plus">+</button>
                    </div>
                  </td>
                  <td data-label="Départ">
                    <input
                      type="date"
                      min={a}
                      value={isoDate(dayDate(trip, arr[i] + s.nights))}
                      onChange={(e) => e.target.value && updateStep(s.id, { nights: Math.max(0, daysBetween(a, e.target.value)) })}
                      aria-label={`Date de départ de ${s.name}`}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className={`months ${drag ? 'dragging' : ''}`}>
        {months.map((m) => {
          const lead = (m.getDay() + 6) % 7
          const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
          return (
            <section key={m.toISOString()}>
              <h3>{m.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3>
              <div className="grid">
                {WEEK.map((w) => (
                  <div key={w} className="wd">{w}</div>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                  <div key={'b' + i} />
                ))}
                {Array.from({ length: n }, (_, i) => cell(new Date(m.getFullYear(), m.getMonth(), i + 1, 12)))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
