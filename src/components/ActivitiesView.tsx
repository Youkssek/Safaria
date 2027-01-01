import { useEffect, useState } from 'react'
import { fmtDate } from '../geo'
import { getRates } from '../info'
import { useStore } from '../store'
import { arrivals, convert, dayDate, isoDate } from '../trip'
import { WishItem } from './WishItem'

/** Tout ce qui est prévu pendant le voyage : d'abord jour par jour, puis ce qui n'a pas encore de date. */
export function ActivitiesView() {
  const { trip, country, select } = useStore()
  const currency = trip.budget?.currency ?? 'EUR'
  const [rates, setRates] = useState<Record<string, number>>()
  useEffect(() => {
    getRates().then(setRates).catch(() => {})
  }, [])

  const starts = arrivals(trip.steps)
  const steps = trip.steps.map((step, i) => ({ step, i })).filter(({ step }) => !country || step.country === country)
  const all = steps.flatMap(({ step, i }) =>
    (step.wishlist ?? []).map((w) => {
      const day = w.at?.slice(0, 10)
      const outside = !!day && (day < isoDate(dayDate(trip, starts[i])) || day > isoDate(dayDate(trip, starts[i] + step.nights)))
      return { step, w, day, outside }
    }),
  )
  const dated = all.filter((x) => x.day).sort((a, b) => a.w.at!.localeCompare(b.w.at!))
  const items = [
    ...dated.map((x) => ({ ...x, group: fmtDate(new Date(x.day + 'T12:00:00')) })),
    ...all.filter((x) => !x.day).map((x) => ({ ...x, group: `Sans date · ${x.step.name}` })),
  ]
  const sum = (l: typeof all) => l.reduce((n, { w }) => n + convert(w.price ?? 0, w.currency, currency, rates), 0)
  const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} ${currency}`
  const booked = all.filter((x) => x.w.booked)

  return (
    <div className="page activities">
      <h2>Activités{country && ` · ${country}`}</h2>
      {all.length > 0 && (
        <div className="tiles">
          <div>
            <small>Prévues</small>
            <b>{all.length}</b>
          </div>
          <div>
            <small>Réservées et payées</small>
            <b>{booked.length}</b>
          </div>
          <div>
            <small>Coût total</small>
            <b>{money(sum(all))}</b>
          </div>
          <div>
            <small>Reste à payer</small>
            <b>{money(sum(all) - sum(booked))}</b>
          </div>
        </div>
      )}
      {steps.length > 0 && (
        <select className="add-activity" aria-label="Ajouter une activité" value="" onChange={(e) => select(e.target.value, 'todo')}>
          <option value="">＋ Ajouter une activité à…</option>
          {steps.map(({ step, i }) => (
            <option key={step.id} value={step.id}>
              {i + 1}. {step.name}
            </option>
          ))}
        </select>
      )}
      {all.length === 0 && <p className="hint">Rien de prévu pour l'instant. Choisissez une étape ci-dessus : vous y trouverez aussi des suggestions.</p>}
      {/* Une seule liste à plat : une fiche ouverte le reste quand sa date change */}
      <ul className="wishes">
        {items.flatMap((x, k) => [
          ...(k === 0 || items[k - 1].group !== x.group
            ? [
                <li key={`g-${x.group}`} className="group">
                  {x.group}
                </li>,
              ]
            : []),
          <WishItem
            key={`${x.step.id}-${x.w.id}`}
            step={x.step}
            wish={x.w}
            where={`${x.step.name}${x.outside ? ' (⚠ hors des dates de l’étape)' : ''}`}
          />,
        ])}
      </ul>
    </div>
  )
}
