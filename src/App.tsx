import { useRef } from 'react'
import { MapView } from './components/MapView'
import { StepEditor } from './components/StepEditor'
import { StepList } from './components/StepList'
import { addDays, fmtDate, fmtDuration } from './geo'
import { useStore } from './store'
import type { Trip } from './types'
import { useLegs } from './useLegs'

export function App() {
  const { trip, setTrip, replaceTrip, selectedId } = useStore()
  const legs = useLegs(trip.steps)
  const file = useRef<HTMLInputElement>(null)

  const nights = trip.steps.reduce((n, s) => n + s.nights, 0)
  const km = legs.reduce((n, l) => n + (l?.km ?? 0), 0)
  const minutes = legs.reduce((n, l) => n + (l?.minutes ?? 0), 0)

  const exportJson = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json' }))
    a.download = `${trip.name.replace(/\s+/g, '-').toLowerCase()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (f: File) => {
    try {
      const t = JSON.parse(await f.text()) as Trip
      if (!t.name || !Array.isArray(t.steps)) throw new Error()
      if (confirm(`Remplacer le voyage actuel par « ${t.name} » ?`)) replaceTrip(t)
    } catch {
      alert("Ce fichier n'est pas un voyage Safaria valide.")
    }
  }

  return (
    <div className="app">
      <header>
        <strong className="logo">Safaria</strong>
        <input className="trip-name" value={trip.name} onChange={(e) => setTrip({ name: e.target.value })} aria-label="Nom du voyage" />
        <label>
          Départ
          <input type="date" value={trip.startDate} onChange={(e) => e.target.value && setTrip({ startDate: e.target.value })} />
        </label>
        <div className="stats">
          <span>{trip.steps.length} étapes</span>
          <span>{nights} nuits</span>
          <span>{Math.round(km)} km</span>
          <span>{fmtDuration(minutes)} de trajet</span>
          <span>retour {fmtDate(addDays(trip.startDate, nights))}</span>
        </div>
        <div className="actions">
          <button onClick={exportJson}>Exporter</button>
          <button onClick={() => file.current?.click()}>Importer</button>
          <input
            ref={file}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) importJson(f)
              e.target.value = ''
            }}
          />
        </div>
      </header>
      <main>
        <aside>
          <StepList legs={legs} />
        </aside>
        <MapView legs={legs} />
        {selectedId && <StepEditor legs={legs} />}
      </main>
    </div>
  )
}
