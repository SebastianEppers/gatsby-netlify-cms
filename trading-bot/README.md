# Smartbroker+ Agent Trading Bot

A trading bot for the Smartbroker+ REST API where the analysis is done by a panel of
LLM agents with deliberately different temperaments, and every order they propose has
to survive a deterministic risk engine before it reaches the broker.

It is built around a **simulation phase**: the bot trades a simulated book against live
market prices for weeks, scores every agent's calls against what actually happened, and
shows the results in a local dashboard — so the tuning happens before any real money moves.

> **This is not investment advice, and it is not a finished trading system.** It places
> orders based on the output of a language model. It ships in simulation mode, and it should
> stay there until you have watched it for a long time and understand every limit below.

## See it running in 30 seconds, with no credentials

```bash
cd trading-bot
npm install
npm run demo          # → http://127.0.0.1:4173
```

That seeds ~45 days of fabricated history and opens the dashboard. Nothing is required:
no Smartbroker+ login, no Anthropic key, no network. The page carries a **"Demo data —
fabricated"** badge for as long as you are looking at it, because:

- the market is a **synthetic random walk**, not a real price series;
- the agent theses are **templated text** — no model is called;
- but the **ledger arithmetic and the risk engine are the real ones**, so the position
  caps, rejections, cost basis and P/L you see behave exactly as they will in a real run.

Draw no conclusion about the strategy from it. It exists so you can see the interface and
the shape of the data before wiring anything up. It writes to `.state-demo/` and will never
touch a real simulation's `.state/`, even when `BOT_STATE_DIR` is set.

`npm run demo -- --days 120` for a longer history; `--port N` to move it.

### Offline mode

Once you have an `ANTHROPIC_API_KEY` but before Smartbroker+ API access is sorted out, you
can exercise the entire pipeline — real agents, real deliberation, real risk engine —
against the synthetic market:

```bash
npm run bot -- run --offline
npm run bot -- dashboard --loop --offline
```

The agents are genuine there; the prices are not.

## What "learning" means here — and what it doesn't

The simulation phase will not change the models' weights. Nothing here fine-tunes anything,
and an agent does not accumulate skill by trading. What it actually does is narrower and
more useful:

- **Every opinion is scored.** Each agent's stance on each instrument is logged with the
  price at the time, then measured against what that instrument did `SIM_HORIZON_DAYS`
  calendar days later (wall-clock, not trading sessions — 5 spans a weekend). After a few weeks you can see which seats on the panel are earning their tokens.
- **Each agent sees its own record.** Once an agent has at least five scored calls, its hit
  rate and conviction calibration are fed into its next prompt. That is in-context
  adjustment within a cycle, not learning across cycles — useful mainly for pulling
  conviction numbers back toward honesty.
- **You do the actual tuning.** The scorecard is a measurement instrument for *you*: drop a
  persona that is consistently wrong, reweight the portfolio manager's prompt, tighten
  `RISK_MIN_CONSENSUS`, shorten the horizon. That loop — read the scorecard, edit
  `src/agents/personas.ts`, run another week — is where the improvement comes from.

Two honest caveats about the numbers. A few weeks of cycles is a **small sample dominated by
whatever the market did in that window** — a bull run makes the Bull look brilliant and says
nothing about its skill. And the panel is scored on *opinions*, while the portfolio is
driven by the portfolio manager's *decisions*; the equity curve and the scorecard can
disagree, and when they do, the equity curve is the one that pays.

---

## ⚠️ Read this first: the PDF you supplied

The attached `apizugangsdaten.pdf` is a **credentials letter**, not API documentation.
It contains:

- your **Client ID** (a UUID),
- a **Vaultwarden Send link** holding the Client Secret — openable twice, valid 14 days,
- the OAuth authorize URL, callback URL, and API base URL.

Three consequences:

1. **Treat the client secret as compromised.** The letter states that the Client ID
   doubles as the password for the secret link — so the PDF carried both the link and its
   password together, and it has now passed through this chat. If that link has not already
   been consumed, assume it could have been. Ask
   `heavytrader@smartbroker.de` to reissue the credentials before going live.
2. **Nothing in this repo contains your credentials.** They belong in `.env`, which is
   gitignored. `.env.example` has blanks.
3. **There is no endpoint reference anywhere in the letter** — no paths, no payload
   shapes, no rate limits. Everything from `/v1/accounts` downwards in this codebase is a
   placeholder. See [Wiring up the real endpoints](#wiring-up-the-real-endpoints).

---

## How it works

```
                 ┌──────────────────────────────────────────┐
 Smartbroker+ ──▶│ snapshot: quotes, candles, positions,    │
   REST API      │ SMA/RSI/ATR/vol, portfolio exposure      │
                 └────────────────────┬─────────────────────┘
                                      │  (identical context, prompt-cached)
        ┌────────────┬────────────┬───┴────────┬────────────┬────────────┐
        ▼            ▼            ▼            ▼            ▼            ▼
    Fundamental  Technical      Bull         Bear      Conservative    Quant
      Analyst     Analyst     Advocate     Skeptic      Preserver    Risk Modeller
        └────────────┴────────────┴───┬────────┴────────────┴────────────┘
                                      ▼
                            Portfolio Manager  ──▶  Risk Officer (one revision round)
                                      │
                                      ▼
                    ╔═════════════════════════════════════════╗
                    ║  Deterministic risk engine (code, not   ║
                    ║  an LLM): position caps, notional cap,  ║
                    ║  universe, long-only, drawdown halt,    ║
                    ║  order count, consensus floor           ║
                    ╚═════════════════════════════════════════╝
                                      │
                simulated fill  ◀─────┴─────▶  live order
                        │
                        ▼
        ledger (cash, positions, equity curve) + prediction log
                        │
                        ▼
        dashboard  ·  agent scorecard  ·  JSONL audit trail
```

Each agent gets the same snapshot but a different mandate, so the disagreement is real
rather than six rephrasings of one view. Their reports go to a portfolio manager that
decides; a risk officer critiques the plan and the manager gets exactly one revision
round for high-severity concerns.

**The agents cannot bypass the risk engine.** They never touch the broker client — they
return structured proposals, and `src/risk/engine.ts` decides what actually leaves the
process. That separation is the point of the design: an LLM arguing itself into a 40%
position gets silently clipped to the configured cap.

## Layout

| Path | What lives there |
|---|---|
| `src/auth/` | OAuth 2.0 authorization-code + PKCE, local callback server, token refresh |
| `src/broker/` | REST client and response normalisation |
| `src/market/` | Snapshot assembly, SMA/EMA/RSI/ATR/volatility |
| `src/agents/` | Personas, structured-output runner, panel orchestration |
| `src/risk/` | The deterministic gate — every hard limit lives here |
| `src/sim/` | Simulated book, fill simulation, prediction log and scoring |
| `src/demo/` | Synthetic market and the fixture seeder behind `npm run demo` |
| `src/web/` + `web/` | Local dashboard (JSON API + one self-contained HTML page) |
| `src/engine/` | One cycle, end to end |
| `src/journal.ts` | Append-only JSONL audit trail + daily counters |

## Setup

```bash
cd trading-bot
npm install
cp .env.example .env      # then fill it in
npm run bot -- login      # opens the browser round trip, stores tokens in .state/
npm run bot -- status
```

Requires Node 22+, your Smartbroker+ credentials, and an `ANTHROPIC_API_KEY`.

The login flow listens on `127.0.0.1:9442/reachme` — the callback URL registered for your
client — and exchanges the code with PKCE. Tokens are written to `.state/tokens.json`
with mode `0600` and refreshed automatically.

## Wiring up the real endpoints

The paths in `.env.example` are guesses. To find the real ones:

```bash
npm run bot -- discover                 # probes common paths + OpenAPI locations
npm run bot -- discover /v2/portfolio   # add your own candidates
```

`discover` only issues GETs, never touches an order endpoint, and reports the status of
each candidate — `404` means wrong path, `401`/`403` means the path exists but your token
lacks the scope. Put whatever answers into `SB_EP_*`.

Response *shapes* are handled separately: `src/broker/normalize.ts` accepts the common
field spellings (`cash`/`cashBalance`/`availableCash`, `quantity`/`qty`/`nominal`, …) and
throws a message naming the offending payload when none match, so the first live run tells
you exactly which key to add rather than silently sizing an order off `undefined`.

If Smartbroker gives you a proper API reference, that file and `SB_EP_*` are the only two
places you should need to touch.

## Running the simulation

The whole simulation phase is one command — it serves the dashboard and runs the schedule
in the same process, so there is nothing to keep in sync across two terminals:

```bash
npm run dashboard          # http://127.0.0.1:4173, cycle every BOT_INTERVAL_MINUTES
```

Leave that running for a few weeks. Individual pieces, if you want them separately:

```bash
npm run bot -- snapshot          # exactly what the agents will see, no LLM calls
npm run bot -- run --dry-run     # full analysis, no fills recorded
npm run bot -- run               # one cycle against the simulated book
npm run bot -- loop              # the schedule without the dashboard
npm run bot -- dashboard         # the dashboard without the schedule
npm run bot -- scorecard         # the agent scorecard in the terminal
npm run bot -- sim-reset --yes   # wipe the book and start the simulation over
```

The dashboard shows the equity curve, open positions, the agent scorecard, every simulated
fill, and each cycle expanded down to the individual agent theses and the risk engine's
verdict on every proposed trade. It binds to `127.0.0.1` only and has no authentication —
it shows your portfolio, so do not put it on a network interface. Its "Run cycle" button
works in simulation mode only.

### What the simulation actually models

Fills go through the touch price on the side you cross — never the mid — with
`SIM_SLIPPAGE_BPS` applied against you and `SIM_COMMISSION_*` charged on both sides. Set
those to your real Smartbroker+ fee schedule; left at zero, the simulation will look better
than live trading ever will. A limit order that is not marketable at the moment of the cycle
is recorded as `not_filled` rather than filled, because a daily cycle cannot model a resting
order and pretending otherwise is the easiest way to fool yourself here.

The book is persisted in `.state/ledger.json` and survives restarts. Cash, average cost,
realised and unrealised P/L, and the equity curve are all maintained locally — the real
Smartbroker+ account is never read during simulation, so the results stand or fall on
their own.

## Going live

Two deliberate steps — `TRADING_MODE=live` in `.env` **and** the flag:

```bash
npm run bot -- run --i-understand-this-trades-real-money
```

Before you do: the simulated book means nothing until `SIM_COMMISSION_*` and
`SIM_SLIPPAGE_BPS` match your real costs, and `SIM_INITIAL_CASH` matches the capital you
will actually deploy — the position caps are percentages of it.

## Risk controls

All configured in `.env` and enforced in `src/risk/engine.ts`, not by the agents:

| Setting | Effect |
|---|---|
| `BOT_UNIVERSE` | Buys outside this list are rejected. Empty list = nothing is tradable. |
| `RISK_MAX_POSITION_PCT` | Per-order cap as % of NAV. Oversized orders are shrunk, not rejected. |
| `RISK_MAX_INSTRUMENT_PCT` | Total exposure cap per instrument, counting what is already held. |
| `RISK_MAX_ORDER_NOTIONAL` | Absolute cash cap per order. |
| `RISK_MAX_DAILY_DRAWDOWN_PCT` | Halts trading for the rest of the day once NAV falls this far from the day's opening value. |
| `RISK_MAX_ORDERS_PER_DAY` | Hard count, persisted across restarts. |
| `RISK_MIN_CONSENSUS` | Blocks the cycle when the panel is too split. |
| `BOT_KILL_SWITCH=1` | Blocks all order placement, unconditionally. |

Structural limits that are not configurable: long-only (a sell is always an exit and is
trimmed to the quantity actually held), whole units only, limit prices more than 10% from
the last trade are rejected, and a buy whose stop sits above its entry is rejected.

Every cycle — decision, risk review, each verdict, each fill — is appended to
`.state/journal.jsonl`.

## Tuning loop

Roughly weekly, while the simulation runs:

1. `npm run bot -- scorecard` — or the dashboard's scorecard panel.
2. Look at **high-conviction hit rate vs plain hit rate** first. If they are the same, that
   agent's conviction number carries no information, and the portfolio manager is being
   misled by it. That is a prompt problem, fixable in `src/agents/personas.ts`.
3. An agent whose average signed return is persistently negative across a decent sample is
   worth removing from `PANEL` — or keeping deliberately as a devil's advocate, as long as
   you know that is what you are doing.
4. Compare the equity curve against simply holding the universe. If the panel is not beating
   that, the honest conclusion is that it is not adding anything yet.
5. Change **one thing at a time**, and note the date — the scorecard has no concept of a
   config change, so a persona edit mid-run silently mixes two populations of calls.

## Tests

```bash
npm test        # risk engine, ledger accounting, prediction scoring, indicators
npm run typecheck
```

The risk engine and ledger tests are the ones that matter: they pin the position caps, the
long-only rule, the drawdown halt, the kill switch, the consensus floor, and the cost-basis
and realised-P/L arithmetic the entire simulation rests on.

## Known gaps

- **No live-endpoint verification.** Nothing here has run against the real API; the paths
  and payload shapes are placeholders until `discover` says otherwise.
- **No news or fundamentals feed.** The agents reason from price data plus their training
  knowledge, and are instructed to say so rather than invent a catalyst. Wiring in a news
  source is the single biggest quality improvement available.
- **No backtest harness.** The simulation is forward-testing only, so a few weeks is a few
  weeks — there is no way to replay 2008 through the panel.
- **Cycle-granularity fills.** Orders fill at the price seen during the cycle; nothing
  models intraday movement between cycles, gaps, or partial fills.
- **No order lifecycle tracking in live mode.** Orders are placed and journalled; nothing
  polls for fills, cancels stale limits, or reconciles partial executions. `SB_EP_ORDER` is
  reserved for that.
- **Stops and take-profits are recorded, not simulated.** In live mode they are passed to
  the broker and only work if Smartbroker+ supports them on the order endpoint; in
  simulation nothing triggers them between cycles.
- **The dashboard is unauthenticated** and bound to localhost by design. Do not expose it.
- **Tax and regulatory reporting is entirely out of scope.**
