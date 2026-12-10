import { fmtDuration } from '../geo'
import { transportLinks } from '../info'
import { Photos } from './Photos'
import { PlaceSearch } from './PlaceSearch'
import { useStore } from '../store'
import { MODES, type Leg, type Lodging, type Mode, type Ticket } from '../types'

export function StepEditor({ legs }: { legs: (Leg | null)[] }) {
  const { trip, selectedId, select, updateStep, removeStep, setTrip } = useStore()
  const index = trip.steps.findIndex((s) => s.id === selectedId)
  const step = trip.steps[index]
  if (!step) return null
  const leg = legs[index]
  const up = (patch: Parameters<typeof updateStep>[1]) => updateStep(step.id, patch)
  const t: Ticket = step.ticket ?? { booked: false }
  const tk = (patch: Partial<Ticket>) => up({ ticket: { ...t, ...patch } })
  const lo: Lodging = step.lodging ?? { booked: false }
  const lg = (patch: Partial<Lodging>) => up({ lodging: { ...lo, ...patch } })
  const from = index > 0 ? trip.steps[index - 1] : trip.origin
  const num = (v: string) => (v === '' || isNaN(+v) ? undefined : +v)

  return (
    <section className="editor">
      <div className="editor-head">
        <span className="num">{index + 1}</span>
        <h2>Modifier l'étape</h2>
        <button onClick={() => select(null)} aria-label="Fermer">
          ✕
        </button>
      </div>
      <label>
        Nom
        <input value={step.name} onChange={(e) => up({ name: e.target.value })} />
      </label>
      <label>
        Pays
        <input value={step.country} onChange={(e) => up({ country: e.target.value })} />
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
      <div className="hint">Vous pouvez aussi déplacer le repère directement sur la carte.</div>
      <label>
        Nuits sur place
        <input type="number" min={0} value={step.nights} onChange={(e) => up({ nights: Math.max(0, Math.round(num(e.target.value) ?? 0)) })} />
      </label>
      {
        <fieldset>
          <legend>{index > 0 ? `Transport depuis ${from!.name}` : 'Arrivée à la première étape'}</legend>
          {index === 0 &&
            (trip.origin ? (
              <p>
                Depuis <b>{trip.origin.name}</b>{' '}
                <button onClick={() => setTrip({ origin: undefined })}>Changer</button>
              </p>
            ) : (
              <PlaceSearch
                placeholder="Ville de départ (ex. Paris)…"
                onPick={(p) => setTrip({ origin: { name: p.name.replace(/ \(.*\)$/, ''), lat: p.lat, lng: p.lng } })}
              />
            ))}
          <select value={step.mode} onChange={(e) => up({ mode: e.target.value as Mode })}>
            {Object.entries(MODES).map(([k, m]) => (
              <option key={k} value={k}>
                {m.icon} {m.label}
              </option>
            ))}
          </select>
          {leg && (
            <p>
              {Math.round(leg.km)} km · {fmtDuration(leg.minutes)}
              {step.durationOverrideMin == null && ' (estimation)'}
              {!leg.routed && MODES[step.mode].road && ' · à vol d’oiseau, tracé routier indisponible'}
            </p>
          )}
          <label>
            Durée réelle en minutes (facultatif)
            <input
              type="number"
              min={0}
              placeholder="laisser vide pour l'estimation"
              value={step.durationOverrideMin ?? ''}
              onChange={(e) => up({ durationOverrideMin: num(e.target.value) })}
            />
          </label>
          {from && (
            <div className="links">
              Vrais trajets et horaires :
              {transportLinks(from, step).map((l) => (
                <a key={l.label} href={l.url} target="_blank" rel="noreferrer">
                  {l.label} ↗
                </a>
              ))}
            </div>
          )}
        </fieldset>
      }
      {
        <fieldset>
          <legend>Billet / réservation</legend>
          <label className="check">
            <input type="checkbox" checked={t.booked} onChange={(e) => tk({ booked: e.target.checked })} />
            Billet réservé
          </label>
          <label>
            Départ
            <input type="datetime-local" value={t.departAt ?? ''} onChange={(e) => tk({ departAt: e.target.value || undefined })} />
          </label>
          <label>
            Compagnie
            <input value={t.operator ?? ''} onChange={(e) => tk({ operator: e.target.value })} />
          </label>
          <label>
            Référence de réservation
            <input value={t.ref ?? ''} onChange={(e) => tk({ ref: e.target.value })} />
          </label>
          <div className="two">
            <label>
              Prix
              <input type="number" min={0} step="0.01" value={t.price ?? ''} onChange={(e) => tk({ price: num(e.target.value) })} />
            </label>
            <label>
              Devise
              <input value={t.currency ?? ''} placeholder="USD" onChange={(e) => tk({ currency: e.target.value.toUpperCase() })} />
            </label>
          </div>
          <label>
            Lien du billet ou du site de réservation
            <input type="url" placeholder="https://…" value={t.url ?? ''} onChange={(e) => tk({ url: e.target.value })} />
          </label>
          {t.url && /^https?:\/\//.test(t.url) && (
            <a href={t.url} target="_blank" rel="noreferrer">
              Ouvrir le billet ↗
            </a>
          )}
        </fieldset>
      }
      <fieldset>
        <legend>Hébergement</legend>
        <label>
          Nom
          <input value={lo.name ?? ''} onChange={(e) => lg({ name: e.target.value })} />
        </label>
        <label>
          Adresse
          <input value={lo.address ?? ''} onChange={(e) => lg({ address: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={lo.booked} onChange={(e) => lg({ booked: e.target.checked })} />
          Hébergement réservé
        </label>
        <label>
          Référence de réservation
          <input value={lo.ref ?? ''} onChange={(e) => lg({ ref: e.target.value })} />
        </label>
        <div className="two">
          <label>
            Prix par nuit
            <input type="number" min={0} step="0.01" value={lo.pricePerNight ?? ''} onChange={(e) => lg({ pricePerNight: num(e.target.value) })} />
          </label>
          <label>
            Devise
            <input value={lo.currency ?? ''} placeholder="USD" onChange={(e) => lg({ currency: e.target.value.toUpperCase() })} />
          </label>
        </div>
        {lo.pricePerNight != null && step.nights > 0 && (
          <p>
            Total : {(lo.pricePerNight * step.nights).toFixed(2)} {lo.currency} pour {step.nights} {step.nights > 1 ? 'nuits' : 'nuit'}
          </p>
        )}
        <label>
          Lien de la réservation
          <input type="url" placeholder="https://…" value={lo.url ?? ''} onChange={(e) => lg({ url: e.target.value })} />
        </label>
        {lo.url && /^https?:\/\//.test(lo.url) && (
          <a href={lo.url} target="_blank" rel="noreferrer">
            Ouvrir la réservation ↗
          </a>
        )}
      </fieldset>
      <Photos step={step} />
      <label>
        Notes
        <textarea rows={5} value={step.notes} onChange={(e) => up({ notes: e.target.value })} />
      </label>
      <button
        className="danger"
        onClick={() => confirm(`Supprimer l'étape « ${step.name} » ?`) && removeStep(step.id)}
      >
        Supprimer l'étape
      </button>
    </section>
  )
}
