import type { Config } from '../config.js';
import { log } from '../logger.js';
import { renderSnapshot, type PortfolioSnapshot } from '../market/snapshot.js';
import { PredictionLog, type AgentScore } from '../sim/predictions.js';
import { PANEL, PORTFOLIO_MANAGER, RISK_OFFICER } from './personas.js';
import { AgentRunner, sumUsage, type Usage } from './runner.js';
import {
  AgentReportSchema,
  DecisionSchema,
  RiskReviewSchema,
  type AgentPersona,
  type AgentReport,
  type Decision,
  type RiskReview,
} from './types.js';

export type PanelOutcome = {
  reports: { persona: AgentPersona; report: AgentReport }[];
  decision: Decision;
  riskReview: RiskReview;
  revised: boolean;
  usage: Usage;
};

export class Panel {
  private readonly runner: AgentRunner;
  private readonly predictions: PredictionLog;

  constructor(private readonly cfg: Config) {
    this.runner = new AgentRunner(cfg);
    this.predictions = new PredictionLog(cfg.stateDir);
  }

  async deliberate(snapshot: PortfolioSnapshot): Promise<PanelOutcome> {
    const context = this.buildContext(snapshot);
    const usages: Usage[] = [];

    // The first call writes the shared-snapshot cache entry; the rest read it.
    // Firing all six at once would have every one of them miss, because a cache
    // entry only becomes readable once the first response starts streaming.
    const [lead, ...rest] = PANEL;
    if (!lead) throw new Error('The panel is empty.');

    // Scored once for the whole panel, not once per agent.
    const scores = this.cfg.sim.feedback ? this.predictions.evaluate(this.cfg.sim.horizonDays).scores : [];

    log.info(`Consulting ${PANEL.length} agents…`);
    const leadResult = await this.askPanelist(lead, context, scores);
    usages.push(leadResult.usage);

    const restResults = await Promise.all(rest.map((p) => this.askPanelist(p, context, scores)));
    for (const r of restResults) usages.push(r.usage);

    const reports = [leadResult, ...restResults].map((r) => ({ persona: r.persona, report: r.report }));
    const transcript = renderTranscript(reports);

    log.info('Portfolio manager deciding…');
    const pm = await this.runner.run(
      PORTFOLIO_MANAGER,
      context,
      `The panel has reported. Decide what to do this cycle.\n\n${transcript}`,
      DecisionSchema,
    );
    usages.push(pm.usage);
    let decision = pm.output;

    log.info('Risk officer reviewing the plan…');
    const review = await this.runner.run(
      RISK_OFFICER,
      context,
      `Review this proposed plan.\n\n${renderDecision(decision)}`,
      RiskReviewSchema,
    );
    usages.push(review.usage);

    // One revision round, and only for concerns the risk officer itself calls
    // severe — an unbounded critique loop burns tokens without converging.
    let revised = false;
    const severe = review.output.concerns.filter((c) => c.severity === 'high');
    if (review.output.verdict !== 'approve' && severe.length > 0) {
      log.warn(`Risk officer raised ${severe.length} high-severity concern(s); revising.`);
      const redo = await this.runner.run(
        PORTFOLIO_MANAGER,
        context,
        `Your plan was reviewed by the risk officer. Address the high-severity concerns below, ` +
          `then reissue the full plan. Dropping a trade entirely is an acceptable response.\n\n` +
          `Your plan:\n${renderDecision(decision)}\n\n` +
          `Risk review (${review.output.verdict}): ${review.output.summary}\n` +
          severe.map((c) => `- [${c.symbol}] ${c.issue} → ${c.suggestion}`).join('\n'),
        DecisionSchema,
      );
      usages.push(redo.usage);
      decision = redo.output;
      revised = true;
    }

    return { reports, decision, riskReview: review.output, revised, usage: sumUsage(usages) };
  }

  private async askPanelist(persona: AgentPersona, context: string, scores: AgentScore[]) {
    // The track record is per-agent, so it goes in the task rather than the
    // shared context — the shared context is the cached prefix and must stay
    // byte-identical across the panel.
    const track = PredictionLog.trackRecordFor(scores, persona.id, this.cfg.sim.horizonDays);

    const result = await this.runner.run(
      persona,
      context,
      ['Give your read on every instrument in the snapshot.', track ? `\n${track}` : '']
        .filter(Boolean)
        .join('\n'),
      AgentReportSchema,
    );
    log.info(
      `${persona.displayName}: ` +
        result.output.opinions.map((o) => `${o.symbol}=${o.stance}(${o.conviction.toFixed(2)})`).join(' '),
    );
    return { persona, report: result.output, usage: result.usage };
  }

  private buildContext(snapshot: PortfolioSnapshot): string {
    return [
      'You are advising on a live brokerage account held at Smartbroker+.',
      '',
      '=== MARKET AND PORTFOLIO SNAPSHOT ===',
      renderSnapshot(snapshot),
      '',
      '=== MANDATE ===',
      `Tradable universe: ${this.cfg.trading.universe.join(', ') || '(none configured)'}`,
      `Execution mode: ${this.cfg.trading.mode}`,
      'Long-only. No leverage, no derivatives, no short selling.',
      `A deterministic risk engine caps every order at ${this.cfg.risk.maxPositionPct}% of portfolio value ` +
        `and ${this.cfg.risk.maxOrderNotional} ${snapshot.account.currency} notional, and will shrink or ` +
        'reject anything larger. Plan within the spirit of that, but do not try to precompute it.',
    ].join('\n');
  }
}

function renderTranscript(reports: { persona: AgentPersona; report: AgentReport }[]): string {
  const out: string[] = ['=== PANEL REPORTS ==='];
  for (const { persona, report } of reports) {
    out.push('', `--- ${persona.displayName} ---`, `Market view: ${report.marketView}`);
    for (const o of report.opinions) {
      out.push(
        `  ${o.symbol}: ${o.stance} (conviction ${o.conviction.toFixed(2)}, target weight ${o.suggestedWeightPct}%)`,
        `    Thesis: ${o.thesis}`,
        `    Risks: ${o.keyRisks.join('; ')}`,
        `    Invalidation: ${o.invalidation}`,
      );
    }
  }
  return out.join('\n');
}

export function renderDecision(decision: Decision): string {
  if (decision.trades.length === 0) return `No trades proposed. ${decision.portfolioComment}`;
  const lines = decision.trades.map(
    (t) =>
      `  ${t.action.toUpperCase()} ${t.quantity} ${t.symbol} ${t.orderType}` +
      (t.limitPrice !== null ? ` @ ${t.limitPrice}` : '') +
      (t.stopLoss !== null ? ` stop ${t.stopLoss}` : '') +
      (t.takeProfit !== null ? ` target ${t.takeProfit}` : '') +
      `\n    confidence ${t.confidence.toFixed(2)} | ${t.rationale}\n    dissent: ${t.dissent}`,
  );
  return [
    `Proposed trades (panel consensus ${decision.consensus.toFixed(2)}):`,
    ...lines,
    `Portfolio comment: ${decision.portfolioComment}`,
  ].join('\n');
}
