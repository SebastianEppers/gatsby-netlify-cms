import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Config } from '../src/config.js';
import { runBlockedReason } from '../src/web/server.js';

/** An isolated HOME, so a real `ant auth login` profile cannot sway the result. */
function withEnv<T>(env: Record<string, string | undefined>, fn: () => T): T {
  const saved = { ...process.env };
  try {
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return fn();
  } finally {
    process.env = saved;
  }
}

const emptyHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nohome-'));

const config = (mode: 'paper' | 'live' = 'paper') =>
  ({ trading: { mode } } as Config);

test('demo data blocks a real cycle', () => {
  const reason = withEnv({ ANTHROPIC_API_KEY: 'sk-test' }, () => runBlockedReason(config(), true));
  assert.match(reason ?? '', /demo data/i);
});

test('live mode blocks a dashboard-triggered cycle', () => {
  const reason = withEnv({ ANTHROPIC_API_KEY: 'sk-test' }, () => runBlockedReason(config('live'), false));
  assert.match(reason ?? '', /simulation mode/i);
});

test('missing Anthropic credentials block a cycle with an actionable message', () => {
  const reason = withEnv(
    { ANTHROPIC_API_KEY: undefined, ANTHROPIC_AUTH_TOKEN: undefined, HOME: emptyHome(), USERPROFILE: undefined },
    () => runBlockedReason(config(), false),
  );
  assert.match(reason ?? '', /ANTHROPIC_API_KEY/);
  assert.match(reason ?? '', /ant auth login/);
});

test('an auth token counts as credentials, not just an API key', () => {
  const reason = withEnv(
    { ANTHROPIC_API_KEY: undefined, ANTHROPIC_AUTH_TOKEN: 'token', HOME: emptyHome() },
    () => runBlockedReason(config(), false),
  );
  assert.equal(reason, null);
});

test('an ant profile on disk counts as credentials', () => {
  const home = emptyHome();
  fs.mkdirSync(path.join(home, '.config', 'anthropic'), { recursive: true });
  const reason = withEnv(
    { ANTHROPIC_API_KEY: undefined, ANTHROPIC_AUTH_TOKEN: undefined, HOME: home, USERPROFILE: undefined },
    () => runBlockedReason(config(), false),
  );
  assert.equal(reason, null, 'an `ant auth login` profile should be honoured');
});

test('a credentialed simulation is allowed to run', () => {
  const reason = withEnv({ ANTHROPIC_API_KEY: 'sk-test', HOME: emptyHome() }, () =>
    runBlockedReason(config(), false),
  );
  assert.equal(reason, null);
});
