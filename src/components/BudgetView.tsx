import { useEffect, useState } from 'react'
import { getRates } from '../info'
import { Flag } from '../countries'
import { useStore } from '../store'
import { emptyBudget, forecast, sumLine } from '../trip'
import { CATS, type Budget, type Cat, type Expense } from '../types'

const DAILY = ['lodging', 'food', 'activities', 'misc'] as const
const DAILY_LABEL = { lodging: 'Hébergement / nuit', food: 'Nourriture / jour', activities: 'Activités / jour', misc: 'Divers / jour' }
const num = (v: string) => (v === '' || isNaN(+v) ? undefined : +v)

export function BudgetView() {
  const { trip, setTrip, select, country } = useStore()
  const b = trip.budget ?? emptyBudget()
  const set = (patch: Partial<Budget>) => setTrip({ budget: { ...b, ...patch } })
  const [rates, setRates] = useState<Record<string, number>>()
  useEffect(() => {
    getRates().then(setRates).catch(() => {})
  }, [])

  const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} ${b.currency}`
  const all = forecast(trip, rates)
  const rows = country ? all.filter((r) => r.name === country) : all
  const grand = rows.reduce((a, r) => ((a.planned += sumLine(r.totals).planned), (a.paid += sumLine(r.totals).paid), a), { planned: 0, paid: 0 })
  const nights = rows.reduce((n, r) => n + r.nights, 0)
  const foreign = [...trip.steps.flatMap((s) => [s.ticket?.currency, s.lodging?.currency, ...(s.wishlist ?? []).map((w) => w.currency)]), ...b.extras.map((e) => e.currency)].filter(
    (c) => c && c !== b.currency,
  )
  const booked = trip.steps.flatMap((s, i) => [
    ...(s.ticket?.price != null ? [{ s, i, what: `Transport vers ${s.name}`, amount: s.ticket.price, cur: s.ticket.currency, paid: s.ticket.booked }] : []),
    ...(s.lodging?.pricePerNight != null
      ? [{ s, i, what: `${s.lodging.name || 'Hébergement'} à ${s.name} (${s.nights} n.)`, amount: s.lodging.pricePerNight * s.nights, cur: s.lodging.currency, paid: s.lodging.booked }]
      : []),
    ...(s.wishlist ?? []).flatMap((w) => (w.price != null ? [{ s, i, what: `${w.name} à ${s.name}`, amount: w.price, cur: w.currency, paid: !!w.booked, tab: 'todo' as const }] : [])),
  ]).filter((x) => !country || x.s.country === country)
  const upExtra = (id: string, patch: Partial<Expense>) => set({ extras: b.extras.map((e) => (e.id === id ? { ...e, ...patch } : e)) })

  return (
    <div className="page budget">
      <h2>Dépenses prévisionnelles{country && ` · ${country}`}</h2>
      <p className="hint">
        Le prévisionnel = budgets journaliers du pays × nuits de l'itinéraire. Dès qu'un prix de billet ou d'hébergement est saisi dans une étape, il
        remplace l'estimation ; s'il est coché « réservé et payé », il passe dans « Déjà payé ».
        Les prix des activités sont comptés dans le budget activités du pays, et ne s'ajoutent que s'ils le dépassent.
      </p>
      <div className="tiles">
        <div>
          <small>Total prévu</small>
          <b>{money(grand.planned)}</b>
        </div>
        <div>
          <small>Déjà payé</small>
          <b>{money(grand.paid)}</b>
        </div>
        <div>
          <small>Reste à payer</small>
          <b>{money(grand.planned - grand.paid)}</b>
        </div>
        <div>
          <small>Par nuit ({nights} nuits)</small>
          <b>{nights ? money(grand.planned / nights) : '—'}</b>
        </div>
        {!country && (
          <div>
            <small>Enveloppe totale</small>
            <input type="number" min={0} placeholder="facultatif" value={b.total ?? ''} onChange={(e) => set({ total: num(e.target.value) })} />
            {b.total != null && (
              <span className={grand.planned > b.total ? 'over' : 'under'}>
                {grand.planned > b.total ? `Dépassement de ${money(grand.planned - b.total)}` : `Marge de ${money(b.total - grand.planned)}`}
              </span>
            )}
          </div>
        )}
        <div>
          <small>Devise du budget</small>
          <input value={b.currency} maxLength={3} onChange={(e) => set({ currency: e.target.value.toUpperCase() })} />
        </div>
      </div>
      {foreign.length > 0 && (
        <p className="hint">
          {rates ? 'Les montants en autres devises sont convertis au taux du jour.' : 'Taux de change indisponibles : les montants en autres devises ne sont pas convertis.'}
        </p>
      )}

      <h3>Budget journalier par pays</h3>
      <div className="table-wrap">
        <table className="daily">
          <thead>
            <tr>
              <th>Pays</th>
              <th>Nuits</th>
              {DAILY.map((k) => (
                <th key={k}>{DAILY_LABEL[k]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.filter((r) => r.steps.length).map((r) => (
              <tr key={r.name}>
                <th>
                  <Flag code={r.code} /> {r.name || 'Pays inconnu'}
                </th>
                <td data-label="Nuits">{r.nights}</td>
                {DAILY.map((k) => (
                  <td key={k} data-label={DAILY_LABEL[k]}>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      aria-label={`${DAILY_LABEL[k]} — ${r.name}`}
                      value={b.countries[r.name]?.[k] ?? ''}
                      onChange={(e) => set({ countries: { ...b.countries, [r.name]: { ...b.countries[r.name], [k]: num(e.target.value) } } })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Prévisionnel par pays</h3>
      <div className="table-wrap">
        <table className="results">
          <thead>
            <tr>
              <th>Pays</th>
              {Object.values(CATS).map((c) => (
                <th key={c}>{c}</th>
              ))}
              <th>Total</th>
              <th>Dont payé</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const t = sumLine(r.totals)
              return (
                <tr key={r.name}>
                  <th>
                    <Flag code={r.code} /> {r.name || 'Pays inconnu'}
                  </th>
                  {(Object.keys(CATS) as Cat[]).map((c) => (
                    <td key={c}>{money(r.totals[c].planned)}</td>
                  ))}
                  <td>
                    <b>{money(t.planned)}</b>
                  </td>
                  <td>{money(t.paid)}</td>
                </tr>
              )
            })}
          </tbody>
          {rows.length > 1 && (
            <tfoot>
              <tr>
                <th>Total</th>
                {(Object.keys(CATS) as Cat[]).map((c) => (
                  <td key={c}>{money(rows.reduce((n, r) => n + r.totals[c].planned, 0))}</td>
                ))}
                <td>
                  <b>{money(grand.planned)}</b>
                </td>
                <td>{money(grand.paid)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <h3>Billets, hébergements et activités saisis dans l'itinéraire</h3>
      {booked.length === 0 ? (
        <p className="hint">Aucun prix saisi pour l'instant. Ouvrez une étape pour renseigner un billet, un hébergement ou une activité.</p>
      ) : (
        <ul className="booked-list">
          {booked.map((x, k) => (
            <li key={k} onClick={() => select(x.s.id, 'tab' in x ? x.tab : undefined)}>
              <span className="num">{x.i + 1}</span>
              <span className="what">{x.what}</span>
              <span>
                {x.amount.toLocaleString('fr-FR')} {x.cur || b.currency}
              </span>
              <span className={x.paid ? 'paid' : 'todo'}>{x.paid ? 'Payé' : 'À payer'}</span>
            </li>
          ))}
        </ul>
      )}

      <h3>Autres dépenses</h3>
      <p className="hint">Vols, visas, assurance, vaccins, matériel, excursions… tout ce qui n'est pas rattaché à une étape.</p>
      <div className="table-wrap">
        <table className="extras">
          <tbody>
            {b.extras.filter((e) => !country || e.country === country).map((e) => (
              <tr key={e.id}>
                <td>
                  <input placeholder="Libellé" value={e.label} onChange={(ev) => upExtra(e.id, { label: ev.target.value })} />
                </td>
                <td>
                  <input type="number" min={0} placeholder="Montant" value={e.amount || ''} onChange={(ev) => upExtra(e.id, { amount: num(ev.target.value) ?? 0 })} />
                </td>
                <td>
                  <input className="cur" maxLength={3} placeholder={b.currency} value={e.currency ?? ''} onChange={(ev) => upExtra(e.id, { currency: ev.target.value.toUpperCase() })} />
                </td>
                <td>
                  <select value={e.category} onChange={(ev) => upExtra(e.id, { category: ev.target.value as Cat })}>
                    {Object.entries(CATS).map(([k, l]) => (
                      <option key={k} value={k}>{l}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <select value={e.country ?? ''} onChange={(ev) => upExtra(e.id, { country: ev.target.value || undefined })}>
                    <option value="">Hors pays</option>
                    {all.filter((r) => r.steps.length).map((r) => (
                      <option key={r.name} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <label className="check">
                    <input type="checkbox" checked={e.paid} onChange={(ev) => upExtra(e.id, { paid: ev.target.checked })} /> Payé
                  </label>
                </td>
                <td>
                  <button onClick={() => set({ extras: b.extras.filter((x) => x.id !== e.id) })} aria-label="Supprimer la dépense">✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        onClick={() => set({ extras: [...b.extras, { id: crypto.randomUUID(), label: '', amount: 0, category: 'misc', country: country ?? undefined, paid: false }] })}
      >
        + Ajouter une dépense
      </button>
    </div>
  )
}
