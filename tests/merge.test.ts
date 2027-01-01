import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eq, merge } from '../src/merge.ts'

const step = (id: string, x = {}) => ({ id, name: id, nights: 1, notes: '', ...x })
const trip = (...steps: any[]): any => ({ name: 'V', startDate: '2027-01-25', steps })
const ids = (t: any) => t.steps.map((s: any) => s.id).join('')
const base = trip(step('a'), step('b'), step('c'))

test('deux étapes différentes modifiées : les deux changements restent', () => {
  const r = merge(base, trip(step('a', { nights: 3 }), step('b'), step('c')), trip(step('a'), step('b', { nights: 5 }), step('c')))
  assert.deepEqual(r.steps.map((s: any) => s.nights), [3, 5, 1])
})
test('même étape, champs différents', () => {
  const r = merge(base, trip(step('a', { nights: 3 }), step('b'), step('c')), trip(step('a', { lodging: { name: 'H' } }), step('b'), step('c')))
  assert.equal(r.steps[0].nights, 3)
  assert.equal(r.steps[0].lodging.name, 'H')
})
test('même champ : la version de l\'appareil gagne', () => {
  assert.equal(merge(base, trip(step('a', { nights: 3 }), step('b'), step('c')), trip(step('a', { nights: 9 }), step('b'), step('c'))).steps[0].nights, 3)
})
test('ajouts des deux côtés, à leur place', () => {
  assert.equal(ids(merge(base, trip(step('a'), step('x'), step('b'), step('c')), trip(step('a'), step('b'), step('y'), step('c')))), 'axbyc')
})
test('suppression respectée, sauf si l\'autre a modifié l\'étape', () => {
  assert.equal(ids(merge(base, trip(step('a'), step('c')), base)), 'ac')
  assert.equal(ids(merge(base, base, trip(step('a'), step('c')))), 'ac')
  assert.equal(ids(merge(base, trip(step('a'), step('c')), trip(step('a'), step('b', { nights: 4 }), step('c')))), 'abc')
  assert.equal(ids(merge(base, trip(step('b'), step('c')), trip(step('a'), step('b')))), 'b')
})
test('ordre changé d\'un côté, contenu de l\'autre', () => {
  const r = merge(base, trip(step('c'), step('a'), step('b')), trip(step('a', { nights: 7 }), step('b'), step('c'), step('d')))
  assert.equal(ids(r), 'cdab')
  assert.equal(r.steps[2].nights, 7)
  assert.equal(ids(merge(base, base, trip(step('c'), step('b'), step('a')))), 'cba')
})
test('photos, liste à faire et dépenses fusionnées', () => {
  const w = (id: string, done = false) => ({ id, name: id, done })
  const B = { ...trip(step('a', { photos: ['1', '2'], wishlist: [w('p'), w('q')] })), budget: { currency: 'EUR', countries: {}, extras: [] } }
  const M = { ...trip(step('a', { photos: ['2', '3'], wishlist: [w('p', true), w('q')] })), budget: { currency: 'EUR', countries: { Laos: { food: 5 } }, extras: [{ id: 'e1' }] } }
  const T = { ...trip(step('a', { photos: ['1', '2', '4'], wishlist: [w('p'), w('q'), w('r')] })), budget: { currency: 'EUR', countries: { Laos: { misc: 2 } }, extras: [{ id: 'e2' }] } }
  const r: any = merge(B, M, T)
  assert.deepEqual(r.steps[0].photos, ['2', '3', '4'])
  assert.deepEqual(r.steps[0].wishlist.map((x: any) => x.id + x.done), ['ptrue', 'qfalse', 'rfalse'])
  assert.deepEqual(r.budget.countries.Laos, { food: 5, misc: 2 })
  assert.equal(r.budget.extras.length, 2)
})
test('une gare est prise d\'un bloc', () => {
  const t = (from: any) => trip(step('a', { ticket: { booked: false, from } }))
  assert.deepEqual(merge(t({ name: 'A', lat: 1, address: 'x' }), t({ name: 'B' }), t({ name: 'C', lat: 3, address: 'z' })).steps[0].ticket.from, { name: 'B' })
})
test('notes écrites des deux côtés : rien n\'est perdu, et refusionner ne duplique pas', () => {
  const n = (notes: string) => trip(step('a', { notes }))
  const r = merge(n(''), n('moi'), n('toi'))
  assert.equal(r.steps[0].notes, 'toi\n\nmoi')
  assert.ok(eq(merge(n('toi'), r, r), r))
  assert.ok(eq(merge(n(''), r, n('moi')), r))
})
test('égalité insensible à l\'ordre des clés et aux undefined', () => {
  assert.ok(eq({ a: 1, b: { c: undefined, d: [1] } }, { b: { d: [1] }, a: 1 }))
  assert.ok(!eq({ a: [1, 2] }, { a: [2, 1] }))
})
