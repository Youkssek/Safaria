import { useEffect, useState } from 'react'
import { useCloud } from '../cloud'

/** Prévient quand une version plus récente du site est en ligne (le navigateur garde l'ancienne en mémoire quelques minutes). */
export function UpdateBanner() {
  const [stale, setStale] = useState(false)
  useEffect(() => {
    if (import.meta.env.DEV) return
    const current = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('/').pop()
    const check = async () => {
      try {
        const html = await (await fetch(`./index.html?t=${Date.now()}`, { cache: 'no-store' })).text()
        const latest = html.match(/assets\/(index-[^"]+\.js)/)?.[1]
        if (current && latest && latest !== current) setStale(true)
      } catch {}
    }
    check()
    const id = setInterval(check, 60_000)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', check)
    }
  }, [])
  const notice = useCloud((s) => s.notice)
  if (notice)
    return (
      <div className="update">
        {notice}
        <button onClick={() => useCloud.setState({ notice: null })}>OK</button>
      </div>
    )
  if (!stale) return null
  return (
    <div className="update">
      Une nouvelle version de Safaria est disponible.
      <button onClick={() => location.replace(`${location.pathname}?v=${Date.now()}`)}>Mettre à jour</button>
    </div>
  )
}
