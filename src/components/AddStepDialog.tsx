import { useEffect, useState } from 'react'
import { ALL_COUNTRIES, Flag } from '../countries'
import { fmtDate, type Place } from '../geo'
import { defaultPosition, useStore } from '../store'
import { arrivals, countriesOf, dayDate } from '../trip'
import { MODES, type Mode } from '../types'
import { PlaceSearch } from './PlaceSearch'

/** Ajout d'une étape : pays, ville, durée, puis place dans l'itinéraire avec l'effet sur les dates. */
export function AddStepDialog({ onClose }: { onClose: () => void }) {
  const { trip, country, addStep } = useStore()
  const mine = countriesOf(trip)
  const [code, setCode] = useState(mine.find((c) => c.name === country)?.code ?? mine[mine.length - 1]?.code ?? '')
  const [place, setPlace] = useState<Place>()
  const [nights, setNights] = useState(2)
  const [mode, setMode] = useState<Mode>('bus')
  const name = ALL_COUNTRIES.find((c) => c.code === code)?.name ?? ''
  const suggested = defaultPosition(trip.steps, { country: name, countryCode: code })
  const [at, setAt] = useState(suggested)
  useEffect(() => setAt(suggested), [suggested])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const arr = arrivals(trip.steps)
  const total = trip.steps.reduce((n, s) => n + s.nights, 0)
  const day = at < trip.steps.length ? arr[at] : total
  const after = trip.steps.length - at
  // La position choisie coupe-t-elle un pays en deux, ou éloigne-t-elle la ville de son pays ?
  const same = (i: number) => trip.steps[i]?.countryCode === code
  const prev = trip.steps[at - 1]
  const next = trip.steps[at]
  const splits = prev && next && prev.countryCode === next.countryCode && prev.countryCode !== code
  const apart = trip.steps.some((_, i) => same(i)) && !same(at - 1) && !same(at)

  const submit = () => {
    if (!place) return
    addStep({ name: place.name.replace(/ \(.*\)$/, ''), country: name || place.country, countryCode: code || place.countryCode, lat: place.lat, lng: place.lng }, { nights, mode, at })
    onClose()
  }

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="modal small" role="dialog" aria-label="Ajouter une étape">
        <div className="modal-head">
          <div className="title">
            <h2>Ajouter une étape</h2>
          </div>
          <button onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="modal-body add-dialog">
          <label>
            1. Pays
            <select
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setPlace(undefined)
              }}
            >
              <optgroup label="Pays du voyage">
                {mine.filter((c) => c.code).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Autre pays">
                {ALL_COUNTRIES.filter((c) => !mine.some((m) => m.code === c.code)).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <div className="field">
            <span>2. Ville ou lieu</span>
            {place ? (
              <p className="picked">
                <Flag code={code} /> <b>{place.name}</b> <small>{place.detail}</small>
                <button onClick={() => setPlace(undefined)}>Changer</button>
              </p>
            ) : (
              <PlaceSearch countryCode={code || undefined} placeholder={`Chercher une ville${name ? ` : ${name}` : ''}…`} onPick={setPlace} />
            )}
          </div>

          <div className="field">
            <span>3. Durée sur place</span>
            <div className="nights big">
              <button onClick={() => setNights(Math.max(0, nights - 1))} aria-label="Une nuit de moins">
                −
              </button>
              <span>
                {nights} {nights > 1 ? 'nuits' : 'nuit'}
              </span>
              <button onClick={() => setNights(nights + 1)} aria-label="Une nuit de plus">
                +
              </button>
              {nights === 0 && <small>simple passage, sans nuit</small>}
            </div>
          </div>

          <label>
            4. Place dans l'itinéraire
            <select value={at} onChange={(e) => setAt(+e.target.value)}>
              <option value={0}>En tout premier{suggested === 0 ? ' (conseillé)' : ''}</option>
              {trip.steps.map((s, i) => (
                <option key={s.id} value={i + 1}>
                  Après {i + 1}. {s.name} ({s.country}){suggested === i + 1 ? ' (conseillé)' : ''}
                </option>
              ))}
            </select>
          </label>

          {at > 0 && (
            <div className="field">
              <span>Transport depuis {prev.name}</span>
              <div className="modes">
                {Object.entries(MODES).map(([k, m]) => (
                  <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k as Mode)}>
                    <span>{m.icon}</span>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="impact">
            <b>Ce que ça change</b>
            <ul>
              <li>
                Arrivée le {fmtDate(dayDate(trip, day))}, départ le {fmtDate(dayDate(trip, day + nights))}
              </li>
              {after > 0 && nights > 0 && (
                <li>
                  Les {after} étape{after > 1 ? 's' : ''} suivante{after > 1 ? 's sont décalées' : ' est décalée'} de {nights} jour{nights > 1 ? 's' : ''} ({next.name} : arrivée le{' '}
                  {fmtDate(dayDate(trip, day + nights))} au lieu du {fmtDate(dayDate(trip, day))})
                </li>
              )}
              {nights > 0 && (
                <li>
                  Fin du voyage le {fmtDate(dayDate(trip, total + nights))} au lieu du {fmtDate(dayDate(trip, total))}
                </li>
              )}
              {at === 0 && trip.steps.length > 0 && <li>{trip.steps[0].name} n'est plus la première étape : son transport d'arrivée partira de la nouvelle étape.</li>}
            </ul>
            {splits && (
              <p className="warn">
                Attention : cette place coupe {prev.country} en deux (entre {prev.name} et {next.name}).
              </p>
            )}
            {!splits && apart && <p className="warn">Attention : cette place sépare la ville des autres étapes de {name}.</p>}
          </div>
        </div>
        <div className="modal-foot">
          <button onClick={onClose}>Annuler</button>
          <span className="hint">{!place && 'Choisissez une ville pour continuer.'}</span>
          <button className="add-step inline-btn" disabled={!place} onClick={submit}>
            Ajouter l'étape
          </button>
        </div>
      </section>
    </div>
  )
}
