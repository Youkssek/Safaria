import { useEffect, useState } from 'react'
import { getLeg } from './geo'
import type { Leg, Origin, Step } from './types'

/** legs[i] = trajet pour arriver à steps[i] ; legs[0] part de la ville de départ, si elle est renseignée. */
export function useLegs(steps: Step[], origin?: Origin): (Leg | null)[] {
  const [legs, setLegs] = useState<(Leg | null)[]>([])
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const again = () => setRetry((n) => n + 1)
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [])
  const sig = `${origin?.lat},${origin?.lng}|` + steps.map((s) => `${s.lat},${s.lng},${s.mode},${s.durationOverrideMin ?? ''}`).join('|')
  useEffect(() => {
    let live = true
    Promise.all(steps.map((s, i) => (i === 0 ? (origin ? getLeg(origin, s) : null) : getLeg(steps[i - 1], s)))).then((l) => live && setLegs(l))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, retry])
  return steps.map((_, i) => legs[i] ?? null)
}
