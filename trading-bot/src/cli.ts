#!/usr/bin/env node
import { OAuthClient } from './auth/oauth.js';
import { SmartbrokerClient } from './broker/client.js';
import { PaperBroker } from './broker/paperBroker.js';
import type { Broker } from './broker/types.js';
import { loadConfig, type Config } from './config.js';
import { runCycle } from './engine/cycle.js';
import { log } from './logger.js';
import { buildSnapshot, renderSnapshot } from './market/snapshot.js';

const LIVE_FLAG = '--i-understand-this-trades-real-money';

const USAGE = `
smartbroker-agent-bot

  login                     Authorise against Smartbroker+ (browser round trip)
  logout                    Delete the stored tokens
  status                    Show token and configuration state
  accounts                  List accounts visible to these credentials
  snapshot                  Print the market/portfolio snapshot the agents see
  discover [paths...]       Probe the API for working endpoint paths
  run [--dry-run]           Run one analysis + trading cycle
  loop [--dry-run]          Run a cycle every BOT_INTERVAL_MINUTES

Live trading additionally requires TRADING_MODE=live and ${LIVE_FLAG}.
`.trim();

async function main() {
  const [command = 'help', ...args] = process.argv.slice(2);

  if (command === 'help' || command === '--help' || command === '-h') {
    console.log(USAGE);
    return;
  }

  const cfg = loadConfig();
  const oauth = new OAuthClient(cfg);

  switch (command) {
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
      const broker = new SmartbrokerClient(cfg, oauth);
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
      const intervalMs = cfg.trading.intervalMinutes * 60_000;
      log.info(`Looping every ${cfg.trading.intervalMinutes} minute(s). Ctrl-C to stop.`);
      for (;;) {
        try {
          await runCycle(cfg, broker, oauth, { dryRun });
        } catch (err) {
          // One bad cycle (a broker blip, a refused agent turn) should not end
          // the loop — log it and try again on the next tick.
          log.error(`Cycle failed: ${(err as Error).message}`);
        }
        await new Promise((r) => setTimeout(r, intervalMs));
      }
    }

    default:
      console.error(`Unknown command "${command}".\n\n${USAGE}`);
      process.exitCode = 1;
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

  const client = new SmartbrokerClient(cfg, oauth);
  if (live) {
    log.warn('LIVE MODE — orders will be sent to Smartbroker+.');
    return { broker: client, dryRun };
  }
  log.info('Paper mode — market data is live, orders are simulated.');
  return { broker: new PaperBroker(client), dryRun };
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
