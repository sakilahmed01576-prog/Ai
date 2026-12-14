import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { ThinkingLevel } from '@google/genai';
import type {
  AvatarProviderId,
  ChatAttachment,
  GroundingLink,
  ModelRegistryEntry,
  ProviderId,
  RouterMode,
  StudioId,
  VideoProviderId,
} from './src/shared/types.ts';
import {
  sanitizeProviderError,
  selectOptimalModel,
  validateFreeModePolicy,
} from './src/shared/routerLogic.ts';
import {
  ai,
  getLiveRegistry,
  runGoogleGenerate,
  testProviderModel,
  ttsAi,
} from './server/providers.ts';

const PORT = Number(process.env.PORT || 3000);
const ADMIN_EMAIL = 'sakilahmed01576@gmail.com';

interface ServerPlatformConfig {
  freeModeOnly: boolean;
  allowPaidIntegrations: boolean;
  updatedBy: string;
  updatedAt: string;
}

const platformConfig: ServerPlatformConfig = {
  freeModeOnly: true,
  allowPaidIntegrations: false,
  updatedBy: 'system-default',
  updatedAt: new Date().toISOString(),
};

function getFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
    return parsed.apiKey ?? null;
  } catch {
    return null;
  }
}

async function verifyAdminToken(authHeader: string | undefined): Promise<{
  ok: boolean;
  email?: string;
  reason?: string;
}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, reason: 'Missing Bearer authentication token.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  const webApiKey = getFirebaseWebApiKey();
  if (!webApiKey) {
    return { ok: false, reason: 'Firebase configuration missing on server.' };
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return { ok: false, reason: 'Invalid or expired authentication token.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.email || !user.emailVerified) {
      return { ok: false, reason: 'Verified account required.' };
    }
    if (user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return { ok: false, reason: 'Administrator privileges required.' };
    }
    return { ok: true, email: user.email };
  } catch {
    return { ok: false, reason: 'Unable to verify authentication token.' };
  }
}

function getStudioSystemInstruction(studioId: StudioId | 'video-plan' | 'avatar-script'): string {
  switch (studioId) {
    case 'coding':
      return 'You are SAKVO Coding Assistant. Write clean, production-grade TypeScript, Python, SQL, or shell solutions with concise architectural explanations and edge-case notes.';
    case 'document':
      return 'You are SAKVO Document Assistant. Analyze, summarize, restructure, or draft clear professional documents with structured headings and action items.';
    case 'pdf':
      return 'You are SAKVO PDF Analyzer. Extract key facts, structured tables, section summaries, and direct answers strictly grounded in the uploaded document.';
    case 'research':
      return 'You are SAKVO Research Assistant. Synthesize accurate, evidence-backed findings with verified source citations and clear confidence caveats.';
    case 'translator':
      return 'You are SAKVO Translator. Provide natural, idiomatic translation preserving tone, register, and domain terminology, plus optional pronunciation or notes when helpful.';
    case 'study':
      return 'You are SAKVO Study Assistant. Break complex concepts into intuitive steps, active-recall questions, mnemonics, and practice exercises.';
    case 'social':
      return 'You are SAKVO Social Media Creator. Craft scroll-stopping hooks, structured post variations, and authentic engagement prompts without fluff.';
    case 'shorts':
      return 'You are SAKVO YouTube Shorts Creator. Output a 60-second vertical script with [0-3s Hook], beat-by-beat visual cues, voiceover lines, on-screen captions, and retention CTA.';
    case 'reels':
      return 'You are SAKVO Facebook Reels Creator. Output a tight vertical video script optimized for silent-first captions, pacing beats, visual framing, and shareability.';
    case 'google-flow':
      return 'You are SAKVO Google Flow Prompt Generator. Generate cinematic, frame-accurate video prompts structured with Subject, Environment, Camera Movement, Lens/Lighting, Motion Physics, and Temporal Continuity for Google Flow / Veo workflows.';
    case 'video-plan':
      return 'You are SAKVO AI Video Director. Create a structured multi-shot scene plan specifying shot list, camera movement, character consistency sheet, lighting, aspect ratio framing, and ready-to-paste video prompts.';
    case 'avatar-script':
      return 'You are SAKVO Avatar Script & Subtitle Director. Produce a natural spoken presenter script with pacing pauses, plus valid SRT subtitle blocks with accurate timestamps.';
    default:
      return 'You are SAKVO AI, a precise, helpful multi-provider intelligence platform created by Sakil Ahmed.';
  }
}

async function runOpenAICompatibleChat(params: {
  provider: Exclude<ProviderId, 'google' | 'anthropic'>;
  modelId: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  onChunk?: (text: string) => void;
}): Promise<string> {
  const endpointMap: Record<
    Exclude<ProviderId, 'google' | 'anthropic'>,
    { url: string; key?: string }
  > = {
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
  };

  const target = endpointMap[params.provider];
  if (!target.key) {
    throw Object.assign(new Error(`Missing API key for ${params.provider}`), { status: 403 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  const resp = await fetch(target.url, {
    method: 'POST',
    signal: controller.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${target.key}`,
      ...(params.provider === 'openrouter'
        ? { 'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000', 'X-Title': 'SAKVO AI' }
        : {}),
    },
    body: JSON.stringify({
      model: params.modelId,
      messages: params.messages,
      stream: Boolean(params.onChunk),
    }),
  });
  clearTimeout(timer);

  if (!resp.ok) {
    const errText = await resp.text();
    throw Object.assign(new Error(errText || `HTTP ${resp.status}`), { status: resp.status });
  }

  if (!params.onChunk || !resp.body) {
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? '';
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let full = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          params.onChunk(delta);
        }
      } catch {
        // Ignore partial SSE keepalives
      }
    }
  }
  return full;
}

async function runAnthropicChat(params: {
  modelId: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  onChunk?: (text: string) => void;
}): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) {
    throw Object.assign(new Error('Missing ANTHROPIC_API_KEY'), { status: 403 });
  }
  const systemMsg = params.messages.find((m) => m.role === 'system')?.content;
  const chatMsgs = params.messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role, content: m.content }));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: controller.signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.modelId,
      max_tokens: 4096,
      ...(systemMsg ? { system: systemMsg } : {}),
      messages: chatMsgs,
    }),
  });
  clearTimeout(timer);
  if (!resp.ok) {
    throw Object.assign(new Error(await resp.text()), { status: resp.status });
  }
  const data = (await resp.json()) as { content?: Array<{ text?: string }> };
  const text = data.content?.[0]?.text ?? '';
  if (params.onChunk && text) {
    params.onChunk(text);
  }
  return text;
}

async function executeModelChat(params: {
  model: ModelRegistryEntry;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  attachment?: ChatAttachment;
  onChunk?: (text: string) => void;
}): Promise<string> {
  const { model, messages, attachment, onChunk } = params;
  if (model.provider === 'google') {
    if (!ai) {
      throw Object.assign(new Error('GEMINI_API_KEY not configured'), { status: 403 });
    }
    const systemInstruction = messages.find((m) => m.role === 'system')?.content;
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m, idx, arr) => {
        const isLastUser = idx === arr.length - 1 && m.role === 'user';
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
        if (isLastUser && attachment?.base64Data && attachment?.mimeType) {
          parts.push({
            inlineData: {
              mimeType: attachment.mimeType,
              data: attachment.base64Data,
            },
          });
        }
        parts.push({ text: m.content });
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        };
      });

    const config: Record<string, unknown> = {};
    if (systemInstruction) {
      config.systemInstruction = systemInstruction;
    }
    if (model.id === 'gemini-4-hydrogen') {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }

    if (onChunk) {
      const stream = await ai.models.generateContentStream({
        model: model.id,
        contents,
        config,
      });
      let full = '';
      for await (const chunk of stream) {
        const piece = chunk.text ?? '';
        if (piece) {
          full += piece;
          onChunk(piece);
        }
      }
      return full;
    }

    const res = await ai.models.generateContent({
      model: model.id,
      contents,
      config,
    });
    return res.text ?? '';
  }

  if (model.provider === 'anthropic') {
    return runAnthropicChat({ modelId: model.id, messages, onChunk });
  }

  return runOpenAICompatibleChat({
    provider: model.provider,
    modelId: model.id,
    messages,
    onChunk,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', async (_req, res) => {
    const registry = await getLiveRegistry({
      allowPaidIntegrations: platformConfig.allowPaidIntegrations && !platformConfig.freeModeOnly,
    });
    res.json({
      ok: true,
      brand: 'SAKVO AI',
      creator: 'Sakil Ahmed',
      freeModeOnly: platformConfig.freeModeOnly,
      allowPaidIntegrations: platformConfig.allowPaidIntegrations,
      connectedProviders: registry.providers.filter((p) => p.connected).map((p) => p.id),
      connectedModelsCount: registry.models.filter((m) => m.connected).length,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/registry', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const allowPaid = platformConfig.allowPaidIntegrations && !platformConfig.freeModeOnly;
    const registry = await getLiveRegistry({
      allowPaidIntegrations: allowPaid,
      forceRefresh,
    });
    res.json({
      ...registry,
      config: platformConfig,
    });
  });

  app.post('/api/admin/config', async (req, res) => {
    const authCheck = await verifyAdminToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason || 'Admin authorization failed.' });
      return;
    }
    const body = req.body as { freeModeOnly?: boolean; allowPaidIntegrations?: boolean };
    if (typeof body.freeModeOnly === 'boolean') {
      platformConfig.freeModeOnly = body.freeModeOnly;
    }
    if (typeof body.allowPaidIntegrations === 'boolean') {
      platformConfig.allowPaidIntegrations = body.allowPaidIntegrations;
    }
    if (platformConfig.freeModeOnly) {
      platformConfig.allowPaidIntegrations = false;
    }
    platformConfig.updatedBy = authCheck.email || ADMIN_EMAIL;
    platformConfig.updatedAt = new Date().toISOString();
    res.json({ ok: true, config: platformConfig });
  });

  app.post('/api/providers/test', async (req, res) => {
    const body = req.body as { provider?: ProviderId; modelId?: string };
    if (!body.provider || !body.modelId) {
      res.status(400).json({ error: 'provider and modelId are required.' });
      return;
    }
    const allowPaid = platformConfig.allowPaidIntegrations && !platformConfig.freeModeOnly;
    const registry = await getLiveRegistry({ allowPaidIntegrations: allowPaid });
    const target = registry.models.find(
      (m) => m.provider === body.provider && m.id === body.modelId
    );
    const gate = validateFreeModePolicy({
      model: target,
      freeModeOnly: platformConfig.freeModeOnly,
      allowPaidIntegrations: platformConfig.allowPaidIntegrations,
    });
    if (!gate.allowed) {
      res.status(403).json({
        provider: body.provider,
        modelId: body.modelId,
        ok: false,
        latencyMs: 0,
        statusCode: 403,
        message: gate.reason,
        testedAt: new Date().toISOString(),
      });
      return;
    }
    const result = await testProviderModel({
      provider: body.provider,
      modelId: body.modelId,
    });
    res.status(result.ok ? 200 : result.statusCode).json(result);
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body as {
      messages?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
      mode?: RouterMode;
      modelId?: string;
      attachment?: ChatAttachment;
      stream?: boolean;
    };

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'messages array is required.' });
      return;
    }
    const safeMessages = body.messages
      .slice(-24)
      .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .map((m) => ({
        role: (['user', 'assistant', 'system'].includes(m.role) ? m.role : 'user') as
          | 'user'
          | 'assistant'
          | 'system',
        content: m.content.slice(0, 32000),
      }));

    if (safeMessages.length === 0) {
      res.status(400).json({ error: 'At least one non-empty message is required.' });
      return;
    }

    const mode: RouterMode = body.mode || 'auto';
    const allowPaid = platformConfig.allowPaidIntegrations && !platformConfig.freeModeOnly;
    const registry = await getLiveRegistry({ allowPaidIntegrations: allowPaid });

    if (body.modelId) {
      const explicitModel = registry.models.find((m) => m.id === body.modelId);
      const policy = validateFreeModePolicy({
        model: explicitModel,
        freeModeOnly: platformConfig.freeModeOnly,
        allowPaidIntegrations: platformConfig.allowPaidIntegrations,
      });
      if (!policy.allowed) {
        res.status(403).json({ error: policy.reason });
        return;
      }
    }

    const requiresVision = Boolean(
      body.attachment?.mimeType && body.attachment.mimeType.startsWith('image/')
    );

    const selection = selectOptimalModel({
      models: registry.models,
      mode,
      freeModeOnly: platformConfig.freeModeOnly,
      requiresVision,
      preferredModelId: body.modelId,
    });

    if (!selection.selected) {
      res.status(503).json({ error: selection.reason });
      return;
    }

    const wantsStream = body.stream !== false;
    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
    }

    const candidates = [selection.selected, ...selection.fallbackChain.slice(0, 2)];
    let lastErr: { status: number; userMessage: string } | null = null;

    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const started = Date.now();
      if (wantsStream) {
        res.write(
          `event: meta\ndata: ${JSON.stringify({
            provider: candidate.provider,
            providerLabel: candidate.providerLabel,
            modelId: candidate.id,
            modelName: candidate.name,
            reason: i === 0 ? selection.reason : `Safe free-tier fallback to ${candidate.name}`,
          })}\n\n`
        );
      }

      try {
        const text = await executeModelChat({
          model: candidate,
          messages: safeMessages,
          attachment: body.attachment,
          onChunk: wantsStream
            ? (delta) => {
                res.write(`event: chunk\ndata: ${JSON.stringify({ text: delta })}\n\n`);
              }
            : undefined,
        });
        const latencyMs = Date.now() - started;

        if (wantsStream) {
          res.write(
            `event: done\ndata: ${JSON.stringify({
              provider: candidate.provider,
              modelId: candidate.id,
              latencyMs,
              textLength: text.length,
            })}\n\n`
          );
          res.end();
        } else {
          res.json({
            text,
            provider: candidate.provider,
            providerLabel: candidate.providerLabel,
            modelId: candidate.id,
            modelName: candidate.name,
            latencyMs,
            reason: selection.reason,
          });
        }
        return;
      } catch (err) {
        const errObj = err as { status?: number; message?: string };
        const sanitized = sanitizeProviderError(
          errObj.status ?? 500,
          errObj.message ?? String(err)
        );
        lastErr = sanitized;
        const canFallback =
          sanitized.code === 'rate_limited' ||
          sanitized.code === 'transient' ||
          sanitized.code === 'timeout';
        if (!canFallback || i === candidates.length - 1) {
          break;
        }
      }
    }

    const errPayload = lastErr || {
      status: 502,
      userMessage: 'All eligible connected models failed to respond.',
    };
    if (wantsStream) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: errPayload.userMessage })}\n\n`);
      res.end();
    } else {
      res.status(errPayload.status).json({ error: errPayload.userMessage });
    }
  });

  app.post('/api/studio/text', async (req, res) => {
    const body = req.body as {
      studioId?: StudioId | 'video-plan' | 'avatar-script';
      prompt?: string;
      extraContext?: string;
      documentText?: string;
      attachment?: ChatAttachment;
      modelId?: string;
      mode?: RouterMode;
      useGoogleSearch?: boolean;
    };

    if (!body.studioId || !body.prompt?.trim()) {
      res.status(400).json({ error: 'studioId and prompt are required.' });
      return;
    }

    const allowPaid = platformConfig.allowPaidIntegrations && !platformConfig.freeModeOnly;
    const registry = await getLiveRegistry({ allowPaidIntegrations: allowPaid });

    if (body.modelId) {
      const explicitModel = registry.models.find((m) => m.id === body.modelId);
      const policy = validateFreeModePolicy({
        model: explicitModel,
        freeModeOnly: platformConfig.freeModeOnly,
        allowPaidIntegrations: platformConfig.allowPaidIntegrations,
      });
      if (!policy.allowed || !explicitModel) {
        res.status(403).json({ error: policy.reason || 'Model unavailable.' });
        return;
      }
    }

    const selection = selectOptimalModel({
      models: registry.models,
      mode: body.mode || 'auto',
      freeModeOnly: platformConfig.freeModeOnly,
      preferredModelId: body.modelId,
    });

    if (!selection.selected) {
      res.status(503).json({ error: selection.reason });
      return;
    }

    const attemptModels = [selection.selected, ...selection.fallbackChain.slice(0, 2)];
    const parts = [body.prompt.trim()];
    if (body.documentText?.trim()) {
      parts.push(`Document content:\n${body.documentText.trim().slice(0, 24000)}`);
    }
    if (body.extraContext?.trim()) {
      parts.push(`Additional parameters:\n${body.extraContext.trim()}`);
    }
    const fullPrompt = parts.join('\n\n');

    let lastSanitized = { status: 502, userMessage: 'Studio execution failed.' };

    for (let i = 0; i < attemptModels.length; i++) {
      const m = attemptModels[i];
      const started = Date.now();
      try {
        if (m.provider === 'google') {
          const result = await runGoogleGenerate({
            modelId: m.id,
            prompt: fullPrompt,
            systemInstruction: getStudioSystemInstruction(body.studioId),
            attachment: body.attachment,
            useGoogleSearch:
              m.capabilities.includes('search') &&
              Boolean(body.useGoogleSearch || body.studioId === 'research'),
          });
          res.json({
            text: result.text,
            groundingLinks: result.groundingLinks,
            provider: m.provider,
            modelId: m.id,
            latencyMs: Date.now() - started,
          });
          return;
        }

        const text = await executeModelChat({
          model: m,
          messages: [
            { role: 'system', content: getStudioSystemInstruction(body.studioId) },
            { role: 'user', content: fullPrompt },
          ],
          attachment: body.attachment,
        });
        res.json({
          text,
          groundingLinks: [] as GroundingLink[],
          provider: m.provider,
          modelId: m.id,
          latencyMs: Date.now() - started,
        });
        return;
      } catch (err) {
        const errObj = err as { status?: number; message?: string };
        const sanitized = sanitizeProviderError(
          errObj.status ?? 500,
          errObj.message ?? String(err)
        );
        lastSanitized = sanitized;
        const canFallback =
          sanitized.code === 'rate_limited' ||
          sanitized.code === 'transient' ||
          sanitized.code === 'timeout';
        if (!canFallback || i === attemptModels.length - 1) {
          break;
        }
      }
    }

    res.status(lastSanitized.status).json({ error: lastSanitized.userMessage });
  });

  app.post('/api/studio/vision', async (req, res) => {
    const body = req.body as {
      prompt?: string;
      attachment?: ChatAttachment;
      modelId?: string;
    };
    if (!body.attachment?.base64Data || !body.attachment?.mimeType) {
      res.status(400).json({ error: 'An image file upload is required for Image Understanding.' });
      return;
    }
    if (!ai) {
      res.status(403).json({ error: 'GEMINI_API_KEY not configured on server.' });
      return;
    }
    const primaryId =
      body.modelId === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
    const attemptIds =
      primaryId === 'gemini-4-hydrogen'
        ? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']
        : ['gemini-3.5-flash-lite'];
    let lastSanitized = { status: 502, userMessage: 'Vision analysis failed.' };

    for (let i = 0; i < attemptIds.length; i++) {
      const modelId = attemptIds[i];
      const started = Date.now();
      try {
        const result = await runGoogleGenerate({
          modelId,
          prompt:
            body.prompt?.trim() ||
            'Analyze this image thoroughly: describe the main subject, visual details, text/OCR content, lighting, and context.',
          attachment: body.attachment,
        });
        res.json({
          text: result.text,
          provider: 'google',
          modelId,
          latencyMs: Date.now() - started,
        });
        return;
      } catch (err) {
        const errObj = err as { status?: number; message?: string };
        const sanitized = sanitizeProviderError(
          errObj.status ?? 500,
          errObj.message ?? String(err)
        );
        lastSanitized = sanitized;
        const canFallback =
          sanitized.code === 'rate_limited' ||
          sanitized.code === 'transient' ||
          sanitized.code === 'timeout';
        if (!canFallback || i === attemptIds.length - 1) {
          break;
        }
      }
    }
    res.status(lastSanitized.status).json({ error: lastSanitized.userMessage });
  });

  app.post('/api/studio/tts', async (req, res) => {
    const body = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
      modelId?: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
    };
    if (!body.text?.trim()) {
      res.status(400).json({ error: 'Text input is required for voice generation.' });
      return;
    }
    if (!ttsAi) {
      res.status(403).json({ error: 'GEMINI_API_KEY not configured on server.' });
      return;
    }

    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const voiceName = allowedVoices.includes(body.voiceName || '') ? body.voiceName! : 'Kore';
    const modelId =
      body.modelId === 'gemini-3.8-flash-tts'
        ? 'gemini-3.8-flash-tts'
        : 'gemini-3.8-flash-lite-tts';

    const started = Date.now();
    try {
      const partPayload: { text: string; speechMetadata?: { style: string } } = {
        text: body.text.trim().slice(0, 4000),
      };
      if (body.style?.trim()) {
        partPayload.speechMetadata = { style: body.style.trim().slice(0, 160) };
      }
      const response = await ttsAi.models.generateContent({
        model: modelId,
        contents: [{ role: 'user', parts: [partPayload] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? '';
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio data.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName,
        modelId,
        provider: 'google',
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      const errObj = err as { status?: number; message?: string };
      const sanitized = sanitizeProviderError(
        errObj.status ?? 500,
        errObj.message ?? String(err)
      );
      res.status(sanitized.status).json({ error: sanitized.userMessage });
    }
  });

  app.post('/api/studio/stt', async (req, res) => {
    const body = req.body as {
      attachment?: ChatAttachment;
      languageHint?: string;
    };
    if (!body.attachment?.base64Data || !body.attachment?.mimeType) {
      res.status(400).json({ error: 'Audio recording or file upload is required.' });
      return;
    }
    if (!ttsAi) {
      res.status(403).json({ error: 'GEMINI_API_KEY not configured on server.' });
      return;
    }
    const attemptModels = ['gemini-3.5-transcribe', 'gemini-3.5-flash-lite'] as const;
    let lastErr = { status: 502, userMessage: 'Transcription failed.' };

    for (let i = 0; i < attemptModels.length; i++) {
      const modelId = attemptModels[i];
      const started = Date.now();
      try {
        const response = await ttsAi.models.generateContent({
          model: modelId,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: body.attachment.mimeType,
                  data: body.attachment.base64Data,
                },
              },
              {
                text: body.languageHint?.trim()
                  ? `Transcribe this audio accurately. Language context: ${body.languageHint.trim()}. Include speaker breaks if clear.`
                  : 'Transcribe this audio accurately with clean punctuation.',
              },
            ],
          },
        });
        res.json({
          text: response.text ?? '',
          provider: 'google',
          modelId,
          latencyMs: Date.now() - started,
        });
        return;
      } catch (err) {
        const errObj = err as { status?: number; message?: string };
        lastErr = sanitizeProviderError(errObj.status ?? 500, errObj.message ?? String(err));
        if (i === attemptModels.length - 1) break;
      }
    }
    res.status(lastErr.status).json({ error: lastErr.userMessage });
  });

  app.post('/api/studio/image', async (req, res) => {
    const body = req.body as { prompt?: string; aspectRatio?: string };
    if (!body.prompt?.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    if (platformConfig.freeModeOnly || !platformConfig.allowPaidIntegrations) {
      res.status(403).json({
        error:
          'Free Mode is active: Raster AI Image Generation (gemini-3.1-flash-lite-image / Nano Banana 3) requires a billing-enabled Paid API Key and Admin Paid Mode enablement.',
        requiresPaidMode: true,
      });
      return;
    }
    if (!ai) {
      res.status(403).json({ error: 'GEMINI_API_KEY not configured on server.' });
      return;
    }
    const allowedAspects = ['1:1', '16:9', '9:16', '4:3', '3:4'];
    const aspectRatio = allowedAspects.includes(body.aspectRatio || '')
      ? body.aspectRatio!
      : '1:1';
    const started = Date.now();
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: { parts: [{ text: body.prompt.trim() }] },
        config: { imageConfig: { aspectRatio } },
      });
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          res.json({
            imageDataUrl: `data:${mime};base64,${part.inlineData.data}`,
            modelId: 'gemini-3.1-flash-lite-image',
            provider: 'google',
            latencyMs: Date.now() - started,
          });
          return;
        }
      }
      res.status(502).json({ error: 'Image model returned no image data.' });
    } catch (err) {
      const errObj = err as { status?: number; message?: string };
      const sanitized = sanitizeProviderError(
        errObj.status ?? 500,
        errObj.message ?? String(err)
      );
      res.status(sanitized.status).json({ error: sanitized.userMessage });
    }
  });

  app.post('/api/studio/video', async (req, res) => {
    const body = req.body as {
      provider?: VideoProviderId;
      prompt?: string;
      aspectRatio?: string;
    };
    const envMap: Record<VideoProviderId, { name: string; env: string }> = {
      kling: { name: 'Kling AI', env: 'KLING_API_KEY' },
      hailuo: { name: 'Hailuo AI / MiniMax', env: 'HAILUO_API_KEY' },
      luma: { name: 'Luma Dream Machine', env: 'LUMA_API_KEY' },
      runway: { name: 'Runway Gen-3 / Gen-4', env: 'RUNWAY_API_KEY' },
      pika: { name: 'Pika', env: 'PIKA_API_KEY' },
      pixverse: { name: 'PixVerse', env: 'PIXVERSE_API_KEY' },
    };
    const info = body.provider ? envMap[body.provider] : undefined;
    if (!info) {
      res.status(400).json({ error: 'Valid video provider is required.' });
      return;
    }
    const key = process.env[info.env]?.trim();
    if (!key) {
      res.status(403).json({
        error: `${info.name} is not connected: add ${info.env} in server secrets and enable Paid Integrations in Admin Console.`,
        requiresApiKey: info.env,
        requiresPaidCredits: true,
      });
      return;
    }
    if (platformConfig.freeModeOnly || !platformConfig.allowPaidIntegrations) {
      res.status(403).json({
        error: `Free Mode is active: ${info.name} requires Paid Mode enabled by Administrator.`,
        requiresPaidMode: true,
      });
      return;
    }
    if (body.provider === 'luma') {
      try {
        const resp = await fetch('https://api.lumalabs.ai/dream-machine/v1/generations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            prompt: body.prompt || '',
            aspect_ratio: body.aspectRatio || '16:9',
          }),
        });
        const data = await resp.json();
        res.status(resp.status).json(data);
        return;
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
        return;
      }
    }
    res.status(501).json({
      error: `${info.name} API key detected, please verify provider endpoint credentials and credit balance in your ${info.name} developer portal.`,
    });
  });

  app.post('/api/studio/avatar', async (req, res) => {
    const body = req.body as {
      provider?: AvatarProviderId;
      script?: string;
    };
    const envMap: Record<AvatarProviderId, { name: string; env: string }> = {
      vidnoz: { name: 'Vidnoz AI', env: 'VIDNOZ_API_KEY' },
      heygen: { name: 'HeyGen', env: 'HEYGEN_API_KEY' },
      did: { name: 'D-ID', env: 'DID_API_KEY' },
    };
    const info = body.provider ? envMap[body.provider] : undefined;
    if (!info) {
      res.status(400).json({ error: 'Valid avatar provider is required.' });
      return;
    }
    const key = process.env[info.env]?.trim();
    if (!key) {
      res.status(403).json({
        error: `${info.name} is not connected: add ${info.env} in server secrets and enable Paid Integrations in Admin Console.`,
        requiresApiKey: info.env,
        requiresPaidCredits: true,
      });
      return;
    }
    if (platformConfig.freeModeOnly || !platformConfig.allowPaidIntegrations) {
      res.status(403).json({
        error: `Free Mode is active: ${info.name} video rendering requires Paid Mode enabled by Administrator.`,
        requiresPaidMode: true,
      });
      return;
    }
    res.status(501).json({
      error: `${info.name} API key detected; verify active avatar ID and studio credit quota on your ${info.name} account.`,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAKVO AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SAKVO AI server:', err);
  process.exit(1);
});
