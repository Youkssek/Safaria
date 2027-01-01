import { useState } from 'react'
import { searchStations } from '../geo'
import type { Station } from '../types'

type Result = Awaited<ReturnType<typeof searchStations>>[number]
type City = { name: string; lat: number; lng: number; countryCode?: string }

/** Lieu précis de départ ou d'arrivée d'un trajet, cherché autour de la ville. */
export function StationField({ label, city, value, onChange, initial = '', placeholder = 'Gare, station de bus, port, aéroport…' }: { initial?: string; placeholder?: string; label: string; city: City; value?: Station; onChange: (s?: Station) => void }) {
  const [q, setQ] = useState(initial)
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle')
  const [results, setResults] = useState<Result[]>()

  const search = async () => {
    if (!q.trim() || state === 'busy') return
    setState('busy')
    setResults(undefined)
    try {
      setResults(await searchStations(q.trim(), city))
      setState('idle')
    } catch {
      setState('error')
    }
  }
  const pick = (s: Station) => {
    onChange(s)
    setQ('')
    setResults(undefined)
    setState('idle')
  }

  if (value) {
    const target = value.lat != null ? `${value.lat},${value.lng}` : `${value.name}, ${city.name}`
    return (
      <div className="wide station-field">
        <span className="lbl">
          {label} ({city.name})
        </span>
        <div className="station-picked">
          <div>
            <b>{value.name}</b>
            <small>{value.address || (value.lat == null ? 'Pas sur la carte' : '')}</small>
          </div>
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(target)}`} target="_blank" rel="noreferrer">
            Google Maps ↗
          </a>
          <button type="button" onClick={() => onChange(undefined)}>
            Changer
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="wide station-field">
      <label>
        {label} ({city.name})
        <input
          placeholder={placeholder}
          value={q}
          onChange={(e) => (setQ(e.target.value), setResults(undefined), setState('idle'))}
          onKeyDown={(e) => e.key === 'Enter' && search()}
        />
      </label>
      {q.trim() && (
        <div className="station-actions">
          <button type="button" className="primary" disabled={state === 'busy'} onClick={search}>
            {state === 'busy' ? 'Recherche…' : 'Chercher'}
          </button>
          <button type="button" onClick={() => pick({ name: q.trim() })}>
            Garder ce nom sans position
          </button>
        </div>
      )}
      {state === 'error' && <p className="hint warn">Recherche indisponible pour le moment.</p>}
      {results?.length === 0 && <p className="hint warn">Introuvable autour de {city.name}. Essayez un nom plus court, ou gardez le nom sans position.</p>}
      {!!results?.length && (
        <ul className="station-results">
          {results.map(({ km, ...s }, i) => (
            <li key={i}>
              <button type="button" onClick={() => pick(s)}>
                <b>{s.name}</b>
                <small>
                  {s.address} · à {km.toFixed(1).replace('.', ',')} km du centre
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
