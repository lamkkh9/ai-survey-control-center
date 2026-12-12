export const aiProviderFields = [
  ['contextWindow', 'Context Window', 128, 1048576, 1, 'token'],
  ['temperature', 'Temperature', 0, 2, 0.1],
  ['maxTokens', 'Max Tokens', 1, 32768, 1, 'token'],
  ['timeout', 'Timeout', 50, 120000, 1, 'ms'],
  ['retry', 'Retry', 0, 5, 1],
  ['priority', 'Routing Priority', 1, 99, 1],
];

const defaults = { contextWindow: 8192, temperature: 0.3, maxTokens: 512, timeout: 1500, retry: 1, enabled: true };
export const initialAIProviders = [
  { ...defaults, id: 'local', name: 'Local AI', model: 'local-survey-demo', channel: 'local', priority: 2, latencyMs: 260 },
  { ...defaults, id: 'openai', name: 'OpenAI', model: 'openai-demo', channel: 'online', priority: 3, latencyMs: 610 },
  { ...defaults, id: 'gemini', name: 'Gemini', model: 'gemini-demo', channel: 'online', priority: 4, latencyMs: 480 },
  { ...defaults, id: 'mock', name: 'Mock Provider', model: 'mock-survey-v1', channel: 'mock', priority: 1, latencyMs: 110 },
];

export function validateProvider(fields) {
  if (typeof fields.model !== 'string' || !fields.model.trim() || fields.model.trim().length > 80) {
    throw new Error('Nhập Model từ 1 đến 80 ký tự.');
  }
  const options = { model: fields.model.trim(), enabled: Boolean(fields.enabled) };
  for (const [key, label, min, max, step] of aiProviderFields) {
    const value = Number(fields[key]);
    if (fields[key] === '' || fields[key] == null || !Number.isFinite(value) || value < min || value > max ||
        (step === 1 && !Number.isInteger(value))) {
      throw new Error(label + ' cần nằm trong khoảng ' + min + '–' + max + '.');
    }
    options[key] = value;
  }
  if (options.maxTokens > options.contextWindow) throw new Error('Max Tokens không được lớn hơn Context Window.');
  return options;
}

export function routeProviders(providers) {
  return providers.filter(({ enabled }) => enabled).sort((a, b) => a.priority - b.priority);
}

export function simulateProvider(provider, question) {
  const firstLatency = provider.latencyMs + 60;
  const attempts = firstLatency <= provider.timeout ? 1
    : provider.latencyMs <= provider.timeout && provider.retry > 0 ? 2 : provider.retry + 1;
  const success = firstLatency <= provider.timeout || (attempts > 1 && provider.latencyMs <= provider.timeout);
  const responseTime = success ? (attempts === 1 ? firstLatency : provider.timeout + provider.latencyMs) : attempts * provider.timeout;
  const tokens = success ? Math.min(provider.maxTokens, 12 + Math.round(question.prompt.length / 4)) : 0;
  return { success, attempts, responseTime, tokens, output: success ? question.suggestion : '' };
}
