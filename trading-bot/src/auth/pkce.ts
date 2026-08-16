import crypto from 'node:crypto';

const base64url = (buf: Buffer) => buf.toString('base64url');

export type Pkce = { verifier: string; challenge: string; method: 'S256' };

export function createPkce(): Pkce {
  const verifier = base64url(crypto.randomBytes(64));
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge, method: 'S256' };
}

export const randomState = () => base64url(crypto.randomBytes(24));
