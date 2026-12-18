export function sample(name) {
  const first = {
    id: 'evt_8042',
    order: { sku: 'AC-16', amount: 2490, currency: 'RUB' },
    attempt: 1,
    sent_at: '09:41:12'
  }
  const next = {
    ...first,
    order: { ...first.order },
    attempt: 2,
    sent_at: '09:41:47'
  }
  if (name === 'conflict') next.order.amount = 2790
  if (name === 'different') {
    next.id = 'evt_8043'
    next.attempt = 1
  }
  return [first, next].map(data => JSON.stringify(data, null, 2))
}

export const snippet = `import { compareDeliveries } from './deliverydiff.mjs'

const first = { id: 'evt_8042', amount: 2490, attempt: 1 }
const next  = { id: 'evt_8042', amount: 2790, attempt: 2 }

const report = compareDeliveries(first, next, {
  key: '/id', ignore: ['/attempt']
})

console.log(report.status, report.changes[0].path)
// conflict /amount`
