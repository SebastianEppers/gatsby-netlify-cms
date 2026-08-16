import type { OAuthClient } from '../auth/oauth.js';
import type { Config } from '../config.js';
import { log } from '../logger.js';
import {
  normalizeAccount,
  normalizeCandle,
  normalizePosition,
  normalizeQuote,
  toArray,
  type Json,
} from './normalize.js';
import type { Account, Broker, Candle, OrderRequest, OrderResult, Position, Quote } from './types.js';

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 4;

export class SmartbrokerClient implements Broker {
  constructor(
    private readonly cfg: Config,
    private readonly oauth: OAuthClient,
  ) {}

  async listAccounts(): Promise<Account[]> {
    const payload = await this.request('GET', this.endpoint('accounts'));
    return toArray(payload).map(normalizeAccount);
  }

  async getPositions(accountId: string): Promise<Position[]> {
    const payload = await this.request('GET', this.endpoint('positions', { accountId }));
    return toArray(payload).map(normalizePosition);
  }

  async getQuote(symbol: string): Promise<Quote> {
    const payload = await this.request('GET', this.endpoint('quote', { symbol }));
    const first = Array.isArray(payload) ? (payload[0] as Json) : (payload as Json);
    return normalizeQuote(first ?? {}, symbol);
  }

  async getCandles(symbol: string, lookback: number): Promise<Candle[]> {
    const payload = await this.request(
      'GET',
      `${this.endpoint('candles', { symbol })}?limit=${lookback}&interval=1d`,
    );
    return toArray(payload).map(normalizeCandle).slice(-lookback);
  }

  async placeOrder(order: OrderRequest): Promise<OrderResult> {
    const body: Json = {
      symbol: order.symbol,
      side: order.side,
      quantity: order.quantity,
      orderType: order.type,
    };
    if (order.type === 'limit') body.limitPrice = order.limitPrice;
    if (order.stopLoss !== undefined) body.stopLoss = order.stopLoss;
    if (order.takeProfit !== undefined) body.takeProfit = order.takeProfit;

    const payload = (await this.request('POST', this.endpoint('orders', { accountId: order.accountId }), body)) as Json;
    return {
      orderId: String(payload?.orderId ?? payload?.id ?? 'unknown'),
      status: String(payload?.status ?? 'submitted'),
      filledQuantity: typeof payload?.filledQuantity === 'number' ? payload.filledQuantity : undefined,
      averageFillPrice: typeof payload?.averageFillPrice === 'number' ? payload.averageFillPrice : undefined,
      submittedAt: new Date().toISOString(),
      simulated: false,
    };
  }

  /** Raw request escape hatch — used by `bot discover` and for endpoints not modelled above. */
  async request(method: string, pathOrUrl: string, body?: unknown): Promise<unknown> {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `${this.cfg.broker.apiBaseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;

    let lastError: Error | undefined;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const token = await this.oauth.accessToken();
      const res = await fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });

      if (res.ok) {
        const text = await res.text();
        return text ? JSON.parse(text) : null;
      }

      const detail = (await res.text()).slice(0, 500);
      lastError = new Error(`${method} ${url} → ${res.status}: ${detail}`);

      if (!RETRYABLE.has(res.status) || attempt === MAX_ATTEMPTS) break;

      const retryAfter = Number(res.headers.get('retry-after'));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2 ** attempt * 500;
      log.warn(`Broker request failed (${res.status}), retrying in ${delay}ms`, { url, attempt });
      await new Promise((r) => setTimeout(r, delay));
    }
    throw lastError ?? new Error(`${method} ${url} failed`);
  }

  private endpoint(name: keyof Config['broker']['endpoints'], params: Record<string, string> = {}): string {
    const template = this.cfg.broker.endpoints[name];
    if (!template) {
      throw new Error(
        `No path configured for the "${name}" endpoint. Set SB_EP_${name.toUpperCase()} in .env ` +
          `(run \`npm run bot -- discover\` to find the real path).`,
      );
    }
    return template.replace(/\{(\w+)\}/g, (_, key: string) => {
      const value = params[key];
      if (value === undefined) throw new Error(`Endpoint "${name}" needs a {${key}} value.`);
      return encodeURIComponent(value);
    });
  }
}
