export type JSONValue = null | boolean | number | string | readonly JSONValue[] | Delivery
export type Delivery = { readonly [name: string]: JSONValue }
export type ErrorCode = 'ROOT' | 'JSON' | 'VALUE' | 'NUMBER' | 'DUPLICATE' | 'IDENTITY' | 'OPTIONS' | 'LIMIT'

export class DeliveryError extends TypeError {
  constructor(code: ErrorCode)
  readonly code: ErrorCode
}

export interface Options {
  /** JSON Pointer to a non-blank string or safe integer. Default /id. */
  key?: string
  /** Exact JSON Pointers to ignore. May not overlap the identity. */
  ignore?: readonly string[]
  /** Maximum entries per list, 1..1000. Default 50. Counts are never capped. */
  limit?: number
}

export interface Report {
  status: 'repeat' | 'conflict' | 'different'
  changes: { path: string, kind: 'added' | 'removed' | 'changed' }[]
  ignored: string[]
  changeCount: number
  ignoredCount: number
  truncated: boolean
}

export function parseDelivery(text: string): Delivery
export function compareDeliveries(first: Delivery, next: Delivery, options?: Options): Report
