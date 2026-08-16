# Smartbroker+ Agent Trading Bot

A trading bot for the Smartbroker+ REST API where the analysis is done by a panel of
LLM agents with deliberately different temperaments, and every order they propose has
to survive a deterministic risk engine before it reaches the broker.

> **This is not investment advice, and it is not a finished trading system.** It places
> orders based on the output of a language model. It ships in paper mode, and it should
> stay there until you have watched it for a long time and understand every limit below.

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
                        paper fill  ◀─┴─▶  live order + JSONL audit trail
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
| `src/broker/` | REST client, response normalisation, paper-trading wrapper |
| `src/market/` | Snapshot assembly, SMA/EMA/RSI/ATR/volatility |
| `src/agents/` | Personas, structured-output runner, panel orchestration |
| `src/risk/` | The deterministic gate — every hard limit lives here |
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

## Running

```bash
npm run bot -- snapshot          # what the agents will see, no LLM calls
npm run bot -- run --dry-run     # full analysis, no orders placed
npm run bot -- run               # paper mode: simulated fills against live quotes
npm run bot -- loop              # a cycle every BOT_INTERVAL_MINUTES
```

Going live takes two deliberate steps — `TRADING_MODE=live` in `.env` **and** the flag:

```bash
npm run bot -- run --i-understand-this-trades-real-money
```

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

## Tests

```bash
npm test        # risk engine + indicators + response normalisation
npm run typecheck
```

The risk engine tests are the ones that matter: they pin the position caps, the long-only
rule, the drawdown halt, the kill switch, and the consensus floor.

## Known gaps

- **No live-endpoint verification.** Nothing here has run against the real API; the paths
  and payload shapes are placeholders until `discover` says otherwise.
- **No news or fundamentals feed.** The agents reason from price data plus their training
  knowledge, and are instructed to say so rather than invent a catalyst. Wiring in a news
  source is the single biggest quality improvement available.
- **No backtest harness.** Paper mode is forward-testing only.
- **No order lifecycle tracking.** Orders are placed and journalled; nothing polls for
  fills, cancels stale limits, or reconciles partial executions. `SB_EP_ORDER` is reserved
  for that.
- **Stops and take-profits are passed through to the broker** and are only enforced if
  Smartbroker+ supports them on the order endpoint. In paper mode they are recorded, not simulated.
- **Tax and regulatory reporting is entirely out of scope.**
