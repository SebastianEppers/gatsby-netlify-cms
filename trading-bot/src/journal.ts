import fs from 'node:fs';
import path from 'node:path';

export type JournalEntry = {
  ts: string;
  kind: 'cycle' | 'order' | 'rejection' | 'error';
  payload: unknown;
};

export type DayState = {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  ordersPlaced: number;
  /** Account total value at the first cycle of the day, for the drawdown check. */
  openingValue: number | null;
  /** Set once the daily drawdown limit trips; cleared at the next date rollover. */
  halted: boolean;
};

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Append-only audit trail plus the small amount of cross-cycle state the risk
 * limits need. Both live on disk so a restart cannot reset the day's counters.
 */
export class Journal {
  private readonly logFile: string;
  private readonly stateFile: string;

  constructor(stateDir: string) {
    this.logFile = path.join(stateDir, 'journal.jsonl');
    this.stateFile = path.join(stateDir, 'day-state.json');
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  }

  append(kind: JournalEntry['kind'], payload: unknown): void {
    const entry: JournalEntry = { ts: new Date().toISOString(), kind, payload };
    fs.appendFileSync(this.logFile, `${JSON.stringify(entry)}\n`);
  }

  /** Most recent entries first. Malformed lines are skipped rather than fatal. */
  read(kind?: JournalEntry['kind'], limit = 50): JournalEntry[] {
    let lines: string[];
    try {
      lines = fs.readFileSync(this.logFile, 'utf8').split('\n').filter(Boolean);
    } catch {
      return [];
    }
    const entries: JournalEntry[] = [];
    for (let i = lines.length - 1; i >= 0 && entries.length < limit; i--) {
      try {
        const entry = JSON.parse(lines[i]!) as JournalEntry;
        if (!kind || entry.kind === kind) entries.push(entry);
      } catch {
        /* skip a torn line */
      }
    }
    return entries;
  }

  readDayState(): DayState {
    let state: DayState | null = null;
    try {
      state = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')) as DayState;
    } catch {
      /* first run */
    }
    if (!state || state.date !== today()) {
      return { date: today(), ordersPlaced: 0, openingValue: null, halted: false };
    }
    return state;
  }

  writeDayState(state: DayState): void {
    fs.writeFileSync(this.stateFile, JSON.stringify(state, null, 2), { mode: 0o600 });
  }

  update(mutate: (state: DayState) => void): DayState {
    const state = this.readDayState();
    mutate(state);
    this.writeDayState(state);
    return state;
  }
}
