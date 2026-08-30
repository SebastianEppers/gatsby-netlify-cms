import assert from 'node:assert/strict';
import test from 'node:test';
import type { Candle } from '../src/broker/types.js';
import { annualizedVolatilityPct, atr, ema, pctChange, rsi, sma } from '../src/market/indicators.js';
import { normalizeAccount, normalizePosition, normalizeQuote, toArray } from '../src/broker/normalize.js';

test('sma averages the trailing window only', () => {
  assert.equal(sma([1, 2, 3, 4, 5], 3), 4);
  assert.equal(sma([1, 2], 3), undefined);
});

test('ema reacts to a fresh move faster than sma', () => {
  const jump = [...Array.from({ length: 20 }, () => 100), 200];
  assert.ok(ema(jump, 5)! > sma(jump, 5)!);
  assert.equal(ema([1, 2], 5), undefined);
});

test('rsi is 100 for an unbroken advance and low for an unbroken decline', () => {
  const up = Array.from({ length: 30 }, (_, i) => 100 + i);
  const down = Array.from({ length: 30 }, (_, i) => 100 - i);
  assert.equal(rsi(up, 14), 100);
  assert.ok(rsi(down, 14)! < 5);
});

test('rsi needs period + 1 observations', () => {
  assert.equal(rsi([1, 2, 3], 14), undefined);
});

test('atr grows with the size of the daily range', () => {
  const candle = (low: number, high: number): Candle => ({
    time: '',
    open: low,
    high,
    low,
    close: (low + high) / 2,
  });
  const calm = Array.from({ length: 20 }, () => candle(100, 101));
  const wild = Array.from({ length: 20 }, () => candle(100, 110));
  assert.ok(atr(wild, 14)! > atr(calm, 14)!);
});

test('a flat series has zero annualised volatility', () => {
  assert.equal(annualizedVolatilityPct(Array.from({ length: 40 }, () => 100)), 0);
});

test('pctChange handles a zero base without producing Infinity', () => {
  assert.equal(pctChange(0, 50), 0);
  assert.equal(pctChange(200, 250), 25);
});

test('toArray unwraps the common list envelopes', () => {
  assert.deepEqual(toArray([1, 2]), [1, 2]);
  assert.deepEqual(toArray({ data: [1] }), [1]);
  assert.deepEqual(toArray({ content: [2] }), [2]);
  assert.deepEqual(toArray({ nothing: 1 }), []);
});

test('account normalisation accepts alternative field spellings', () => {
  const a = normalizeAccount({ accountId: 42, cashBalance: '1000,5', netAssetValue: 2500, currencyCode: 'EUR' });
  assert.equal(a.id, '42');
  assert.equal(a.cash, 1000.5);
  assert.equal(a.totalValue, 2500);
});

test('position normalisation derives market value and pnl when absent', () => {
  const p = normalizePosition({ isin: 'DE0007164600', qty: 10, buyPrice: 90, currentPrice: 100 });
  assert.equal(p.marketValue, 1000);
  assert.equal(p.unrealizedPnl, 100);
});

test('quote normalisation fails loudly when no price field is recognised', () => {
  assert.throws(() => normalizeQuote({ nope: 1 }, 'ACME'), /last price/);
});
