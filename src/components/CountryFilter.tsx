import { flag } from '../geo'
import { useStore } from '../store'
import { countriesOf } from '../trip'

/** Vue d'ensemble ou vue d'un seul pays ; s'applique à tous les onglets. */
export function CountryFilter() {
  const { trip, country, setCountry } = useStore()
  const cs = countriesOf(trip.steps)
  if (cs.length < 2) return null
  return (
    <div className="countries" role="group" aria-label="Vue par pays">
      <button className={country === null ? 'on' : ''} onClick={() => setCountry(null)}>
        🌍 Tout le voyage
      </button>
      {cs.map((c) => (
        <button key={c.name} className={country === c.name ? 'on' : ''} onClick={() => setCountry(c.name)}>
          {flag(c.code)} {c.name || 'Pays inconnu'}
        </button>
      ))}
    </div>
  )
}
