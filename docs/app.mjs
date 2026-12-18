import { compareDeliveries, parseDelivery, DeliveryError } from './deliverydiff.mjs'
import { copy } from './strings.mjs'
import { sample, snippet } from './examples.mjs'

const byId = id => document.getElementById(id)
const inputs = [byId('first'), byId('next')]
const choices = [...document.querySelectorAll('[data-example]')]
const parameters = new URLSearchParams(location.search)
let lang = parameters.get('lang') === 'en' ? 'en' : 'ru'
let selected = choices.find(b => b.dataset.example === parameters.get('case'))?.dataset.example || 'conflict'
let report
let copyTimer
const t = name => copy[lang][name]

function element(tag, value, className) {
  const node = document.createElement(tag)
  node.textContent = value
  if (className) node.className = className
  return node
}

function syncScroll(input) {
  const mirror = input.previousElementSibling
  mirror.scrollTop = input.scrollTop
  mirror.scrollLeft = input.scrollLeft
}

function paint(input, highlight) {
  const mirror = input.previousElementSibling
  const text = input.value
  mirror.replaceChildren()
  input.classList.toggle('painted', text.length <= 8192)
  if (text.length > 8192) return
  const fragment = document.createDocumentFragment()
  const tokens = /"(?:\\.|[^"\\])*"|[^\s,{}[\]:"]+|\s+|./gu
  for (const match of text.matchAll(tokens)) {
    const token = match[0]
    let type = ''
    if (token.startsWith('"')) {
      type = text[match.index + token.length] === ':' ? 'prop' : 'string'
    } else if (/^[-\d]|^(?:true|false|null)$/.test(token)) type = 'number'
    if (highlight && token === highlight) type = 'hot'
    fragment.append(type ? element('span', token, type) : token)
  }
  fragment.append('\n')
  mirror.append(fragment)
  syncScroll(input)
}

function preview(data, path) {
  for (const part of path.slice(1).split('/')) {
    data = data[part.replaceAll('~1', '/').replaceAll('~0', '~')]
  }
  if (Array.isArray(data)) return '[' + data.length + ']'
  if (data && typeof data === 'object') return '{…}'
  const value = JSON.stringify(data)
  return value.length > 52 ? value.slice(0, 49) + '…' : value
}

function deltaRow(change, first, next) {
  const { kind, path } = change
  const row = element('div', '', 'delta')
  const label = t(kind === 'changed' ? 'changedField' : kind)
  row.append(element('code', path), element('small', label))
  const values = element('div', '', 'values')
  if (kind !== 'added') values.append(element('span', preview(first, path), 'from'))
  if (kind === 'changed') values.append(element('span', '→'))
  else values.append(element('span', kind === 'added' ? '+' : '−'))
  if (kind !== 'removed') values.append(element('span', preview(next, path), 'to'))
  row.append(values)
  return row
}

function verdict(status, reason) {
  byId('report').dataset.status = status
  byId('verdict').textContent = t(status)
  byId('reason').textContent = reason
  const repeat = status === 'repeat'
  byId('route').setAttribute('d', repeat ? 'M6 18H41' : 'M7 18H16C26 18 22 6 33 6H41M16 18C26 18 22 30 33 30H41')
  byId('top-dot').setAttribute('visibility', repeat ? 'hidden' : 'visible')
  byId('end-dot').setAttribute('cy', repeat ? '18' : '30')
}

function refresh() {
  report = null
  const changes = byId('changed-fields')
  const skipped = byId('skipped')
  changes.replaceChildren()
  skipped.hidden = true
  skipped.querySelector('ul').replaceChildren()
  byId('truncated').hidden = true
  byId('save').disabled = true
  let source
  const original = sample(selected)
  const pristine = inputs.every((input, i) => input.value === original[i]) &&
    byId('key').value === '/id' && byId('ignore').value === '/attempt, /sent_at'
  for (const choice of choices) choice.setAttribute('aria-pressed', pristine && choice.dataset.example === selected)
  inputs.forEach((input, i) => {
    input.removeAttribute('aria-invalid')
    paint(input, pristine && selected === 'conflict' ? ['2490', '2790'][i] : '')
  })
  try {
    const [first, next] = inputs.map(input => {
      source = input
      return parseDelivery(input.value)
    })
    source = null
    const skip = byId('ignore').value.trim()
    const ignore = skip ? skip.split(',').map(p => p.trim()) : []
    report = compareDeliveries(first, next, { key: byId('key').value, ignore })
    const count = report.changeCount > 1 ? ' (' + report.changeCount + ')' : ''
    verdict(report.status, t(report.status + 'Help') + count)
    for (const change of report.changes) changes.append(deltaRow(change, first, next))
    if (report.ignoredCount) {
      skipped.hidden = false
      skipped.querySelector('summary').textContent = t('skipped') + ' (' + report.ignoredCount + ')'
      for (const path of report.ignored) skipped.querySelector('ul').append(element('li', path))
    }
    byId('truncated').hidden = !report.truncated
    byId('save').disabled = false
  } catch (error) {
    if (!(error instanceof DeliveryError)) throw error
    source?.setAttribute('aria-invalid', 'true')
    verdict('invalid', (source ? t(source.id) + '. ' : '') + t(error.code))
  }
}

function setLanguage() {
  document.documentElement.lang = lang
  document.title = t('page')
  document.querySelectorAll('[data-t]').forEach(node => { node.textContent = t(node.dataset.t) })
  const toggle = byId('lang')
  toggle.textContent = lang === 'ru' ? 'EN' : 'RU'
  toggle.lang = lang === 'ru' ? 'en' : 'ru'
  toggle.setAttribute('aria-label', lang === 'ru' ? 'English' : 'Русский')
  byId('reset').title = t('resetTitle')
  byId('changed-fields').setAttribute('aria-label', t('show'))
}

function locateExample() {
  const url = new URL(location.href)
  url.search = ''
  if (lang === 'en') url.searchParams.set('lang', lang)
  if (selected !== 'conflict') url.searchParams.set('case', selected)
  history.replaceState(null, '', url)
}

function restore() {
  const data = sample(selected)
  inputs.forEach((input, i) => {
    input.value = data[i]
    input.scrollTop = input.scrollLeft = 0
  })
  byId('key').value = '/id'
  byId('ignore').value = '/attempt, /sent_at'
  byId('skipped').open = false
  refresh()
}

byId('lang').addEventListener('click', () => {
  lang = lang === 'ru' ? 'en' : 'ru'
  setLanguage()
  locateExample()
  refresh()
})
byId('reset').addEventListener('click', restore)
for (const button of choices) {
  button.addEventListener('click', () => {
    selected = button.dataset.example
    locateExample()
    restore()
  })
}
for (const input of inputs) input.addEventListener('scroll', () => syncScroll(input))
for (const field of [...inputs, byId('key'), byId('ignore')]) field.addEventListener('input', refresh)

byId('save').addEventListener('click', () => {
  if (!report) return
  const blob = new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' })
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(blob)
  anchor.download = 'deliverydiff-' + report.status + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 5000)
})

byId('example').textContent = snippet
byId('copy').addEventListener('click', async () => {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(snippet)
    byId('copy').textContent = t('copied')
  } catch {
    const range = document.createRange()
    range.selectNodeContents(byId('example'))
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
    byId('copy').textContent = t('manual')
  }
  copyTimer = setTimeout(() => { byId('copy').textContent = t('copy') }, 2000)
})

setLanguage()
restore()
