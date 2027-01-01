import { create } from 'zustand'

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>
}
interface OfflineState {
  supported: boolean
  /** Tous les fichiers de l'application sont sur l'appareil. */
  ready: boolean
  installed: boolean
  install: InstallEvent | null
}

export const useOffline = create<OfflineState>(() => ({
  supported: 'serviceWorker' in navigator,
  ready: false,
  installed: matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
  install: null,
}))

export function initOffline() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    useOffline.setState({ install: e as InstallEvent })
  })
  window.addEventListener('appinstalled', () => useOffline.setState({ installed: true, install: null }))
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((r) => r.update()) // sinon le navigateur peut garder longtemps l'ancienne copie hors-ligne
    .catch(() => {})
  void navigator.serviceWorker.ready.then(() => useOffline.setState({ ready: true }))
  // Demande au navigateur de ne pas effacer les données quand le téléphone manque de place
  void navigator.storage?.persist?.().catch(() => {})
}
