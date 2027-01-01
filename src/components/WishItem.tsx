import { useState } from 'react'
import { useStore } from '../store'
import type { Step, Wish } from '../types'
import { StationField } from './StationField'
import { wishKind } from './WishForm'

const when = (d: string) => new Date(d).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const link = (u?: string) => (u && /^https?:\/\//.test(u) ? u : undefined)

/** Un lieu ou une activité de l'étape, avec ses informations à déplier. */
export function WishItem({ step, wish: w, where }: { step: Step; wish: Wish; where?: string }) {
  const updateStep = useStore((s) => s.updateStep)
  const currency = useStore((s) => s.trip.budget?.currency) ?? 'EUR'
  const [open, setOpen] = useState(false)
  // Relit la liste au moment d'écrire : elle a pu changer pendant une recherche d'adresse
  const list = () => useStore.getState().trip.steps.find((s) => s.id === step.id)?.wishlist ?? []
  const up = (patch: Partial<Wish>) => updateStep(step.id, { wishlist: list().map((x) => (x.id === w.id ? { ...x, ...patch } : x)) })
  const activity = wishKind(w) === 'activity'
  const summary = [where, w.at && when(w.at), w.price != null && `${w.price.toLocaleString('fr-FR')} ${w.currency || currency}`, w.booked && 'réservé et payé ✓', w.address].filter(Boolean)

  return (
    <li className={open ? 'open' : ''}>
      <div className="wish-row">
        <input type="checkbox" checked={w.done} onChange={(e) => up({ done: e.target.checked })} aria-label={`${w.name} : fait`} />
        <div className="wish-text">
          <span className={w.done ? 'done' : ''}>
            {activity ? '🎯' : '📍'} {w.name}
          </span>
          {(summary.length > 0 || w.lat == null) && <small>{[...summary, w.lat == null && 'pas sur la carte'].filter(Boolean).join(' · ')}</small>}
          {!open && w.notes && <small className="wish-notes">{w.notes}</small>}
        </div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${open ? 'Fermer' : 'Voir'} les infos de ${w.name}`}>
          {open ? 'Fermer' : 'Infos'}
        </button>
        <button type="button" onClick={() => updateStep(step.id, { wishlist: list().filter((x) => x.id !== w.id) })} aria-label={`Retirer ${w.name}`}>
          ✕
        </button>
      </div>
      {open && (
        <div className="form wish-details">
          <label className="wide">
            Informations
            <textarea rows={4} placeholder="Horaires, contact, quoi apporter, point de rendez-vous…" value={w.notes ?? ''} onChange={(e) => up({ notes: e.target.value || undefined })} />
          </label>
          <label>
            Nom
            <input value={w.name} onChange={(e) => up({ name: e.target.value })} />
          </label>
          <label>
            Type
            <select value={activity ? 'activity' : 'place'} onChange={(e) => up({ kind: e.target.value as Wish['kind'] })}>
              <option value="activity">Activité</option>
              <option value="place">Lieu</option>
            </select>
          </label>
          <StationField
            label="Adresse"
            placeholder="Nom du lieu ou adresse"
            initial={w.name}
            city={step}
            value={w.lat != null || w.address ? { name: w.name, address: w.address, lat: w.lat, lng: w.lng } : undefined}
            onChange={(p) => up({ address: p && (p.address || p.name), lat: p?.lat, lng: p?.lng })}
          />
          <label>
            Date et heure
            <input type="datetime-local" value={w.at ?? ''} onChange={(e) => up({ at: e.target.value || undefined })} />
          </label>
          <label>
            Lien
            <input type="url" placeholder="https://…" value={w.url ?? ''} onChange={(e) => up({ url: e.target.value || undefined })} />
          </label>
          <label>
            Prix total
            <input type="number" min={0} step="0.01" value={w.price ?? ''} onChange={(e) => up({ price: e.target.value === '' ? undefined : +e.target.value })} />
          </label>
          <label>
            Devise
            <input maxLength={3} placeholder={currency} value={w.currency ?? ''} onChange={(e) => up({ currency: e.target.value.toUpperCase() || undefined })} />
          </label>
          <label className="check wide">
            <input type="checkbox" checked={!!w.booked} onChange={(e) => up({ booked: e.target.checked })} />
            Réservé et payé
          </label>
          {link(w.url) && (
            <a className="wide" href={link(w.url)} target="_blank" rel="noreferrer">
              Ouvrir le lien ↗
            </a>
          )}
        </div>
      )}
    </li>
  )
}
