/*!
SPDX-License-Identifier: MIT

MIT License

Copyright (c) 2026 DarkSoft010210

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// DeliveryDiff — compare two JSON webhook deliveries without retaining field values.
const messages = {
  ROOT: 'Each delivery must be a JSON object.',
  JSON: 'Expected valid JSON text.',
  VALUE: 'Use plain JSON data without accessors, cycles or missing array elements.',
  NUMBER: 'Send large integers and high precision decimals as strings.',
  DUPLICATE: 'An object contains a duplicate member name.',
  IDENTITY: 'Both deliveries need a non-blank string or safe integer at the identity path.',
  OPTIONS: 'Check the identity pointer, ignored pointers and result limit.',
  LIMIT: 'The delivery exceeds a size, depth or node limit.'
}

export class DeliveryError extends TypeError {
  constructor(code) {
    super(messages[code])
    this.name = 'DeliveryError'
    this.code = code
  }
}

function fail(code) {
  throw new DeliveryError(code)
}

function record(value) {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function validate(root) {
  if (!record(root)) fail('ROOT')
  let nodes = 0
  let chars = 0
  const parents = new Set()

  function visit(value, depth) {
    if (++nodes > 25000 || depth > 64 || chars > 262144) fail('LIMIT')
    if (value === null || typeof value === 'boolean') return
    if (typeof value === 'string') {
      chars += value.length
      if (chars > 262144) fail('LIMIT')
      return
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail('VALUE')
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) fail('NUMBER')
      return
    }
    const array = Array.isArray(value)
    if ((!array && !record(value)) || parents.has(value)) fail('VALUE')
    parents.add(value)
    const keys = Reflect.ownKeys(value)
    if (array && keys.length !== value.length + 1) fail('VALUE')
    for (const key of keys) {
      if (array && key === 'length') continue
      if (typeof key !== 'string' || (array && !indexKey(key, value))) fail('VALUE')
      const desc = Object.getOwnPropertyDescriptor(value, key)
      if (!desc.enumerable || !Object.hasOwn(desc, 'value')) fail('VALUE')
      chars += key.length
      visit(desc.value, depth + 1)
    }
    parents.delete(value)
  }
  visit(root, 0)
}

function indexKey(key, array) {
  return /^(0|[1-9]\d*)$/.test(key) && Number(key) < array.length
}

// Compare the decimal spelling before and after JS conversion without doing float arithmetic.
function decimal(token) {
  const [mantissa, exponent = '0'] = token.toLowerCase().split('e')
  const [whole, fraction = ''] = mantissa.replace(/^-/, '').split('.')
  const digits = (whole + fraction).replace(/^0+/, '')
  if (!digits) return '0'
  let end = digits.length
  while (digits[end - 1] === '0') end--
  const significant = digits.slice(0, end)
  const scale = Number(exponent) - fraction.length + (digits.length - significant.length)
  return (mantissa.startsWith('-') ? '-' : '') + significant + 'e' + scale
}

/** Parse a raw delivery. Reject repeated member names and lossy numeric conversions. */
export function parseDelivery(text) {
  if (typeof text !== 'string') fail('JSON')
  if (text.length > 262144) fail('LIMIT')
  let data
  try {
    data = JSON.parse(text)
  } catch {
    fail('JSON')
  }
  // JSON.parse has checked the grammar. Inspect the original tokens it normalizes away.
  const scopes = []
  const tokens = /"(?:[^"\\]|\\.)*"(\s*:)?|[{}]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/gu
  for (const [raw, colon] of text.matchAll(tokens)) {
    if (raw === '{') {
      if (scopes.length > 64) fail('LIMIT')
      scopes.push(new Set())
    } else if (raw === '}') {
      scopes.pop()
    } else if (colon) {
      const key = JSON.parse(raw.slice(0, -colon.length))
      const names = scopes.at(-1)
      if (names.has(key)) fail('DUPLICATE')
      names.add(key)
    } else if (raw[0] !== '"') {
      const number = Number(raw)
      if (!Number.isFinite(number) || decimal(raw) !== decimal(String(number))) fail('NUMBER')
    }
  }
  validate(data)
  return data
}

function pointer(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || /~(?![01])/.test(path)) fail('OPTIONS')
  if (path.length > 4096) fail('LIMIT')
  return path.slice(1).split('/').map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'))
}

function identity(data, parts) {
  let value = data
  for (const part of parts) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, part)) fail('IDENTITY')
    if (Array.isArray(value) && !indexKey(part, value)) fail('IDENTITY')
    value = value[part]
  }
  if (!(typeof value === 'string' && value.trim()) && !Number.isSafeInteger(value)) fail('IDENTITY')
  return value
}

function childPath(path, name) {
  const child = path + '/' + name.replaceAll('~', '~0').replaceAll('/', '~1')
  if (child.length > 4096) fail('LIMIT')
  return child
}

/** Returns one change per differing leaf or whole added, removed or retyped branch. */
export function compareDeliveries(first, next, options = {}) {
  if (!record(options) || Reflect.ownKeys(options).some(k => !['key', 'ignore', 'limit'].includes(k))) {
    fail('OPTIONS')
  }
  const { key = '/id', ignore = [], limit = 50 } = options
  if (!Array.isArray(ignore) || !Number.isInteger(limit) || limit < 1 || limit > 1000) fail('OPTIONS')
  const idPath = pointer(key)
  const skip = new Set()
  for (const path of ignore) {
    pointer(path)
    if (key === path || key.startsWith(path + '/') || path.startsWith(key + '/')) fail('OPTIONS')
    skip.add(path)
  }
  validate(first)
  validate(next)
  const sameId = identity(first, idPath) === identity(next, idPath)
  const changes = []
  const ignored = []
  let changeCount = 0
  let ignoredCount = 0
  const missing = Symbol('missing')

  function walk(a, b, path, hidden = false) {
    if (a === b) return false
    if (!hidden && skip.has(path)) {
      if (!walk(a, b, path, true)) return false
      if (++ignoredCount <= limit) ignored.push(path)
      return true
    }
    if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)])
      const names = Array.isArray(a) ? keys : [...keys].sort()
      let changed = false
      for (const name of names) {
        const left = Object.hasOwn(a, name) ? a[name] : missing
        const right = Object.hasOwn(b, name) ? b[name] : missing
        if (walk(left, right, childPath(path, name), hidden)) {
          if (hidden) return true
          changed = true
        }
      }
      return changed
    }
    if (!hidden && ++changeCount <= limit) {
      const kind = a === missing ? 'added' : b === missing ? 'removed' : 'changed'
      changes.push({ path, kind })
    }
    return true
  }

  walk(first, next, '')
  const status = !sameId ? 'different' : changeCount ? 'conflict' : 'repeat'
  return { status, changes, ignored, changeCount, ignoredCount, truncated: changeCount > limit || ignoredCount > limit }
}
