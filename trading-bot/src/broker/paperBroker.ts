import crypto from 'node:crypto';
import { log } from '../logger.js';
import type { Account, Broker, Candle, OrderRequest, OrderResult, Position, Quote } from './types.js';

/**
 * Reads live market data through the real broker but never sends an order.
 * This is the default execution path — `TRADING_MODE=live` is what swaps it out.
 */
export class PaperBroker implements Broker {
  constructor(private readonly inner: Broker) {}

  listAccounts(): Promise<Account[]> {
    return this.inner.listAccounts();
  }

  getPositions(accountId: string): Promise<Position[]> {
    return this.inner.getPositions(accountId);
  }

  getQuote(symbol: string): Promise<Quote> {
    return this.inner.getQuote(symbol);
  }

  getCandles(symbol: string, lookback: number): Promise<Candle[]> {
    return this.inner.getCandles(symbol, lookback);
  }

  async placeOrder(order: OrderRequest): Promise<OrderResult> {
    const quote = await this.inner.getQuote(order.symbol);
    // Fill at the side we'd actually cross, falling back to last when there is
    // no book — a paper fill at mid flatters every backtest.
    const fill =
      order.type === 'limit' && order.limitPrice !== undefined
        ? order.limitPrice
        : (order.side === 'buy' ? quote.ask : quote.bid) ?? quote.last;

    log.info(`[PAPER] ${order.side} ${order.quantity} ${order.symbol} @ ${fill.toFixed(4)} ${quote.currency}`);

    return {
      orderId: `paper-${crypto.randomUUID()}`,
      status: 'filled',
      filledQuantity: order.quantity,
      averageFillPrice: fill,
      submittedAt: new Date().toISOString(),
      simulated: true,
    };
  }
}
