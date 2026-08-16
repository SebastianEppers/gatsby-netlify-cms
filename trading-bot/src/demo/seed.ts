import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AgentReport, Decision, Opinion, Stance } from '../agents/types.js';
import { PANEL } from '../agents/personas.js';
import type { Candle } from '../broker/types.js';
import type { Config } from '../config.js';
import { log } from '../logger.js';
import type { InstrumentSnapshot, PortfolioSnapshot } from '../market/snapshot.js';
import { annualizedVolatilityPct, atr, pctChange, rsi, sma } from '../market/indicators.js';
import { applyRiskLimits } from '../risk/engine.js';
import { Ledger } from '../sim/ledger.js';
import { PredictionLog, type Prediction } from '../sim/predictions.js';
import { generateSeries } from './market.js';

const DEFAULT_SYMBOLS = ['DE0007164600', 'US0378331005', 'NL0010273215', 'US88160R1014'];

/**
 * Builds a plausible multi-week history so the dashboard can be looked at
 * before any credential exists.
 *
 * The accounting is real: fills go through the same Ledger and the same
 * `applyRiskLimits` the live bot uses, so position caps, the long-only rule and
 * the cost basis all behave exactly as they will in a real run. What is
 * fabricated is the market (a synthetic random walk) and the agents' reasoning
 * (templated, no model is called). Treat the numbers as a UI fixture, never as
 * evidence about the strategy.
 */
export function seedDemo(cfg: Config, days: number): void {
  // Use the configured universe, topped up from the defaults — a one-symbol
  // universe makes for a thin demo of a panel that argues about allocation.
  const symbols = [...new Set([...cfg.trading.universe, ...DEFAULT_SYMBOLS])].slice(0, 4);
  const stateDir = cfg.stateDir;

  // The seeded instruments are the demo's universe. Without this the risk
  // engine correctly rejects every buy outside BOT_UNIVERSE, and the demo looks
  // broken rather than illustrative.
  cfg = { ...cfg, trading: { ...cfg.trading, universe: symbols } };

  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  for (const file of ['ledger.json', 'journal.jsonl', 'predictions.jsonl', 'marks.jsonl', 'day-state.json']) {
    fs.rmSync(path.join(stateDir, file), { force: true });
  }

  const ledger = new Ledger(stateDir, cfg.sim.initialCash, cfg.sim.currency);
  const predictions = new PredictionLog(stateDir);
  const journalLines: string[] = [];
  const history = new Map(symbols.map((s) => [s, generateSeries(s, days + 200).candles]));

  // Timestamps are rewritten at the end; the loop below records real fills in
  // real order, we only relabel when they happened.
  const fillTimes: string[] = [];
  const equityTimes: string[] = [];
  const startMs = Date.now() - days * 86_400_000;

  for (let day = 0; day < days; day++) {
    const at = new Date(startMs + day * 86_400_000);
    // Weekends have no cycle, same as a real schedule against a closed market.
    if (at.getUTCDay() === 0 || at.getUTCDay() === 6) continue;

    const cutoff = 200 + day;
    const instruments = symbols.map((symbol) => buildInstrument(symbol, history.get(symbol)!, cutoff, ledger));
    for (const i of instruments) ledger.mark(i.symbol, i.quote.last);

    const snapshot: PortfolioSnapshot = {
      takenAt: at.toISOString(),
      account: {
        id: 'SIM',
        currency: ledger.currency,
        cash: ledger.cash,
        totalValue: ledger.totalValue(),
      },
      positions: ledger.positions().map((p) => ({
        symbol: p.symbol,
        quantity: p.quantity,
        averagePrice: p.averagePrice,
        lastPrice: p.lastMark,
        marketValue: p.quantity * p.lastMark,
        unrealizedPnl: (p.lastMark - p.averagePrice) * p.quantity,
      })),
      instruments,
      grossExposurePct: ledger.totalValue() > 0 ? (ledger.positionsValue() / ledger.totalValue()) * 100 : 0,
    };

    const cycleId = crypto.randomUUID();
    const reports = PANEL.map((persona) => ({ persona, report: opine(persona.id, instruments) }));
    const decision = decide(reports, snapshot);

    predictions.record(
      reports.flatMap(({ persona, report }) =>
        report.opinions.map(
          (o): Prediction => ({
            ts: at.toISOString(),
            cycleId,
            agent: persona.id,
            agentName: persona.displayName,
            symbol: o.symbol,
            stance: o.stance,
            conviction: o.conviction,
            price: instruments.find((i) => i.symbol === o.symbol)!.quote.last,
          }),
        ),
      ),
    );
    predictions.recordMarks(
      instruments.map((i) => ({ ts: at.toISOString(), symbol: i.symbol, price: i.quote.last })),
    );

    // The real gate, on fabricated proposals — the caps and rejections you see
    // in the demo are the ones that will apply live.
    const risk = applyRiskLimits(decision, snapshot, cfg, {
      date: at.toISOString().slice(0, 10),
      ordersPlaced: 0,
      openingValue: ledger.totalValue(),
      halted: false,
    });

    for (const order of risk.accepted) {
      const price = instruments.find((i) => i.symbol === order.symbol)!.quote.last;
      const slipped = order.side === 'buy' ? price * (1 + cfg.sim.slippageBps / 10_000) : price * (1 - cfg.sim.slippageBps / 10_000);
      const commission = cfg.sim.commissionFixed + (slipped * order.quantity * cfg.sim.commissionBps) / 10_000;
      try {
        ledger.applyFill({
          symbol: order.symbol,
          side: order.side,
          quantity: order.quantity,
          price: Math.round(slipped * 10_000) / 10_000,
          commission,
          reference: order.reference,
        });
        fillTimes.push(at.toISOString());
      } catch {
        // Cash ran out between the risk check and the fill; skip, as live would.
      }
    }

    ledger.recordEquity();
    equityTimes.push(at.toISOString());

    journalLines.push(
      JSON.stringify({
        ts: at.toISOString(),
        kind: 'cycle',
        payload: {
          cycleId,
          account: 'SIM',
          nav: ledger.totalValue(),
          cash: ledger.cash,
          currency: ledger.currency,
          mode: 'paper',
          demo: true,
          dryRun: false,
          reports: reports.map((r) => ({
            agent: r.persona.id,
            agentName: r.persona.displayName,
            marketView: r.report.marketView,
            opinions: r.report.opinions,
          })),
          decision,
          riskReview: {
            verdict: 'approve',
            concerns: [],
            summary: 'Demo fixture — no risk officer was consulted for seeded history.',
          },
          revised: false,
          verdicts: risk.verdicts,
          usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
        },
      }),
    );
  }

  fs.writeFileSync(path.join(stateDir, 'journal.jsonl'), journalLines.join('\n') + '\n');
  retime(path.join(stateDir, 'ledger.json'), fillTimes, equityTimes);

  log.info(
    `Seeded ${journalLines.length} demo cycles over ${days} days across ${symbols.length} instruments ` +
      `→ ${stateDir}`,
  );
}

/** The Ledger stamps wall-clock times; the seeded history needs its own clock. */
function retime(file: string, fillTimes: string[], equityTimes: string[]): void {
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    startedAt: string;
    fills: { ts: string }[];
    equityCurve: { ts: string }[];
  };
  state.startedAt = equityTimes[0] ?? state.startedAt;
  state.fills.forEach((f, i) => (f.ts = fillTimes[i] ?? f.ts));
  state.equityCurve.forEach((p, i) => (p.ts = equityTimes[i] ?? p.ts));
  fs.writeFileSync(file, JSON.stringify(state, null, 2), { mode: 0o600 });
}

function buildInstrument(symbol: string, candles: Candle[], cutoff: number, ledger: Ledger): InstrumentSnapshot {
  const window = candles.slice(0, cutoff);
  const closes = window.map((c) => c.close);
  const last = closes[closes.length - 1]!;
  const spread = Math.max(0.01, last * 0.0006);
  const position = ledger.position(symbol);

  return {
    symbol,
    quote: {
      symbol,
      bid: last - spread,
      ask: last + spread,
      last,
      currency: ledger.currency,
      timestamp: window[window.length - 1]!.time,
      previousClose: closes[closes.length - 2],
    },
    technicals: {
      sma20: sma(closes, 20),
      sma50: sma(closes, 50),
      sma200: sma(closes, 200),
      rsi14: rsi(closes, 14),
      atr14: atr(window, 14),
      annualizedVolPct: annualizedVolatilityPct(closes),
      changeDayPct: pctChange(closes[closes.length - 2] ?? last, last),
      change1mPct: closes[closes.length - 22] ? pctChange(closes[closes.length - 22]!, last) : undefined,
      change6mPct: closes[closes.length - 127] ? pctChange(closes[closes.length - 127]!, last) : undefined,
    },
    position: position && position.quantity > 0
      ? {
          symbol,
          quantity: position.quantity,
          averagePrice: position.averagePrice,
          lastPrice: last,
          marketValue: position.quantity * last,
          unrealizedPnl: (last - position.averagePrice) * position.quantity,
        }
      : undefined,
    recentCloses: closes.slice(-30),
  };
}

/** Persona tilt applied to momentum — enough variety that the scorecard differentiates. */
const TILT: Record<string, number> = {
  analyst: 0,
  technical: 0.15,
  bull: 0.55,
  bear: -0.6,
  conservative: -0.25,
  quant: 0.05,
};

function opine(agentId: string, instruments: InstrumentSnapshot[]): AgentReport {
  const tilt = TILT[agentId] ?? 0;
  const opinions: Opinion[] = instruments.map((i) => {
    const t = i.technicals;
    const trend = t.sma50 && t.sma200 ? Math.sign(t.sma50 - t.sma200) : 0;
    const momentum = (t.change1mPct ?? 0) / 12;
    const stretched = (t.rsi14 ?? 50) > 70 ? -0.4 : (t.rsi14 ?? 50) < 30 ? 0.4 : 0;
    const raw = trend * 0.35 + momentum + stretched + tilt;

    const stance: Stance =
      raw > 0.75 ? 'strong_buy' : raw > 0.25 ? 'buy' : raw < -0.6 ? 'sell' : raw < -0.2 ? 'reduce' : 'hold';
    const conviction = Math.min(0.95, Math.max(0.2, Math.abs(raw) * 0.6 + 0.25));

    return {
      symbol: i.symbol,
      stance,
      conviction: Math.round(conviction * 100) / 100,
      thesis:
        `Demo fixture. 50-day is ${trend >= 0 ? 'above' : 'below'} the 200-day, one-month change ` +
        `${(t.change1mPct ?? 0).toFixed(1)}%, RSI ${(t.rsi14 ?? 50).toFixed(0)}. No model was called to produce this text.`,
      keyRisks: ['Synthetic price series', 'No fundamental or news input in the demo fixture'],
      invalidation: `Daily close below ${(i.quote.last * 0.93).toFixed(2)}`,
      suggestedWeightPct: stance === 'strong_buy' ? 8 : stance === 'buy' ? 5 : 0,
    };
  });

  return { opinions, marketView: 'Demo fixture — synthetic market, no live data behind this view.' };
}

function decide(
  reports: { persona: { id: string }; report: AgentReport }[],
  snapshot: PortfolioSnapshot,
): Decision {
  const trades: Decision['trades'] = [];
  const score = new Map<string, number[]>();

  for (const { report } of reports) {
    for (const o of report.opinions) {
      const value = { strong_buy: 1, buy: 0.5, hold: 0, reduce: -0.5, sell: -1 }[o.stance] * o.conviction;
      score.set(o.symbol, [...(score.get(o.symbol) ?? []), value]);
    }
  }

  for (const instrument of snapshot.instruments) {
    const values = score.get(instrument.symbol) ?? [];
    const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1);
    const held = snapshot.positions.find((p) => p.symbol === instrument.symbol);
    const price = instrument.quote.last;

    if (mean > 0.28 && snapshot.account.cash > price * 2) {
      const target = Math.floor((snapshot.account.totalValue * 0.04) / price);
      if (target > 0) {
        trades.push({
          symbol: instrument.symbol,
          action: 'buy',
          quantity: target,
          orderType: 'market',
          limitPrice: null,
          stopLoss: Math.round(price * 0.92 * 100) / 100,
          takeProfit: null,
          confidence: Math.min(0.9, 0.4 + mean),
          rationale: 'Demo fixture: the panel leaned bullish and cash was available.',
          dissent: 'The bear seat read the same tape as extended.',
        });
      }
    } else if (mean < -0.3 && held) {
      trades.push({
        symbol: instrument.symbol,
        action: 'sell',
        quantity: held.quantity,
        orderType: 'market',
        limitPrice: null,
        stopLoss: null,
        takeProfit: null,
        confidence: Math.min(0.9, 0.4 + Math.abs(mean)),
        rationale: 'Demo fixture: the panel turned negative on a held position.',
        dissent: 'The bull seat wanted to hold through the drawdown.',
      });
    }
  }

  const consensus = trades.length === 0 ? 1 : 0.7;
  return {
    trades,
    portfolioComment: 'Demo fixture — this plan came from a scripted heuristic, not from a model.',
    consensus,
  };
}
