import { createRoot } from 'react-dom/client'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'
import { App } from './App'
import { initCloud } from './cloud'
import { initOffline } from './offline'

initCloud()
initOffline()

createRoot(document.getElementById('root')!).render(<App />)
