import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useEffect, useState } from 'react'
import { addDays, fmtDate, fmtDuration, searchPlaces, type Place } from '../geo'
import { useStore } from '../store'
import { MODES, type Leg, type Step } from '../types'

export function StepList({ legs }: { legs: (Leg | null)[] }) {
  const { trip, moveStep } = useStore()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  let day = 0
  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => {
          if (!over || active.id === over.id) return
          const ids = trip.steps.map((s) => s.id)
          moveStep(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
        }}
      >
        <SortableContext items={trip.steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ol className="steps">
            {trip.steps.map((s, i) => {
              const arrival = addDays(trip.startDate, day)
              day += s.nights
              return <Row key={s.id} step={s} index={i} leg={legs[i]} arrival={arrival} />
            })}
          </ol>
        </SortableContext>
      </DndContext>
      <AddStep />
    </>
  )
}

function Row({ step, index, leg, arrival }: { step: Step; index: number; leg: Leg | null; arrival: Date }) {
  const { selectedId, select, updateStep } = useStore()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id })
  const m = MODES[step.mode]
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : undefined }}
      className={`step ${selectedId === step.id ? 'selected' : ''} ${isDragging ? 'dragging' : ''}`}
    >
      {index > 0 && (
        <div className="leg" title={leg && !leg.routed && m.road ? 'Tracé routier indisponible : distance à vol d’oiseau' : m.label}>
          <span>{m.icon}</span>
          {leg ? `${Math.round(leg.km)} km · ${fmtDuration(leg.minutes)}` : '…'}
          {leg && !leg.routed && m.road && ' ⚠'}
          {step.ticket?.booked && <span className="booked">billet ✓</span>}
        </div>
      )}
      <div className="row" onClick={() => select(step.id)}>
        <button className="grip" {...attributes} {...listeners} aria-label="Déplacer l'étape">
          ⠿
        </button>
        <span className="num">{index + 1}</span>
        <div className="info">
          <div className="name">{step.name}</div>
          <div className="sub">
            {fmtDate(arrival)} · {step.country}
          </div>
        </div>
        <div className="nights" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => updateStep(step.id, { nights: Math.max(0, step.nights - 1) })} aria-label="Une nuit de moins">
            −
          </button>
          <span>
            {step.nights} {step.nights > 1 ? 'nuits' : 'nuit'}
          </span>
          <button onClick={() => updateStep(step.id, { nights: step.nights + 1 })} aria-label="Une nuit de plus">
            +
          </button>
        </div>
      </div>
    </li>
  )
}

function AddStep() {
  const addStep = useStore((s) => s.addStep)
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
      )
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q])

  return (
    <div className="add">
      <input placeholder="Ajouter une étape : ville, lieu…" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <div className="hint">Recherche indisponible. Clic droit sur la carte pour ajouter une étape.</div>}
      {results && (
        <ul>
          {results.length === 0 && <li className="hint">Aucun résultat</li>}
          {results.map((p, i) => (
            <li key={i}>
              <button
                onClick={() => {
                  addStep({ name: p.name, country: p.country, lat: p.lat, lng: p.lng })
                  setQ('')
                }}
              >
                <b>{p.name}</b> <span>{p.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="hint">Astuce : clic droit (ou appui long) sur la carte pour ajouter une étape à cet endroit.</div>
    </div>
  )
}
