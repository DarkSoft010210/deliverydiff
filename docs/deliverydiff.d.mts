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
