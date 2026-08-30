import crypto from 'node:crypto';
import { Panel, renderDecision } from '../agents/panel.js';
import type { OAuthClient } from '../auth/oauth.js';
import type { Account, Broker, OrderResult } from '../broker/types.js';
import type { Config } from '../config.js';
import { Journal } from '../journal.js';
import { log } from '../logger.js';
import { buildSnapshot, type PortfolioSnapshot } from '../market/snapshot.js';
import { applyRiskLimits } from '../risk/engine.js';
import { SimulationBroker } from '../sim/broker.js';
import { PredictionLog, type Prediction } from '../sim/predictions.js';

export type CycleOptions = {
  /** Run the full analysis but place no orders, in either trading mode. */
  dryRun: boolean;
};

export type CycleResult = {
  placed: OrderResult[];
  rejected: { symbol: string; reason: string }[];
  halted?: string;
};

export async function runCycle(
  cfg: Config,
  broker: Broker,
  _oauth: OAuthClient,
  options: CycleOptions,
): Promise<CycleResult> {
  const journal = new Journal(cfg.stateDir);
  const predictions = new PredictionLog(cfg.stateDir);
  const cycleId = crypto.randomUUID();
  const account = await resolveAccount(cfg, broker);

  const snapshot = await buildSnapshot(broker, account, cfg.trading.universe);

  // Marks are written before any decision, so every prediction has a price to
  // be scored against later — this is the spine of the whole feedback loop.
  predictions.recordMarks(
    snapshot.instruments.map((i) => ({ ts: snapshot.takenAt, symbol: i.symbol, price: i.quote.last })),
  );
  log.info(
    `Snapshot: ${snapshot.instruments.length} instrument(s), ${snapshot.positions.length} position(s), ` +
      `NAV ${snapshot.account.totalValue.toFixed(2)} ${snapshot.account.currency}`,
  );

  // The first cycle of the day fixes the reference NAV the drawdown limit measures against.
  const dayState = journal.update((s) => {
    s.openingValue ??= snapshot.account.totalValue;
  });

  const outcome = await new Panel(cfg).deliberate(snapshot);
  predictions.record(collectPredictions(cycleId, outcome.reports, snapshot));
  log.info(`Decision:\n${renderDecision(outcome.decision)}`);
  log.info(
    `Token usage: ${outcome.usage.inputTokens} in / ${outcome.usage.outputTokens} out ` +
      `(${outcome.usage.cacheReadTokens} cached)`,
  );

  const risk = applyRiskLimits(outcome.decision, snapshot, cfg, dayState);

  journal.append('cycle', {
    cycleId,
    account: account.id,
    nav: snapshot.account.totalValue,
    cash: snapshot.account.cash,
    currency: snapshot.account.currency,
    mode: cfg.trading.mode,
    dryRun: options.dryRun,
    reports: outcome.reports.map((r) => ({
      agent: r.persona.id,
      agentName: r.persona.displayName,
      marketView: r.report.marketView,
      opinions: r.report.opinions,
    })),
    decision: outcome.decision,
    riskReview: outcome.riskReview,
    revised: outcome.revised,
    verdicts: risk.verdicts,
    usage: outcome.usage,
  });

  const rejected = risk.verdicts
    .filter((v) => v.status === 'rejected')
    .map((v) => ({ symbol: v.status === 'rejected' ? v.trade.symbol : '', reason: v.status === 'rejected' ? v.reason : '' }));

  for (const r of rejected) log.warn(`Rejected ${r.symbol}: ${r.reason}`);
  for (const v of risk.verdicts) {
    if (v.status === 'accepted') for (const a of v.adjustments) log.info(`Adjusted ${v.order.symbol}: ${a}`);
  }

  if (risk.haltReason) {
    log.warn(risk.haltReason);
    if (risk.haltReason.includes('drawdown')) journal.update((s) => void (s.halted = true));
    markEquity(broker);
    return { placed: [], rejected, halted: risk.haltReason };
  }

  if (options.dryRun) {
    log.info(`Dry run: ${risk.accepted.length} order(s) would have been placed.`);
    markEquity(broker);
    return { placed: [], rejected };
  }

  const placed: OrderResult[] = [];
  for (const order of risk.accepted) {
    try {
      const result = await broker.placeOrder(order);
      placed.push(result);
      journal.append('order', { order, result });
      journal.update((s) => void s.ordersPlaced++);
      log.info(`Placed ${order.side} ${order.quantity} ${order.symbol} → ${result.status} (${result.orderId})`);
    } catch (err) {
      const message = (err as Error).message;
      journal.append('error', { order, message });
      log.error(`Order failed for ${order.symbol}: ${message}`);
    }
  }

  markEquity(broker);
  return { placed, rejected };
}

/** Stamps one point on the simulated equity curve. No-op against the live broker. */
function markEquity(broker: Broker): void {
  if (broker instanceof SimulationBroker) {
    const point = broker.ledger.recordEquity();
    log.info(
      `Simulated NAV ${point.total.toFixed(2)} ${broker.ledger.currency} ` +
        `(${broker.ledger.returnPct() >= 0 ? '+' : ''}${broker.ledger.returnPct().toFixed(2)}% since start, ` +
        `max drawdown ${broker.ledger.maxDrawdownPct().toFixed(2)}%)`,
    );
  }
}

function collectPredictions(
  cycleId: string,
  reports: { persona: { id: string; displayName: string }; report: { opinions: { symbol: string; stance: Prediction['stance']; conviction: number }[] } }[],
  snapshot: PortfolioSnapshot,
): Prediction[] {
  const priceOf = new Map(snapshot.instruments.map((i) => [i.symbol.toUpperCase(), i.quote.last]));
  const out: Prediction[] = [];

  for (const { persona, report } of reports) {
    for (const opinion of report.opinions) {
      const price = priceOf.get(opinion.symbol.toUpperCase());
      // An opinion on something we have no price for cannot be scored, so it
      // is dropped rather than logged as an unresolvable prediction.
      if (price === undefined) continue;
      out.push({
        ts: snapshot.takenAt,
        cycleId,
        agent: persona.id,
        agentName: persona.displayName,
        symbol: opinion.symbol.toUpperCase(),
        stance: opinion.stance,
        conviction: opinion.conviction,
        price,
      });
    }
  }
  return out;
}

async function resolveAccount(cfg: Config, broker: Broker): Promise<Account> {
  const accounts = await broker.listAccounts();
  if (accounts.length === 0) throw new Error('The broker returned no accounts.');
  // The simulated book is the only account in simulation mode; SB_ACCOUNT_ID
  // refers to a real Smartbroker+ account and does not apply to it.
  if (broker instanceof SimulationBroker) return accounts[0]!;
  if (!cfg.broker.accountId) {
    const first = accounts[0]!;
    if (accounts.length > 1) {
      log.warn(`${accounts.length} accounts found and SB_ACCOUNT_ID is unset — using ${first.id}.`);
    }
    return first;
  }
  const match = accounts.find((a) => a.id === cfg.broker.accountId);
  if (!match) {
    throw new Error(
      `SB_ACCOUNT_ID=${cfg.broker.accountId} not found. Available: ${accounts.map((a) => a.id).join(', ')}`,
    );
  }
  return match;
}
