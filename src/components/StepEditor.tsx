import { useEffect, useState } from 'react'
import { flag, fmtDate, fmtDuration } from '../geo'
import { transportLinks } from '../info'
import { useStore } from '../store'
import { arrivals, dayDate } from '../trip'
import { MODES, type Leg, type Lodging, type Mode, type Ticket } from '../types'
import { Photos } from './Photos'
import { Suggestions } from './Suggestions'
import { PlaceSearch } from './PlaceSearch'

const TABS = [
  ['step', 'Étape'],
  ['transport', 'Transport et billet'],
  ['lodging', 'Hébergement'],
  ['todo', 'À voir, à faire'],
  ['photos', 'Photos'],
] as const
type Tab = (typeof TABS)[number][0]

const link = (u?: string) => (u && /^https?:\/\//.test(u) ? u : undefined)

export function StepEditor({ legs }: { legs: (Leg | null)[] }) {
  const { trip, selectedId, select, updateStep, removeStep, setTrip } = useStore()
  const [tab, setTab] = useState<Tab>('step')
  const index = trip.steps.findIndex((s) => s.id === selectedId)
  const step = trip.steps[index]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && select(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [select])

  if (!step) return null
  const leg = legs[index]
  const up = (patch: Parameters<typeof updateStep>[1]) => updateStep(step.id, patch)
  const t: Ticket = step.ticket ?? { booked: false }
  const tk = (patch: Partial<Ticket>) => up({ ticket: { ...t, ...patch } })
  const lo: Lodging = step.lodging ?? { booked: false }
  const lg = (patch: Partial<Lodging>) => up({ lodging: { ...lo, ...patch } })
  const from = index > 0 ? trip.steps[index - 1] : trip.origin
  const num = (v: string) => (v === '' || isNaN(+v) ? undefined : +v)
  const day = arrivals(trip.steps)[index]
  const wishes = step.wishlist ?? []

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && select(null)}>
      <section className="modal" role="dialog" aria-label={`Étape ${step.name}`}>
        <div className="modal-head">
          <button disabled={index === 0} onClick={() => select(trip.steps[index - 1].id)} aria-label="Étape précédente">
            ‹
          </button>
          <span className="num">{index + 1}</span>
          <div className="title">
            <h2>
              {flag(step.countryCode)} {step.name}
            </h2>
            <span>
              {fmtDate(dayDate(trip, day))} → {fmtDate(dayDate(trip, day + step.nights))} · {step.nights} {step.nights > 1 ? 'nuits' : 'nuit'}
            </span>
          </div>
          <button disabled={index === trip.steps.length - 1} onClick={() => select(trip.steps[index + 1].id)} aria-label="Étape suivante">
            ›
          </button>
          <button onClick={() => select(null)} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="tabs">
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {label}
              {k === 'transport' && t.booked && ' ✓'}
              {k === 'lodging' && lo.booked && ' ✓'}
              {k === 'todo' && wishes.length > 0 && ` (${wishes.length})`}
              {k === 'photos' && !!step.photos?.length && ` (${step.photos.length})`}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {tab === 'step' && (
            <div className="form">
              <label>
                Nom
                <input value={step.name} onChange={(e) => up({ name: e.target.value })} />
              </label>
              <label>
                Pays
                <input value={step.country} onChange={(e) => up({ country: e.target.value })} />
              </label>
              <label>
                Nuits sur place
                <input type="number" min={0} value={step.nights} onChange={(e) => up({ nights: Math.max(0, Math.round(num(e.target.value) ?? 0)) })} />
              </label>
              <div className="two">
                <label>
                  Latitude
                  <input type="number" step="0.0001" value={step.lat} onChange={(e) => up({ lat: num(e.target.value) ?? step.lat })} />
                </label>
                <label>
                  Longitude
                  <input type="number" step="0.0001" value={step.lng} onChange={(e) => up({ lng: num(e.target.value) ?? step.lng })} />
                </label>
              </div>
              <label className="wide">
                Notes
                <textarea rows={7} value={step.notes} onChange={(e) => up({ notes: e.target.value })} />
              </label>
              <div className="hint wide">Le repère peut aussi être déplacé directement sur la carte.</div>
            </div>
          )}

          {tab === 'transport' && (
            <div className="form">
              <div className="wide">
                <h3>{index > 0 ? `Depuis ${from!.name}` : 'Arrivée à la première étape'}</h3>
                {index === 0 &&
                  (trip.origin ? (
                    <p>
                      Depuis <b>{trip.origin.name}</b> <button onClick={() => setTrip({ origin: undefined })}>Changer</button>
                    </p>
                  ) : (
                    <PlaceSearch
                      placeholder="Ville de départ (ex. Paris)…"
                      onPick={(p) => setTrip({ origin: { name: p.name.replace(/ \(.*\)$/, ''), lat: p.lat, lng: p.lng } })}
                    />
                  ))}
              </div>
              <div className="wide modes">
                {Object.entries(MODES).map(([k, m]) => (
                  <button key={k} className={step.mode === k ? 'on' : ''} onClick={() => up({ mode: k as Mode })}>
                    <span>{m.icon}</span>
                    {m.label}
                  </button>
                ))}
              </div>
              {leg && (
                <p className="wide">
                  <b>
                    {Math.round(leg.km)} km · {fmtDuration(leg.minutes)}
                  </b>
                  {step.durationOverrideMin == null && ' (estimation)'}
                  {!leg.routed && MODES[step.mode].road && ' · à vol d’oiseau, tracé routier indisponible'}
                </p>
              )}
              {from && (
                <div className="links wide">
                  Vrais trajets et horaires :
                  {transportLinks(from, step).map((x) => (
                    <a key={x.label} href={x.url} target="_blank" rel="noreferrer">
                      {x.label} ↗
                    </a>
                  ))}
                </div>
              )}
              <h3 className="wide">Billet</h3>
              <label className="check wide">
                <input type="checkbox" checked={t.booked} onChange={(e) => tk({ booked: e.target.checked })} />
                Billet réservé et payé
              </label>
              <label>
                Départ
                <input type="datetime-local" value={t.departAt ?? ''} onChange={(e) => tk({ departAt: e.target.value || undefined })} />
              </label>
              <label>
                Durée réelle en minutes
                <input
                  type="number"
                  min={0}
                  placeholder="vide = estimation"
                  value={step.durationOverrideMin ?? ''}
                  onChange={(e) => up({ durationOverrideMin: num(e.target.value) })}
                />
              </label>
              <label>
                Compagnie
                <input value={t.operator ?? ''} onChange={(e) => tk({ operator: e.target.value })} />
              </label>
              <label>
                Référence de réservation
                <input value={t.ref ?? ''} onChange={(e) => tk({ ref: e.target.value })} />
              </label>
              <label>
                Prix
                <input type="number" min={0} step="0.01" value={t.price ?? ''} onChange={(e) => tk({ price: num(e.target.value) })} />
              </label>
              <label>
                Devise
                <input value={t.currency ?? ''} placeholder={trip.budget?.currency ?? 'EUR'} onChange={(e) => tk({ currency: e.target.value.toUpperCase() })} />
              </label>
              <label className="wide">
                Lien du billet ou du site de réservation
                <input type="url" placeholder="https://…" value={t.url ?? ''} onChange={(e) => tk({ url: e.target.value })} />
              </label>
              {link(t.url) && (
                <a className="wide" href={link(t.url)} target="_blank" rel="noreferrer">
                  Ouvrir le billet ↗
                </a>
              )}
            </div>
          )}

          {tab === 'lodging' && (
            <div className="form">
              <label>
                Nom
                <input value={lo.name ?? ''} onChange={(e) => lg({ name: e.target.value })} />
              </label>
              <label>
                Adresse
                <input value={lo.address ?? ''} onChange={(e) => lg({ address: e.target.value })} />
              </label>
              <label className="check wide">
                <input type="checkbox" checked={lo.booked} onChange={(e) => lg({ booked: e.target.checked })} />
                Hébergement réservé et payé
              </label>
              <label>
                Prix par nuit
                <input type="number" min={0} step="0.01" value={lo.pricePerNight ?? ''} onChange={(e) => lg({ pricePerNight: num(e.target.value) })} />
              </label>
              <label>
                Devise
                <input value={lo.currency ?? ''} placeholder={trip.budget?.currency ?? 'EUR'} onChange={(e) => lg({ currency: e.target.value.toUpperCase() })} />
              </label>
              {lo.pricePerNight != null && step.nights > 0 && (
                <p className="wide">
                  Total : <b>{(lo.pricePerNight * step.nights).toFixed(2)} {lo.currency}</b> pour {step.nights} {step.nights > 1 ? 'nuits' : 'nuit'}
                </p>
              )}
              <label>
                Référence de réservation
                <input value={lo.ref ?? ''} onChange={(e) => lg({ ref: e.target.value })} />
              </label>
              <label>
                Lien de la réservation
                <input type="url" placeholder="https://…" value={lo.url ?? ''} onChange={(e) => lg({ url: e.target.value })} />
              </label>
              {link(lo.url) && (
                <a className="wide" href={link(lo.url)} target="_blank" rel="noreferrer">
                  Ouvrir la réservation ↗
                </a>
              )}
              <div className="hint wide">Sans prix saisi ici, la page Dépenses utilise le budget hébergement par nuit du pays.</div>
            </div>
          )}

          {tab === 'todo' && (
            <div>
              {wishes.length === 0 && <p className="hint">Rien pour l'instant. Ajoutez une idée ci-dessous, ou piochez dans l'onglet « Infos utiles ».</p>}
              <ul className="wishes">
                {wishes.map((w) => (
                  <li key={w.id}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={w.done}
                        onChange={(e) => up({ wishlist: wishes.map((x) => (x.id === w.id ? { ...x, done: e.target.checked } : x)) })}
                      />
                      <span className={w.done ? 'done' : ''}>{w.name}</span>
                      {w.lat != null && <span title="Affiché sur la carte">📍</span>}
                    </label>
                    {link(w.url) && (
                      <a href={link(w.url)} target="_blank" rel="noreferrer">
                        en savoir plus ↗
                      </a>
                    )}
                    <button onClick={() => up({ wishlist: wishes.filter((x) => x.id !== w.id) })} aria-label={`Retirer ${w.name}`}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              <h3>Ajouter</h3>
              <div className="add-wish">
                <div>
                  <PlaceSearch
                    placeholder="Un lieu précis (il sera placé sur la carte)…"
                    onPick={(p) =>
                      up({ wishlist: [...wishes, { id: crypto.randomUUID(), name: p.name.replace(/ \(.*\)$/, ''), lat: p.lat, lng: p.lng, done: false }] })
                    }
                  />
                </div>
                <form
                  className="inline"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const input = e.currentTarget.elements.namedItem('wish') as HTMLInputElement
                    if (!input.value.trim()) return
                    up({ wishlist: [...wishes, { id: crypto.randomUUID(), name: input.value.trim(), done: false }] })
                    input.value = ''
                  }}
                >
                  <input name="wish" placeholder="Une activité, une idée (sans position)…" />
                  <button>Ajouter</button>
                </form>
              </div>
              <Suggestions step={step} />
            </div>
          )}

          {tab === 'photos' && <Photos step={step} />}
        </div>

        <div className="modal-foot">
          <button className="danger" onClick={() => confirm(`Supprimer l'étape « ${step.name} » ?`) && removeStep(step.id)}>
            Supprimer l'étape
          </button>
          <span className="hint">Tout est enregistré automatiquement.</span>
          <button className="primary" onClick={() => select(null)}>
            Fermer
          </button>
        </div>
      </section>
    </div>
  )
}
