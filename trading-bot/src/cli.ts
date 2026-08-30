#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { OAuthClient } from './auth/oauth.js';
import { SmartbrokerClient } from './broker/client.js';
import type { Broker } from './broker/types.js';
import { loadConfig, type Config } from './config.js';
import { runCycle } from './engine/cycle.js';
import { log } from './logger.js';
import { buildSnapshot, renderSnapshot } from './market/snapshot.js';
import { FixtureBroker } from './demo/market.js';
import { seedDemo } from './demo/seed.js';
import { SimulationBroker } from './sim/broker.js';
import { Ledger } from './sim/ledger.js';
import { PredictionLog } from './sim/predictions.js';
import { startDashboard } from './web/server.js';

const LIVE_FLAG = '--i-understand-this-trades-real-money';

const USAGE = `
smartbroker-agent-bot

  login                     Authorise against Smartbroker+ (browser round trip)
  logout                    Delete the stored tokens
  status                    Show token and configuration state
  accounts                  List accounts visible to these credentials
  snapshot                  Print the market/portfolio snapshot the agents see
  discover [paths...]       Probe the API for working endpoint paths
  demo [--days N]           Seed a fabricated history and open the dashboard
  run [--dry-run]           Run one analysis + trading cycle
  loop [--dry-run]          Run a cycle every BOT_INTERVAL_MINUTES
  dashboard [--loop]        Serve the simulation dashboard on DASHBOARD_PORT
  scorecard                 Print how each agent's calls have actually done
  sim-reset [--yes]         Wipe the simulated book and start over

Add --offline to run, loop or dashboard to use a synthetic market instead of
the broker. Add --port N to move the dashboard.

Live trading additionally requires TRADING_MODE=live and ${LIVE_FLAG}.
`.trim();

async function main() {
  const [command = 'help', ...args] = process.argv.slice(2);

  if (command === 'help' || command === '--help' || command === '-h') {
    console.log(USAGE);
    return;
  }

  // `demo` and anything with --offline never reach Smartbroker+, so they load
  // without credentials.
  const offline = command === 'demo' || args.includes('--offline');
  const cfg = withOverrides(loadConfig({ requireBroker: !offline }), command, args);
  const oauth = new OAuthClient(cfg);

  switch (command) {
    case 'demo': {
      const days = Number(flag(args, '--days') ?? 45);
      if (!Number.isFinite(days) || days < 5 || days > 400) {
        throw new Error('--days must be between 5 and 400.');
      }
      seedDemo(cfg, days);
      fs.writeFileSync(path.join(cfg.stateDir, 'demo.json'), JSON.stringify({ seededAt: new Date().toISOString(), days }));

      const broker = new SimulationBroker(new FixtureBroker(), cfg);
      startDashboard({ cfg, broker, oauth });
      console.log(`\n  Demo dashboard: http://127.0.0.1:${cfg.dashboardPort}\n`);
      console.log('  The market, the fills and the agent text are all fabricated fixtures.');
      console.log('  The ledger arithmetic and the risk engine are the real ones.\n');
      await new Promise(() => {});
      return;
    }

    case 'login':
      await oauth.login();
      return;

    case 'logout':
      oauth.logout();
      log.info('Stored tokens deleted.');
      return;

    case 'status': {
      const tokens = oauth.status();
      console.log(`Mode:        ${cfg.trading.mode}`);
      console.log(`Model:       ${cfg.llm.model} (effort ${cfg.llm.effort})`);
      console.log(`Universe:    ${cfg.trading.universe.join(', ') || '(empty)'}`);
      console.log(`Kill switch: ${cfg.trading.killSwitch ? 'ON — no orders will be placed' : 'off'}`);
      console.log(`API base:    ${cfg.broker.apiBaseUrl}`);
      console.log(
        `Token:       ${
          tokens
            ? `stored, expires ${new Date(tokens.expiresAt).toISOString()}${tokens.refreshToken ? ' (refreshable)' : ''}`
            : 'none — run `login`'
        }`,
      );
      if (cfg.trading.mode === 'paper') {
        const ledger = new Ledger(cfg.stateDir, cfg.sim.initialCash, cfg.sim.currency);
        const state = ledger.snapshot();
        console.log(
          `Sim book:    ${ledger.totalValue().toFixed(2)} ${ledger.currency} ` +
            `(${ledger.returnPct() >= 0 ? '+' : ''}${ledger.returnPct().toFixed(2)}%), ` +
            `${ledger.positions().length} position(s), ${state.fills.length} fill(s), ` +
            `${state.equityCurve.length} cycle(s) since ${state.startedAt.slice(0, 10)}`,
        );
      }
      return;
    }

    case 'accounts': {
      const client = new SmartbrokerClient(cfg, oauth);
      for (const account of await client.listAccounts()) {
        console.log(
          `${account.id}  ${account.name ?? ''}  cash=${account.cash} total=${account.totalValue} ${account.currency}`,
        );
      }
      return;
    }

    case 'snapshot': {
      // Uses whichever book the agents will see, so this is exactly their input.
      const { broker } = prepare(cfg, oauth, args);
      const accounts = await broker.listAccounts();
      const account = accounts.find((a) => a.id === cfg.broker.accountId) ?? accounts[0];
      if (!account) throw new Error('No accounts available.');
      console.log(renderSnapshot(await buildSnapshot(broker, account, cfg.trading.universe)));
      return;
    }

    case 'discover':
      await discover(cfg, oauth, args);
      return;

    case 'run': {
      const { broker, dryRun } = prepare(cfg, oauth, args);
      await runCycle(cfg, broker, oauth, { dryRun });
      return;
    }

    case 'loop': {
      const { broker, dryRun } = prepare(cfg, oauth, args);
      await loop(cfg, broker, oauth, dryRun);
      return;
    }

    case 'dashboard': {
      const { broker } = prepare(cfg, oauth, args);
      if (!(broker instanceof SimulationBroker)) {
        throw new Error('The dashboard is for the simulation phase. Set TRADING_MODE=paper.');
      }
      startDashboard({ cfg, broker, oauth });
      if (args.includes('--loop')) {
        // Serve the UI and run the schedule in the same process, so a weeks-long
        // simulation is one command rather than two terminals kept in sync.
        await loop(cfg, broker, oauth, args.includes('--dry-run'));
      } else {
        log.info('Serving the dashboard only. Add --loop to also run cycles on a schedule.');
        await new Promise(() => {});
      }
      return;
    }

    case 'scorecard': {
      const { scores } = new PredictionLog(cfg.stateDir).evaluate(cfg.sim.horizonDays);
      if (scores.length === 0) {
        console.log('No calls have been scored yet. Each opinion resolves after');
        console.log(`${cfg.sim.horizonDays} calendar days, so run a few cycles and come back.`);
        return;
      }
      // "—" where there is no sample. Printing 0% for an agent whose calls have
      // not resolved yet would read as "always wrong".
      const rate = (v: number | null) => (v === null ? '—' : `${(v * 100).toFixed(0)}%`);
      const ret = (v: number | null) => (v === null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);

      console.log(`Agent scorecard — ${cfg.sim.horizonDays}-day horizon (calendar days)\n`);
      console.log('agent                 scored  pending   right   avg ret   conv-wtd   high-conv');
      for (const s of scores) {
        console.log(
          s.agentName.padEnd(22) +
            String(s.resolved).padStart(6) +
            String(s.pending).padStart(9) +
            rate(s.hitRate).padStart(8) +
            ret(s.avgSignedReturnPct).padStart(10) +
            ret(s.convictionWeightedReturnPct).padStart(11) +
            (s.highConvictionCount === 0 ? '—' : rate(s.highConvictionHitRate)).padStart(12),
        );
      }
      return;
    }

    case 'sim-reset': {
      if (!args.includes('--yes')) {
        throw new Error('This wipes the simulated book, its fills and its equity curve. Re-run with --yes.');
      }
      const { broker } = prepare(cfg, oauth, args);
      if (!(broker instanceof SimulationBroker)) throw new Error('Nothing to reset outside paper mode.');
      broker.ledger.reset(cfg.sim.initialCash, cfg.sim.currency);
      log.info(`Simulated book reset to ${cfg.sim.initialCash} ${cfg.sim.currency}.`);
      log.info('The prediction log and journal were left alone — delete .state/ to clear those too.');
      return;
    }

    default:
      console.error(`Unknown command "${command}".\n\n${USAGE}`);
      process.exitCode = 1;
  }
}

const flag = (args: string[], name: string): string | undefined => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

/** CLI overrides that must apply before anything reads the config. */
function withOverrides(cfg: Config, command: string, args: string[]): Config {
  const port = Number(flag(args, '--port'));
  if (Number.isFinite(port) && port > 0) cfg.dashboardPort = port;

  // The demo always gets its own state directory. This deliberately ignores
  // BOT_STATE_DIR: that variable is set in almost every .env, and honouring it
  // here would let `demo` wipe a real simulation that is weeks into its run.
  if (command === 'demo') {
    cfg.stateDir = path.resolve(process.cwd(), process.env.DEMO_STATE_DIR || '.state-demo');
  }
  return cfg;
}

async function loop(cfg: Config, broker: Broker, oauth: OAuthClient, dryRun: boolean): Promise<never> {
  const intervalMs = cfg.trading.intervalMinutes * 60_000;
  log.info(`Running a cycle every ${cfg.trading.intervalMinutes} minute(s). Ctrl-C to stop.`);
  for (;;) {
    try {
      await runCycle(cfg, broker, oauth, { dryRun });
    } catch (err) {
      // One bad cycle (a broker blip, a refused agent turn) should not end a
      // simulation that is meant to run for weeks.
      log.error(`Cycle failed: ${(err as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

function prepare(cfg: Config, oauth: OAuthClient, args: string[]): { broker: Broker; dryRun: boolean } {
  const dryRun = args.includes('--dry-run');
  const live = cfg.trading.mode === 'live';

  if (live && !args.includes(LIVE_FLAG) && !dryRun) {
    throw new Error(
      `TRADING_MODE=live places real orders with real money. ` +
        `Re-run with ${LIVE_FLAG} if that is what you intend, or set TRADING_MODE=paper.`,
    );
  }

  if (args.includes('--offline')) {
    if (live) throw new Error('--offline cannot be combined with TRADING_MODE=live.');
    log.warn('Offline mode — synthetic market data. The agents are real; the prices are not.');
    return { broker: new SimulationBroker(new FixtureBroker(), cfg), dryRun };
  }

  const client = new SmartbrokerClient(cfg, oauth);
  if (live) {
    log.warn('LIVE MODE — orders will be sent to Smartbroker+.');
    return { broker: client, dryRun };
  }
  log.info('Simulation mode — live market data, simulated book, nothing sent to the broker.');
  return { broker: new SimulationBroker(client, cfg), dryRun };
}

/**
 * The credentials letter documents authentication and the base URL but no
 * endpoints, so this probes candidates and reports what answers. Read-only:
 * it issues GETs and never touches an order endpoint.
 */
async function discover(cfg: Config, oauth: OAuthClient, extra: string[]): Promise<void> {
  const candidates = [
    ...extra,
    '/openapi.json',
    '/swagger.json',
    '/v3/api-docs',
    '/.well-known/openapi.json',
    '/',
    '/v1',
    '/api/v1',
    '/v1/accounts',
    '/api/v1/accounts',
    '/accounts',
    '/v1/depots',
    '/depots',
    '/v1/portfolio',
    '/v1/positions',
    '/v1/instruments',
    '/v1/orders',
  ];

  const client = new SmartbrokerClient(cfg, oauth);
  console.log(`Probing ${cfg.broker.apiBaseUrl} …\n`);

  for (const path of [...new Set(candidates)]) {
    try {
      const body = await client.request('GET', path);
      console.log(`✅ ${path}\n   ${JSON.stringify(body).slice(0, 300)}\n`);
    } catch (err) {
      const message = (err as Error).message;
      const status = /→ (\d{3})/.exec(message)?.[1] ?? '???';
      // 401/403 still tells you the route exists but the token lacks the scope.
      console.log(`${status === '404' ? '❌' : '⚠️ '} ${path} → ${status}`);
    }
  }

  console.log('\nPut the paths that answered into SB_EP_* in your .env.');
}

main().catch((err: Error) => {
  log.error(err.message);
  process.exitCode = 1;
});
