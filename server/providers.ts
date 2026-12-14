import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  AvatarProviderId,
  ChatAttachment,
  GroundingLink,
  ModelCapability,
  ModelRegistryEntry,
  ProviderId,
  ProviderStatus,
  ProviderTestResult,
  VideoProviderId,
} from '../src/shared/types.ts';
import { sanitizeProviderError } from '../src/shared/routerLogic.ts';

const GEMINI_KEY = process.env.GEMINI_API_KEY?.trim() ?? '';

export const ai = GEMINI_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_KEY,
      httpOptions: {
        timeout: 60_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

export const ttsAi = GEMINI_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 60_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

interface OpenRouterRawModel {
  id: string;
  name?: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  architecture?: {
    modality?: string;
    input_modalities?: string[];
  };
}

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
let openRouterCache: CacheEntry<ModelRegistryEntry[]> | null = null;
const providerTestCache = new Map<string, ProviderTestResult>();

function getGoogleModels(connected: boolean, allowPaid: boolean): ModelRegistryEntry[] {
  const models: ModelRegistryEntry[] = [
    {
      id: 'gemini-4-hydrogen',
      name: 'Gemini 4 Flash',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'free',
      connected,
      capabilities: ['chat', 'streaming', 'vision', 'coding', 'reasoning', 'search'],
      contextWindow: 1000000,
      avgLatencyMs: providerTestCache.get('google:gemini-4-hydrogen')?.latencyMs ?? null,
      quotaNote: 'Free tier RPM/RPD limits apply via Google AI Studio',
      reasonUnavailable: connected ? undefined : 'GEMINI_API_KEY not configured on server',
    },
    {
      id: 'gemini-3.5-flash-lite',
      name: 'Gemini 3.5 Flash Lite',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'free',
      connected,
      capabilities: ['chat', 'streaming', 'vision', 'coding'],
      contextWindow: 1000000,
      avgLatencyMs: providerTestCache.get('google:gemini-3.5-flash-lite')?.latencyMs ?? null,
      quotaNote: 'High-throughput free tier limits apply',
      reasonUnavailable: connected ? undefined : 'GEMINI_API_KEY not configured on server',
    },
    {
      id: 'gemini-3.8-flash-lite-tts',
      name: 'Gemini 3.8 Flash Lite TTS',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'free',
      connected,
      capabilities: ['audio'],
      avgLatencyMs: providerTestCache.get('google:gemini-3.8-flash-lite-tts')?.latencyMs ?? null,
      quotaNote: 'Free tier speech generation',
      reasonUnavailable: connected ? undefined : 'GEMINI_API_KEY not configured on server',
    },
    {
      id: 'gemini-3.8-flash-tts',
      name: 'Gemini 3.8 Flash TTS',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'free',
      connected,
      capabilities: ['audio'],
      avgLatencyMs: null,
      quotaNote: 'Free tier voice design & dual-speaker dialogue',
      reasonUnavailable: connected ? undefined : 'GEMINI_API_KEY not configured on server',
    },
    {
      id: 'gemini-3.5-transcribe',
      name: 'Gemini 3.5 Transcribe',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'free',
      connected,
      capabilities: ['audio'],
      avgLatencyMs: null,
      quotaNote: 'Free tier speech-to-text transcription',
      reasonUnavailable: connected ? undefined : 'GEMINI_API_KEY not configured on server',
    },
    {
      id: 'gemini-4-neon',
      name: 'Gemini 4 Pro',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'paid',
      connected: connected && allowPaid,
      capabilities: ['chat', 'streaming', 'vision', 'coding', 'reasoning', 'search'],
      contextWindow: 1000000,
      avgLatencyMs: null,
      quotaNote: 'Requires billing-enabled API key & Admin Paid Mode',
      reasonUnavailable: !connected
        ? 'GEMINI_API_KEY not configured'
        : !allowPaid
          ? 'Disabled while Free Mode is active'
          : undefined,
    },
    {
      id: 'gemini-4-carbon',
      name: 'Gemini 4 Carbon',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'paid',
      connected: connected && allowPaid,
      capabilities: ['chat', 'streaming', 'vision', 'coding', 'reasoning'],
      contextWindow: 1000000,
      avgLatencyMs: null,
      quotaNote: 'Requires billing-enabled API key & Admin Paid Mode',
      reasonUnavailable: !connected
        ? 'GEMINI_API_KEY not configured'
        : !allowPaid
          ? 'Disabled while Free Mode is active'
          : undefined,
    },
    {
      id: 'gemini-3.1-flash-lite-image',
      name: 'Gemini 3.1 Flash Lite Image',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'paid',
      connected: connected && allowPaid,
      capabilities: ['image'],
      avgLatencyMs: null,
      quotaNote: 'Requires paid API key & Admin Paid Mode',
      reasonUnavailable: !connected
        ? 'GEMINI_API_KEY not configured'
        : !allowPaid
          ? 'Disabled while Free Mode is active'
          : undefined,
    },
    {
      id: 'gemini-nano-banana-3',
      name: 'Nano Banana 3 (4K Image)',
      provider: 'google',
      providerLabel: 'Google Gemini',
      accessTier: 'paid',
      connected: connected && allowPaid,
      capabilities: ['image', 'search'],
      avgLatencyMs: null,
      quotaNote: 'Requires paid API key & Admin Paid Mode',
      reasonUnavailable: !connected
        ? 'GEMINI_API_KEY not configured'
        : !allowPaid
          ? 'Disabled while Free Mode is active'
          : undefined,
    },
  ];
  return models;
}

async function fetchOpenRouterFreeModels(forceRefresh: boolean): Promise<ModelRegistryEntry[]> {
  const hasKey = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  if (!forceRefresh && openRouterCache && Date.now() - openRouterCache.fetchedAt < CACHE_TTL_MS) {
    return openRouterCache.data.map((m) => ({
      ...m,
      connected: hasKey,
      reasonUnavailable: hasKey
        ? undefined
        : 'OPENROUTER_API_KEY required in server secrets to run free-tier inference',
    }));
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch('https://openrouter.ai/api/v1/models', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (!resp.ok) {
      throw new Error(`OpenRouter catalog HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as { data?: OpenRouterRawModel[] };
    const freeModels = (json.data ?? [])
      .filter((item) => {
        const promptFree = item.pricing?.prompt === '0' || item.pricing?.prompt === '0.0';
        const compFree = item.pricing?.completion === '0' || item.pricing?.completion === '0.0';
        return item.id.endsWith(':free') || (promptFree && compFree);
      })
      .slice(0, 40)
      .map((item): ModelRegistryEntry => {
        const caps: ModelCapability[] = ['chat', 'streaming'];
        const modality = item.architecture?.modality ?? '';
        const inputMods = item.architecture?.input_modalities ?? [];
        if (modality.includes('image') || inputMods.includes('image')) {
          caps.push('vision');
        }
        if (/coder|code|deepseek|qwen|llama|mistral|gemma/i.test(item.id)) {
          caps.push('coding');
        }
        if (/r1|think|reason|qwq/i.test(item.id)) {
          caps.push('reasoning');
        }
        return {
          id: item.id,
          name: item.name || item.id,
          provider: 'openrouter',
          providerLabel: 'OpenRouter',
          accessTier: 'free',
          connected: hasKey,
          capabilities: caps,
          contextWindow: item.context_length,
          avgLatencyMs: providerTestCache.get(`openrouter:${item.id}`)?.latencyMs ?? null,
          quotaNote: 'OpenRouter :free tier (20 RPM / daily limit)',
          reasonUnavailable: hasKey
            ? undefined
            : 'OPENROUTER_API_KEY required in server secrets to run inference',
        };
      });

    openRouterCache = { data: freeModels, fetchedAt: Date.now() };
    return freeModels;
  } catch {
    return openRouterCache?.data ?? [];
  }
}

async function fetchOpenAICompatibleModels(params: {
  provider: ProviderId;
  providerLabel: string;
  endpoint: string;
  apiKey: string | undefined;
  accessTier: 'free' | 'paid';
  allowPaid: boolean;
  quotaNote: string;
  extraHeaders?: Record<string, string>;
}): Promise<ModelRegistryEntry[]> {
  const key = params.apiKey?.trim();
  if (!key) return [];
  if (params.accessTier === 'paid' && !params.allowPaid) return [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(params.endpoint, {
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        ...(params.extraHeaders ?? {}),
      },
    });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const json = (await resp.json()) as { data?: Array<{ id: string; owned_by?: string }> };
    return (json.data ?? [])
      .filter((m) => !/whisper|tts|embedding|moderation|dall-e/i.test(m.id))
      .slice(0, 25)
      .map((m) => {
        const caps: ModelCapability[] = ['chat', 'streaming'];
        if (/vision|vl|4o|gpt-5|sonnet|opus/i.test(m.id)) caps.push('vision');
        if (/coder|code|llama|gpt|deepseek|qwen|claude/i.test(m.id)) caps.push('coding');
        if (/reasoner|r1|o1|o3|qwq|thinking/i.test(m.id)) caps.push('reasoning');
        return {
          id: m.id,
          name: m.id,
          provider: params.provider,
          providerLabel: params.providerLabel,
          accessTier: params.accessTier,
          connected: true,
          capabilities: caps,
          avgLatencyMs: providerTestCache.get(`${params.provider}:${m.id}`)?.latencyMs ?? null,
          quotaNote: params.quotaNote,
        };
      });
  } catch {
    return [];
  }
}

async function fetchAnthropicModels(allowPaid: boolean): Promise<ModelRegistryEntry[]> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key || !allowPaid) return [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch('https://api.anthropic.com/v1/models', {
      signal: controller.signal,
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
    });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      data?: Array<{ id: string; display_name?: string }>;
    };
    return (json.data ?? []).slice(0, 15).map((m) => ({
      id: m.id,
      name: m.display_name || m.id,
      provider: 'anthropic',
      providerLabel: 'Anthropic',
      accessTier: 'paid',
      connected: true,
      capabilities: ['chat', 'streaming', 'vision', 'coding', 'reasoning'],
      avgLatencyMs: providerTestCache.get(`anthropic:${m.id}`)?.latencyMs ?? null,
      quotaNote: 'Paid Anthropic API credits',
    }));
  } catch {
    return [];
  }
}

export async function getLiveRegistry(params: {
  allowPaidIntegrations: boolean;
  forceRefresh?: boolean;
}): Promise<{
  models: ModelRegistryEntry[];
  providers: ProviderStatus[];
}> {
  const allowPaid = params.allowPaidIntegrations;
  const googleConnected = Boolean(GEMINI_KEY);
  const googleModels = getGoogleModels(googleConnected, allowPaid);

  const [openRouterModels, groqModels, deepseekModels, qwenModels, openaiModels, anthropicModels] =
    await Promise.all([
      fetchOpenRouterFreeModels(Boolean(params.forceRefresh)),
      fetchOpenAICompatibleModels({
        provider: 'groq',
        providerLabel: 'Groq',
        endpoint: 'https://api.groq.com/openai/v1/models',
        apiKey: process.env.GROQ_API_KEY,
        accessTier: 'free',
        allowPaid,
        quotaNote: 'Groq free tier RPM/TPM limits apply',
      }),
      fetchOpenAICompatibleModels({
        provider: 'deepseek',
        providerLabel: 'DeepSeek',
        endpoint: 'https://api.deepseek.com/models',
        apiKey: process.env.DEEPSEEK_API_KEY,
        accessTier: 'paid',
        allowPaid,
        quotaNote: 'Paid DeepSeek API balance',
      }),
      fetchOpenAICompatibleModels({
        provider: 'qwen',
        providerLabel: 'Qwen (DashScope)',
        endpoint: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models',
        apiKey: process.env.QWEN_API_KEY,
        accessTier: 'paid',
        allowPaid,
        quotaNote: 'Alibaba DashScope API key',
      }),
      fetchOpenAICompatibleModels({
        provider: 'openai',
        providerLabel: 'OpenAI',
        endpoint: 'https://api.openai.com/v1/models',
        apiKey: process.env.OPENAI_API_KEY,
        accessTier: 'paid',
        allowPaid,
        quotaNote: 'Official OpenAI paid API key',
      }),
      fetchAnthropicModels(allowPaid),
    ]);

  const models = [
    ...googleModels,
    ...openRouterModels,
    ...groqModels,
    ...deepseekModels,
    ...qwenModels,
    ...openaiModels,
    ...anthropicModels,
  ];

  const openRouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const deepseekConfigured = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
  const qwenConfigured = Boolean(process.env.QWEN_API_KEY?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const anthropicConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  const llmProviders: ProviderStatus[] = [
    {
      id: 'google',
      name: 'Google Gemini',
      category: 'llm',
      configured: googleConnected,
      connected: googleConnected,
      freeTierAvailable: true,
      paidRequired: false,
      modelsCount: googleModels.filter((m) => m.connected).length,
      latencyMs: providerTestCache.get('google:gemini-4-hydrogen')?.latencyMs ?? null,
      rateLimitNote: 'Free tier RPM & daily request caps apply',
      envVarName: 'GEMINI_API_KEY',
      statusMessage: googleConnected
        ? 'Connected via server GEMINI_API_KEY (Flash & Flash Lite ready)'
        : 'Requires GEMINI_API_KEY in server secrets',
      lastTestedAt: providerTestCache.get('google:gemini-4-hydrogen')?.testedAt ?? null,
    },
    {
      id: 'openrouter',
      name: 'OpenRouter (:free)',
      category: 'llm',
      configured: openRouterConfigured,
      connected: openRouterConfigured,
      freeTierAvailable: true,
      paidRequired: false,
      modelsCount: openRouterModels.length,
      latencyMs: null,
      rateLimitNote: `${openRouterModels.length} live :free models discovered; inference requires OPENROUTER_API_KEY`,
      envVarName: 'OPENROUTER_API_KEY',
      statusMessage: openRouterConfigured
        ? `Connected (${openRouterModels.length} :free models loaded)`
        : `Catalog synced (${openRouterModels.length} :free models); add OPENROUTER_API_KEY to enable inference`,
      lastTestedAt: null,
    },
    {
      id: 'groq',
      name: 'Groq',
      category: 'llm',
      configured: groqConfigured,
      connected: groqConfigured && groqModels.length > 0,
      freeTierAvailable: true,
      paidRequired: false,
      modelsCount: groqModels.length,
      latencyMs: null,
      rateLimitNote: 'Free tier LPU inference (Llama, GPT-OSS) when GROQ_API_KEY is set',
      envVarName: 'GROQ_API_KEY',
      statusMessage: groqConfigured
        ? `Connected (${groqModels.length} models)`
        : 'Requires free-tier GROQ_API_KEY in server secrets',
      lastTestedAt: null,
    },
    {
      id: 'deepseek',
      name: 'DeepSeek',
      category: 'llm',
      configured: deepseekConfigured,
      connected: deepseekConfigured && allowPaid && deepseekModels.length > 0,
      freeTierAvailable: false,
      paidRequired: true,
      modelsCount: deepseekModels.length,
      latencyMs: null,
      rateLimitNote: 'Official DeepSeek API requires paid balance',
      envVarName: 'DEEPSEEK_API_KEY',
      statusMessage: !deepseekConfigured
        ? 'Requires DEEPSEEK_API_KEY & Paid Mode'
        : !allowPaid
          ? 'Key present, disabled by Free Mode'
          : `Connected (${deepseekModels.length} models)`,
      lastTestedAt: null,
    },
    {
      id: 'qwen',
      name: 'Qwen (DashScope)',
      category: 'llm',
      configured: qwenConfigured,
      connected: qwenConfigured && allowPaid && qwenModels.length > 0,
      freeTierAvailable: false,
      paidRequired: true,
      modelsCount: qwenModels.length,
      latencyMs: null,
      rateLimitNote: 'DashScope official API (Qwen Instruct, Coder, Vision)',
      envVarName: 'QWEN_API_KEY',
      statusMessage: !qwenConfigured
        ? 'Requires QWEN_API_KEY & Paid Mode'
        : !allowPaid
          ? 'Key present, disabled by Free Mode'
          : `Connected (${qwenModels.length} models)`,
      lastTestedAt: null,
    },
    {
      id: 'openai',
      name: 'OpenAI (Official API)',
      category: 'llm',
      configured: openaiConfigured,
      connected: openaiConfigured && allowPaid && openaiModels.length > 0,
      freeTierAvailable: false,
      paidRequired: true,
      modelsCount: openaiModels.length,
      latencyMs: null,
      rateLimitNote: 'Official paid OpenAI API only (never ChatGPT web scraping)',
      envVarName: 'OPENAI_API_KEY',
      statusMessage: !openaiConfigured
        ? 'Requires paid OPENAI_API_KEY'
        : !allowPaid
          ? 'Disabled while Free Mode is active'
          : `Connected (${openaiModels.length} GPT models)`,
      lastTestedAt: null,
    },
    {
      id: 'anthropic',
      name: 'Anthropic (Official API)',
      category: 'llm',
      configured: anthropicConfigured,
      connected: anthropicConfigured && allowPaid && anthropicModels.length > 0,
      freeTierAvailable: false,
      paidRequired: true,
      modelsCount: anthropicModels.length,
      latencyMs: null,
      rateLimitNote: 'Official paid Anthropic API only (never Claude web scraping)',
      envVarName: 'ANTHROPIC_API_KEY',
      statusMessage: !anthropicConfigured
        ? 'Requires paid ANTHROPIC_API_KEY'
        : !allowPaid
          ? 'Disabled while Free Mode is active'
          : `Connected (${anthropicModels.length} Claude models)`,
      lastTestedAt: null,
    },
  ];

  const videoConfigs: Array<{ id: VideoProviderId; name: string; env: string; note: string }> = [
    { id: 'kling', name: 'Kling AI', env: 'KLING_API_KEY', note: 'Official Kling API key & paid credits required' },
    { id: 'hailuo', name: 'Hailuo AI / MiniMax', env: 'HAILUO_API_KEY', note: 'MiniMax Video API key & paid credits required' },
    { id: 'luma', name: 'Luma Dream Machine', env: 'LUMA_API_KEY', note: 'Luma Labs API key & paid credits required' },
    { id: 'runway', name: 'Runway Gen-3 / Gen-4', env: 'RUNWAY_API_KEY', note: 'Runway Developer API key & credits required' },
    { id: 'pika', name: 'Pika', env: 'PIKA_API_KEY', note: 'Pika API access & paid credits required' },
    { id: 'pixverse', name: 'PixVerse', env: 'PIXVERSE_API_KEY', note: 'PixVerse API key & paid credits required' },
  ];

  const videoProviders: ProviderStatus[] = videoConfigs.map((v) => {
    const configured = Boolean(process.env[v.env]?.trim());
    return {
      id: v.id,
      name: v.name,
      category: 'video',
      configured,
      connected: configured && allowPaid,
      freeTierAvailable: false,
      paidRequired: true,
      modelsCount: configured && allowPaid ? 1 : 0,
      latencyMs: null,
      rateLimitNote: v.note,
      envVarName: v.env,
      statusMessage: !configured
        ? `Not configured — add ${v.env} in server secrets`
        : !allowPaid
          ? 'Key configured, gated by Free Mode'
          : 'Connected for video generation',
      lastTestedAt: null,
    };
  });

  const avatarConfigs: Array<{ id: AvatarProviderId; name: string; env: string; note: string }> = [
    { id: 'vidnoz', name: 'Vidnoz AI', env: 'VIDNOZ_API_KEY', note: 'Vidnoz official API key & video credits required' },
    { id: 'heygen', name: 'HeyGen', env: 'HEYGEN_API_KEY', note: 'HeyGen Enterprise/API key & credits required' },
    { id: 'did', name: 'D-ID', env: 'DID_API_KEY', note: 'D-ID Studio API key & credits required' },
  ];

  const avatarProviders: ProviderStatus[] = avatarConfigs.map((a) => {
    const configured = Boolean(process.env[a.env]?.trim());
    return {
      id: a.id,
      name: a.name,
      category: 'avatar',
      configured,
      connected: configured && allowPaid,
      freeTierAvailable: false,
      paidRequired: true,
      modelsCount: configured && allowPaid ? 1 : 0,
      latencyMs: null,
      rateLimitNote: a.note,
      envVarName: a.env,
      statusMessage: !configured
        ? `Not configured — add ${a.env} in server secrets`
        : !allowPaid
          ? 'Key configured, gated by Free Mode'
          : 'Connected for avatar rendering',
      lastTestedAt: null,
    };
  });

  return {
    models,
    providers: [...llmProviders, ...videoProviders, ...avatarProviders],
  };
}

export async function testProviderModel(params: {
  provider: ProviderId;
  modelId: string;
}): Promise<ProviderTestResult> {
  const started = Date.now();
  const testedAt = new Date().toISOString();

  if (params.provider === 'google') {
    if (!ai) {
      return {
        provider: 'google',
        modelId: params.modelId,
        ok: false,
        latencyMs: Date.now() - started,
        statusCode: 403,
        message: 'GEMINI_API_KEY is not configured on the server.',
        testedAt,
      };
    }
    try {
      const response = await ai.models.generateContent({
        model: params.modelId,
        contents: 'Reply with exactly: SAKVO_OK',
        config:
          params.modelId === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : undefined,
      });
      const latencyMs = Date.now() - started;
      const sample = (response.text ?? '').trim().slice(0, 80);
      const result: ProviderTestResult = {
        provider: 'google',
        modelId: params.modelId,
        ok: Boolean(sample),
        latencyMs,
        statusCode: 200,
        message: 'Live Gemini API completion succeeded.',
        sampleOutput: sample,
        testedAt,
      };
      providerTestCache.set(`google:${params.modelId}`, result);
      return result;
    } catch (err) {
      const errObj = err as { status?: number; message?: string };
      const sanitized = sanitizeProviderError(
        errObj.status ?? 500,
        errObj.message ?? String(err)
      );
      return {
        provider: 'google',
        modelId: params.modelId,
        ok: false,
        latencyMs: Date.now() - started,
        statusCode: sanitized.status,
        message: sanitized.userMessage,
        testedAt,
      };
    }
  }

  const endpointMap: Record<Exclude<ProviderId, 'google'>, { url: string; key?: string }> = {
    openrouter: {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      key: process.env.OPENROUTER_API_KEY?.trim(),
    },
    groq: {
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: process.env.GROQ_API_KEY?.trim(),
    },
    deepseek: {
      url: 'https://api.deepseek.com/chat/completions',
      key: process.env.DEEPSEEK_API_KEY?.trim(),
    },
    qwen: {
      url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
      key: process.env.QWEN_API_KEY?.trim(),
    },
    openai: {
      url: 'https://api.openai.com/v1/chat/completions',
      key: process.env.OPENAI_API_KEY?.trim(),
    },
    anthropic: {
      url: 'https://api.anthropic.com/v1/messages',
      key: process.env.ANTHROPIC_API_KEY?.trim(),
    },
  };

  const target = endpointMap[params.provider];
  if (!target?.key) {
    return {
      provider: params.provider,
      modelId: params.modelId,
      ok: false,
      latencyMs: Date.now() - started,
      statusCode: 403,
      message: `API key for ${params.provider} is not configured in server secrets.`,
      testedAt,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const isAnthropic = params.provider === 'anthropic';
    const resp = await fetch(target.url, {
      method: 'POST',
      signal: controller.signal,
      headers: isAnthropic
        ? {
            'Content-Type': 'application/json',
            'x-api-key': target.key,
            'anthropic-version': '2023-06-01',
          }
        : {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${target.key}`,
          },
      body: JSON.stringify(
        isAnthropic
          ? {
              model: params.modelId,
              max_tokens: 16,
              messages: [{ role: 'user', content: 'Reply with SAKVO_OK' }],
            }
          : {
              model: params.modelId,
              max_tokens: 16,
              messages: [{ role: 'user', content: 'Reply with SAKVO_OK' }],
            }
      ),
    });
    clearTimeout(timer);
    const latencyMs = Date.now() - started;
    if (!resp.ok) {
      const errText = await resp.text();
      const sanitized = sanitizeProviderError(resp.status, errText);
      return {
        provider: params.provider,
        modelId: params.modelId,
        ok: false,
        latencyMs,
        statusCode: sanitized.status,
        message: sanitized.userMessage,
        testedAt,
      };
    }
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      content?: Array<{ text?: string }>;
    };
    const sample = (
      data.choices?.[0]?.message?.content ??
      data.content?.[0]?.text ??
      'OK'
    )
      .trim()
      .slice(0, 80);

    const result: ProviderTestResult = {
      provider: params.provider,
      modelId: params.modelId,
      ok: true,
      latencyMs,
      statusCode: 200,
      message: `Live ${params.provider} API completion succeeded.`,
      sampleOutput: sample,
      testedAt,
    };
    providerTestCache.set(`${params.provider}:${params.modelId}`, result);
    return result;
  } catch (err) {
    const sanitized = sanitizeProviderError(504, err instanceof Error ? err.message : String(err));
    return {
      provider: params.provider,
      modelId: params.modelId,
      ok: false,
      latencyMs: Date.now() - started,
      statusCode: sanitized.status,
      message: sanitized.userMessage,
      testedAt,
    };
  }
}

export async function runGoogleGenerate(params: {
  modelId: string;
  prompt: string;
  systemInstruction?: string;
  attachment?: ChatAttachment;
  useGoogleSearch?: boolean;
}): Promise<{ text: string; groundingLinks: GroundingLink[] }> {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.attachment?.base64Data && params.attachment?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.attachment.mimeType,
        data: params.attachment.base64Data,
      },
    });
  }
  parts.push({ text: params.prompt });

  const config: Record<string, unknown> = {};
  if (params.systemInstruction) {
    config.systemInstruction = params.systemInstruction;
  }
  if (params.useGoogleSearch) {
    config.tools = [{ googleSearch: {} }];
  }
  if (params.modelId === 'gemini-4-hydrogen') {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  const response = await ai.models.generateContent({
    model: params.modelId,
    contents: { parts },
    config,
  });

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundingLinks: GroundingLink[] = [];
  for (const ch of chunks) {
    const web = (ch as { web?: { uri?: string; title?: string } }).web;
    if (web?.uri) {
      groundingLinks.push({
        title: web.title || web.uri,
        uri: web.uri,
      });
    }
  }

  return {
    text: response.text ?? '',
    groundingLinks,
  };
}
