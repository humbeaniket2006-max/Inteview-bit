require('dotenv').config();
const { aiComplete } = require('../lib/ai');
const { getAiConfig } = require('../lib/ai/config');

async function main() {
  const config = getAiConfig();
  const result = await aiComplete({
    messages: [{ role: 'user', content: 'Return only valid JSON: {"ok":true,"provider":"active"}' }],
    jsonMode: true,
    temperature: 0,
    maxTokens: 80
  });

  let parsed;
  try {
    parsed = JSON.parse(result.text);
  } catch (err) {
    console.error(`AI provider ${config.provider}/${config.model} returned non-JSON output:`);
    console.error(result.text);
    process.exit(1);
  }

  console.log(JSON.stringify({
    ok: true,
    provider: config.provider,
    model: config.model,
    parsed
  }, null, 2));
}

main().catch((err) => {
  console.error('AI provider check failed:', err.message);
  process.exit(1);
});
