// The call to Claude, in its own module so the SDK is only downloaded when a story needs it.
import Anthropic from '@anthropic-ai/sdk';
import type { Game } from './game';
import { startsAfresh, SYSTEM, turnMessage } from './prompt';
import { MODELS } from './models';
import { peek, readSection, SECTION_SCHEMA, type SectionIn } from './schema';

export interface Page { section: SectionIn; raw: string; sent: string; talkFrom: number; usage: { input: number; output: number; cacheRead: number; cacheWrite: number; cost: number } }
export class StoryError extends Error { constructor(message: string, public keyProblem = false) { super(message); } }

/** Asks for the next section; `onText` gets the title and prose as they're written. */
export async function writeSection(g: Game, apiKey: string, model: string, onText: (t: { title: string; prose: string }) => void, signal: AbortSignal): Promise<Page> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const fresh = !g.sections.length || startsAfresh(g), talkFrom = fresh ? g.sections.length : g.talkFrom, sent = turnMessage(g, fresh);
  // Only the text of past turns is replayed. Leaving out every thinking block is allowed, and lets a save move between models and keys.
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...g.sections.slice(talkFrom).flatMap((s): Anthropic.Beta.BetaMessageParam[] => [{ role: 'user', content: s.sent }, { role: 'assistant', content: s.raw }]), { role: 'user', content: sent },
  ];
  const { price, fallback } = MODELS.find((m) => m.id === model) ?? MODELS[0];
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
  try {
    for (let attempt = 1; ; attempt++) {
      const stream = client.beta.messages.stream({
        model, max_tokens: 16000, system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], cache_control: { type: 'ephemeral' }, messages,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SECTION_SCHEMA } },
        ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      }, { signal });
      let raw = '';
      for await (const e of stream) {
        // A fallback model starts its answer over in a new block.
        if (e.type === 'content_block_start' && e.content_block.type === 'text') raw = '';
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { raw += e.delta.text; onText({ title: peek(raw, 'title'), prose: peek(raw, 'prose') }); }
      }
      const res = await stream.finalMessage(), u = res.usage;
      usage.input += u.input_tokens; usage.output += u.output_tokens; usage.cacheRead += u.cache_read_input_tokens ?? 0; usage.cacheWrite += u.cache_creation_input_tokens ?? 0;
      usage.cost = (usage.input * price[0] + usage.cacheWrite * price[0] * 1.25 + usage.cacheRead * price[2] + usage.output * price[1]) / 1e6;
      if (res.stop_reason === 'refusal') throw new StoryError('Claude declined to write this page. Go back a step or try a different action.');
      if (res.stop_reason === 'end_turn') {
        const text = res.content.filter((b) => b.type === 'text').at(-1)?.text ?? '';
        try { return { section: readSection(text), raw: text, sent, talkFrom, usage }; } catch (e) { if (attempt >= 2) throw new StoryError(`The page came back garbled (${e instanceof Error ? e.message : 'unreadable'}). Try again.`); }
      } else if (attempt >= 2) throw new StoryError(`The page wasn’t finished (${res.stop_reason}). Try again.`);
    }
  } catch (e) {
    if (e instanceof StoryError || signal.aborted) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new StoryError('Your API key wasn’t accepted. Check it in Settings.', true);
    if (e instanceof Anthropic.PermissionDeniedError) throw new StoryError('This API key isn’t allowed to use that model. Pick another in Settings.', true);
    if (e instanceof Anthropic.RateLimitError) throw new StoryError('Too many requests to Claude right now. Wait a minute and try again.');
    if (e instanceof Anthropic.BadRequestError) throw new StoryError(`Claude couldn’t take the request: ${e.message}`);
    if (e instanceof Anthropic.APIConnectionError) throw new StoryError('Couldn’t reach Claude. Are you offline?');
    if (e instanceof Anthropic.APIError) throw new StoryError(`Claude ran into trouble (error ${e.status ?? '?'}). Try again.`);
    throw new StoryError(e instanceof Error ? e.message : 'Something went wrong.');
  }
}
