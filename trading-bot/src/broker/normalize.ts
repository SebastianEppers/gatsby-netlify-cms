import type { Account, Candle, Position, Quote } from './types.js';

/**
 * The credentials letter shipped no field reference, so the exact JSON keys
 * Smartbroker+ returns are unknown until someone runs against the live API.
 * These helpers accept the handful of spellings brokers commonly use and throw
 * a readable error naming the payload when none of them match — far easier to
 * debug than `undefined` propagating into an order size.
 */

export type Json = Record<string, unknown>;

export function pick<T>(obj: Json, keys: string[]): T | undefined {
  for (const key of keys) {
    const value = key.split('.').reduce<unknown>((acc, part) => (acc as Json)?.[part], obj);
    if (value !== undefined && value !== null) return value as T;
  }
  return undefined;
}

export function pickNumber(obj: Json, keys: string[]): number | undefined {
  const raw = pick<unknown>(obj, keys);
  if (raw === undefined) return undefined;
  const n = typeof raw === 'string' ? Number(raw.replace(',', '.')) : Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function required<T>(value: T | undefined, field: string, payload: unknown): T {
  if (value === undefined) {
    throw new Error(
      `Could not read "${field}" from the broker response. ` +
        `Add the correct key to src/broker/normalize.ts. Payload: ${JSON.stringify(payload).slice(0, 400)}`,
    );
  }
  return value;
}

/** Broker list endpoints return either a bare array or a wrapper object. */
export function toArray(payload: unknown): Json[] {
  if (Array.isArray(payload)) return payload as Json[];
  if (payload && typeof payload === 'object') {
    for (const key of ['data', 'items', 'content', 'results', 'accounts', 'positions', 'candles']) {
      const inner = (payload as Json)[key];
      if (Array.isArray(inner)) return inner as Json[];
    }
  }
  return [];
}

export function normalizeAccount(raw: Json): Account {
  const cash = pickNumber(raw, ['cash', 'cashBalance', 'availableCash', 'buyingPower', 'balance.cash']) ?? 0;
  const total = pickNumber(raw, ['totalValue', 'netAssetValue', 'nav', 'portfolioValue', 'balance.total']);
  return {
    id: String(required(pick<string | number>(raw, ['id', 'accountId', 'accountNumber', 'number']), 'account id', raw)),
    name: pick<string>(raw, ['name', 'displayName', 'description']),
    currency: pick<string>(raw, ['currency', 'currencyCode', 'baseCurrency']) ?? 'EUR',
    cash,
    totalValue: total ?? cash,
  };
}

export function normalizePosition(raw: Json): Position {
  const quantity = required(pickNumber(raw, ['quantity', 'qty', 'size', 'amount', 'nominal']), 'quantity', raw);
  const avg = pickNumber(raw, ['averagePrice', 'avgPrice', 'buyPrice', 'entryPrice', 'purchasePrice']) ?? 0;
  const last = pickNumber(raw, ['lastPrice', 'price', 'currentPrice', 'marketPrice', 'quote.last']) ?? avg;
  const marketValue = pickNumber(raw, ['marketValue', 'value', 'totalValue']) ?? quantity * last;
  return {
    symbol: String(required(pick<string>(raw, ['symbol', 'isin', 'instrumentId', 'wkn', 'ticker']), 'symbol', raw)),
    isin: pick<string>(raw, ['isin']),
    quantity,
    averagePrice: avg,
    lastPrice: last,
    marketValue,
    unrealizedPnl: pickNumber(raw, ['unrealizedPnl', 'profitLoss', 'pnl']) ?? marketValue - quantity * avg,
  };
}

export function normalizeQuote(raw: Json, symbol: string): Quote {
  const last = required(
    pickNumber(raw, ['last', 'lastPrice', 'price', 'close', 'mid', 'quote.last']),
    'last price',
    raw,
  );
  return {
    symbol,
    bid: pickNumber(raw, ['bid', 'bidPrice']),
    ask: pickNumber(raw, ['ask', 'askPrice']),
    last,
    currency: pick<string>(raw, ['currency', 'currencyCode']) ?? 'EUR',
    timestamp: pick<string>(raw, ['timestamp', 'time', 'datetime', 'updatedAt']) ?? new Date().toISOString(),
    previousClose: pickNumber(raw, ['previousClose', 'prevClose', 'closeYesterday']),
  };
}

export function normalizeCandle(raw: Json): Candle {
  return {
    time: String(pick<string | number>(raw, ['time', 'timestamp', 'date', 'datetime']) ?? ''),
    open: required(pickNumber(raw, ['open', 'o']), 'open', raw),
    high: required(pickNumber(raw, ['high', 'h']), 'high', raw),
    low: required(pickNumber(raw, ['low', 'l']), 'low', raw),
    close: required(pickNumber(raw, ['close', 'c']), 'close', raw),
    volume: pickNumber(raw, ['volume', 'v']),
  };
}
