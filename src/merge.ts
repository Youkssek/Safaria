/**
 * Fusion à trois voies : `base` est la dernière version commune, `mine` celle de l'appareil, `theirs` celle du serveur.
 * Chaque champ modifié d'un seul côté est gardé ; si les deux côtés ont changé le même champ, `mine` l'emporte.
 */
type Obj = Record<string, unknown>
type Item = { id: string }

const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const isItems = (x: unknown): x is Item[] => Array.isArray(x) && x.every((i) => isObj(i) && typeof i.id === 'string')

/** Égalité de contenu : l'ordre des clés et les valeurs `undefined` ne comptent pas. */
export function eq(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => eq(x, b[i]))
  if (isObj(a) && isObj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => eq(a[k], b[k]))
  return false
}

/** Champs à prendre d'un bloc : mélanger le nom d'une gare avec la position d'une autre n'aurait pas de sens. */
const WHOLE = new Set(['from', 'to', 'origin'])

function value(base: unknown, mine: unknown, theirs: unknown, key: string): unknown {
  if (eq(mine, theirs) || eq(base, theirs)) return mine
  if (eq(base, mine)) return theirs
  if (WHOLE.has(key)) return mine
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : []
    if (isItems(mine) && isItems(theirs) && isItems(b)) return items(b, mine, theirs)
    return [...mine.filter((x) => theirs.includes(x) || !b.includes(x)), ...theirs.filter((x) => !mine.includes(x) && !b.includes(x))]
  }
  if (isObj(mine) && isObj(theirs)) return object(isObj(base) ? base : {}, mine, theirs)
  if (key === 'notes' && typeof mine === 'string' && typeof theirs === 'string') {
    if (mine.includes(theirs)) return mine
    if (theirs.includes(mine)) return theirs
    return `${theirs}\n\n${mine}` // deux textes différents : on garde les deux
  }
  return mine
}

function object<T extends Obj>(base: Obj, mine: T, theirs: T): T {
  const out: Obj = {}
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const v = value(base[k], mine[k], theirs[k], k)
    if (v !== undefined) out[k] = v
  }
  return out as T
}

function items(base: Item[], mine: Item[], theirs: Item[]): Item[] {
  const find = (list: Item[], id: string) => list.find((x) => x.id === id)
  const kept = new Map<string, Item>()
  for (const id of new Set([...mine, ...theirs].map((x) => x.id))) {
    const b = find(base, id)
    const m = find(mine, id)
    const t = find(theirs, id)
    if (m && t) kept.set(id, object((b ?? {}) as Obj, m as unknown as Obj, t as unknown as Obj) as unknown as Item)
    else {
      // Présent d'un seul côté : ajout, ou suppression de l'autre. Une suppression ne gagne que si l'élément n'a pas été modifié entre-temps.
      const only = (m ?? t)!
      if (!b || !eq(b, only)) kept.set(id, only)
    }
  }
  const common = (list: Item[]) => list.filter((x) => find(base, x.id) && find(mine, x.id) && find(theirs, x.id)).map((x) => x.id)
  const [first, second] = eq(common(mine), common(base)) ? [theirs, mine] : [mine, theirs]
  const order = first.map((x) => x.id)
  second.forEach((x, i) => {
    if (order.includes(x.id)) return
    const before = second.slice(0, i).reverse().find((y) => order.includes(y.id))
    order.splice(before ? order.indexOf(before.id) + 1 : 0, 0, x.id)
  })
  return order.filter((id) => kept.has(id)).map((id) => kept.get(id)!)
}

export const merge = <T extends object>(base: T, mine: T, theirs: T): T => object(base as Obj, mine as Obj, theirs as Obj) as T
