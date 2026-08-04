function toGeminiContents(messages, jsonMode) {
  const contents = messages.map((message) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: message.content }]
  }));

  if (jsonMode) {
    contents.unshift({
      role: 'user',
      parts: [{ text: 'Return only valid JSON. Do not include markdown fences or prose outside the JSON object.' }]
    });
  }

  return contents;
}

async function complete({ apiKey, model, messages, jsonMode, temperature, maxTokens }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: toGeminiContents(messages, jsonMode),
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {})
      }
    })
  });

  if (!res.ok) throw new Error(`Gemini request failed: ${res.status}`);
  const body = await res.json();
  return { text: body.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '' };
}

module.exports = { complete };
