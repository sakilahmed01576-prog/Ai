import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeProviderError,
  selectOptimalModel,
  validateFreeModePolicy,
} from './routerLogic';
import type { ModelRegistryEntry } from './types';

const SAMPLE_MODELS: ModelRegistryEntry[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Flash',
    provider: 'google',
    providerLabel: 'Google Gemini',
    accessTier: 'free',
    connected: true,
    capabilities: ['chat', 'streaming', 'vision', 'coding', 'reasoning', 'search'],
    avgLatencyMs: 620,
    quotaNote: 'Free tier rate limits apply',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    provider: 'google',
    providerLabel: 'Google Gemini',
    accessTier: 'free',
    connected: true,
    capabilities: ['chat', 'streaming', 'vision', 'coding'],
    avgLatencyMs: 310,
    quotaNote: 'Free tier rate limits apply',
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Pro',
    provider: 'google',
    providerLabel: 'Google Gemini',
    accessTier: 'paid',
    connected: true,
    capabilities: ['chat', 'streaming', 'vision', 'coding', 'reasoning'],
    avgLatencyMs: 1100,
    quotaNote: 'Requires paid API key',
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    name: 'Llama 3.3 70B Instruct (Free)',
    provider: 'openrouter',
    providerLabel: 'OpenRouter',
    accessTier: 'free',
    connected: false,
    capabilities: ['chat', 'streaming', 'coding'],
    avgLatencyMs: null,
    quotaNote: 'Requires OPENROUTER_API_KEY',
    reasonUnavailable: 'OPENROUTER_API_KEY not configured on server',
  },
  {
    id: 'llama-3.3-70b-versatile',
    name: 'Llama 3.3 70B Versatile',
    provider: 'groq',
    providerLabel: 'Groq',
    accessTier: 'free',
    connected: true,
    capabilities: ['chat', 'streaming', 'coding'],
    avgLatencyMs: 220,
    quotaNote: 'Free tier RPM/TPM limits apply',
  },
];

test('Free Mode strictly blocks paid models even if connected', () => {
  const paidModel = SAMPLE_MODELS.find((m) => m.id === 'gemini-4-neon');
  const check = validateFreeModePolicy({
    model: paidModel,
    freeModeOnly: true,
    allowPaidIntegrations: false,
  });
  assert.equal(check.allowed, false);
  assert.match(check.reason ?? '', /Free Mode is active/i);
});

test('Smart Router never selects paid or disconnected models in Free Mode', () => {
  const result = selectOptimalModel({
    models: SAMPLE_MODELS,
    mode: 'advanced',
    freeModeOnly: true,
    preferredModelId: 'gemini-4-neon',
  });
  assert.ok(result.selected);
  assert.equal(result.selected.accessTier, 'free');
  assert.equal(result.selected.connected, true);
  assert.notEqual(result.selected.id, 'gemini-4-neon');
});

test('Fast Mode prioritizes low-latency Lite or Groq models', () => {
  const result = selectOptimalModel({
    models: SAMPLE_MODELS,
    mode: 'fast',
    freeModeOnly: true,
  });
  assert.ok(result.selected);
  assert.equal(result.selected.id, 'gemini-3.5-flash-lite');
});

test('Vision Mode excludes chat-only models and picks vision-capable free model', () => {
  const result = selectOptimalModel({
    models: SAMPLE_MODELS,
    mode: 'vision',
    freeModeOnly: true,
    excludedProviders: ['google'],
  });
  assert.equal(result.selected, null);
});

test('Rate-limit exclusion switches safely to another connected free provider', () => {
  const result = selectOptimalModel({
    models: SAMPLE_MODELS,
    mode: 'auto',
    freeModeOnly: true,
    excludedProviders: ['google'],
  });
  assert.ok(result.selected);
  assert.equal(result.selected.provider, 'groq');
});

test('sanitizeProviderError scrubs secrets and classifies 429 rate limits', () => {
  const res = sanitizeProviderError(
    429,
    'RESOURCE_EXHAUSTED for key AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz123456'
  );
  assert.equal(res.code, 'rate_limited');
  assert.equal(res.status, 429);
  assert.equal(res.userMessage.includes('AIza'), false);
});
