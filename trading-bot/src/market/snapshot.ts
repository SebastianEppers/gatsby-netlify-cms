import type { Account, Broker, Candle, Position, Quote } from '../broker/types.js';
import { log } from '../logger.js';
import { annualizedVolatilityPct, atr, pctChange, rsi, sma } from './indicators.js';

export type TechnicalSummary = {
  sma20?: number;
  sma50?: number;
  sma200?: number;
  rsi14?: number;
  atr14?: number;
  annualizedVolPct?: number;
  changeDayPct?: number;
  change1mPct?: number;
  change6mPct?: number;
  distanceFrom52wHighPct?: number;
  distanceFrom52wLowPct?: number;
};

export type InstrumentSnapshot = {
  symbol: string;
  quote: Quote;
  technicals: TechnicalSummary;
  position?: Position;
  /** Most recent closes, oldest first — given to the agents verbatim. */
  recentCloses: number[];
};

export type PortfolioSnapshot = {
  takenAt: string;
  account: Account;
  positions: Position[];
  instruments: InstrumentSnapshot[];
  /** Sum of |marketValue| over all positions, as % of total account value. */
  grossExposurePct: number;
};

const LOOKBACK_DAYS = 260;

export async function buildSnapshot(
  broker: Broker,
  account: Account,
  universe: string[],
): Promise<PortfolioSnapshot> {
  const positions = await broker.getPositions(account.id);
  const bySymbol = new Map(positions.map((p) => [p.symbol.toUpperCase(), p]));

  // Anything held counts as in-scope even if it dropped out of the configured
  // universe — otherwise the bot can buy something and then never manage it.
  const symbols = [...new Set([...universe, ...positions.map((p) => p.symbol.toUpperCase())])];

  const instruments = await Promise.all(
    symbols.map(async (symbol): Promise<InstrumentSnapshot | null> => {
      try {
        const [quote, candles] = await Promise.all([
          broker.getQuote(symbol),
          broker.getCandles(symbol, LOOKBACK_DAYS).catch((err: Error) => {
            log.warn(`No candles for ${symbol}: ${err.message}`);
            return [] as Candle[];
          }),
        ]);
        return {
          symbol,
          quote,
          technicals: summarize(quote, candles),
          position: bySymbol.get(symbol),
          recentCloses: candles.slice(-30).map((c) => c.close),
        };
      } catch (err) {
        log.warn(`Skipping ${symbol}: ${(err as Error).message}`);
        return null;
      }
    }),
  );

  const gross = positions.reduce((sum, p) => sum + Math.abs(p.marketValue), 0);

  return {
    takenAt: new Date().toISOString(),
    account,
    positions,
    instruments: instruments.filter((i): i is InstrumentSnapshot => i !== null),
    grossExposurePct: account.totalValue > 0 ? (gross / account.totalValue) * 100 : 0,
  };
}

function summarize(quote: Quote, candles: Candle[]): TechnicalSummary {
  const closes = candles.map((c) => c.close);
  if (closes.length === 0) {
    return {
      changeDayPct: quote.previousClose ? pctChange(quote.previousClose, quote.last) : undefined,
    };
  }

  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const high52w = Math.max(...highs);
  const low52w = Math.min(...lows);
  const at = (daysAgo: number) => closes[closes.length - 1 - daysAgo];

  return {
    sma20: sma(closes, 20),
    sma50: sma(closes, 50),
    sma200: sma(closes, 200),
    rsi14: rsi(closes, 14),
    atr14: atr(candles, 14),
    annualizedVolPct: annualizedVolatilityPct(closes),
    changeDayPct: pctChange(quote.previousClose ?? at(1) ?? quote.last, quote.last),
    change1mPct: at(21) === undefined ? undefined : pctChange(at(21)!, quote.last),
    change6mPct: at(126) === undefined ? undefined : pctChange(at(126)!, quote.last),
    distanceFrom52wHighPct: pctChange(high52w, quote.last),
    distanceFrom52wLowPct: pctChange(low52w, quote.last),
  };
}

/** Compact, token-cheap rendering of the snapshot for the agent prompts. */
export function renderSnapshot(snapshot: PortfolioSnapshot): string {
  const n = (v: number | undefined, digits = 2) => (v === undefined ? 'n/a' : v.toFixed(digits));
  const lines: string[] = [];

  lines.push(`Snapshot taken at ${snapshot.takenAt}`);
  lines.push(
    `Account ${snapshot.account.id} (${snapshot.account.currency}): ` +
      `cash ${n(snapshot.account.cash)}, total value ${n(snapshot.account.totalValue)}, ` +
      `gross exposure ${n(snapshot.grossExposurePct)}%`,
  );

  lines.push('', 'Open positions:');
  if (snapshot.positions.length === 0) lines.push('  (none)');
  for (const p of snapshot.positions) {
    lines.push(
      `  ${p.symbol}: ${p.quantity} @ avg ${n(p.averagePrice)} | last ${n(p.lastPrice)} | ` +
        `value ${n(p.marketValue)} | unrealised ${n(p.unrealizedPnl)}`,
    );
  }

  lines.push('', 'Instruments:');
  for (const i of snapshot.instruments) {
    const t = i.technicals;
    lines.push(
      `  ${i.symbol} last=${n(i.quote.last)} ${i.quote.currency} ` +
        `bid=${n(i.quote.bid)} ask=${n(i.quote.ask)} d=${n(t.changeDayPct)}% 1m=${n(t.change1mPct)}% 6m=${n(t.change6mPct)}%`,
    );
    lines.push(
      `    sma20=${n(t.sma20)} sma50=${n(t.sma50)} sma200=${n(t.sma200)} rsi14=${n(t.rsi14, 1)} ` +
        `atr14=${n(t.atr14)} annVol=${n(t.annualizedVolPct, 1)}% ` +
        `vs52wHigh=${n(t.distanceFrom52wHighPct)}% vs52wLow=${n(t.distanceFrom52wLowPct)}%`,
    );
    if (i.recentCloses.length > 0) {
      lines.push(`    last30Closes=[${i.recentCloses.map((c) => c.toFixed(2)).join(', ')}]`);
    }
  }

  return lines.join('\n');
}
