import * as maplibregl from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import { adviceUrl, getCountry, getPois, getRates, getWiki, wikivoyageUrl, type CountryInfo, type Poi, type Wiki } from '../info'
import { Flag } from '../countries'
import { useStore } from '../store'
import { countriesOf } from '../trip'
import type { Step } from '../types'
import { wishKind } from './WishForm'

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: n > 100 ? 0 : 2 })

export function InfoView() {
  const { trip, country } = useStore()
  const countries = countriesOf(trip).filter((c) => !country || c.name === country)
  const steps = countries.flatMap((c) => c.steps)
  const [activeId, setActiveId] = useState<string>()
  const active = steps.find((s) => s.id === activeId) ?? steps[0]
  const [rates, setRates] = useState<Record<string, number>>()
  useEffect(() => {
    getRates().then(setRates).catch(() => {})
  }, [])

  return (
    <div className="page info">
      <h2>Infos utiles{country && ` · ${country}`}</h2>
      <p className="hint">Informations récupérées sur internet (pays, taux de change du jour, Wikipédia). À vérifier avant le départ.</p>
      <div className="country-cards">
        {countries.map((c) => (
          <Country key={c.name} name={c.name} code={c.code} rates={rates} />
        ))}
      </div>
      <MyList steps={steps} />
      <h3>Découvrir autour des étapes</h3>
      <div className="info-split">
        <div className="step-cards">
          {steps.map((s) => (
            <StepCard key={s.id} step={s} index={trip.steps.indexOf(s)} active={s.id === active?.id} onClick={() => {
                setActiveId(s.id)
                // sur téléphone le panneau est sous la liste : on y descend
                if (window.matchMedia('(max-width: 900px)').matches) setTimeout(() => document.querySelector('.places')?.scrollIntoView({ behavior: 'smooth' }), 50)
              }} />
          ))}
        </div>
        {active && <Places key={active.id} step={active} />}
      </div>
    </div>
  )
}

/** Tout ce qui a été ajouté au voyage, quelle que soit l'étape. */
function MyList({ steps }: { steps: Step[] }) {
  const { select, updateStep } = useStore()
  const filled = steps.filter((s) => s.wishlist?.length)
  return (
    <section className="my-list">
      <h3>Ma liste : à voir, à faire</h3>
      {filled.length === 0 && <p className="hint">Rien d'ajouté pour l'instant. Les lieux et activités ajoutés dans les étapes apparaîtront ici.</p>}
      {filled.map((s) => (
        <div key={s.id}>
          <h4>{s.name}</h4>
          <ul className="wishes">
            {s.wishlist!.map((w) => (
              <li key={w.id}>
                <div className={w.done ? 'done' : ''}>
                  {wishKind(w) === 'activity' ? '🎯' : '📍'} {w.name}
                  <small>{w.address ?? ''}{w.lat == null ? ' (pas sur la carte)' : ''}</small>
                </div>
                <button onClick={() => select(s.id, 'todo')} aria-label={`Ouvrir ${w.name} dans l'étape`}>
                  Ouvrir
                </button>
                <button onClick={() => updateStep(s.id, { wishlist: s.wishlist!.filter((x) => x.id !== w.id) })} aria-label={`Retirer ${w.name}`}>
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function Country({ name, code, rates }: { name: string; code?: string; rates?: Record<string, number> }) {
  const [info, setInfo] = useState<CountryInfo>()
  useEffect(() => {
    if (code) getCountry(code).then(setInfo).catch(() => {})
  }, [code])
  const rate = info?.currency && rates?.[info.currency]
  const usd = rates?.USD
  return (
    <section className="country-card">
      <h3>
        <Flag code={code} /> {name || 'Pays inconnu'}
      </h3>
      <div className="facts">
        <div>
          <small>Capitale</small>
          {info?.capital ?? '…'}
        </div>
        <div>
          <small>Langues</small>
          {info?.languages.join(', ') ?? '…'}
        </div>
        <div>
          <small>Monnaie</small>
          {info?.currency ?? '…'}
          {rate && <em>1 € = {fmt(rate)} {info!.currency}</em>}
          {rate && usd && info!.currency !== 'USD' && <em>1 $ = {fmt(rate / usd)} {info!.currency}</em>}
        </div>
        <div>
          <small>Indicatif</small>
          {info ? `+${info.phone}` : '…'}
        </div>
      </div>
      {name && (
        <p className="links">
          <a href={adviceUrl(name)} target="_blank" rel="noreferrer">
            Conseils aux voyageurs (France Diplomatie) ↗
          </a>
          <a href={wikivoyageUrl(name)} target="_blank" rel="noreferrer">
            Guide Wikivoyage ↗
          </a>
        </p>
      )}
    </section>
  )
}

function StepCard({ step, index, active, onClick }: { step: Step; index: number; active: boolean; onClick: () => void }) {
  const [w, setW] = useState<Wiki | null | 'error'>()
  useEffect(() => {
    let live = true
    getWiki(step.name)
      .then((x) => live && setW(x))
      .catch(() => live && setW('error'))
    return () => {
      live = false
    }
  }, [step.name])
  const ok = w && w !== 'error' ? w : undefined
  return (
    <article className={active ? 'on' : ''} onClick={onClick}>
      {ok?.thumb && <img src={ok.thumb} alt="" />}
      <div>
        <h4>
          <span className="num">{index + 1}</span> {step.name}
        </h4>
        {w === undefined && <p className="hint">Chargement…</p>}
        {w === null && <p className="hint">Pas d'article Wikipédia trouvé pour ce nom.</p>}
        {w === 'error' && <p className="hint">Wikipédia ne répond pas pour le moment.</p>}
        {ok && (
          <p>
            {ok.extract}{' '}
            <a href={ok.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              Wikipédia ↗
            </a>
          </p>
        )}
      </div>
    </article>
  )
}

function Places({ step }: { step: Step }) {
  const updateStep = useStore((s) => s.updateStep)
  const [pois, setPois] = useState<Poi[] | 'error'>()
  const [hover, setHover] = useState<string>()
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const wishes = step.wishlist ?? []
  const saved = (p: Poi) => wishes.some((w) => w.url === p.url)

  useEffect(() => {
    let live = true
    getPois(step.lat, step.lng)
      .then((x) => live && setPois(x))
      .catch(() => live && setPois('error'))
    return () => {
      live = false
    }
  }, [step.lat, step.lng])

  useEffect(() => {
    const m = new maplibregl.Map({ container: el.current!, style: 'https://tiles.openfreemap.org/styles/liberty', center: [step.lng, step.lat], zoom: 11 })
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left')
    map.current = m
    return () => m.remove()
  }, [step.lat, step.lng])

  const list = Array.isArray(pois) ? pois : []
  useEffect(() => {
    const m = map.current
    if (!m) return
    const home = document.createElement('div')
    home.className = 'marker selected'
    home.textContent = '★'
    home.title = step.name
    const ms = [new maplibregl.Marker({ element: home }).setLngLat([step.lng, step.lat]).addTo(m)]
    const b = new maplibregl.LngLatBounds([step.lng, step.lat], [step.lng, step.lat])
    list.forEach((p, i) => {
      const d = document.createElement('div')
      d.className = `marker poi ${hover === p.id ? 'hover' : ''} ${saved(p) ? 'saved' : ''}`
      d.textContent = String(i + 1)
      d.title = p.title
      d.onmouseenter = () => setHover(p.id)
      ms.push(new maplibregl.Marker({ element: d }).setLngLat([p.lng, p.lat]).addTo(m))
      b.extend([p.lng, p.lat])
    })
    if (list.length && !hover) m.fitBounds(b, { padding: 40, maxZoom: 14, animate: false })
    return () => ms.forEach((x) => x.remove())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pois, hover, wishes.length])

  const toggle = (p: Poi) =>
    updateStep(step.id, {
      wishlist: saved(p) ? wishes.filter((w) => w.url !== p.url) : [...wishes, { id: crypto.randomUUID(), name: p.title, lat: p.lat, lng: p.lng, url: p.url, kind: 'place', done: false }],
    })

  return (
    <section className="places">
      <h4>Autour de {step.name}</h4>
      <div className="mini-map" ref={el} />
      {pois === undefined && <p className="hint">Recherche des lieux à visiter…</p>}
      {pois === 'error' && <p className="hint">Wikipédia ne répond pas pour le moment : réessayez dans quelques minutes.</p>}
      {Array.isArray(pois) && pois.length === 0 && <p className="hint">Aucun lieu répertorié dans un rayon de 10 km.</p>}
      {list.length > 0 && <p className="hint">Lieux répertoriés par Wikipédia dans un rayon de 10 km. ☆ les ajoute à la liste « À voir, à faire » de l'étape.</p>}
      <ol>
        {list.map((p, i) => (
          <li key={p.id} className={hover === p.id ? 'hover' : ''} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(undefined)}>
            <span className="num">{i + 1}</span>
            {p.thumb && <img src={p.thumb} alt="" />}
            <div>
              <a href={p.url} target="_blank" rel="noreferrer">
                {p.title}
              </a>
              {p.desc && <small>{p.desc}</small>}
            </div>
            <button className={saved(p) ? 'on' : ''} onClick={() => toggle(p)} aria-label={saved(p) ? `Retirer ${p.title} de la liste` : `Ajouter ${p.title} à la liste`}>
              {saved(p) ? '★' : '☆'}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
