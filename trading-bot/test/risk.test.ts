import assert from 'node:assert/strict';
import test from 'node:test';
import type { Decision, ProposedTrade } from '../src/agents/types.js';
import type { Config } from '../src/config.js';
import type { DayState } from '../src/journal.js';
import type { PortfolioSnapshot } from '../src/market/snapshot.js';
import { applyRiskLimits } from '../src/risk/engine.js';

const cfg = {
  broker: {} as Config['broker'],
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
  stateDir: '/tmp/does-not-matter',
} as Config;

const dayState: DayState = { date: '2026-01-01', ordersPlaced: 0, openingValue: 10_000, halted: false };

function snapshot(overrides: Partial<PortfolioSnapshot> = {}): PortfolioSnapshot {
  return {
    takenAt: new Date().toISOString(),
    account: { id: 'ACC1', currency: 'EUR', cash: 5_000, totalValue: 10_000 },
    positions: [],
    grossExposurePct: 0,
    instruments: [
      {
        symbol: 'ACME',
        quote: { symbol: 'ACME', last: 100, bid: 99.9, ask: 100.1, currency: 'EUR', timestamp: '' },
        technicals: {},
        recentCloses: [],
      },
    ],
    ...overrides,
  };
}

function trade(overrides: Partial<ProposedTrade> = {}): ProposedTrade {
  return {
    symbol: 'ACME',
    action: 'buy',
    quantity: 1,
    orderType: 'market',
    limitPrice: null,
    stopLoss: null,
    takeProfit: null,
    confidence: 0.8,
    rationale: 'test',
    dissent: 'none',
    ...overrides,
  };
}

const decision = (trades: ProposedTrade[], consensus = 0.9): Decision => ({
  trades,
  portfolioComment: 'test',
  consensus,
});

test('caps a buy at the per-position percentage limit', () => {
  // 5% of a 10,000 NAV = 500 EUR = 5 units at 100.
  const out = applyRiskLimits(decision([trade({ quantity: 50 })]), snapshot(), cfg, dayState);
  assert.equal(out.accepted.length, 1);
  assert.equal(out.accepted[0]!.quantity, 5);
});

test('caps a buy at the absolute notional limit when it binds first', () => {
  const tight = { ...cfg, risk: { ...cfg.risk, maxPositionPct: 90, maxOrderNotional: 250 } } as Config;
  const out = applyRiskLimits(decision([trade({ quantity: 50 })]), snapshot(), tight, dayState);
  assert.equal(out.accepted[0]!.quantity, 2);
});

test('never buys more than available cash allows', () => {
  const poor = snapshot({ account: { id: 'ACC1', currency: 'EUR', cash: 150, totalValue: 10_000 } });
  const out = applyRiskLimits(decision([trade({ quantity: 50 })]), poor, cfg, dayState);
  assert.equal(out.accepted[0]!.quantity, 1);
});

test('rejects instruments outside the configured universe', () => {
  const out = applyRiskLimits(decision([trade({ symbol: 'OTHER' })]), snapshot(), cfg, dayState);
  assert.equal(out.accepted.length, 0);
  assert.match(out.verdicts[0]!.status === 'rejected' ? out.verdicts[0]!.reason : '', /BOT_UNIVERSE|market data/);
});

test('refuses to sell what is not held (long-only)', () => {
  const out = applyRiskLimits(decision([trade({ action: 'sell', quantity: 5 })]), snapshot(), cfg, dayState);
  assert.equal(out.accepted.length, 0);
  assert.match(out.verdicts[0]!.status === 'rejected' ? out.verdicts[0]!.reason : '', /no long position/);
});

test('trims a sell to the quantity actually held', () => {
  const held = snapshot({
    positions: [
      {
        symbol: 'ACME',
        quantity: 3,
        averagePrice: 90,
        lastPrice: 100,
        marketValue: 300,
        unrealizedPnl: 30,
      },
    ],
  });
  const out = applyRiskLimits(decision([trade({ action: 'sell', quantity: 10 })]), held, cfg, dayState);
  assert.equal(out.accepted[0]!.quantity, 3);
});

test('blocks the cycle when consensus is below the threshold', () => {
  const out = applyRiskLimits(decision([trade()], 0.3), snapshot(), cfg, dayState);
  assert.equal(out.accepted.length, 0);
  assert.match(out.haltReason ?? '', /consensus/);
});

test('the kill switch blocks everything', () => {
  const killed = { ...cfg, trading: { ...cfg.trading, killSwitch: true } } as Config;
  const out = applyRiskLimits(decision([trade()]), snapshot(), killed, dayState);
  assert.equal(out.accepted.length, 0);
  assert.match(out.haltReason ?? '', /KILL_SWITCH/);
});

test('halts once the daily drawdown limit is breached', () => {
  const down = snapshot({ account: { id: 'ACC1', currency: 'EUR', cash: 5_000, totalValue: 9_600 } });
  const out = applyRiskLimits(decision([trade()]), down, cfg, dayState);
  assert.match(out.haltReason ?? '', /drawdown/);
});

test('rejects a limit price far away from the market', () => {
  const out = applyRiskLimits(
    decision([trade({ orderType: 'limit', limitPrice: 200 })]),
    snapshot(),
    cfg,
    dayState,
  );
  assert.equal(out.accepted.length, 0);
  assert.match(out.verdicts[0]!.status === 'rejected' ? out.verdicts[0]!.reason : '', /away from the last price/);
});

test('rejects a buy whose stop sits above the entry price', () => {
  const out = applyRiskLimits(decision([trade({ stopLoss: 120 })]), snapshot(), cfg, dayState);
  assert.equal(out.accepted.length, 0);
  assert.match(out.verdicts[0]!.status === 'rejected' ? out.verdicts[0]!.reason : '', /Stop loss/);
});

test('respects the daily order count already used', () => {
  const used: DayState = { ...dayState, ordersPlaced: 10 };
  const out = applyRiskLimits(decision([trade()]), snapshot(), cfg, used);
  assert.equal(out.accepted.length, 0);
  assert.match(out.verdicts[0]!.status === 'rejected' ? out.verdicts[0]!.reason : '', /Daily order limit/);
});

test('holds are not orders', () => {
  const out = applyRiskLimits(decision([trade({ action: 'hold', quantity: 0 })]), snapshot(), cfg, dayState);
  assert.equal(out.accepted.length, 0);
  assert.equal(out.verdicts.length, 0);
});
