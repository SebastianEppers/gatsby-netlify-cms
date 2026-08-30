import fs from 'node:fs';
import path from 'node:path';

export type TokenSet = {
  accessToken: string;
  refreshToken?: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  tokenType: string;
  scope?: string;
};

export class TokenStore {
  private readonly file: string;

  constructor(stateDir: string) {
    this.file = path.join(stateDir, 'tokens.json');
  }

  read(): TokenSet | null {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8')) as TokenSet;
    } catch {
      return null;
    }
  }

  write(tokens: TokenSet): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    // Written with 0600 so the refresh token is not world-readable.
    fs.writeFileSync(this.file, JSON.stringify(tokens, null, 2), { mode: 0o600 });
  }

  clear(): void {
    try {
      fs.unlinkSync(this.file);
    } catch {
      /* already gone */
    }
  }
}
