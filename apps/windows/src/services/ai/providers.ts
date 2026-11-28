/** Yapay zeka sağlayıcıları (Gemini / Claude). Anahtar bu bilgisayarda (localStorage) tutulur; depoya/sunucuya yazılmaz. */
export type Provider = 'gemini' | 'claude';

export interface AiConfig { provider: Provider; apiKey: string; model: string; autoApprove: boolean }
export const DEFAULT_MODELS: Record<Provider, string> = { gemini: 'gemini-3.8-flash', claude: 'claude-sonnet-5-5' };
const KEY = 'sonar-ai';

export function loadConfig(): AiConfig {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AiConfig>;
    const provider: Provider = x.provider === 'claude' ? 'claude' : 'gemini';
    // Eski varsayılan model artık yeni hesaplara kapalı: otomatik güncelle.
    const model = !x.model || (provider === 'gemini' && x.model === 'gemini-2.5-flash') ? DEFAULT_MODELS[provider] : x.model;
    return { provider, apiKey: x.apiKey ?? '', model, autoApprove: x.autoApprove === true };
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

function friendly(status: number, msg: string): string {
  if (status === 404) return `Model bulunamadı veya bu hesaba kapalı. Ayarlar'da "Modelleri getir"e basıp listeden güncel bir model seçin. (${msg.slice(0, 160)})`;
  if (status === 400 && /api key/i.test(msg)) return 'API anahtarı geçersiz. Ayarlar\'dan kontrol edin.';
  if (status === 401 || status === 403) return `Anahtar reddedildi (${status}). Anahtarı ve projenin API erişimini kontrol edin.`;
  if (status === 429) return 'İstek sınırı doldu (429). Biraz bekleyip tekrar deneyin veya başka bir model seçin.';
  if (status === 503 || status === 500) return 'Model şu an yoğun (503). Birkaç kez otomatik denendi; biraz sonra tekrar deneyin veya başka bir model seçin.';
  return `${status}: ${msg.slice(0, 300)}`;
}

/** Geçici hatalarda (429/500/503) artan beklemeyle 3 kez yeniden dener. */
async function post(url: string, headers: Record<string, string>, body: unknown): Promise<Record<string, unknown>> {
  const delays = [1500, 4000, 9000];
  for (let i = 0; ; i++) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* düz metin */ }
    if (res.ok) return json;
    const transient = res.status === 429 || res.status === 500 || res.status === 503;
    if (transient && i < delays.length) { await new Promise((r) => setTimeout(r, delays[i])); continue; }
    const msg = ((json.error as { message?: string } | undefined)?.message) ?? text.slice(0, 300);
    throw new Error(friendly(res.status, msg));
  }
}

/** Anahtarın erişebildiği, araç çağrısı destekleyen Gemini modelleri. */
export async function listGeminiModels(apiKey: string): Promise<string[]> {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': apiKey } });
  if (!res.ok) throw new Error(friendly(res.status, (await res.text()).slice(0, 200)));
  const json = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  return (json.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /gemini/i.test(m.name) && !/embed|image|tts|vision|live|audio/i.test(m.name))
    .map((m) => m.name.replace(/^models\//, ''));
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
