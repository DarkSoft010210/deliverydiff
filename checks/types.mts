import { compareDeliveries, parseDelivery, DeliveryError, type Report } from 'deliverydiff'

const order = { id: 'one', lines: [{ sku: 'A', qty: 1 }] } as const
const result: Report = compareDeliveries(order, parseDelivery('{"id":"one"}'), { ignore: ['/at'] })
const status: 'repeat' | 'different' | 'conflict' = result.status
const reason: string = new DeliveryError('IDENTITY').code
void [status, reason]

// Type-level assertions only. These deliberately invalid calls should never run.
function invalidUsage() {
  // @ts-expect-error a single string is not a list of pointers
  compareDeliveries(order, order, { ignore: '/at' })
  // @ts-expect-error raw request bodies must be parsed first
  compareDeliveries('{}', order)
}
void invalidUsage
