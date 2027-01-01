import { useEffect, useState } from 'react'
import type { Tip } from '../guide'
import { getGuide, getPois, type Poi } from '../info'
import { useStore } from '../store'
import type { Step, Wish } from '../types'

type Guide = Awaited<ReturnType<typeof getGuide>>

/** Idées de lieux et d'activités pour une étape ; « + » les ajoute à la liste (et à la carte s'ils ont une position). */
export function Suggestions({ step }: { step: Step }) {
  const updateStep = useStore((s) => s.updateStep)
  const [guide, setGuide] = useState<Guide | 'error'>()
  const [pois, setPois] = useState<Poi[] | 'error'>()
  const wishes = step.wishlist ?? []
  const has = (name: string) => wishes.some((w) => w.name === name)
  const add = (w: Omit<Wish, 'id' | 'done'>) => updateStep(step.id, { wishlist: [...wishes, { ...w, id: crypto.randomUUID(), done: false }] })

  const remove = (name: string) => updateStep(step.id, { wishlist: wishes.filter((w) => w.name !== name) })

  useEffect(() => {
    let live = true
    setGuide(undefined)
    setPois(undefined)
    getGuide(step.name, step.lat, step.lng)
      .then((g) => live && setGuide(g))
      .catch(() => live && setGuide('error'))
    getPois(step.lat, step.lng)
      .then((p) => live && setPois(p))
      .catch(() => live && setPois('error'))
    return () => {
      live = false
    }
  }, [step.id, step.name, step.lat, step.lng])

  const tips = guide && guide !== 'error' ? guide.tips : []
  const group = (kind: Tip['kind'], title: string) => {
    const list = tips.filter((t) => t.kind === kind)
    if (!list.length) return null
    return (
      <>
        <h4>{title}</h4>
        <ul className="suggest">
          {list.map((t, i) => (
            <Item key={i} name={t.name} desc={t.desc} url={t.url} onMap={t.lat != null} added={has(t.name)} onRemove={() => remove(t.name)} onAdd={() => add({ name: t.name, lat: t.lat, lng: t.lng, url: t.url, kind: kind === 'do' ? 'activity' : 'place' })} />
          ))}
        </ul>
      </>
    )
  }

  return (
    <div className="suggestions">
      <h3>Suggestions</h3>
      {guide === undefined && <p className="hint">Recherche d'idées dans le guide Wikivoyage…</p>}
      {guide === 'error' && <p className="hint">Wikivoyage ne répond pas pour le moment : réessayez dans quelques minutes.</p>}
      {guide === null && <p className="hint">Pas de guide Wikivoyage trouvé pour cette étape.</p>}
      {guide && guide !== 'error' && (
        <p className="hint">
          D'après le guide Wikivoyage{' '}
          <a href={guide.url} target="_blank" rel="noreferrer">
            {guide.title} ↗
          </a>
          {tips.length === 0 && ' (il ne liste pas encore de lieux ni d’activités).'}
        </p>
      )}
      {group('do', 'Activités')}
      {group('see', 'Lieux à voir')}
      {Array.isArray(pois) && pois.length > 0 && (
        <>
          <h4>Lieux remarquables à moins de 10 km (Wikipédia)</h4>
          <ul className="suggest">
            {pois.map((p) => (
              <Item key={p.id} name={p.title} desc={p.desc} url={p.url} thumb={p.thumb} onMap added={has(p.title)} onRemove={() => remove(p.title)} onAdd={() => add({ name: p.title, lat: p.lat, lng: p.lng, url: p.url, kind: 'place' })} />
            ))}
          </ul>
        </>
      )}
      {pois === 'error' && <p className="hint">Wikipédia ne répond pas pour le moment.</p>}
    </div>
  )
}

function Item(p: { name: string; desc?: string; url?: string; thumb?: string; onMap: boolean; added: boolean; onAdd: () => void; onRemove: () => void }) {
  return (
    <li>
      {p.thumb && <img src={p.thumb} alt="" />}
      <div>
        <b>{p.name}</b> {p.onMap && <span title="Sera placé sur la carte">📍</span>}
        {p.url && (
          <a href={p.url} target="_blank" rel="noreferrer">
            ↗
          </a>
        )}
        {p.desc && <small>{p.desc}</small>}
      </div>
      <button className={p.added ? 'added' : ''} onClick={p.added ? p.onRemove : p.onAdd} aria-label={`${p.added ? 'Retirer' : 'Ajouter'} ${p.name}`}>
        {p.added ? '✓ Retirer' : '+ Ajouter'}
      </button>
    </li>
  )
}
