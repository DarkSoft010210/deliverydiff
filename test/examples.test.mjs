import assert from 'node:assert/strict'
import test from 'node:test'
import { compareDeliveries, parseDelivery } from 'deliverydiff'
import { sample, snippet } from '../docs/examples.mjs'
import { copy } from '../docs/strings.mjs'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

for (const name of ['conflict', 'repeat', 'different']) {
  test('interactive example: ' + name, () => {
    const [a, b] = sample(name).map(parseDelivery)
    const result = compareDeliveries(a, b, { ignore: ['/attempt', '/sent_at'] })
    assert.equal(result.status, name)
    const paths = { conflict: ['/order/amount'], repeat: [], different: ['/id'] }
    assert.deepEqual(result.changes.map(c => c.path), paths[name])
    assert.equal(JSON.stringify(result).includes('evt_'), false)
  })
}

test('the JavaScript example runs verbatim and shows a meaningful result', () => {
  const cwd = fileURLToPath(new URL('../docs/', import.meta.url))
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', snippet], { cwd, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stdout.trim(), 'conflict /amount')
})

test('translated controls and errors are present in both languages', async () => {
  const page = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8')
  assert.deepEqual(Object.keys(copy.ru).sort(), Object.keys(copy.en).sort())
  for (const [, key] of page.matchAll(/data-t="([^"]+)"/g)) {
    assert.ok(copy.ru[key] && copy.en[key], key)
  }
  for (const code of ['ROOT', 'JSON', 'VALUE', 'NUMBER', 'DUPLICATE', 'IDENTITY', 'OPTIONS', 'LIMIT']) {
    assert.ok(copy.en[code])
  }
})

test('downloadable files include the complete MIT notice and the playground shows the package version', async () => {
  const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8')
  const pkg = JSON.parse(await read('package.json'))
  assert.equal(pkg.license, 'MIT')
  const notice = (await read('LICENSE')).trim()
  assert.ok(notice.startsWith('MIT License\n\nCopyright'))
  for (const file of Object.values(pkg.exports['.'])) {
    assert.ok((await read(file)).includes(notice), file)
  }
  const page = await read('docs/index.html')
  assert.ok(page.includes('DeliveryDiff ' + pkg.version))
  assert.ok(page.includes('https://github.com/DarkSoft010210/deliverydiff/blob/main/LICENSE'))
})

test('field changes are symmetric across randomized orders including escaped names', () => {
  let seed = 629
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  const pick = array => array[Math.floor(random() * array.length)]
  const scalar = () => pick([1, 0, 'id', '4', null, false, true, 'свет', '🙂'])
  const payload = () => ({
    id: pick([1, 2, '1']), note: scalar(), ['a/b~']: { deep: scalar() },
    data: Array.from({ length: Math.floor(random() * 6) }, scalar)
  })
  const opposites = { added: 'removed', removed: 'added', changed: 'changed' }
  for (let n = 0; n < 300; n++) {
    const a = payload()
    const b = payload()
    const forward = compareDeliveries(a, b, { ignore: ['/note'] })
    const reverse = compareDeliveries(b, a, { ignore: ['/note'] })
    assert.equal(forward.status, reverse.status)
    assert.equal(forward.changeCount, reverse.changeCount)
    assert.deepEqual(forward.ignored, reverse.ignored)
    assert.deepEqual(forward.changes.map(({ path, kind }) => ({ path, kind: opposites[kind] })), reverse.changes)
    assert.equal(compareDeliveries(a, parseDelivery(JSON.stringify(a))).status, 'repeat')
  }
})
