import { useEffect, useState } from 'react'
import { searchPlaces, type Place } from '../geo'

export function PlaceSearch({ placeholder, onPick, countryCode }: { placeholder: string; onPick: (p: Place) => void; countryCode?: string }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults(null)
      return
    }
    let live = true
    const t = setTimeout(() => {
      setError(false)
      searchPlaces(
        q,
        (r) => live && setResults(r),
        () => live && setError(true),
        countryCode,
      )
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, countryCode])

  return (
    <div className="search">
      <input placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <div className="hint">Recherche indisponible pour le moment.</div>}
      {results && (
        <ul>
          {results.length === 0 && <li className="hint">Aucun résultat</li>}
          {results.map((p, i) => (
            <li key={i}>
              <button
                onClick={() => {
                  onPick(p)
                  setQ('')
                }}
              >
                <b>{p.name}</b> <span>{p.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
