const { getAiConfig } = require('./config');

const adapters = {
  groq: () => require('./providers/groq'),
  openai: () => require('./providers/openai'),
  anthropic: () => require('./providers/anthropic'),
  gemini: () => require('./providers/gemini')
};

async function aiComplete({ messages, jsonMode = false, temperature = 0.4, maxTokens = 1000 }) {
  const config = getAiConfig();
  if (!config.apiKey) {
    const err = new Error(`Missing API key for AI_PROVIDER=${config.provider}`);
    err.code = 'AI_KEY_MISSING';
    err.status = 500;
    throw err;
  }

  const load = adapters[config.provider];
  if (!load) {
    const err = new Error(`Unsupported AI_PROVIDER=${config.provider}`);
    err.code = 'AI_PROVIDER_UNSUPPORTED';
    err.status = 500;
    throw err;
  }

  return load().complete({
    apiKey: config.apiKey,
    model: config.model,
    messages,
    jsonMode,
    temperature,
    maxTokens
  });
}

module.exports = { aiComplete };
