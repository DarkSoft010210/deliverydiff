import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDelivery as parse, DeliveryError } from 'deliverydiff'

function reject(text, code) {
  assert.throws(() => parse(text), error => error instanceof DeliveryError && error.code === code)
}

test('nested objects can reuse member names; punctuation inside strings stays literal', () => {
  const doc = { id: 'Заказ', data: [{ id: 1 }, { id: 2 }], label: '"id": [ { } \\', price: 1.5 }
  assert.deepEqual(parse(JSON.stringify(doc)), doc)
})

test('colliding escaped keys and repeated IDs are rejected before classification', () => {
  reject('{"id":1,"id":2}', 'DUPLICATE')
  reject('{"a":[{"id":1,"\\u0069d":2}]}', 'DUPLICATE')
  reject('{"__proto__":1,"__proto__":2}', 'DUPLICATE')
})

test('invalid input errors do not echo private values', () => {
  for (const value of ['invalid private-note', '{"id":"private-note",}', null]) {
    assert.throws(() => parse(value), error => error.code === 'JSON' && !error.message.includes('private-note'))
  }
  reject('null', 'ROOT')
  reject('[]', 'ROOT')
})

test('unsafe numbers fail instead of silently turning into equal IDs or amounts', () => {
  for (const token of ['9007199254740993', '1e500', '1e-500', '1.00000000000000001', '9007199254740991.1']) {
    reject('{"n":' + token + '}', 'NUMBER')
  }
  assert.deepEqual(parse('{"id":"9007199254740993","v":[-0,1.20e1,1e-7,0.30,1e-3]}').v, [-0, 12, 1e-7, .3, .001])
})

test('the text limit applies before JSON parsing', () => {
  reject(' '.repeat(262145), 'LIMIT')
})

test('long fractional tails and JSON-looking strings remain bounded', () => {
  reject('{"n":1.' + '0'.repeat(160000) + '1}', 'NUMBER')
  const text = JSON.stringify({ id: 1, body: '\\'.repeat(100000) })
  assert.equal(parse(text).body.length, 100000)
})
