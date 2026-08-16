import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Config } from '../src/config.js';
import { FixtureBroker, generateSeries } from '../src/demo/market.js';
import { seedDemo } from '../src/demo/seed.js';
import { Ledger } from '../src/sim/ledger.js';
import { PredictionLog } from '../src/sim/predictions.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'demotest-'));

function config(stateDir: string): Config {
  return {
    broker: { endpoints: {} } as Config['broker'],
    llm: { model: 'claude-opus-5', effort: 'high' },
    trading: { mode: 'paper', universe: ['ACME'], intervalMinutes: 30, killSwitch: false },
    risk: {
      maxPositionPct: 5,
      maxInstrumentPct: 15,
      maxOrderNotional: 2000,
      maxDailyDrawdownPct: 3,
      maxOrdersPerDay: 10,
      minConsensus: 0.6,
    },
    sim: {
      initialCash: 10_000,
      currency: 'EUR',
      commissionFixed: 4,
      commissionBps: 0,
      slippageBps: 5,
      horizonDays: 5,
      feedback: true,
    },
    dashboardPort: 4173,
    stateDir,
  } as Config;
}

test('the synthetic market is deterministic across runs', () => {
  const a = generateSeries('ACME', 50);
  const b = generateSeries('ACME', 50);
  assert.deepEqual(a.candles, b.candles);
  assert.notDeepEqual(generateSeries('OTHER', 50).candles, a.candles);
});

test('generated candles are internally consistent', () => {
  for (const candle of generateSeries('ACME', 120).candles) {
    assert.ok(candle.high >= candle.low, 'high must not sit below low');
    assert.ok(candle.high >= candle.close && candle.high >= candle.open);
    assert.ok(candle.low <= candle.close && candle.low <= candle.open);
    assert.ok(candle.close > 0);
  }
});

test('the fixture broker refuses to execute orders itself', async () => {
  await assert.rejects(() => new FixtureBroker().placeOrder(), /SimulationBroker/);
});

test('the fixture broker quotes a spread around the last close', async () => {
  const broker = new FixtureBroker();
  const quote = await broker.getQuote('ACME');
  assert.ok(quote.bid! < quote.last && quote.ask! > quote.last);
  const candles = await broker.getCandles('ACME', 30);
  assert.equal(candles.length, 30);
  assert.equal(candles[candles.length - 1]!.close, quote.last);
});

test('seeding writes a complete, self-consistent history', () => {
  const dir = tmp();
  seedDemo(config(dir), 40);

  for (const file of ['ledger.json', 'journal.jsonl', 'predictions.jsonl', 'marks.jsonl']) {
    assert.ok(fs.existsSync(path.join(dir, file)), `${file} should exist`);
  }

  const ledger = new Ledger(dir, 10_000, 'EUR');
  const state = ledger.snapshot();
  assert.ok(state.equityCurve.length > 20, 'a 40-day seed should produce weekday cycles');
  assert.ok(ledger.totalValue() > 0);

  // Cash plus holdings must still reconcile against the fills that produced them.
  const cashFromFills = state.fills.reduce((sum, f) => sum + f.cashDelta, 10_000);
  assert.ok(Math.abs(cashFromFills - ledger.cash) < 0.01, 'cash must equal the sum of fill cash deltas');

  // Backdated: the history should end at or before now and start well before it.
  const first = Date.parse(state.equityCurve[0]!.ts);
  const last = Date.parse(state.equityCurve[state.equityCurve.length - 1]!.ts);
  assert.ok(first < last && last <= Date.now() + 1000);

  const { scores } = new PredictionLog(dir).evaluate(5);
  assert.equal(scores.length, 6, 'every panel seat should have a scorecard row');
  for (const score of scores) assert.ok(score.resolved > 0, `${score.agent} should have scored calls`);
});

test('seeding stays inside the directory it was given', () => {
  const dir = tmp();
  const sibling = tmp();
  fs.writeFileSync(path.join(sibling, 'ledger.json'), '{"do-not-touch":true}');

  seedDemo(config(dir), 20);

  assert.equal(fs.readFileSync(path.join(sibling, 'ledger.json'), 'utf8'), '{"do-not-touch":true}');
});

test('seeding twice replaces the history rather than appending to it', () => {
  const dir = tmp();
  seedDemo(config(dir), 30);
  const firstCycles = fs.readFileSync(path.join(dir, 'journal.jsonl'), 'utf8').trim().split('\n').length;

  seedDemo(config(dir), 30);
  const secondCycles = fs.readFileSync(path.join(dir, 'journal.jsonl'), 'utf8').trim().split('\n').length;

  assert.equal(firstCycles, secondCycles);
});
