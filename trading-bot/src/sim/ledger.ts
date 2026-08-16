import fs from 'node:fs';
import path from 'node:path';
import type { OrderSide } from '../broker/types.js';

export type SimPosition = {
  symbol: string;
  quantity: number;
  averagePrice: number;
  /** Last price this position was marked at, so NAV survives a restart. */
  lastMark: number;
  realizedPnl: number;
};

export type Fill = {
  ts: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  price: number;
  commission: number;
  /** Signed cash impact, commission included. */
  cashDelta: number;
  realizedPnl: number;
  reference?: string;
};

export type EquityPoint = {
  ts: string;
  cash: number;
  positionsValue: number;
  total: number;
};

export type LedgerState = {
  startedAt: string;
  currency: string;
  initialCash: number;
  cash: number;
  positions: Record<string, SimPosition>;
  fills: Fill[];
  equityCurve: EquityPoint[];
};

/**
 * The simulated book. This is the whole point of the simulation phase: a
 * portfolio that is entirely ours, persisted across restarts, so weeks of
 * agent decisions compound into an equity curve we can actually judge.
 */
export class Ledger {
  private readonly file: string;
  private state: LedgerState;

  constructor(stateDir: string, initialCash: number, currency: string) {
    this.file = path.join(stateDir, 'ledger.json');
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    this.state = this.load() ?? {
      startedAt: new Date().toISOString(),
      currency,
      initialCash,
      cash: initialCash,
      positions: {},
      fills: [],
      equityCurve: [],
    };
  }

  private load(): LedgerState | null {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8')) as LedgerState;
    } catch {
      return null;
    }
  }

  private save(): void {
    fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2), { mode: 0o600 });
  }

  snapshot(): LedgerState {
    return structuredClone(this.state);
  }

  get currency(): string {
    return this.state.currency;
  }

  get cash(): number {
    return this.state.cash;
  }

  positions(): SimPosition[] {
    return Object.values(this.state.positions).filter((p) => p.quantity > 0);
  }

  position(symbol: string): SimPosition | undefined {
    return this.state.positions[symbol.toUpperCase()];
  }

  /**
   * Realised P/L across the whole book, including instruments that have been
   * fully closed — those are exactly the trades whose results matter most, and
   * counting only open positions would quietly drop them.
   */
  realizedPnl(): number {
    return Object.values(this.state.positions).reduce((sum, p) => sum + p.realizedPnl, 0);
  }

  positionsValue(): number {
    return this.positions().reduce((sum, p) => sum + p.quantity * p.lastMark, 0);
  }

  totalValue(): number {
    return this.state.cash + this.positionsValue();
  }

  /** Total return since the simulation started, in percent. */
  returnPct(): number {
    if (this.state.initialCash <= 0) return 0;
    return ((this.totalValue() - this.state.initialCash) / this.state.initialCash) * 100;
  }

  /** Largest peak-to-trough fall of the equity curve so far, in percent. */
  maxDrawdownPct(): number {
    let peak = this.state.initialCash;
    let worst = 0;
    for (const point of this.state.equityCurve) {
      peak = Math.max(peak, point.total);
      if (peak > 0) worst = Math.max(worst, ((peak - point.total) / peak) * 100);
    }
    return worst;
  }

  mark(symbol: string, price: number): void {
    const position = this.state.positions[symbol.toUpperCase()];
    if (position && Number.isFinite(price) && price > 0) position.lastMark = price;
  }

  recordEquity(): EquityPoint {
    const point: EquityPoint = {
      ts: new Date().toISOString(),
      cash: round(this.state.cash),
      positionsValue: round(this.positionsValue()),
      total: round(this.totalValue()),
    };
    this.state.equityCurve.push(point);
    this.save();
    return point;
  }

  /**
   * Applies a fill. Buys move cash into a position at a weighted-average cost;
   * sells realise P/L against that average. Commission always costs cash on
   * both sides — a simulation that ignores it flatters every strategy.
   */
  applyFill(input: {
    symbol: string;
    side: OrderSide;
    quantity: number;
    price: number;
    commission: number;
    reference?: string;
  }): Fill {
    const symbol = input.symbol.toUpperCase();
    const gross = input.quantity * input.price;
    let realizedPnl = 0;
    let cashDelta: number;

    const existing = this.state.positions[symbol] ?? {
      symbol,
      quantity: 0,
      averagePrice: 0,
      lastMark: input.price,
      realizedPnl: 0,
    };

    if (input.side === 'buy') {
      if (gross + input.commission > this.state.cash + 1e-9) {
        throw new Error(
          `Simulated buy needs ${(gross + input.commission).toFixed(2)} but only ` +
            `${this.state.cash.toFixed(2)} ${this.state.currency} is available.`,
        );
      }
      const totalCost = existing.averagePrice * existing.quantity + gross;
      existing.quantity += input.quantity;
      existing.averagePrice = existing.quantity > 0 ? totalCost / existing.quantity : 0;
      cashDelta = -(gross + input.commission);
    } else {
      if (input.quantity > existing.quantity + 1e-9) {
        throw new Error(`Simulated sell of ${input.quantity} ${symbol} exceeds the ${existing.quantity} held.`);
      }
      realizedPnl = (input.price - existing.averagePrice) * input.quantity - input.commission;
      existing.quantity -= input.quantity;
      existing.realizedPnl += realizedPnl;
      if (existing.quantity <= 1e-9) {
        existing.quantity = 0;
        existing.averagePrice = 0;
      }
      cashDelta = gross - input.commission;
    }

    existing.lastMark = input.price;
    this.state.positions[symbol] = existing;
    this.state.cash = round(this.state.cash + cashDelta);

    const fill: Fill = {
      ts: new Date().toISOString(),
      symbol,
      side: input.side,
      quantity: input.quantity,
      price: input.price,
      commission: round(input.commission),
      cashDelta: round(cashDelta),
      realizedPnl: round(realizedPnl),
      reference: input.reference,
    };
    this.state.fills.push(fill);
    this.save();
    return fill;
  }

  reset(initialCash: number, currency: string): void {
    this.state = {
      startedAt: new Date().toISOString(),
      currency,
      initialCash,
      cash: initialCash,
      positions: {},
      fills: [],
      equityCurve: [],
    };
    this.save();
  }
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;
