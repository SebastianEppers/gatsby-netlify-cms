type Level = 'debug' | 'info' | 'warn' | 'error';

const COLORS: Record<Level, string> = {
  debug: '\x1b[90m',
  info: '\x1b[36m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
};

const ORDER: Level[] = ['debug', 'info', 'warn', 'error'];
const threshold = ORDER.indexOf((process.env.BOT_LOG_LEVEL as Level) || 'info');

/**
 * Anything that looks like a credential is masked before it reaches stdout —
 * tokens and client secrets otherwise end up in terminal scrollback and CI logs.
 */
const SECRET_KEYS = /(secret|token|password|authorization|code_verifier|client_id)/i;

export function redact(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.length > 12 ? `${value.slice(0, 4)}…${value.slice(-2)}` : '…';
  }
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        SECRET_KEYS.test(k) ? redact(v) : v && typeof v === 'object' ? redact(v) : v,
      ]),
    );
  }
  return value;
}

function emit(level: Level, msg: string, extra?: unknown) {
  if (ORDER.indexOf(level) < threshold) return;
  const ts = new Date().toISOString();
  const line = `${COLORS[level]}${level.toUpperCase().padEnd(5)}\x1b[0m ${ts} ${msg}`;
  if (extra === undefined) console.log(line);
  else console.log(line, JSON.stringify(redact(extra)));
}

export const log = {
  debug: (msg: string, extra?: unknown) => emit('debug', msg, extra),
  info: (msg: string, extra?: unknown) => emit('info', msg, extra),
  warn: (msg: string, extra?: unknown) => emit('warn', msg, extra),
  error: (msg: string, extra?: unknown) => emit('error', msg, extra),
};
