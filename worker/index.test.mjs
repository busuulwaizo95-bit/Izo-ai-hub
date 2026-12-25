import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './index.mjs';

const origin = 'https://busuulwaizo95-bit.github.io';

function makeRequest({ method = 'POST', body = '{"query":"What is a black hole?"}', requestOrigin = origin, headers = {} } = {}) {
  return new Request('https://izo-ai-hub-api.example.workers.dev/api/answer', {
    method,
    headers: {
      ...(requestOrigin ? { Origin: requestOrigin } : {}),
      ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    ...(method === 'POST' ? { body } : {})
  });
}

function makeEnv(overrides = {}) {
  return {
    ALLOWED_ORIGIN: origin,
    OPENAI_API_KEY: 'test-key-not-a-real-secret',
    AI_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides
  };
}

test('answers valid questions without exposing the API key', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let upstreamRequest;
  globalThis.fetch = async (url, options) => {
    upstreamRequest = { url, options };
    return Response.json({ choices: [{ message: { content: 'A black hole is a region of spacetime with very strong gravity.' } }] });
  };

  const response = await worker.fetch(makeRequest(), makeEnv());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await response.json(), {
    answer: 'A black hole is a region of spacetime with very strong gravity.'
  });
  assert.equal(upstreamRequest.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(upstreamRequest.options.headers.Authorization, 'Bearer test-key-not-a-real-secret');
});

test('rejects requests from origins other than the configured site', async () => {
  const response = await worker.fetch(
    makeRequest({ requestOrigin: 'https://attacker.example' }),
    makeEnv()
  );
  assert.equal(response.status, 403);
});

test('allows the site origin to complete the browser CORS preflight', async () => {
  const response = await worker.fetch(
    makeRequest({ method: 'OPTIONS' }),
    makeEnv()
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
});

test('rejects empty or oversized questions before contacting OpenAI', async () => {
  const empty = await worker.fetch(makeRequest({ body: '{"query":"  "}' }), makeEnv());
  const oversized = await worker.fetch(
    makeRequest({ body: JSON.stringify({ query: 'x'.repeat(251) }) }),
    makeEnv()
  );
  assert.equal(empty.status, 400);
  assert.equal(oversized.status, 400);
});

test('enforces the rate limit before contacting OpenAI', async () => {
  const response = await worker.fetch(
    makeRequest(),
    makeEnv({ AI_RATE_LIMITER: { limit: async () => ({ success: false }) } })
  );
  assert.equal(response.status, 429);
});

test('does not call OpenAI when the API key is missing', async () => {
  const response = await worker.fetch(makeRequest(), makeEnv({ OPENAI_API_KEY: '' }));
  assert.equal(response.status, 503);
});

test('returns a safe error when OpenAI rejects the request', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => Response.json(
    { error: { message: 'Sensitive upstream detail' } },
    { status: 401 }
  );

  const response = await worker.fetch(makeRequest(), makeEnv());
  assert.equal(response.status, 502);
  assert.doesNotMatch(JSON.stringify(await response.json()), /Sensitive upstream detail/);
});
