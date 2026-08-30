import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { z } from 'zod/v4';

loadDotenv({ quiet: true });

const num = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? fallback : Number(v)))
    .pipe(z.number().finite());

const bool = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? fallback : v === '1' || v.toLowerCase() === 'true'));

const csv = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  );

const EnvSchema = z.object({
  SB_CLIENT_ID: z.string().min(1, 'SB_CLIENT_ID is required — see .env.example'),
  SB_CLIENT_SECRET: z.string().optional().default(''),
  SB_AUTH_URL: z.string().url(),
  SB_TOKEN_URL: z.string().url(),
  SB_API_BASE_URL: z.string().url(),
  SB_REDIRECT_URI: z.string().url(),
  SB_SCOPE: z.string().optional().default('openid profile offline_access'),

  SB_EP_ACCOUNTS: z.string().optional().default(''),
  SB_EP_POSITIONS: z.string().optional().default(''),
  SB_EP_QUOTE: z.string().optional().default(''),
  SB_EP_CANDLES: z.string().optional().default(''),
  SB_EP_ORDERS: z.string().optional().default(''),
  SB_EP_ORDER: z.string().optional().default(''),
  SB_ACCOUNT_ID: z.string().optional().default(''),

  BOT_MODEL: z.string().optional().default('claude-opus-5'),
  BOT_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional().default('high'),

  TRADING_MODE: z.enum(['paper', 'live']).optional().default('paper'),
  BOT_UNIVERSE: csv,

  RISK_MAX_POSITION_PCT: num(5),
  RISK_MAX_INSTRUMENT_PCT: num(15),
  RISK_MAX_ORDER_NOTIONAL: num(2000),
  RISK_MAX_DAILY_DRAWDOWN_PCT: num(3),
  RISK_MAX_ORDERS_PER_DAY: num(10),
  RISK_MIN_CONSENSUS: num(0.6),

  BOT_KILL_SWITCH: bool(false),
  BOT_INTERVAL_MINUTES: num(30),
  BOT_STATE_DIR: z.string().optional().default('.state'),

  SIM_INITIAL_CASH: num(10_000),
  SIM_CURRENCY: z.string().optional().default('EUR'),
  SIM_COMMISSION_FIXED: num(4),
  SIM_COMMISSION_BPS: num(0),
  SIM_SLIPPAGE_BPS: num(5),
  SIM_HORIZON_DAYS: num(5),
  SIM_FEEDBACK: bool(true),

  DASHBOARD_PORT: num(4173),
});

export type Config = {
  broker: {
    clientId: string;
    clientSecret: string;
    authUrl: string;
    tokenUrl: string;
    apiBaseUrl: string;
    redirectUri: string;
    scope: string;
    accountId: string;
    endpoints: {
      accounts: string;
      positions: string;
      quote: string;
      candles: string;
      orders: string;
      order: string;
    };
  };
  llm: { model: string; effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max' };
  trading: { mode: 'paper' | 'live'; universe: string[]; intervalMinutes: number; killSwitch: boolean };
  risk: {
    maxPositionPct: number;
    maxInstrumentPct: number;
    maxOrderNotional: number;
    maxDailyDrawdownPct: number;
    maxOrdersPerDay: number;
    minConsensus: number;
  };
  sim: {
    initialCash: number;
    currency: string;
    commissionFixed: number;
    commissionBps: number;
    slippageBps: number;
    /** Trading days after which an agent's call is scored against the outcome. */
    horizonDays: number;
    /** Whether each agent's own track record is fed back into its prompt. */
    feedback: boolean;
  };
  dashboardPort: number;
  stateDir: string;
};

export type LoadOptions = {
  /**
   * Set false for commands that never contact Smartbroker+ (the demo, the
   * offline mode). Broker settings are then filled with obvious placeholders
   * instead of being required, so the bot is runnable before any credential
   * exists.
   */
  requireBroker?: boolean;
};

const PLACEHOLDER_BROKER = {
  SB_CLIENT_ID: 'offline-no-credentials-needed',
  SB_AUTH_URL: 'https://offline.invalid/auth',
  SB_TOKEN_URL: 'https://offline.invalid/token',
  SB_API_BASE_URL: 'https://offline.invalid/',
  SB_REDIRECT_URI: 'http://127.0.0.1:9442/reachme',
};

export function loadConfig(options: LoadOptions = {}): Config {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (options.requireBroker === false) {
    for (const [key, value] of Object.entries(PLACEHOLDER_BROKER)) env[key] ||= value;
  }
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${issues}\n\nCopy .env.example to .env and fill it in.`);
  }
  const e = parsed.data;

  return {
    broker: {
      clientId: e.SB_CLIENT_ID,
      clientSecret: e.SB_CLIENT_SECRET,
      authUrl: e.SB_AUTH_URL,
      tokenUrl: e.SB_TOKEN_URL,
      apiBaseUrl: e.SB_API_BASE_URL.replace(/\/+$/, ''),
      redirectUri: e.SB_REDIRECT_URI,
      scope: e.SB_SCOPE,
      accountId: e.SB_ACCOUNT_ID,
      endpoints: {
        accounts: e.SB_EP_ACCOUNTS,
        positions: e.SB_EP_POSITIONS,
        quote: e.SB_EP_QUOTE,
        candles: e.SB_EP_CANDLES,
        orders: e.SB_EP_ORDERS,
        order: e.SB_EP_ORDER,
      },
    },
    llm: { model: e.BOT_MODEL, effort: e.BOT_EFFORT },
    trading: {
      mode: e.TRADING_MODE,
      universe: e.BOT_UNIVERSE,
      intervalMinutes: e.BOT_INTERVAL_MINUTES,
      killSwitch: e.BOT_KILL_SWITCH,
    },
    risk: {
      maxPositionPct: e.RISK_MAX_POSITION_PCT,
      maxInstrumentPct: e.RISK_MAX_INSTRUMENT_PCT,
      maxOrderNotional: e.RISK_MAX_ORDER_NOTIONAL,
      maxDailyDrawdownPct: e.RISK_MAX_DAILY_DRAWDOWN_PCT,
      maxOrdersPerDay: e.RISK_MAX_ORDERS_PER_DAY,
      minConsensus: e.RISK_MIN_CONSENSUS,
    },
    sim: {
      initialCash: e.SIM_INITIAL_CASH,
      currency: e.SIM_CURRENCY,
      commissionFixed: e.SIM_COMMISSION_FIXED,
      commissionBps: e.SIM_COMMISSION_BPS,
      slippageBps: e.SIM_SLIPPAGE_BPS,
      horizonDays: e.SIM_HORIZON_DAYS,
      feedback: e.SIM_FEEDBACK,
    },
    dashboardPort: e.DASHBOARD_PORT,
    stateDir: path.resolve(process.cwd(), e.BOT_STATE_DIR),
  };
}
