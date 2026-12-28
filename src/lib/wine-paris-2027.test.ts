import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  hasWineParis2027,
  mapWineParisPreferences,
  wineParisFilterPayload,
} from './wine-paris-2027';

describe('Wine Paris 2027 contact helpers', () => {
  test('detects only the Wine Paris 2027 trade-show marker', () => {
    assert.equal(hasWineParis2027(['wine_paris_2027']), true);
    assert.equal(hasWineParis2027(['another_show']), false);
    assert.equal(hasWineParis2027(null), false);
    assert.equal(hasWineParis2027('wine_paris_2027'), false);
  });

  test('sends only non-empty optional filters', () => {
    assert.deepEqual(wineParisFilterPayload({ region: ' Bordeaux ', product: '', culture: '', price: 'Premium' }), {
      region: 'Bordeaux', price: 'Premium',
    });
    assert.deepEqual(wineParisFilterPayload({ region: '', product: '', culture: '', price: '' }), {});
  });

  test('normalizes preference values and ignores empty entries', () => {
    const result = mapWineParisPreferences([
      {
        region: ['Bordeaux', 'Bordeaux', ' Loire '],
        product: 'Still wine - Red',
        price: 'Premium',
        culture: ['Organic agriculture'],
        volume: 12000,
        activity: ['Importateur'],
      },
      { region: ' ', product: null },
      null,
    ]);
    assert.deepEqual(result, [{
      region: ['Bordeaux', 'Loire'],
      product: ['Still wine - Red'],
      price: ['Premium'],
      culture: ['Organic agriculture'],
      volume: ['12000'],
      activity: ['Importateur'],
    }]);
  });

  test('returns no preferences for an empty or invalid response', () => {
    assert.deepEqual(mapWineParisPreferences([]), []);
    assert.deepEqual(mapWineParisPreferences(null), []);
    assert.deepEqual(mapWineParisPreferences([{}, { region: [] }]), []);
  });
});
