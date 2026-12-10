import { ALL_COUNTRIES, Flag } from '../countries'
import { useStore } from '../store'
import { countriesOf } from '../trip'

/** Vue d'ensemble ou vue d'un seul pays ; s'applique à tous les onglets. « + » ajoute un pays. */
export function CountryFilter() {
  const { trip, country, setCountry, addCountry } = useStore()
  const cs = countriesOf(trip)
  return (
    <div className="countries" role="group" aria-label="Vue par pays">
      <button className={country === null ? 'on' : ''} onClick={() => setCountry(null)}>
        🌍 Tout le voyage
      </button>
      {cs.map((c) => (
        <button key={c.code ?? c.name} className={country === c.name ? 'on' : ''} onClick={() => setCountry(c.name)}>
          <Flag code={c.code} /> {c.name || 'Pays inconnu'}
          {c.steps.length === 0 && <small> (vide)</small>}
        </button>
      ))}
      <select
        className="add-country"
        value=""
        aria-label="Ajouter un pays"
        onChange={(e) => e.target.value && addCountry(e.target.value)}
      >
        <option value="">＋ Ajouter un pays</option>
        {ALL_COUNTRIES.filter((c) => !cs.some((x) => x.code === c.code)).map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  )
}
