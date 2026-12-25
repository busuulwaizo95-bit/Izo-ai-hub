const MAX_BODY_LENGTH = 2048;
const MAX_QUERY_LENGTH = 250;
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

function jsonResponse(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/answer') {
      return new Response('Not found', { status: 404 });
    }

    const origin = request.headers.get('Origin');
    if (!origin || origin !== env.ALLOWED_ORIGIN) {
      return new Response('Forbidden', { status: 403 });
    }

    const corsHeaders = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, corsHeaders);
    }
    if (!env.OPENAI_API_KEY) {
      return jsonResponse({ error: 'AI service is not configured yet.' }, 503, corsHeaders);
    }

    const contentLength = Number(request.headers.get('Content-Length'));
    if (contentLength > MAX_BODY_LENGTH) {
      return jsonResponse({ error: 'Request is too large.' }, 413, corsHeaders);
    }
    if (!request.headers.get('Content-Type')?.toLowerCase().includes('application/json')) {
      return jsonResponse({ error: 'Send a JSON request.' }, 415, corsHeaders);
    }

    const bodyText = await request.text();
    if (bodyText.length > MAX_BODY_LENGTH) {
      return jsonResponse({ error: 'Request is too large.' }, 413, corsHeaders);
    }

    let body;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return jsonResponse({ error: 'Request body must be valid JSON.' }, 400, corsHeaders);
    }
    const query = typeof body?.query === 'string' ? body.query.trim() : '';
    if (!query || query.length > MAX_QUERY_LENGTH) {
      return jsonResponse({ error: `Question must be between 1 and ${MAX_QUERY_LENGTH} characters.` }, 400, corsHeaders);
    }

    if (!env.AI_RATE_LIMITER) {
      return jsonResponse({ error: 'AI service is not configured yet.' }, 503, corsHeaders);
    }
    const { success } = await env.AI_RATE_LIMITER.limit({
      key: request.headers.get('CF-Connecting-IP') || 'unknown'
    });
    if (!success) {
      return jsonResponse({ error: 'Too many questions. Please try again in a minute.' }, 429, corsHeaders);
    }

    let openAiResponse;
    try {
      openAiResponse = await fetch(OPENAI_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'You are Izo AI Hub, a helpful assistant. Answer clearly and accurately. If uncertain, say so.'
            },
            { role: 'user', content: query }
          ],
          max_completion_tokens: 500
        }),
        signal: AbortSignal.timeout(20000)
      });
    } catch {
      return jsonResponse({ error: 'Could not reach the AI service. Please try again.' }, 502, corsHeaders);
    }

    let result;
    try {
      result = await openAiResponse.json();
    } catch {
      return jsonResponse({ error: 'The AI service returned an invalid response.' }, 502, corsHeaders);
    }

    if (!openAiResponse.ok) {
      return jsonResponse({ error: 'The AI service could not answer right now. Please try again.' }, 502, corsHeaders);
    }

    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return jsonResponse({ error: 'The AI service returned an empty answer. Please try again.' }, 502, corsHeaders);
    }

    return jsonResponse({ answer: answer.trim() }, 200, corsHeaders);
  }
};
