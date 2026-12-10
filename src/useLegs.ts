import { useEffect, useState } from 'react'
import { getLeg } from './geo'
import type { Leg, Step } from './types'

/** legs[i] = trajet pour arriver à steps[i] (legs[0] est toujours null). */
export function useLegs(steps: Step[]): (Leg | null)[] {
  const [legs, setLegs] = useState<(Leg | null)[]>([])
  const sig = steps.map((s) => `${s.lat},${s.lng},${s.mode},${s.durationOverrideMin ?? ''}`).join('|')
  useEffect(() => {
    let live = true
    Promise.all(steps.map((s, i) => (i === 0 ? null : getLeg(steps[i - 1], s)))).then((l) => live && setLegs(l))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  return steps.map((_, i) => legs[i] ?? null)
}
