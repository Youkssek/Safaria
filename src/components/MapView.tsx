import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(workerUrl)
import { useEffect, useRef } from 'react'
import { useStore } from '../store'
import { MODES, type Leg, type Step, type Wish } from '../types'

/** Bulle d'un lieu : la carte reste en consultation, un lien mène à la liste de l'étape pour modifier ou retirer. */
function wishPopup(w: Wish, s: Step, text: string) {
  const box = document.createElement('div')
  const b = document.createElement('button')
  box.className = 'wish-popup'
  box.append(text, ...(w.notes ? [Object.assign(document.createElement('small'), { textContent: w.notes })] : []), b)
  b.textContent = 'Modifier ou retirer'
  b.setAttribute('aria-label', `Modifier ou retirer ${w.name}`)
  b.onclick = () => useStore.getState().select(s.id, 'todo')
  return box
}

export function MapView({ legs }: { legs: (Leg | null)[] }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const markers = useRef<maplibregl.Marker[]>([])
  const ready = useRef(false)
  const fitted = useRef(false)
  const { trip, selectedId, country } = useStore()

  useEffect(() => {
    const m = new maplibregl.Map({
      container: el.current!,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [105, 12.5],
      zoom: 6,
    })
    m.addControl(new maplibregl.NavigationControl(), 'top-left')
    m.addControl(new maplibregl.ScaleControl(), 'bottom-right')
    m.on('load', () => {
      m.addSource('legs', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({
        id: 'legs-casing',
        type: 'line',
        source: 'legs',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fff', 'line-width': 6 },
      })
      m.addLayer({
        id: 'legs',
        type: 'line',
        source: 'legs',
        filter: ['==', ['get', 'dashed'], false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 3.5 },
      })
      m.addLayer({
        id: 'legs-dashed',
        type: 'line',
        source: 'legs',
        filter: ['==', ['get', 'dashed'], true],
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [2, 2] },
      })
      ready.current = true
    })
    map.current = m
    const ro = new ResizeObserver(() => m.resize())
    ro.observe(el.current!)
    return () => {
      ro.disconnect()
      m.remove()
    }
  }, [])

  // Repères
  useEffect(() => {
    const m = map.current!
    markers.current.forEach((x) => x.remove())
    markers.current = trip.steps.map((s, i) => {
      const d = document.createElement('div')
      d.className = `marker ${s.id === selectedId ? 'selected' : ''} ${country && s.country !== country ? 'dim' : ''}`
      d.textContent = String(i + 1)
      d.title = s.name
      d.onclick = (e) => {
        e.stopPropagation()
        useStore.getState().select(s.id)
      }
      // Carte en consultation seule : les repères ne se déplacent pas
      const mk = new maplibregl.Marker({ element: d }).setLngLat([s.lng, s.lat]).addTo(m)
      return mk
    })
    for (const s of trip.steps)
      for (const w of s.wishlist ?? []) {
        if (w.lat == null || w.lng == null) continue
        const d = document.createElement('div')
        const activity = (w.kind ?? 'place') === 'activity'
        d.className = `wish ${activity ? 'activity' : 'place'} ${w.done ? 'done' : ''}`
        d.textContent = activity ? '🎯' : '📍'
        d.title = `${activity ? 'Activité' : 'Lieu'} : ${w.name} (${s.name})`
        markers.current.push(
          new maplibregl.Marker({ element: d })
            .setLngLat([w.lng, w.lat])
            .setPopup(new maplibregl.Popup({ offset: 12, closeButton: false }).setDOMContent(wishPopup(w, s, `${activity ? 'Activité' : 'Lieu'} : ${w.name}${w.address ? `, ${w.address}` : ''} — étape ${s.name}`)))
            .addTo(m),
        )
      }
    trip.steps.forEach((s) => {
      for (const [st, label] of [[s.ticket?.from, `Départ vers ${s.name}`], [s.ticket?.to, `Arrivée à ${s.name}`]] as const) {
        if (st?.lat == null || st.lng == null) continue
        const d = document.createElement('div')
        d.className = 'wish station'
        d.textContent = MODES[s.mode].icon
        d.title = `${label} : ${st.name}`
        markers.current.push(
          new maplibregl.Marker({ element: d })
            .setLngLat([st.lng, st.lat])
            .setPopup(new maplibregl.Popup({ offset: 12, closeButton: false }).setText(`${label} : ${st.name}${st.address ? `, ${st.address}` : ''}`))
            .addTo(m),
        )
      }
    })
    if (trip.origin) {
      const d = document.createElement('div')
      d.className = 'marker origin'
      d.textContent = '⌂'
      d.title = `Départ : ${trip.origin.name}`
      markers.current.push(new maplibregl.Marker({ element: d }).setLngLat([trip.origin.lng, trip.origin.lat]).addTo(m))
    }
    if (!fitted.current && trip.steps.length > 1) {
      const b = new maplibregl.LngLatBounds()
      trip.steps.forEach((s) => b.extend([s.lng, s.lat]))
      m.fitBounds(b, { padding: 60, animate: false })
      fitted.current = true
    }
  }, [trip.steps, trip.origin, selectedId, country])

  // Tracés
  useEffect(() => {
    const m = map.current!
    const draw = () => {
      const features = trip.steps.flatMap((s, i) => {
        const leg = legs[i]
        const prev = i === 0 ? trip.origin : trip.steps[i - 1]
        if (!prev) return []
        return [
          {
            type: 'Feature' as const,
            properties: { color: MODES[s.mode].color, dashed: !leg?.routed },
            geometry: { type: 'LineString' as const, coordinates: leg?.coords ?? [[prev.lng, prev.lat], [s.lng, s.lat]] },
          },
        ]
      })
      ;(m.getSource('legs') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features })
    }
    if (ready.current) draw()
    else m.once('load', draw)
  }, [trip.steps, trip.origin, legs])

  // Vue par pays : cadrage sur les étapes du pays choisi
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const pts = trip.steps.filter((s) => !country || s.country === country)
    if (!pts.length) return
    const b = new maplibregl.LngLatBounds()
    pts.forEach((s) => b.extend([s.lng, s.lat]))
    map.current!.fitBounds(b, { padding: 70, maxZoom: 11 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country])

  // Recentrage sur l'étape sélectionnée
  useEffect(() => {
    const s = trip.steps.find((x) => x.id === selectedId)
    if (s) map.current!.easeTo({ center: [s.lng, s.lat] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  return <div className="map" ref={el} />
}
