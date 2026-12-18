import test from 'node:test'
import assert from 'node:assert/strict'
import { compareDeliveries as compare, DeliveryError } from 'deliverydiff'

function fails(code) {
  return error => error instanceof DeliveryError && error.code === code
}

const order = Object.freeze({ id: 'B-10', cents: 100, sent: { at: 1 } })

test('different amounts under one id are a conflict; diagnostics do not contain values', () => {
  const result = compare(order, { ...order, cents: 200, sent: { at: 2 } }, { ignore: ['/sent'] })
  assert.deepEqual(result, {
    status: 'conflict',
    changes: [{ path: '/cents', kind: 'changed' }],
    ignored: ['/sent'],
    changeCount: 1, ignoredCount: 1, truncated: false
  })
})

test('order of object members and unchanged ignored branches do not matter', () => {
  const result = compare(order, { sent: { at: 1 }, cents: 100, id: 'B-10' }, { ignore: ['/sent'] })
  assert.equal(result.status, 'repeat')
  assert.deepEqual(result.ignored, [])
  assert.equal(result.changeCount, 0)
})

test('only ignored metadata was retried', () => {
  const result = compare(order, { ...order, sent: { at: 3 } }, { ignore: ['/sent/at'] })
  assert.equal(result.status, 'repeat')
  assert.deepEqual(result.ignored, ['/sent/at'])
})

test('event identity is typed, can be nested and may be zero', () => {
  const options = { key: '/events/0/key' }
  const input = { events: [{ key: 0 }] }
  assert.equal(compare(input, input, options).status, 'repeat')
  const next = { events: [{ key: '0' }] }
  assert.equal(compare(input, next, options).status, 'different')
  assert.equal(compare(order, { ...order, id: 'B-11', cents: 1 }).status, 'different')
})

test('a missing or unusable identity never counts as a repeat', () => {
  for (const id of [null, {}, false, ' ', [], 1.7]) {
    assert.throws(() => compare(order, { id }), fails('IDENTITY'))
  }
  assert.throws(() => compare({}, {}), fails('IDENTITY'))
  assert.throws(() => compare(order, order, { key: '/constructor' }), fails('IDENTITY'))
  assert.throws(() => compare({ data: 'str' }, { data: 'str' }, { key: '/data/0' }), fails('IDENTITY'))
  assert.throws(() => compare({ a: [0] }, { a: [0] }, { key: '/a/length' }), fails('IDENTITY'))
})

test('explicit null and a missing field are distinct; arrays use positions', () => {
  const a = { id: 1, old: null, items: [9, 8], price: '12', meta: { x: 1 } }
  const b = { id: 1, new: null, items: [8, 9, 7], price: 12, meta: [] }
  assert.deepEqual(compare(a, b).changes, [
    { path: '/items/0', kind: 'changed' }, { path: '/items/1', kind: 'changed' },
    { path: '/items/2', kind: 'added' }, { path: '/meta', kind: 'changed' },
    { path: '/new', kind: 'added' }, { path: '/old', kind: 'removed' },
    { path: '/price', kind: 'changed' }
  ])
})

test('RFC 6901 escaping, empty keys, literal asterisk and own __proto__ work', () => {
  const a = JSON.parse('{"": {"a/~1": 7}, "__proto__": 1, "*": 2, "p/q": 3}')
  const b = { ...a, ['__proto__']: 2, '*': 5, 'p/q': 6 }
  const result = compare(a, b, { key: '//a~1~01', ignore: ['/*'] })
  assert.deepEqual(result.ignored, ['/*'])
  assert.deepEqual(result.changes.map(c => c.path), ['/__proto__', '/p~1q'])
  assert.equal(compare(a, b, { key: '/__proto__' }).status, 'different')
})

test('no masking identity, fuzzy paths or misspelled options', () => {
  for (const options of [null, [], { ignores: [] }, { limit: 0 }, { limit: 1.1 },
    { limit: 1001 }, { key: '' }, { key: 'id' }, { ignore: '/a' }, { ignore: [''] },
    { ignore: ['/id'] }, { ignore: ['/id/part'] }, { key: '/sent/at', ignore: ['/sent'] },
    { ignore: ['/invalid~'] }, { ignore: ['/a~2b'] }, { ignore: [3] }]) {
    assert.throws(() => compare(order, order, options), fails('OPTIONS'))
  }
  assert.equal(compare(order, order, { ignore: ['/identifier'] }).status, 'repeat')
})

test('limits bound displayed paths, never the decision', () => {
  const a = { id: 1 }
  const b = { id: 1, a: 1, b: 2, y: 3, z: 4 }
  const result = compare(a, b, { limit: 1, ignore: ['/a', '/b'] })
  assert.equal(result.status, 'conflict')
  assert.equal(result.changeCount, 2)
  assert.equal(result.ignoredCount, 2)
  assert.equal(result.truncated, true)
  assert.deepEqual(result.ignored, ['/a'])
  assert.deepEqual(result.changes, [{ path: '/y', kind: 'added' }])
})

test('JSON data only, no getters, computed values, cycles or sparse arrays', () => {
  const cycle = {}
  cycle.a = cycle
  const getter = { get key() { throw new Error('do not call') } }
  for (const bad of [NaN, Infinity, undefined, 1n, () => {}, Symbol(), new Date(), new Map(),
    [1, , 2], getter, { [Symbol()]: 0 }, cycle, Object.create({ inherited: 1 })]) {
    assert.throws(() => compare({ ...order, bad }, order), fails('VALUE'))
  }
  assert.throws(() => compare({ id: 9007199254740992 }, order), fails('NUMBER'))
  assert.throws(() => compare([], []), fails('ROOT'))
})

test('shared plain data is valid and inputs are never rewritten', () => {
  const obj = Object.freeze({ s: 'x' })
  const a = Object.freeze({ id: 1, one: obj, two: obj })
  const b = JSON.parse(JSON.stringify(a))
  assert.equal(compare(a, b).status, 'repeat')
  assert.equal(a.one, a.two)
})

test('deep or oversized payloads are rejected even inside ignored branches', () => {
  let deep = 1
  for (let i = 0; i < 70; i++) deep = [deep]
  for (const data of [deep, Array(25001).fill(0)]) {
    assert.throws(() => compare({ ...order, data }, order, { ignore: ['/data'] }), fails('LIMIT'))
  }
})

test('very long escaped paths fail before they can multiply across a wide tree', () => {
  const data = { id: 1, ['/'.repeat(2048)]: { a: 1 } }
  assert.throws(() => compare(data, { id: 1 }), fails('LIMIT'))
  assert.throws(() => compare(order, order, { ignore: ['/' + 'a'.repeat(4096)] }), fails('LIMIT'))
})
