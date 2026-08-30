import type { Candle } from '../broker/types.js';

export function sma(values: number[], period: number): number | undefined {
  if (values.length < period || period <= 0) return undefined;
  const window = values.slice(-period);
  return window.reduce((a, b) => a + b, 0) / period;
}

export function ema(values: number[], period: number): number | undefined {
  if (values.length < period || period <= 0) return undefined;
  const k = 2 / (period + 1);
  let acc = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (const v of values.slice(period)) acc = v * k + acc * (1 - k);
  return acc;
}

/** Wilder's RSI. Returns 0–100, or undefined when there is not enough history. */
export function rsi(values: number[], period = 14): number | undefined {
  if (values.length < period + 1) return undefined;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i]! - values[i - 1]!;
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  gain /= period;
  loss /= period;

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i]! - values[i - 1]!;
    gain = (gain * (period - 1) + Math.max(diff, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-diff, 0)) / period;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

/** Average true range — used to size stops in volatility units rather than fixed percentages. */
export function atr(candles: Candle[], period = 14): number | undefined {
  if (candles.length < period + 1) return undefined;
  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i]!;
    const prevClose = candles[i - 1]!.close;
    trueRanges.push(Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose)));
  }
  return sma(trueRanges, period);
}

/** Annualised standard deviation of daily log returns, in percent. */
export function annualizedVolatilityPct(values: number[]): number | undefined {
  if (values.length < 20) return undefined;
  const returns: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const prev = values[i - 1]!;
    if (prev > 0) returns.push(Math.log(values[i]! / prev));
  }
  if (returns.length < 2) return undefined;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(252) * 100;
}

export function pctChange(from: number, to: number): number {
  return from === 0 ? 0 : ((to - from) / from) * 100;
}
