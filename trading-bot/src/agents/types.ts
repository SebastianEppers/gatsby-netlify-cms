import { z } from 'zod/v4';

export const Stance = z.enum(['strong_buy', 'buy', 'hold', 'reduce', 'sell']);
export type Stance = z.infer<typeof Stance>;

export const OpinionSchema = z.object({
  symbol: z.string().describe('The instrument this opinion is about, exactly as given in the snapshot.'),
  stance: Stance,
  conviction: z.number().describe('How strongly you hold this view, 0 (a coin flip) to 1 (near-certain).'),
  thesis: z.string().describe('Two to four sentences. State the reasoning, not a summary of the data.'),
  keyRisks: z.array(z.string()).describe('What would make this view wrong. At least one entry.'),
  invalidation: z
    .string()
    .describe('A concrete, checkable condition that would end this trade, e.g. "daily close below 172".'),
  suggestedWeightPct: z
    .number()
    .describe('Target size for this instrument as a percentage of total portfolio value. 0 means no position.'),
});
export type Opinion = z.infer<typeof OpinionSchema>;

export const AgentReportSchema = z.object({
  opinions: z.array(OpinionSchema),
  marketView: z.string().describe('One or two sentences on the overall market backdrop as you read it.'),
});
export type AgentReport = z.infer<typeof AgentReportSchema>;

export const ProposedTradeSchema = z.object({
  symbol: z.string(),
  action: z.enum(['buy', 'sell', 'hold']),
  quantity: z.number().describe('Number of shares/units. Use 0 when action is "hold".'),
  orderType: z.enum(['market', 'limit']),
  limitPrice: z.number().nullable().describe('Required when orderType is "limit", otherwise null.'),
  stopLoss: z.number().nullable().describe('Price at which the position should be exited, or null.'),
  takeProfit: z.number().nullable(),
  confidence: z.number().describe('0 to 1.'),
  rationale: z.string().describe('Why this trade, in two to four sentences.'),
  dissent: z.string().describe('The strongest argument against this trade that you are overriding.'),
});
export type ProposedTrade = z.infer<typeof ProposedTradeSchema>;

export const DecisionSchema = z.object({
  trades: z.array(ProposedTradeSchema),
  portfolioComment: z.string().describe('One paragraph on the resulting portfolio posture.'),
  /** Fraction of the panel supporting the direction taken, as judged by the portfolio manager. */
  consensus: z.number().describe('0 to 1: how much of the panel supports this plan.'),
});
export type Decision = z.infer<typeof DecisionSchema>;

export const RiskReviewSchema = z.object({
  verdict: z.enum(['approve', 'approve_with_changes', 'reject']),
  concerns: z.array(
    z.object({
      symbol: z.string(),
      severity: z.enum(['low', 'medium', 'high']),
      issue: z.string(),
      suggestion: z.string(),
    }),
  ),
  summary: z.string(),
});
export type RiskReview = z.infer<typeof RiskReviewSchema>;

export type AgentPersona = {
  id: string;
  displayName: string;
  /** System prompt. Stable across runs so the prompt prefix caches. */
  system: string;
};

export type AgentRun = {
  persona: AgentPersona;
  report: AgentReport;
  usage: { inputTokens: number; outputTokens: number };
};
