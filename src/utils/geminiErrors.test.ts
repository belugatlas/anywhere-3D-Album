import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGeminiError } from './geminiErrors';

test('classifyGeminiError detects free-tier limit: 0 paid-model 429 errors', () => {
  const err = {
    status: 429,
    message:
      '{"error":{"code":429,"message":"You exceeded your current quota... generate_content_free_tier_requests, limit: 0, model: gemini-3.1-flash-lite-image","status":"RESOURCE_EXHAUSTED"}}',
  };
  const out = classifyGeminiError(err);
  assert.equal(out.status, 429);
  assert.equal(out.code, 'QUOTA_EXCEEDED');
  assert.equal(out.paidKeyRequired, true);
  assert.equal(out.cooldownMs, 300_000);
  assert.ok(out.userMessage.includes('Settings > Secrets'));
});

test('classifyGeminiError detects generic rate-limit 429 without free-tier zero limit', () => {
  const out = classifyGeminiError({
    status: 429,
    message: 'RESOURCE_EXHAUSTED: Too many requests per minute',
  });
  assert.equal(out.status, 429);
  assert.equal(out.code, 'QUOTA_EXCEEDED');
  assert.equal(out.paidKeyRequired, false);
  assert.equal(out.cooldownMs, 60_000);
});

test('classifyGeminiError detects invalid API key and permission denied errors', () => {
  const out = classifyGeminiError({
    status: 403,
    message: 'PERMISSION_DENIED: API_KEY_INVALID',
  });
  assert.equal(out.status, 403);
  assert.equal(out.code, 'API_KEY_INVALID');
  assert.equal(out.paidKeyRequired, false);
});
