import crypto from 'node:crypto';
import type { Account, Broker, Candle, OrderRequest, OrderResult, Position, Quote } from '../broker/types.js';
import type { Config } from '../config.js';
import { log } from '../logger.js';
import { Ledger } from './ledger.js';

/**
 * Market data comes from the live Smartbroker+ API; execution is simulated
 * against our own ledger. Nothing reaches the broker's order endpoint, and the
 * real account is never read — the simulation must stand or fall on its own
 * book, or weeks of results mean nothing.
 */
export class SimulationBroker implements Broker {
  readonly ledger: Ledger;

  constructor(
    private readonly inner: Broker,
    private readonly cfg: Config,
  ) {
    this.ledger = new Ledger(cfg.stateDir, cfg.sim.initialCash, cfg.sim.currency);
  }

  async listAccounts(): Promise<Account[]> {
    return [
      {
        id: 'SIM',
        name: 'Simulated portfolio',
        currency: this.ledger.currency,
        cash: this.ledger.cash,
        totalValue: this.ledger.totalValue(),
      },
    ];
  }

  async getPositions(): Promise<Position[]> {
    return this.ledger.positions().map((p) => ({
      symbol: p.symbol,
      quantity: p.quantity,
      averagePrice: p.averagePrice,
      lastPrice: p.lastMark,
      marketValue: p.quantity * p.lastMark,
      unrealizedPnl: (p.lastMark - p.averagePrice) * p.quantity,
    }));
  }

  async getQuote(symbol: string): Promise<Quote> {
    const quote = await this.inner.getQuote(symbol);
    // Keep held positions marked at the latest price we have seen.
    this.ledger.mark(symbol, quote.last);
    return quote;
  }

  getCandles(symbol: string, lookback: number): Promise<Candle[]> {
    return this.inner.getCandles(symbol, lookback);
  }

  async placeOrder(order: OrderRequest): Promise<OrderResult> {
    const quote = await this.inner.getQuote(order.symbol);
    const touch = (order.side === 'buy' ? quote.ask : quote.bid) ?? quote.last;

    if (order.type === 'limit') {
      const limit = order.limitPrice;
      if (limit === undefined) throw new Error('Limit order without a limit price reached the simulator.');
      // A daily cycle cannot model a resting order, so a limit that is not
      // marketable right now simply does not fill. Recording it as filled
      // anyway would be the single biggest way to fool ourselves here.
      const marketable = order.side === 'buy' ? touch <= limit : touch >= limit;
      if (!marketable) {
        log.info(`[SIM] ${order.side} ${order.quantity} ${order.symbol} not marketable at ${touch} (limit ${limit})`);
        return {
          orderId: `sim-${crypto.randomUUID()}`,
          status: 'not_filled',
          filledQuantity: 0,
          submittedAt: new Date().toISOString(),
          simulated: true,
        };
      }
    }

    // Slippage always works against us; a mid-price fill flatters the results.
    const slip = this.cfg.sim.slippageBps / 10_000;
    const basis = order.type === 'limit' && order.limitPrice !== undefined ? Math.min(touch, order.limitPrice) : touch;
    const price = order.side === 'buy' ? basis * (1 + slip) : basis * (1 - slip);
    const gross = price * order.quantity;
    const commission = this.cfg.sim.commissionFixed + (gross * this.cfg.sim.commissionBps) / 10_000;

    const fill = this.ledger.applyFill({
      symbol: order.symbol,
      side: order.side,
      quantity: order.quantity,
      price,
      commission,
      reference: order.reference,
    });

    log.info(
      `[SIM] ${order.side} ${order.quantity} ${order.symbol} @ ${price.toFixed(4)} ` +
        `(fee ${commission.toFixed(2)}) → cash ${this.ledger.cash.toFixed(2)} ${this.ledger.currency}`,
    );

    return {
      orderId: `sim-${crypto.randomUUID()}`,
      status: 'filled',
      filledQuantity: fill.quantity,
      averageFillPrice: fill.price,
      submittedAt: fill.ts,
      simulated: true,
    };
  }
}
