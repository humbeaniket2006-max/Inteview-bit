const Groq = require('groq-sdk');

let client;

function getClient(apiKey) {
  if (!client) client = new Groq({ apiKey });
  return client;
}

async function complete({ apiKey, model, messages, jsonMode, temperature, maxTokens }) {
  const completion = await getClient(apiKey).chat.completions.create({
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {})
  });

  return { text: completion.choices[0]?.message?.content || '' };
}

module.exports = { complete };
