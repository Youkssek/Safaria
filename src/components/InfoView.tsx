import { useEffect, useState } from 'react'
import { flag } from '../geo'
import { adviceUrl, getCountry, getRates, getWiki, wikivoyageUrl, type CountryInfo, type Wiki } from '../info'
import { useStore } from '../store'
import type { Step } from '../types'

export function InfoView() {
  const steps = useStore((s) => s.trip.steps)
  const countries: { name: string; code?: string; steps: Step[] }[] = []
  for (const s of steps) {
    let c = countries.find((x) => x.name === s.country)
    if (!c) countries.push((c = { name: s.country, code: s.countryCode, steps: [] }))
    c.steps.push(s)
  }
  const [rates, setRates] = useState<Record<string, number>>()
  useEffect(() => {
    getRates().then(setRates).catch(() => {})
  }, [])

  return (
    <div className="page">
      <h2>Infos utiles</h2>
      <p className="hint">Informations récupérées sur internet : pays, taux de change du jour, Wikipédia. À vérifier avant le départ.</p>
      {countries.map((c) => (
        <Country key={c.name} {...c} rates={rates} />
      ))}
    </div>
  )
}

function Country({ name, code, steps, rates }: { name: string; code?: string; steps: Step[]; rates?: Record<string, number> }) {
  const [info, setInfo] = useState<CountryInfo>()
  useEffect(() => {
    if (code) getCountry(code).then(setInfo).catch(() => {})
  }, [code])
  const rate = info?.currency && rates?.[info.currency]
  const usd = rates?.USD
  return (
    <section className="country-card">
      <h3>
        {flag(code)} {name || 'Pays inconnu'}
      </h3>
      {info && (
        <dl>
          <dt>Capitale</dt>
          <dd>{info.capital}</dd>
          <dt>Langues</dt>
          <dd>{info.languages.join(', ')}</dd>
          <dt>Monnaie</dt>
          <dd>
            {info.currency}
            {rate && ` · 1 € = ${fmt(rate)} ${info.currency}`}
            {rate && usd && info.currency !== 'USD' && ` · 1 $ = ${fmt(rate / usd)} ${info.currency}`}
          </dd>
          <dt>Indicatif</dt>
          <dd>+{info.phone}</dd>
        </dl>
      )}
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
      <div className="wikis">
        {steps.map((s) => (
          <StepWiki key={s.id} step={s} />
        ))}
      </div>
    </section>
  )
}

function StepWiki({ step }: { step: Step }) {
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
  return (
    <article>
      {w && w !== 'error' && w.thumb && <img src={w.thumb} alt="" />}
      <div>
        <h4>{step.name}</h4>
        {w === undefined && <p className="hint">Chargement…</p>}
        {w === null && <p className="hint">Pas d'article Wikipédia trouvé pour ce nom.</p>}
        {w === 'error' && <p className="hint">Wikipédia ne répond pas pour le moment.</p>}
        {w && w !== 'error' && (
          <p>
            {w.extract}{' '}
            <a href={w.url} target="_blank" rel="noreferrer">
              Wikipédia : {w.title} ↗
            </a>
          </p>
        )}
      </div>
    </article>
  )
}

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: n > 100 ? 0 : 2 })
