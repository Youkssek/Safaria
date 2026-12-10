import { useState } from 'react'
import { geocode } from '../geo'
import { useStore } from '../store'
import type { Step, Wish } from '../types'

export const wishKind = (w: Wish) => w.kind ?? (w.lat != null ? 'place' : 'activity')

/** Ajout manuel : nom + adresse. L'adresse est localisée pour apparaître sur la carte. */
export function WishForm({ step }: { step: Step }) {
  const updateStep = useStore((s) => s.updateStep)
  const [kind, setKind] = useState<'place' | 'activity'>('place')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'notfound'>('idle')

  const save = (pos?: { lat: number; lng: number }) => {
    const w: Wish = { id: crypto.randomUUID(), name: name.trim(), kind, address: address.trim() || undefined, ...pos, done: false }
    updateStep(step.id, { wishlist: [...(useStore.getState().trip.steps.find((s) => s.id === step.id)?.wishlist ?? []), w] })
    setName('')
    setAddress('')
    setState('idle')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (!address.trim()) return save()
    setState('busy')
    try {
      // d'abord l'adresse telle quelle, puis en précisant la ville de l'étape
      const hit = (await geocode(address, step.countryCode)) ?? (await geocode(`${address}, ${step.name}`, step.countryCode))
      if (hit) save({ lat: hit.lat, lng: hit.lng })
      else setState('notfound')
    } catch {
      setState('notfound')
    }
  }

  return (
    <form className="wish-form" onSubmit={submit}>
      <h3>Ajouter à la main</h3>
      <div className="kinds" role="radiogroup" aria-label="Type">
        <label className={kind === 'place' ? 'on' : ''}>
          <input type="radio" name="kind" checked={kind === 'place'} onChange={() => setKind('place')} /> 📍 Lieu
        </label>
        <label className={kind === 'activity' ? 'on' : ''}>
          <input type="radio" name="kind" checked={kind === 'activity'} onChange={() => setKind('activity')} /> 🎯 Activité
        </label>
      </div>
      <input placeholder="Nom (ex. Restaurant Romdeng, cours de cuisine…)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nom" />
      <input
        placeholder="Adresse, pour l'afficher sur la carte (facultatif)"
        value={address}
        onChange={(e) => (setAddress(e.target.value), setState('idle'))}
        aria-label="Adresse"
      />
      <button className="primary" disabled={!name.trim() || state === 'busy'}>
        {state === 'busy' ? 'Recherche de l’adresse…' : 'Ajouter'}
      </button>
      {state === 'notfound' && (
        <p className="hint warn">
          Adresse introuvable sur la carte. Essayez plus simple (rue + ville), ou{' '}
          <button type="button" onClick={() => save()}>
            ajoutez-la sans position
          </button>
          .
        </p>
      )}
    </form>
  )
}
