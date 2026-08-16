import http from 'node:http';
import { URL } from 'node:url';
import type { Config } from '../config.js';
import { log } from '../logger.js';
import { createPkce, randomState } from './pkce.js';
import { TokenStore, type TokenSet } from './tokenStore.js';

/** Refresh this many ms before the token actually expires. */
const EXPIRY_SKEW_MS = 60_000;

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
};

export class OAuthClient {
  private readonly store: TokenStore;
  private refreshing: Promise<TokenSet> | null = null;

  constructor(private readonly cfg: Config) {
    this.store = new TokenStore(cfg.stateDir);
  }

  /**
   * Interactive authorization-code + PKCE login. Opens a one-shot HTTP server on
   * the redirect URI's host/port, prints the authorize URL, and waits for the
   * browser redirect to come back with the code.
   */
  async login(): Promise<TokenSet> {
    const pkce = createPkce();
    const state = randomState();
    const redirect = new URL(this.cfg.broker.redirectUri);

    const authUrl = new URL(this.cfg.broker.authUrl);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', this.cfg.broker.clientId);
    authUrl.searchParams.set('redirect_uri', this.cfg.broker.redirectUri);
    authUrl.searchParams.set('scope', this.cfg.broker.scope);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', pkce.challenge);
    authUrl.searchParams.set('code_challenge_method', pkce.method);

    console.log('\nOpen this URL in your browser and log in:\n');
    console.log(authUrl.toString());
    console.log('\nWaiting for the redirect back to', this.cfg.broker.redirectUri, '…\n');

    const code = await this.waitForCode(redirect, state);
    const tokens = await this.exchange({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.cfg.broker.redirectUri,
      code_verifier: pkce.verifier,
    });
    this.store.write(tokens);
    log.info('Login complete', { expiresAt: new Date(tokens.expiresAt).toISOString() });
    return tokens;
  }

  /** A valid access token, refreshing or failing loudly as needed. */
  async accessToken(): Promise<string> {
    const current = this.store.read();
    if (!current) {
      throw new Error('Not authenticated. Run: npm run bot -- login');
    }
    if (Date.now() < current.expiresAt - EXPIRY_SKEW_MS) return current.accessToken;

    if (!current.refreshToken) {
      throw new Error('Access token expired and no refresh token is stored. Run: npm run bot -- login');
    }
    // Concurrent callers share one refresh so a burst of requests does not
    // race and invalidate each other's rotated refresh token.
    this.refreshing ??= this.doRefresh(current.refreshToken).finally(() => {
      this.refreshing = null;
    });
    const refreshed = await this.refreshing;
    return refreshed.accessToken;
  }

  logout(): void {
    this.store.clear();
  }

  status(): TokenSet | null {
    return this.store.read();
  }

  private async doRefresh(refreshToken: string): Promise<TokenSet> {
    log.debug('Refreshing access token');
    try {
      const tokens = await this.exchange({ grant_type: 'refresh_token', refresh_token: refreshToken });
      this.store.write(tokens);
      return tokens;
    } catch (err) {
      // A dead refresh token stays dead; drop it so the next run says "log in"
      // instead of retrying a rejected grant on every cycle.
      this.store.clear();
      throw new Error(`Token refresh failed, re-authentication required: ${(err as Error).message}`);
    }
  }

  private async exchange(params: Record<string, string>): Promise<TokenSet> {
    const body = new URLSearchParams({ client_id: this.cfg.broker.clientId, ...params });
    if (this.cfg.broker.clientSecret) body.set('client_secret', this.cfg.broker.clientSecret);

    const res = await fetch(this.cfg.broker.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body,
    });

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Token endpoint returned ${res.status}: ${text.slice(0, 500)}`);
    }
    const json = JSON.parse(text) as TokenResponse;
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      expiresAt: Date.now() + (json.expires_in ?? 300) * 1000,
      tokenType: json.token_type ?? 'Bearer',
      scope: json.scope,
    };
  }

  private waitForCode(redirect: URL, expectedState: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
        if (url.pathname !== redirect.pathname) {
          res.writeHead(404).end('Not found');
          return;
        }

        const error = url.searchParams.get('error');
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');

        const finish = (message: string) => {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end(`<!doctype html><meta charset="utf-8"><title>Smartbroker+ login</title>
<body style="font-family:system-ui;padding:3rem"><h1>${message}</h1><p>You can close this tab.</p></body>`);
          setImmediate(() => server.close());
        };

        if (error) {
          finish('Login failed');
          reject(new Error(`Authorization failed: ${error} ${url.searchParams.get('error_description') ?? ''}`));
          return;
        }
        if (state !== expectedState) {
          finish('Login failed');
          reject(new Error('State mismatch — possible CSRF, aborting.'));
          return;
        }
        if (!code) {
          finish('Login failed');
          reject(new Error('Redirect carried no authorization code.'));
          return;
        }
        finish('Login complete');
        resolve(code);
      });

      server.on('error', reject);
      const timer = setTimeout(
        () => {
          server.close();
          reject(new Error('Timed out after 5 minutes waiting for the browser redirect.'));
        },
        5 * 60 * 1000,
      );
      timer.unref();
      server.listen(Number(redirect.port || 80), redirect.hostname);
    });
  }
}
