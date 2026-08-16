import type { OrderRequest } from '../broker/types.js';
import type { Config } from '../config.js';
import type { DayState } from '../journal.js';
import type { PortfolioSnapshot } from '../market/snapshot.js';
import type { Decision, ProposedTrade } from '../agents/types.js';

export type Verdict =
  | { status: 'accepted'; order: OrderRequest; adjustments: string[] }
  | { status: 'rejected'; trade: ProposedTrade; reason: string };

export type RiskOutcome = {
  verdicts: Verdict[];
  accepted: OrderRequest[];
  /** Set when the whole cycle is blocked, regardless of individual trades. */
  haltReason?: string;
};

/**
 * The deterministic gate between the agents and the broker.
 *
 * Everything here is a hard limit expressed in code: the agents can argue for
 * anything, and this layer is what actually decides what leaves the process.
 * It shrinks orders where it safely can and rejects them where it cannot.
 */
export function applyRiskLimits(
  decision: Decision,
  snapshot: PortfolioSnapshot,
  cfg: Config,
  dayState: DayState,
): RiskOutcome {
  const verdicts: Verdict[] = [];

  const halt = cycleHalt(snapshot, cfg, dayState);
  if (halt) {
    return {
      verdicts: decision.trades
        .filter((t) => t.action !== 'hold')
        .map((trade) => ({ status: 'rejected' as const, trade, reason: halt })),
      accepted: [],
      haltReason: halt,
    };
  }

  if (decision.consensus < cfg.risk.minConsensus) {
    const reason =
      `Panel consensus ${decision.consensus.toFixed(2)} is below the required ` +
      `${cfg.risk.minConsensus.toFixed(2)}.`;
    return {
      verdicts: decision.trades
        .filter((t) => t.action !== 'hold')
        .map((trade) => ({ status: 'rejected' as const, trade, reason })),
      accepted: [],
      haltReason: reason,
    };
  }

  const totalValue = snapshot.account.totalValue;
  const positions = new Map(snapshot.positions.map((p) => [p.symbol.toUpperCase(), p]));
  let remainingOrders = cfg.risk.maxOrdersPerDay - dayState.ordersPlaced;
  let cash = snapshot.account.cash;

  for (const trade of decision.trades) {
    if (trade.action === 'hold') continue;

    const symbol = trade.symbol.toUpperCase();
    const instrument = snapshot.instruments.find((i) => i.symbol.toUpperCase() === symbol);
    const adjustments: string[] = [];

    const reject = (reason: string) => verdicts.push({ status: 'rejected', trade, reason });

    if (remainingOrders <= 0) {
      reject(`Daily order limit of ${cfg.risk.maxOrdersPerDay} already reached.`);
      continue;
    }
    if (!instrument) {
      reject(`No market data for ${symbol} in this snapshot.`);
      continue;
    }
    const held = positions.get(symbol);
    if (trade.action === 'buy' && !cfg.trading.universe.includes(symbol)) {
      reject(`${symbol} is not in BOT_UNIVERSE.`);
      continue;
    }
    if (!Number.isFinite(trade.quantity) || trade.quantity <= 0) {
      reject(`Quantity ${trade.quantity} is not a tradable size.`);
      continue;
    }

    const reference = instrument.quote.last;
    if (!Number.isFinite(reference) || reference <= 0) {
      reject(`No usable reference price for ${symbol}.`);
      continue;
    }

    let quantity = Math.floor(trade.quantity);
    if (quantity <= 0) {
      reject('Quantity rounds down to zero whole units.');
      continue;
    }

    if (trade.action === 'sell') {
      if (!held || held.quantity <= 0) {
        // Long-only: a sell is an exit, never a short.
        reject(`Cannot sell ${symbol} — no long position held.`);
        continue;
      }
      if (quantity > held.quantity) {
        adjustments.push(`Trimmed sell from ${quantity} to the ${held.quantity} units actually held.`);
        quantity = held.quantity;
      }
    } else {
      const perOrderCap = Math.min((cfg.risk.maxPositionPct / 100) * totalValue, cfg.risk.maxOrderNotional);
      const heldValue = held ? Math.abs(held.marketValue) : 0;
      const instrumentHeadroom = (cfg.risk.maxInstrumentPct / 100) * totalValue - heldValue;

      if (instrumentHeadroom <= 0) {
        reject(
          `${symbol} already at ${((heldValue / totalValue) * 100).toFixed(1)}% of the portfolio, ` +
            `at or above the ${cfg.risk.maxInstrumentPct}% cap.`,
        );
        continue;
      }

      // Position caps are on notional, so they measure against the reference
      // price. The cash cap is different: the money that actually leaves the
      // account includes slippage and commission, and sizing to the bare
      // notional produced orders the broker then rejected for insufficient funds.
      const perUnitCost = reference * (1 + cfg.sim.slippageBps / 10_000) * (1 + cfg.sim.commissionBps / 10_000);
      const spendable = cash - cfg.sim.commissionFixed;

      const unitsByNotional = Math.floor(Math.min(perOrderCap, instrumentHeadroom) / reference);
      const unitsByCash = spendable > 0 ? Math.floor(spendable / perUnitCost) : 0;
      const maxUnits = Math.min(unitsByNotional, unitsByCash);

      if (maxUnits <= 0) {
        const binding = unitsByCash <= 0 ? 'cash after costs' : 'position headroom';
        reject(
          `Even one unit of ${symbol} at ${reference.toFixed(2)} exceeds the available ${binding} ` +
            `(${Math.min(perOrderCap, instrumentHeadroom, Math.max(spendable, 0)).toFixed(2)} ` +
            `${snapshot.account.currency}).`,
        );
        continue;
      }
      if (quantity > maxUnits) {
        adjustments.push(`Reduced buy from ${quantity} to ${maxUnits} units to stay inside position limits.`);
        quantity = maxUnits;
      }
      cash -= quantity * perUnitCost + cfg.sim.commissionFixed;
    }

    // A limit price far from the market is either a typo or an order that will
    // never fill; either way it should not reach the broker.
    let limitPrice = trade.limitPrice ?? undefined;
    if (trade.orderType === 'limit') {
      if (limitPrice === undefined || !Number.isFinite(limitPrice) || limitPrice <= 0) {
        reject('Limit order proposed without a usable limit price.');
        continue;
      }
      const drift = Math.abs(limitPrice - reference) / reference;
      if (drift > 0.1) {
        reject(`Limit price ${limitPrice} is ${(drift * 100).toFixed(1)}% away from the last price ${reference}.`);
        continue;
      }
    } else {
      limitPrice = undefined;
    }

    const stopLoss = trade.stopLoss ?? undefined;
    if (trade.action === 'buy' && stopLoss !== undefined && stopLoss >= reference) {
      reject(`Stop loss ${stopLoss} sits at or above the entry price ${reference}.`);
      continue;
    }

    verdicts.push({
      status: 'accepted',
      adjustments,
      order: {
        accountId: snapshot.account.id,
        symbol,
        side: trade.action,
        quantity,
        type: trade.orderType,
        limitPrice,
        stopLoss,
        takeProfit: trade.takeProfit ?? undefined,
        reference: trade.rationale.slice(0, 200),
      },
    });
    remainingOrders--;
  }

  return {
    verdicts,
    accepted: verdicts.filter((v): v is Extract<Verdict, { status: 'accepted' }> => v.status === 'accepted').map(
      (v) => v.order,
    ),
  };
}

function cycleHalt(snapshot: PortfolioSnapshot, cfg: Config, dayState: DayState): string | undefined {
  if (cfg.trading.killSwitch) return 'BOT_KILL_SWITCH is set — no orders will be placed.';
  if (dayState.halted) return 'Trading halted for the rest of today by the daily drawdown limit.';
  if (snapshot.account.totalValue <= 0) return 'Account total value is zero or unknown.';

  if (dayState.openingValue !== null && dayState.openingValue > 0) {
    const drawdownPct = ((dayState.openingValue - snapshot.account.totalValue) / dayState.openingValue) * 100;
    if (drawdownPct >= cfg.risk.maxDailyDrawdownPct) {
      return (
        `Daily drawdown ${drawdownPct.toFixed(2)}% has reached the ` +
        `${cfg.risk.maxDailyDrawdownPct}% limit — trading halted until tomorrow.`
      );
    }
  }
  return undefined;
}
