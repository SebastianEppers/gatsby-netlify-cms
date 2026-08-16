import fs from 'node:fs';
import path from 'node:path';
import type { Stance } from '../agents/types.js';

export type Prediction = {
  ts: string;
  cycleId: string;
  agent: string;
  agentName: string;
  symbol: string;
  stance: Stance;
  conviction: number;
  price: number;
};

export type Mark = { ts: string; symbol: string; price: number };

export type ResolvedPrediction = Prediction & {
  exitTs: string;
  exitPrice: number;
  /** Forward return of the instrument, in percent. */
  returnPct: number;
  /** +1 bullish, 0 neutral, -1 bearish. */
  direction: number;
  correct: boolean;
  /** Return as the agent would have experienced it: direction × forward return. */
  signedReturnPct: number;
};

export type AgentScore = {
  agent: string;
  agentName: string;
  resolved: number;
  pending: number;
  hitRate: number;
  avgSignedReturnPct: number;
  /** Signed return weighted by the conviction the agent claimed. */
  convictionWeightedReturnPct: number;
  /** hitRate among calls made with conviction ≥ 0.7, to check whether conviction means anything. */
  highConvictionHitRate: number;
  byStance: Record<string, { n: number; hitRate: number; avgReturnPct: number }>;
};

/** Anything inside this band counts as "went sideways", which is what `hold` predicts. */
const NEUTRAL_BAND_PCT = 1.5;

const DIRECTION: Record<Stance, number> = {
  strong_buy: 1,
  buy: 1,
  hold: 0,
  reduce: -1,
  sell: -1,
};

/**
 * The feedback loop. Every opinion an agent states is logged with the price at
 * the time, then scored against what the instrument actually did over the
 * evaluation horizon. This is what makes the simulation phase worth running:
 * after a few weeks it tells you which seats on the panel are earning their
 * tokens and which are noise.
 */
export class PredictionLog {
  private readonly predictionsFile: string;
  private readonly marksFile: string;

  constructor(stateDir: string) {
    this.predictionsFile = path.join(stateDir, 'predictions.jsonl');
    this.marksFile = path.join(stateDir, 'marks.jsonl');
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  }

  record(predictions: Prediction[]): void {
    if (predictions.length === 0) return;
    fs.appendFileSync(this.predictionsFile, predictions.map((p) => JSON.stringify(p)).join('\n') + '\n');
  }

  recordMarks(marks: Mark[]): void {
    if (marks.length === 0) return;
    fs.appendFileSync(this.marksFile, marks.map((m) => JSON.stringify(m)).join('\n') + '\n');
  }

  readPredictions(): Prediction[] {
    return readJsonl<Prediction>(this.predictionsFile);
  }

  readMarks(): Mark[] {
    return readJsonl<Mark>(this.marksFile);
  }

  /**
   * Scores every prediction old enough to have an outcome. A prediction resolves
   * against the first mark at or after its horizon; predictions younger than the
   * horizon stay pending rather than being scored against a partial move.
   */
  evaluate(horizonDays: number, now = Date.now()): { resolved: ResolvedPrediction[]; scores: AgentScore[] } {
    const marks = this.readMarks();
    const bySymbol = new Map<string, Mark[]>();
    for (const mark of marks) {
      const list = bySymbol.get(mark.symbol) ?? [];
      list.push(mark);
      bySymbol.set(mark.symbol, list);
    }
    for (const list of bySymbol.values()) list.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));

    const horizonMs = horizonDays * 24 * 60 * 60 * 1000;
    const resolved: ResolvedPrediction[] = [];
    const pending = new Map<string, number>();

    for (const prediction of this.readPredictions()) {
      const due = Date.parse(prediction.ts) + horizonMs;
      const series = bySymbol.get(prediction.symbol) ?? [];
      const exit = series.find((m) => Date.parse(m.ts) >= due);

      if (!exit || now < due || prediction.price <= 0) {
        pending.set(prediction.agent, (pending.get(prediction.agent) ?? 0) + 1);
        continue;
      }

      const returnPct = ((exit.price - prediction.price) / prediction.price) * 100;
      const direction = DIRECTION[prediction.stance];
      const correct =
        direction === 0 ? Math.abs(returnPct) <= NEUTRAL_BAND_PCT : Math.sign(returnPct) === direction;

      resolved.push({
        ...prediction,
        exitTs: exit.ts,
        exitPrice: exit.price,
        returnPct,
        direction,
        correct,
        signedReturnPct: direction * returnPct,
      });
    }

    return { resolved, scores: score(resolved, pending) };
  }

  /** A compact track record for one agent, injected into that agent's next prompt. */
  trackRecordFor(agentId: string, horizonDays: number): string | null {
    const { scores } = this.evaluate(horizonDays);
    const score = scores.find((s) => s.agent === agentId);
    if (!score || score.resolved < 5) return null;

    const stances = Object.entries(score.byStance)
      .map(([stance, s]) => `${stance} ${s.n}× (${(s.hitRate * 100).toFixed(0)}% right, avg ${s.avgReturnPct.toFixed(2)}%)`)
      .join(', ');

    return [
      `Your own track record on this account over the last ${horizonDays} trading days per call, ` +
        `across ${score.resolved} resolved calls:`,
      `  Directionally right ${(score.hitRate * 100).toFixed(0)}% of the time.`,
      `  Average return in the direction you called: ${score.avgSignedReturnPct.toFixed(2)}%.`,
      `  On calls you made with conviction of 0.7 or more: ${(score.highConvictionHitRate * 100).toFixed(0)}% right.`,
      `  By stance: ${stances}`,
      'This is a small sample and mostly noise, so do not overfit to it. Use it for one thing:',
      'if your high-conviction calls are no better than your low-conviction ones, your conviction',
      'numbers are not carrying information and you should spread them out more honestly.',
    ].join('\n');
  }
}

function score(resolved: ResolvedPrediction[], pending: Map<string, number>): AgentScore[] {
  const byAgent = new Map<string, ResolvedPrediction[]>();
  for (const r of resolved) {
    const list = byAgent.get(r.agent) ?? [];
    list.push(r);
    byAgent.set(r.agent, list);
  }

  const agents = new Set([...byAgent.keys(), ...pending.keys()]);
  const scores: AgentScore[] = [];

  for (const agent of agents) {
    const rows = byAgent.get(agent) ?? [];
    const highConviction = rows.filter((r) => r.conviction >= 0.7);
    const byStance: AgentScore['byStance'] = {};

    for (const row of rows) {
      const bucket = (byStance[row.stance] ??= { n: 0, hitRate: 0, avgReturnPct: 0 });
      bucket.n++;
      bucket.hitRate += row.correct ? 1 : 0;
      bucket.avgReturnPct += row.returnPct;
    }
    for (const bucket of Object.values(byStance)) {
      bucket.hitRate /= bucket.n;
      bucket.avgReturnPct /= bucket.n;
    }

    scores.push({
      agent,
      agentName: rows[0]?.agentName ?? agent,
      resolved: rows.length,
      pending: pending.get(agent) ?? 0,
      hitRate: mean(rows.map((r) => (r.correct ? 1 : 0))),
      avgSignedReturnPct: mean(rows.map((r) => r.signedReturnPct)),
      convictionWeightedReturnPct: mean(rows.map((r) => r.signedReturnPct * r.conviction)),
      highConvictionHitRate: mean(highConviction.map((r) => (r.correct ? 1 : 0))),
      byStance,
    });
  }

  return scores.sort((a, b) => b.avgSignedReturnPct - a.avgSignedReturnPct);
}

const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

function readJsonl<T>(file: string): T[] {
  try {
    return fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as T);
  } catch {
    return [];
  }
}
