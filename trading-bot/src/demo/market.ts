import type { Account, Broker, Candle, Quote } from '../broker/types.js';

/**
 * A deterministic synthetic market, so the demo and the offline mode produce
 * the same series on every machine and every run. Not a backtest: these prices
 * are invented, and no conclusion about a strategy can be drawn from them.
 */

/** mulberry32 — small, fast, and stable across Node versions. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

export type SyntheticSeries = { symbol: string; candles: Candle[] };

/**
 * A geometric random walk with a mild per-instrument drift, plus one regime
 * shift partway through so the series is not uniformly kind to a trend follower.
 */
export function generateSeries(symbol: string, days: number, startPrice = 100): SyntheticSeries {
  const random = rng(hash(symbol));
  const drift = (random() - 0.45) * 0.0012;
  const vol = 0.009 + random() * 0.014;
  const regimeAt = Math.floor(days * (0.45 + random() * 0.2));

  const candles: Candle[] = [];
  let price = startPrice * (0.6 + random() * 1.4);
  // Anchored to UTC midnight rather than "now", so two calls in the same day
  // produce an identical series — timestamps included.
  const today = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  const start = today - days * 86_400_000;

  for (let d = 0; d < days; d++) {
    const regime = d < regimeAt ? 1 : -0.6;
    // Box–Muller for a normal shock, so the tails are not uniform-flat.
    const u = Math.max(random(), 1e-9);
    const shock = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
    const open = price;
    price = Math.max(1, price * (1 + drift * regime + vol * shock));

    const spread = price * vol * (0.4 + random() * 0.9);
    candles.push({
      time: new Date(start + d * 86_400_000).toISOString(),
      open: round(open),
      high: round(Math.max(open, price) + spread * random()),
      low: round(Math.max(1, Math.min(open, price) - spread * random())),
      close: round(price),
      volume: Math.round(50_000 + random() * 400_000),
    });
  }
  return { symbol, candles };
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * A Broker that serves the synthetic market. Used by `bot demo` to seed a
 * history, and by `--offline` to exercise the whole pipeline (agents included)
 * without broker access. It has no account of its own — SimulationBroker owns
 * the book — so the account methods are never the source of truth here.
 */
export class FixtureBroker implements Broker {
  private readonly series = new Map<string, Candle[]>();

  constructor(private readonly days = 260) {}

  private candles(symbol: string): Candle[] {
    const key = symbol.toUpperCase();
    let candles = this.series.get(key);
    if (!candles) {
      candles = generateSeries(key, this.days).candles;
      this.series.set(key, candles);
    }
    return candles;
  }

  async listAccounts(): Promise<Account[]> {
    return [{ id: 'FIXTURE', currency: 'EUR', cash: 0, totalValue: 0 }];
  }

  async getPositions(): Promise<never[]> {
    return [];
  }

  async getQuote(symbol: string): Promise<Quote> {
    const candles = this.candles(symbol);
    const last = candles[candles.length - 1]!;
    const previous = candles[candles.length - 2];
    const spread = Math.max(0.01, last.close * 0.0006);
    return {
      symbol: symbol.toUpperCase(),
      bid: round(last.close - spread),
      ask: round(last.close + spread),
      last: last.close,
      currency: 'EUR',
      timestamp: new Date().toISOString(),
      previousClose: previous?.close,
    };
  }

  async getCandles(symbol: string, lookback: number): Promise<Candle[]> {
    return this.candles(symbol).slice(-lookback);
  }

  async placeOrder(): Promise<never> {
    throw new Error('The fixture market does not execute orders — wrap it in SimulationBroker.');
  }
}
