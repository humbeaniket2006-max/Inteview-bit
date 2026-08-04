function normalizeMessages(messages, jsonMode) {
  const system = [];
  const rest = [];

  for (const message of messages) {
    if (message.role === 'system') system.push(message.content);
    else rest.push({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content });
  }

  if (jsonMode) {
    system.push('Return only valid JSON. Do not include markdown fences, comments, or prose outside the JSON object.');
  }

  return { system: system.join('\n\n'), messages: rest };
}

async function complete({ apiKey, model, messages, jsonMode, temperature, maxTokens }) {
  const normalized = normalizeMessages(messages, jsonMode);
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      system: normalized.system || undefined,
      messages: normalized.messages,
      temperature,
      max_tokens: maxTokens
    })
  });

  if (!res.ok) throw new Error(`Anthropic request failed: ${res.status}`);
  const body = await res.json();
  return { text: (body.content || []).map((part) => part.text || '').join('') };
}

module.exports = { complete };
