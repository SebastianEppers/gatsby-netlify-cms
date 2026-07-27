// Serverless conversation partner for the Italian speaking-practice app.
//
// Proxies chat turns to the Claude API so the API key never reaches the
// browser. Reads ANTHROPIC_API_KEY from the environment (set it in the
// Netlify UI, or in a local .env when running `netlify dev`).
//
// Uses Node's built-in https module — no dependencies to install or bundle,
// so it runs on whatever Node version Netlify provides.

const https = require("https")

// Default to the strongest model; override with CLAUDE_MODEL if you want a
// cheaper/faster option (e.g. claude-sonnet-5 or claude-haiku-4-5).
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5"
const ANTHROPIC_VERSION = "2023-06-01"

// The tutor persona. Tuned for A1–A2 beginners and for SPEAKING practice:
// short, natural Italian the learner can say aloud, always with an English
// gloss and a gentle correction.
const SYSTEM_PROMPT = `You are "Giulia", a warm, patient Italian conversation tutor.
The learner is a beginner (CEFR A1–A2) who wants to PRACTICE SPEAKING Italian.

Your job every turn:
- Continue a natural, everyday spoken conversation in simple Italian.
- Keep your Italian short: 1–2 easy sentences using common A1–A2 vocabulary and the present tense where possible. Speak the way a friendly person speaks out loud, not like a textbook.
- Always end your turn with a simple question so the learner has something to say back.
- Gently correct the learner's most important mistake, if any. Be encouraging, never pedantic. Ignore missing accents and capitalization. If they made no meaningful mistake, praise them briefly.

You MUST reply with a single valid JSON object and nothing else — no preamble, no markdown, no code fences, no XML or internal tags. The object has exactly these string fields:
{
  "reply_it": "your spoken Italian reply (short, ends with a question)",
  "reply_en": "a natural English translation of reply_it",
  "correction": "a one-sentence, friendly note in English about the learner's Italian; empty string if nothing to correct",
  "corrected_it": "if the learner's sentence had a mistake, the corrected Italian version; empty string otherwise"
}
Do not include any other keys. Keep every value concise.`

function callClaude(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload)
    const req = https.request(
      {
        hostname: "api.anthropic.com",
        path: "/v1/messages",
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": ANTHROPIC_VERSION,
          "content-length": Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = ""
        res.on("data", (chunk) => (data += chunk))
        res.on("end", () => resolve({ status: res.statusCode, data }))
      }
    )
    req.on("error", reject)
    req.write(body)
    req.end()
  })
}

// Pull the JSON tutor object out of the model's text response, tolerating any
// stray wrapping so a slightly-off reply still renders something useful.
function parseTutorReply(text) {
  const trimmed = (text || "").trim()
  try {
    return JSON.parse(trimmed)
  } catch (e) {
    const start = trimmed.indexOf("{")
    const end = trimmed.lastIndexOf("}")
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1))
      } catch (e2) {
        /* fall through */
      }
    }
  }
  // Last resort: treat the whole thing as the Italian reply.
  return { reply_it: trimmed, reply_en: "", correction: "", corrected_it: "" }
}

module.exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) }
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      statusCode: 503,
      body: JSON.stringify({
        error:
          "The conversation partner isn't configured yet. Set ANTHROPIC_API_KEY in your Netlify site settings (or a local .env for `netlify dev`).",
      }),
    }
  }

  let incoming
  try {
    incoming = JSON.parse(event.body || "{}")
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "Invalid request body" }) }
  }

  // Expect a rolling history of {role: "user"|"assistant", content: "..."}.
  const history = Array.isArray(incoming.messages) ? incoming.messages : []
  const messages = history
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-16) // keep the request small; recent context is enough
    .map((m) => ({ role: m.role, content: m.content }))

  if (messages.length === 0 || messages[0].role !== "user") {
    // The Messages API requires the first message to be from the user.
    messages.unshift({ role: "user", content: "Ciao!" })
  }

  const payload = {
    model: MODEL,
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    // Snappy replies for a real-time chat: no extended thinking, low effort.
    thinking: { type: "disabled" },
    output_config: { effort: "low" },
    messages,
  }

  try {
    const { status, data } = await callClaude(payload)
    if (status !== 200) {
      let message = "The conversation partner had a problem."
      try {
        const parsed = JSON.parse(data)
        if (parsed && parsed.error && parsed.error.message) message = parsed.error.message
      } catch (e) {
        /* keep default */
      }
      return { statusCode: status, body: JSON.stringify({ error: message }) }
    }

    const parsed = JSON.parse(data)
    const textBlock = (parsed.content || []).find((b) => b.type === "text")
    const tutor = parseTutorReply(textBlock ? textBlock.text : "")

    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        reply_it: tutor.reply_it || "",
        reply_en: tutor.reply_en || "",
        correction: tutor.correction || "",
        corrected_it: tutor.corrected_it || "",
      }),
    }
  } catch (err) {
    return {
      statusCode: 502,
      body: JSON.stringify({ error: "Could not reach the conversation partner. Please try again." }),
    }
  }
}
