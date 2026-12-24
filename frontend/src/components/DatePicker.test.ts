import { describe, expect, it } from 'vitest'
import { isValidDueDate } from './DatePicker'

describe('Project and Step due-date calendar validation', () => {
  it.each([
    ['31/12/26', true],
    ['29/02/24', true],
    ['', true],
    ['31/02/27', false],
    ['1/2/27', false],
    ['tomorrow', false],
  ])('validates %s as %s', (value, expected) => {
    expect(isValidDueDate(value)).toBe(expected)
  })
})
