const PAGE = __HTML_JSON__;
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const modelUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
// The lighter model normally answers faster. Keep the larger model for temporary failures.
const chatModels = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (url.pathname !== '/api/chat' && url.pathname !== '/api/transcribe') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (!env.GEMINI_API_KEY) return json({ error: 'AI_CHAT_NOT_CONFIGURED' }, 503);
    if (url.pathname === '/api/transcribe') {
      const mimeType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (!['audio/webm', 'audio/ogg', 'audio/mp4'].includes(mimeType)) return json({ error: 'UNSUPPORTED_AUDIO' }, 415);
      const length = Number(request.headers.get('content-length'));
      if (length > 2_000_000) return json({ error: 'AUDIO_TOO_LARGE' }, 413);
      const audio = new Uint8Array(await request.arrayBuffer());
      if (!audio.length || audio.length > 2_000_000) return json({ error: 'AUDIO_TOO_LARGE' }, 413);
      let binary = '';
      for (let i = 0; i < audio.length; i += 8192) binary += String.fromCharCode(...audio.subarray(i, i + 8192));
      try {
        const response = await fetch(modelUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [
              { text: 'Transcribe the spoken words exactly, in their original language. Return only the transcript with no commentary. If no speech is audible, return an empty response.' },
              { inlineData: { mimeType, data: btoa(binary) } }
            ] }],
            generationConfig: { temperature: 0, maxOutputTokens: 400 }
          })
        });
        if (!response.ok) {
          console.error('Audio transcription failed', response.status);
          return json({ error: response.status === 429 ? 'AI_RATE_LIMIT' : 'TRANSCRIPTION_FAILED' }, response.status === 429 ? 429 : 502);
        }
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
        return json({ text: (text || '').slice(0, 2500) });
      } catch {
        return json({ error: 'TRANSCRIPTION_FAILED' }, 502);
      }
    }
    let payload;
    try { payload = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
    if (!Array.isArray(payload.messages) || !payload.messages.length || payload.messages.length > 20 ||
      payload.messages.some(m => !['user','model'].includes(m?.role) || typeof m.text !== 'string' || !m.text.trim() || m.text.length > 2500)) {
      return json({ error: 'Invalid messages' }, 400);
    }
    const messages = payload.messages.slice(-16);
    if (!messages.length || messages.at(-1).role !== 'user') return json({ error: 'Invalid conversation' }, 400);
    const contents = messages.map(m => ({ role: m.role, parts: [{ text: m.text }] }));
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: 'You are Aura, a helpful general assistant. Answer the user\'s question directly and accurately. Explain ideas step by step when useful, and provide examples or code when requested. Follow the conversation context and say when you are uncertain. The browser app itself handles local reminders, notes, calendar events, timers and email drafts; never claim you have created or sent one. Do not claim access to live web data, the user\'s phone, real calendar, or email.' }] },
      contents,
      generationConfig: { maxOutputTokens: 1200, temperature: 0.7 }
    });
    let lastError = { error: 'AI_NETWORK_ERROR' };
    for (const model of chatModels) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          signal: AbortSignal.timeout(model === chatModels[0] ? 8000 : 10000),
          body
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          const providerCode = String(failure.error?.status || 'UNKNOWN').slice(0, 50);
          console.error('Gemini API failure', model, response.status, providerCode);
          lastError = { error: response.status === 429 ? 'AI_RATE_LIMIT' : 'AI_PROVIDER_ERROR', providerStatus: response.status, providerCode };
          if ([403, 404, 429, 503].includes(response.status)) continue;
          break;
        }
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('').trim();
        if (text) return json({ text: text.slice(0, 12000) });
        lastError = { error: 'AI_NO_RESPONSE' };
      } catch {
        lastError = { error: 'AI_NETWORK_ERROR' };
      }
    }
    return json(lastError, lastError.error === 'AI_RATE_LIMIT' ? 429 : 502);
  }
};
