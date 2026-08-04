const DEFAULT_PROVIDER = 'groq';
const DEFAULT_MODELS = {
  groq: 'llama-3.3-70b-versatile',
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-6',
  gemini: 'gemini-2.0-flash'
};

function getAiConfig() {
  const provider = (process.env.AI_PROVIDER || DEFAULT_PROVIDER).toLowerCase();
  const model = process.env.AI_MODEL || DEFAULT_MODELS[provider];
  const keyByProvider = {
    groq: process.env.GROQ_API_KEY,
    openai: process.env.OPENAI_API_KEY,
    anthropic: process.env.ANTHROPIC_API_KEY,
    gemini: process.env.GEMINI_API_KEY
  };

  if (!DEFAULT_MODELS[provider]) {
    const err = new Error(`Unsupported AI_PROVIDER "${provider}"`);
    err.code = 'AI_PROVIDER_UNSUPPORTED';
    throw err;
  }

  return {
    provider,
    model,
    apiKey: keyByProvider[provider]
  };
}

function requiredAiKeyName(provider = process.env.AI_PROVIDER || DEFAULT_PROVIDER) {
  return {
    groq: 'GROQ_API_KEY',
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
    gemini: 'GEMINI_API_KEY'
  }[provider.toLowerCase()];
}

module.exports = { DEFAULT_MODELS, DEFAULT_PROVIDER, getAiConfig, requiredAiKeyName };
