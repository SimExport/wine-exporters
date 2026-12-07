import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import i18n from '@/i18n'
import { formatDateOnly } from './crm-dates'

test('next action date shows the stored calendar day in French and English', async () => {
  await i18n.changeLanguage('fr')
  assert.equal(formatDateOnly('2026-12-14'), '14/12/2026')
  await i18n.changeLanguage('en')
  assert.equal(formatDateOnly('2026-12-14'), '12/14/2026')
  await i18n.changeLanguage('fr')
})

test('next action date is empty when there is no usable date', () => {
  assert.equal(formatDateOnly(null), '')
  assert.equal(formatDateOnly(''), '')
  assert.equal(formatDateOnly('2026-02-31'), '')
  assert.equal(formatDateOnly('bientôt'), '')
})
