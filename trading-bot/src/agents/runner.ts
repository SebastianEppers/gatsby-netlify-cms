import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod/v4';
import type { Config } from '../config.js';
import { log } from '../logger.js';
import type { AgentPersona } from './types.js';

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number };

export type AgentResult<T> = { output: T; usage: Usage };

const MAX_TOKENS = 16_000;

export class AgentRunner {
  private readonly client: Anthropic;

  constructor(private readonly cfg: Config) {
    // Zero-arg construction resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN,
    // or an `ant auth login` profile, in that order.
    this.client = new Anthropic();
  }

  /**
   * One agent turn, constrained to `schema`.
   *
   * `sharedContext` is placed ahead of the persona in the system prompt and
   * carries the cache breakpoint: every panel member sees the identical market
   * snapshot, so after the first call the whole snapshot is a cache read.
   */
  async run<T extends z.ZodTypeAny>(
    persona: AgentPersona,
    sharedContext: string,
    task: string,
    schema: T,
  ): Promise<AgentResult<z.infer<T>>> {
    const started = Date.now();

    const response = await this.client.messages.parse({
      model: this.cfg.llm.model,
      max_tokens: MAX_TOKENS,
      thinking: { type: 'adaptive' },
      system: [
        { type: 'text', text: sharedContext, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: persona.system },
      ],
      output_config: {
        effort: this.cfg.llm.effort,
        format: zodOutputFormat(schema),
      },
      messages: [{ role: 'user', content: task }],
    });

    if (response.stop_reason === 'refusal') {
      throw new Error(
        `${persona.displayName} declined to answer (${response.stop_details?.category ?? 'unknown'}). ` +
          `Check the instruments in BOT_UNIVERSE.`,
      );
    }
    if (response.stop_reason === 'max_tokens') {
      throw new Error(`${persona.displayName} hit the ${MAX_TOKENS}-token cap before finishing.`);
    }
    if (!response.parsed_output) {
      throw new Error(`${persona.displayName} returned no parseable output (stop_reason=${response.stop_reason}).`);
    }

    const usage: Usage = {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    };
    log.debug(`${persona.displayName} responded in ${Date.now() - started}ms`, usage);

    return { output: response.parsed_output, usage };
  }
}

export function sumUsage(usages: Usage[]): Usage {
  return usages.reduce(
    (acc, u) => ({
      inputTokens: acc.inputTokens + u.inputTokens,
      outputTokens: acc.outputTokens + u.outputTokens,
      cacheReadTokens: acc.cacheReadTokens + u.cacheReadTokens,
    }),
    { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
  );
}
