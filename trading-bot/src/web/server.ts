import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OAuthClient } from '../auth/oauth.js';
import type { Config } from '../config.js';
import { runCycle } from '../engine/cycle.js';
import { Journal } from '../journal.js';
import { log } from '../logger.js';
import { SimulationBroker } from '../sim/broker.js';
import { PredictionLog } from '../sim/predictions.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INDEX = path.resolve(HERE, '../../web/index.html');

export type DashboardDeps = {
  cfg: Config;
  broker: SimulationBroker;
  oauth: OAuthClient;
};

/**
 * A local, read-mostly dashboard for the simulation phase. It binds to
 * 127.0.0.1 only: the page shows portfolio positions and account state, and
 * nothing here is authenticated, so it must never be exposed on a network
 * interface.
 */
export function startDashboard(deps: DashboardDeps): http.Server {
  const journal = new Journal(deps.cfg.stateDir);
  const predictions = new PredictionLog(deps.cfg.stateDir);
  let cycleInFlight: Promise<unknown> | null = null;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const send = (status: number, body: unknown) => {
      const payload = JSON.stringify(body);
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(payload);
    };

    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        const html = fs.readFileSync(INDEX);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/overview') {
        const ledger = deps.broker.ledger;
        const state = ledger.snapshot();
        send(200, {
          mode: deps.cfg.trading.mode,
          demo: fs.existsSync(path.join(deps.cfg.stateDir, 'demo.json')),
          universe: deps.cfg.trading.universe,
          model: deps.cfg.llm.model,
          effort: deps.cfg.llm.effort,
          killSwitch: deps.cfg.trading.killSwitch,
          feedback: deps.cfg.sim.feedback,
          horizonDays: deps.cfg.sim.horizonDays,
          risk: deps.cfg.risk,
          dayState: journal.readDayState(),
          sim: {
            startedAt: state.startedAt,
            currency: state.currency,
            initialCash: state.initialCash,
            cash: state.cash,
            positionsValue: ledger.positionsValue(),
            totalValue: ledger.totalValue(),
            returnPct: ledger.returnPct(),
            maxDrawdownPct: ledger.maxDrawdownPct(),
            realizedPnl: ledger.realizedPnl(),
            positions: ledger.positions(),
            equityCurve: state.equityCurve,
            fills: state.fills.slice(-100).reverse(),
            tradeCount: state.fills.length,
          },
          cycleRunning: cycleInFlight !== null,
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/cycles') {
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 20) || 20, 200);
        send(200, { cycles: journal.read('cycle', limit) });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/scorecard') {
        const { scores, resolved } = predictions.evaluate(deps.cfg.sim.horizonDays);
        send(200, { horizonDays: deps.cfg.sim.horizonDays, scores, recent: resolved.slice(-60).reverse() });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/cycle') {
        if (deps.cfg.trading.mode !== 'paper') {
          send(409, { error: 'The dashboard can only trigger cycles in paper mode.' });
          return;
        }
        if (cycleInFlight) {
          send(409, { error: 'A cycle is already running.' });
          return;
        }
        const dryRun = url.searchParams.get('dryRun') === '1';
        cycleInFlight = runCycle(deps.cfg, deps.broker, deps.oauth, { dryRun })
          .catch((err: Error) => {
            log.error(`Dashboard-triggered cycle failed: ${err.message}`);
          })
          .finally(() => {
            cycleInFlight = null;
          });
        send(202, { started: true, dryRun });
        return;
      }

      send(404, { error: 'Not found' });
    } catch (err) {
      log.error(`Dashboard request failed: ${(err as Error).message}`);
      send(500, { error: (err as Error).message });
    }
  });

  server.listen(deps.cfg.dashboardPort, '127.0.0.1', () => {
    log.info(`Dashboard on http://127.0.0.1:${deps.cfg.dashboardPort}`);
  });
  return server;
}
