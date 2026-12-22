/** One second of synthetic demand. No provider calls or response generation. */
export function simulate({ capacity = 60, faq = 25, permitted = false } = {}) {
  for (const n of [capacity, faq]) {
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new RangeError('Expected an integer from 0 through 100')
  }
  if (typeof permitted !== 'boolean') throw new TypeError('Expected an explicit boolean policy')
  const model = permitted ? Math.min(capacity, 100 - faq) : 0
  return { publicCache: faq, model, retry: 100 - faq - model }
}
