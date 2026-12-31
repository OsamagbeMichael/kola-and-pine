import { expect, test } from 'vitest'
import { gapPercent } from './numbers'

test('480 against 420 is 12.5%', () => expect(gapPercent(480, 420)).toBe(12.5))
test('the order of the two does not matter', () => expect(gapPercent(420, 480)).toBe(12.5))
test('no gap is 0', () => expect(gapPercent(300, 300)).toBe(0))
test('two zeros are 0, not NaN', () => expect(gapPercent(0, 0)).toBe(0))
