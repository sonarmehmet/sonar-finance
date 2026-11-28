/** Yapay zeka sağlayıcıları (Gemini / Claude). Anahtar bu bilgisayarda (localStorage) tutulur; depoya/sunucuya yazılmaz. */
export type Provider = 'gemini' | 'claude';

export interface AiConfig { provider: Provider; apiKey: string; model: string; autoApprove: boolean }
export const DEFAULT_MODELS: Record<Provider, string> = { gemini: 'gemini-2.5-flash', claude: 'claude-sonnet-5-5' };
const KEY = 'sonar-ai';

export function loadConfig(): AiConfig {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AiConfig>;
    const provider: Provider = x.provider === 'claude' ? 'claude' : 'gemini';
    return { provider, apiKey: x.apiKey ?? '', model: x.model || DEFAULT_MODELS[provider], autoApprove: x.autoApprove === true };
  } catch { return { provider: 'gemini', apiKey: '', model: DEFAULT_MODELS.gemini, autoApprove: false }; }
}
export function saveConfig(c: AiConfig): void { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* yoksay */ } }

export interface JsonSchema { type: string; description?: string; properties?: Record<string, JsonSchema>; required?: string[]; items?: JsonSchema; enum?: string[] }
export interface ToolDef { name: string; description: string; schema: JsonSchema; write: boolean }
export interface ToolCall { id: string; name: string; args: Record<string, unknown> }
export interface ToolResult { id: string; name: string; output: unknown }
export interface ModelTurn { text: string; calls: ToolCall[]; raw: unknown }

/** Sağlayıcıya özgü sohbet geçmişi (dışarıdan opak). */
export type History = unknown[];

const upper = (s: JsonSchema): unknown => ({
  ...s, type: s.type.toUpperCase(),
  ...(s.properties ? { properties: Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, upper(v)])) } : {}),
  ...(s.items ? { items: upper(s.items) } : {}),
});

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* düz metin */ }
  if (!res.ok) {
    const msg = ((json.error as { message?: string } | undefined)?.message) ?? text.slice(0, 300);
    throw new Error(`${res.status}: ${msg}`);
  }
  return json;
}

export function userTurn(cfg: AiConfig, h: History, text: string): void {
  h.push(cfg.provider === 'gemini' ? { role: 'user', parts: [{ text }] } : { role: 'user', content: text });
}

export function toolResultsTurn(cfg: AiConfig, h: History, results: ToolResult[]): void {
  if (cfg.provider === 'gemini') {
    h.push({ role: 'user', parts: results.map((r) => ({ functionResponse: { name: r.name, response: { result: r.output } } })) });
  } else {
    h.push({ role: 'user', content: results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: JSON.stringify(r.output) })) });
  }
}

export async function callModel(cfg: AiConfig, system: string, h: History, tools: ToolDef[]): Promise<ModelTurn> {
  if (cfg.provider === 'gemini') {
    const json = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
      { 'x-goog-api-key': cfg.apiKey },
      { systemInstruction: { parts: [{ text: system }] }, contents: h, tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: upper(t.schema) })) }] },
    );
    const content = (json.candidates as { content?: { parts?: Record<string, unknown>[] } }[] | undefined)?.[0]?.content;
    const parts = content?.parts ?? [];
    h.push(content ?? { role: 'model', parts: [{ text: '' }] });
    const calls = parts.filter((p) => p.functionCall).map((p, i) => {
      const fc = p.functionCall as { name: string; args?: Record<string, unknown> };
      return { id: `g${h.length}_${i}`, name: fc.name, args: fc.args ?? {} };
    });
    return { text: parts.map((p) => (typeof p.text === 'string' ? p.text : '')).join(''), calls, raw: content };
  }
  const json = await post(
    'https://api.anthropic.com/v1/messages',
    { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    { model: cfg.model, max_tokens: 4096, system, messages: h, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema })) },
  );
  const blocks = (json.content as Record<string, unknown>[] | undefined) ?? [];
  h.push({ role: 'assistant', content: blocks });
  return {
    text: blocks.map((b) => (b.type === 'text' ? String(b.text ?? '') : '')).join(''),
    calls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: String(b.id), name: String(b.name), args: (b.input as Record<string, unknown>) ?? {} })),
    raw: blocks,
  };
}
