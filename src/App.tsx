import { useRef, useState } from 'react'
import { AccountButton, LoginGate } from './components/Account'
import { BudgetView } from './components/BudgetView'
import { CalendarView } from './components/CalendarView'
import { CountryFilter } from './components/CountryFilter'
import { ClimateView } from './components/ClimateView'
import { ActivitiesView } from './components/ActivitiesView'
import { MapView } from './components/MapView'
import { UpdateBanner } from './components/UpdateBanner'
import { StepEditor } from './components/StepEditor'
import { StepList } from './components/StepList'
import { addDays, fmtDate, fmtDuration } from './geo'
import { useStore } from './store'
import type { Trip } from './types'
import { useLegs } from './useLegs'

export function App() {
  const { trip, setTrip, replaceTrip, selectedId, country } = useStore()
  const legs = useLegs(trip.steps, trip.origin)
  const [tab, setTab] = useState<'map' | 'calendar' | 'climate' | 'budget' | 'activities'>('map')
  const [menu, setMenu] = useState(false)
  // Sur téléphone, l'onglet Carte montre soit la liste, soit la carte, en plein écran
  const [pane, setPane] = useState<'list' | 'map'>('list')
  const file = useRef<HTMLInputElement>(null)

  const shown = trip.steps.map((s, i) => ({ s, leg: legs[i] })).filter(({ s }) => !country || s.country === country)
  const nights = shown.reduce((n, { s }) => n + s.nights, 0)
  const km = shown.reduce((n, { leg }) => n + (leg?.km ?? 0), 0)
  const minutes = shown.reduce((n, { leg }) => n + (leg?.minutes ?? 0), 0)
  const allNights = trip.steps.reduce((n, s) => n + s.nights, 0)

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
    <LoginGate>
    <div className="app">
      <UpdateBanner />
      <header>
        <strong className="logo">Safaria</strong>
        <input className="trip-name" value={trip.name} onChange={(e) => setTrip({ name: e.target.value })} aria-label="Nom du voyage" />
        <nav>
          {(
            [
              ['map', 'Carte', '🗺️'],
              ['calendar', 'Calendrier', '📅'],
              ['activities', 'Activités', '🎯'],
              ['climate', 'Climat', '☀️'],
              ['budget', 'Dépenses', '💶'],
            ] as const
          ).map(([k, l, ico]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => (setTab(k), setMenu(false))}>
              <span className="ico" aria-hidden>
                {ico}
              </span>
              {l}
            </button>
          ))}
        </nav>
        <AccountButton />
        <button className="menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu du voyage">
          ⋯
        </button>
        <div className="mini-stats">
          {shown.length} étapes · {nights} nuits · {Math.round(km)} km · retour {fmtDate(addDays(trip.startDate, allNights))}
        </div>
        {menu && <div className="menu-veil" onClick={() => setMenu(false)} />}
        <div className={`header-extra ${menu ? 'open' : ''}`}>
        <label>
          Départ
          <input type="date" value={trip.startDate} onChange={(e) => e.target.value && setTrip({ startDate: e.target.value })} />
        </label>
        <div className="stats">
          <span>{shown.length} étapes</span>
          <span>{nights} nuits</span>
          <span>{Math.round(km)} km</span>
          <span>{fmtDuration(minutes)} de trajet</span>
          <span>retour {fmtDate(addDays(trip.startDate, allNights))}</span>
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
        </div>
      </header>
      <CountryFilter />
      <main className={tab === 'map' ? `pane-${pane}` : ''}>
        {tab === 'map' && (
          <>
            <button className="pane-switch" onClick={() => setPane(pane === 'list' ? 'map' : 'list')}>
              {pane === 'list' ? '🗺️ Voir la carte' : '☰ Voir la liste'}
            </button>
            <aside>
              <StepList legs={legs} />
            </aside>
            <MapView legs={legs} />
          </>
        )}
        {tab === 'calendar' && <CalendarView />}
        {tab === 'climate' && <ClimateView />}
        {tab === 'budget' && <BudgetView />}
        {tab === 'activities' && <ActivitiesView />}
        {selectedId && <StepEditor legs={legs} />}
      </main>
    </div>
    </LoginGate>
  )
}
