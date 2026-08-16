import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Ledger } from '../src/sim/ledger.js';
import { PredictionLog, type Prediction } from '../src/sim/predictions.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'simtest-'));

test('a buy moves cash into a position at cost plus commission', () => {
  const ledger = new Ledger(tmp(), 10_000, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 100, commission: 4 });

  assert.equal(ledger.cash, 10_000 - 1_004);
  assert.equal(ledger.position('ACME')!.quantity, 10);
  assert.equal(ledger.position('ACME')!.averagePrice, 100);
  // Commission is a real cost: the book is worth less than it started.
  assert.equal(ledger.totalValue(), 9_996);
});

test('a second buy averages the cost basis', () => {
  const ledger = new Ledger(tmp(), 10_000, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 100, commission: 0 });
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 120, commission: 0 });
  assert.equal(ledger.position('ACME')!.averagePrice, 110);
  assert.equal(ledger.position('ACME')!.quantity, 20);
});

test('a sell realises P/L against the average cost, net of commission', () => {
  const ledger = new Ledger(tmp(), 10_000, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 100, commission: 0 });
  const fill = ledger.applyFill({ symbol: 'ACME', side: 'sell', quantity: 10, price: 130, commission: 4 });

  assert.equal(fill.realizedPnl, 296); // (130 - 100) * 10 - 4
  assert.equal(ledger.positions().length, 0);
  assert.equal(ledger.cash, 10_296);
  // Closing the position must not erase the P/L it produced.
  assert.equal(ledger.realizedPnl(), 296);
});

test('a partial sell leaves the average cost untouched', () => {
  const ledger = new Ledger(tmp(), 10_000, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 100, commission: 0 });
  ledger.applyFill({ symbol: 'ACME', side: 'sell', quantity: 4, price: 150, commission: 0 });
  assert.equal(ledger.position('ACME')!.quantity, 6);
  assert.equal(ledger.position('ACME')!.averagePrice, 100);
});

test('the ledger refuses to spend cash it does not have', () => {
  const ledger = new Ledger(tmp(), 500, 'EUR');
  assert.throws(
    () => ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 100, commission: 0 }),
    /available/,
  );
});

test('the ledger refuses to sell more than is held', () => {
  const ledger = new Ledger(tmp(), 10_000, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 2, price: 100, commission: 0 });
  assert.throws(
    () => ledger.applyFill({ symbol: 'ACME', side: 'sell', quantity: 5, price: 100, commission: 0 }),
    /exceeds/,
  );
});

test('the book survives a restart', () => {
  const dir = tmp();
  const first = new Ledger(dir, 10_000, 'EUR');
  first.applyFill({ symbol: 'ACME', side: 'buy', quantity: 5, price: 100, commission: 2 });
  first.recordEquity();

  const reopened = new Ledger(dir, 99_999, 'USD'); // constructor args are ignored once a book exists
  assert.equal(reopened.cash, first.cash);
  assert.equal(reopened.currency, 'EUR');
  assert.equal(reopened.position('ACME')!.quantity, 5);
  assert.equal(reopened.snapshot().equityCurve.length, 1);
});

test('marking to market moves NAV without moving cash', () => {
  const ledger = new Ledger(tmp(), 10_000, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 10, price: 100, commission: 0 });
  const cashBefore = ledger.cash;
  ledger.mark('ACME', 150);
  assert.equal(ledger.cash, cashBefore);
  assert.equal(ledger.totalValue(), 10_500);
  assert.ok(ledger.returnPct() > 4.9 && ledger.returnPct() < 5.1);
});

test('max drawdown measures peak to trough, not start to finish', () => {
  const ledger = new Ledger(tmp(), 100, 'EUR');
  ledger.applyFill({ symbol: 'ACME', side: 'buy', quantity: 1, price: 100, commission: 0 });

  // A curve that peaks at 120, troughs at 90, and recovers to 110: the answer
  // is the 25% fall from the peak, not the 10% gain from the start.
  for (const price of [120, 90, 110]) {
    ledger.mark('ACME', price);
    ledger.recordEquity();
  }
  assert.equal(Math.round(ledger.maxDrawdownPct()), 25);
  assert.equal(Math.round(ledger.returnPct()), 10);
});

test('predictions resolve only once the horizon has passed', () => {
  const dir = tmp();
  const logbook = new PredictionLog(dir);
  const t0 = new Date('2026-01-01T10:00:00Z');

  logbook.record([prediction({ ts: t0.toISOString(), stance: 'buy', price: 100 })]);
  logbook.recordMarks([{ ts: t0.toISOString(), symbol: 'ACME', price: 100 }]);

  // No later mark yet — nothing to score against.
  assert.equal(logbook.evaluate(5, t0.getTime() + 10 * 86_400_000).resolved.length, 0);

  logbook.recordMarks([{ ts: '2026-01-07T10:00:00Z', symbol: 'ACME', price: 110 }]);
  const { resolved } = logbook.evaluate(5, Date.parse('2026-01-08T10:00:00Z'));
  assert.equal(resolved.length, 1);
  assert.equal(Math.round(resolved[0]!.returnPct), 10);
  assert.equal(resolved[0]!.correct, true);
});

test('a bearish call is right when the instrument falls', () => {
  const logbook = new PredictionLog(tmp());
  logbook.record([prediction({ stance: 'sell', price: 100 })]);
  logbook.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-09T10:00:00Z', symbol: 'ACME', price: 90 },
  ]);
  const { resolved } = logbook.evaluate(5, Date.parse('2026-02-01T00:00:00Z'));
  assert.equal(resolved[0]!.correct, true);
  assert.equal(Math.round(resolved[0]!.signedReturnPct), 10);
});

test('hold is right when the instrument goes nowhere and wrong when it runs', () => {
  const flat = new PredictionLog(tmp());
  flat.record([prediction({ stance: 'hold', price: 100 })]);
  flat.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-09T10:00:00Z', symbol: 'ACME', price: 100.5 },
  ]);
  assert.equal(flat.evaluate(5, Date.parse('2026-02-01T00:00:00Z')).resolved[0]!.correct, true);

  const ran = new PredictionLog(tmp());
  ran.record([prediction({ stance: 'hold', price: 100 })]);
  ran.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-09T10:00:00Z', symbol: 'ACME', price: 130 },
  ]);
  assert.equal(ran.evaluate(5, Date.parse('2026-02-01T00:00:00Z')).resolved[0]!.correct, false);
});

test('scores aggregate per agent and count what is still pending', () => {
  const logbook = new PredictionLog(tmp());
  logbook.record([
    prediction({ agent: 'bull', stance: 'buy', price: 100 }),
    prediction({ agent: 'bear', stance: 'sell', price: 100 }),
    prediction({ agent: 'bull', ts: '2026-06-01T10:00:00Z', stance: 'buy', price: 100 }),
  ]);
  logbook.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-09T10:00:00Z', symbol: 'ACME', price: 110 },
  ]);

  const { scores } = logbook.evaluate(5, Date.parse('2026-02-01T00:00:00Z'));
  const bull = scores.find((s) => s.agent === 'bull')!;
  const bear = scores.find((s) => s.agent === 'bear')!;

  assert.equal(bull.resolved, 1);
  assert.equal(bull.pending, 1); // the June call has no outcome yet
  assert.equal(bull.hitRate, 1);
  assert.equal(bear.hitRate, 0);
  assert.ok(bear.avgSignedReturnPct! < 0);
});

test('an agent with nothing scored reports no rate rather than zero', () => {
  const logbook = new PredictionLog(tmp());
  logbook.record([prediction({ agent: 'newcomer', ts: '2099-01-01T10:00:00Z' })]);
  logbook.recordMarks([{ ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 }]);

  const score = logbook.evaluate(5, Date.parse('2026-02-01T00:00:00Z')).scores[0]!;
  assert.equal(score.resolved, 0);
  assert.equal(score.pending, 1);
  // 0% would read as "wrong every time"; null reads as "no data", which is true.
  assert.equal(score.hitRate, null);
  assert.equal(score.avgSignedReturnPct, null);
  assert.equal(score.highConvictionHitRate, null);
  assert.equal(score.highConvictionCount, 0);
});

test('an agent that never made a high-conviction call reports no high-conviction rate', () => {
  const logbook = new PredictionLog(tmp());
  logbook.record([prediction({ agent: 'cautious', conviction: 0.3 })]);
  logbook.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-09T10:00:00Z', symbol: 'ACME', price: 110 },
  ]);

  const score = logbook.evaluate(5, Date.parse('2026-02-01T00:00:00Z')).scores[0]!;
  assert.equal(score.hitRate, 1, 'it was right on its only call');
  assert.equal(score.highConvictionCount, 0);
  assert.equal(score.highConvictionHitRate, null, 'no high-conviction calls is not a 0% record');
});

test('scoring stays fast as the log grows', () => {
  const logbook = new PredictionLog(tmp());
  const marks: { ts: string; symbol: string; price: number }[] = [];
  const preds = [];
  let t = Date.parse('2026-01-01T09:00:00Z');
  for (let i = 0; i < 4000; i++) {
    t += 30 * 60 * 1000;
    const ts = new Date(t).toISOString();
    marks.push({ ts, symbol: 'ACME', price: 100 + (i % 20) });
    preds.push(prediction({ ts, price: 100 + (i % 20) }));
  }
  logbook.record(preds);
  logbook.recordMarks(marks);

  const started = performance.now();
  const { resolved } = logbook.evaluate(5, t + 86_400_000);
  const elapsed = performance.now() - started;

  assert.ok(resolved.length > 3000, 'most calls should resolve');
  // A linear scan per prediction made this quadratic; it took tens of seconds
  // on a few months of history.
  assert.ok(elapsed < 1500, `scoring 4000 predictions took ${elapsed.toFixed(0)}ms`);
});

test('the track record is withheld until the sample is big enough to mean anything', () => {
  const logbook = new PredictionLog(tmp());
  logbook.record([prediction({ agent: 'bull', stance: 'buy', price: 100 })]);
  logbook.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-09T10:00:00Z', symbol: 'ACME', price: 110 },
  ]);
  const { scores } = logbook.evaluate(5, Date.parse('2026-02-01T00:00:00Z'));
  assert.equal(PredictionLog.trackRecordFor(scores, 'bull', 5), null);
});

test('the track record says so plainly when there are no high-conviction calls', () => {
  const logbook = new PredictionLog(tmp());
  logbook.record(
    Array.from({ length: 6 }, (_, i) =>
      prediction({ agent: 'bull', conviction: 0.4, ts: `2026-01-0${i + 1}T10:00:00Z` }),
    ),
  );
  logbook.recordMarks([
    { ts: '2026-01-01T10:00:00Z', symbol: 'ACME', price: 100 },
    { ts: '2026-01-20T10:00:00Z', symbol: 'ACME', price: 110 },
  ]);

  const { scores } = logbook.evaluate(5, Date.parse('2026-03-01T00:00:00Z'));
  const record = PredictionLog.trackRecordFor(scores, 'bull', 5);
  assert.match(record ?? '', /not yet made a call with conviction/);
  assert.doesNotMatch(record ?? '', /conviction of 0\.7 or more: \d+% right/);
});

function prediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    ts: '2026-01-01T10:00:00Z',
    cycleId: 'c1',
    agent: 'bull',
    agentName: 'Bullish Growth Advocate',
    symbol: 'ACME',
    stance: 'buy',
    conviction: 0.8,
    price: 100,
    ...overrides,
  };
}
