import type { ModelRegistryEntry, ProviderId, RouterMode } from './types';

export interface RouteSelectionInput {
  models: ModelRegistryEntry[];
  mode: RouterMode;
  freeModeOnly: boolean;
  requiresVision?: boolean;
  preferredModelId?: string;
  excludedProviders?: ProviderId[];
}

export interface RouteSelectionResult {
  selected: ModelRegistryEntry | null;
  reason: string;
  fallbackChain: ModelRegistryEntry[];
}

export function validateFreeModePolicy(params: {
  model: ModelRegistryEntry | undefined;
  freeModeOnly: boolean;
  allowPaidIntegrations: boolean;
}): { allowed: boolean; reason?: string } {
  const { model, freeModeOnly, allowPaidIntegrations } = params;
  if (!model) {
    return { allowed: false, reason: 'Selected model is not registered.' };
  }
  if (!model.connected) {
    return {
      allowed: false,
      reason: model.reasonUnavailable || `${model.providerLabel} is not connected.`,
    };
  }
  if (model.accessTier === 'paid' && (freeModeOnly || !allowPaidIntegrations)) {
    return {
      allowed: false,
      reason: `Free Mode is active: ${model.name} (${model.id}) requires paid API credits and cannot be used without administrator override.`,
    };
  }
  return { allowed: true };
}

function scoreModelForMode(model: ModelRegistryEntry, mode: RouterMode): number {
  let score = 0;

  if (model.provider === 'google') score += 40;
  else if (model.provider === 'groq') score += 30;
  else if (model.provider === 'openrouter') score += 20;

  if (model.avgLatencyMs !== null) {
    score += Math.max(0, 25 - Math.floor(model.avgLatencyMs / 150));
  }

  switch (mode) {
    case 'fast':
      if (model.id.includes('lite') || model.provider === 'groq') score += 50;
      if (model.id.includes('flash')) score += 25;
      break;
    case 'advanced':
      if (model.capabilities.includes('reasoning')) score += 45;
      if (model.id.includes('hydrogen') || model.id.includes('neon')) score += 30;
      break;
    case 'coding':
      if (model.capabilities.includes('coding')) score += 45;
      if (model.id.includes('coder') || model.id.includes('hydrogen')) score += 25;
      break;
    case 'vision':
      if (model.capabilities.includes('vision')) score += 60;
      break;
    case 'auto':
    default:
      if (model.id === 'gemini-4-hydrogen') score += 35;
      if (model.capabilities.includes('streaming')) score += 10;
      break;
  }

  return score;
}

export function selectOptimalModel(input: RouteSelectionInput): RouteSelectionResult {
  const {
    models,
    mode,
    freeModeOnly,
    requiresVision = false,
    preferredModelId,
    excludedProviders = [],
  } = input;

  const eligible = models.filter((m) => {
    if (!m.connected) return false;
    if (freeModeOnly && m.accessTier !== 'free') return false;
    if (!m.capabilities.includes('chat')) return false;
    if (excludedProviders.includes(m.provider)) return false;
    if ((requiresVision || mode === 'vision') && !m.capabilities.includes('vision')) {
      return false;
    }
    return true;
  });

  if (eligible.length === 0) {
    return {
      selected: null,
      reason: freeModeOnly
        ? 'No connected free-tier model satisfies the current mode/capability constraints.'
        : 'No connected model satisfies the current mode/capability constraints.',
      fallbackChain: [],
    };
  }

  if (preferredModelId) {
    const exact = eligible.find((m) => m.id === preferredModelId);
    if (exact) {
      const rest = eligible
        .filter((m) => m.id !== exact.id)
        .sort((a, b) => scoreModelForMode(b, mode) - scoreModelForMode(a, mode));
      return {
        selected: exact,
        reason: `Selected user model ${exact.name} (${exact.providerLabel}).`,
        fallbackChain: rest,
      };
    }
  }

  const ranked = [...eligible].sort(
    (a, b) => scoreModelForMode(b, mode) - scoreModelForMode(a, mode)
  );

  return {
    selected: ranked[0],
    reason: `Smart Router (${mode.toUpperCase()} mode) selected ${ranked[0].name} via ${ranked[0].providerLabel}.`,
    fallbackChain: ranked.slice(1),
  };
}

export function sanitizeProviderError(statusCode: number, rawMessage: string): {
  status: number;
  code: 'rate_limited' | 'transient' | 'auth_error' | 'timeout' | 'upstream_error';
  userMessage: string;
} {
  let cleanMsg = rawMessage;
  try {
    const parsed = JSON.parse(rawMessage) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed?.error === 'object' && parsed.error?.message) {
      cleanMsg = parsed.error.message;
    } else if (typeof parsed?.error === 'string') {
      cleanMsg = parsed.error;
    } else if (parsed?.message) {
      cleanMsg = parsed.message;
    }
  } catch {
    // Not raw JSON
  }

  const scrubbed = cleanMsg
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/gsk_[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .slice(0, 260);

  if (statusCode === 429 || /rate limit|quota|resource_exhausted/i.test(scrubbed)) {
    return {
      status: 429,
      code: 'rate_limited',
      userMessage: 'Provider free-tier quota or rate limit reached. Switch to another free provider or try again shortly.',
    };
  }

  if (statusCode === 503 || statusCode === 502 || /high demand|unavailable|overloaded/i.test(scrubbed)) {
    return {
      status: statusCode === 502 ? 502 : 503,
      code: 'transient',
      userMessage: scrubbed || 'Upstream model is temporarily busy. Please retry or switch to Flash Lite.',
    };
  }

  if (statusCode === 401 || statusCode === 403 || /api_key_invalid|permission_denied|unauthorized/i.test(scrubbed)) {
    return {
      status: 403,
      code: 'auth_error',
      userMessage: 'Provider API key is missing, invalid, or lacks permission for this model.',
    };
  }

  if (statusCode === 408 || statusCode === 504 || /timeout|aborted/i.test(scrubbed)) {
    return {
      status: 504,
      code: 'timeout',
      userMessage: 'Provider timed out before completing the response. Please retry or switch to Fast Mode.',
    };
  }

  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 502,
    code: 'upstream_error',
    userMessage: scrubbed || 'Upstream AI provider returned an unexpected error.',
  };
}
