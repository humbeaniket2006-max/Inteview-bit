async function complete({ apiKey, model, messages, jsonMode, temperature, maxTokens }) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {})
    })
  });

  if (!res.ok) throw new Error(`OpenAI request failed: ${res.status}`);
  const body = await res.json();
  return { text: body.choices?.[0]?.message?.content || '' };
}

module.exports = { complete };
