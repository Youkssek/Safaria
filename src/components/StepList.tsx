import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Fragment } from 'react'
import { addDays, fmtDate, fmtDuration } from '../geo'
import { PlaceSearch } from './PlaceSearch'
import { Flag } from '../countries'
import { useStore } from '../store'
import { countriesOf } from '../trip'
import { MODES, type Leg, type Step } from '../types'

export function StepList({ legs }: { legs: (Leg | null)[] }) {
  const { trip, moveStep, country, removeCountry } = useStore()
  const empty = countriesOf(trip).filter((c) => c.steps.length === 0 && (!country || c.name === country))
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
              if (country && s.country !== country) return null
              const newCountry = i === 0 || trip.steps[i - 1].country !== s.country
              let n = 0
              if (newCountry) for (let j = i; j < trip.steps.length && trip.steps[j].country === s.country; j++) n += trip.steps[j].nights
              return (
                <Fragment key={s.id}>
                  {newCountry && (
                    <li className="country">
                      <Flag code={s.countryCode} /> {s.country || 'Pays inconnu'} <span>{n} {n > 1 ? 'nuits' : 'nuit'}</span>
                    </li>
                  )}
                  <Row step={s} index={i} leg={legs[i]} arrival={arrival} />
                </Fragment>
              )
            })}
            {empty.map((c) => (
              <Fragment key={c.code}>
                <li className="country">
                  <Flag code={c.code} /> {c.name}
                  <button className="mini" onClick={() => removeCountry(c.code!)}>
                    Retirer
                  </button>
                </li>
                <li className="hint">Aucune ville pour l'instant : sélectionnez ce pays dans la barre du haut, puis cherchez une ville ci-dessous.</li>
              </Fragment>
            ))}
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
      {(index > 0 || leg) && (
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
            {fmtDate(arrival)}
            {step.lodging?.name && ` · 🛏 ${step.lodging.name}`}
            {!!step.photos?.length && ` · 📷 ${step.photos.length}`}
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
  const { addStep, country, trip } = useStore()
  const code = country ? countriesOf(trip).find((c) => c.name === country)?.code : undefined
  return (
    <div className="add">
      <PlaceSearch
        countryCode={code}
        placeholder={country ? `Ajouter une ville : ${country}…` : "Ajouter une ville, un lieu, dans n'importe quel pays…"}
        onPick={(p) => addStep({ name: p.name.replace(/ \(.*\)$/, ''), country: p.country, countryCode: p.countryCode, lat: p.lat, lng: p.lng })}
      />
      <div className="hint">
        La ville se range automatiquement avec les autres villes de son pays. Astuce : clic droit (ou appui long) sur la carte pour ajouter une étape à cet
        endroit.
      </div>
    </div>
  )
}
