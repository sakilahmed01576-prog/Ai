export type ProviderId =
  | 'google'
  | 'openrouter'
  | 'groq'
  | 'deepseek'
  | 'qwen'
  | 'openai'
  | 'anthropic';

export type RouterMode = 'auto' | 'fast' | 'advanced' | 'coding' | 'vision';

export type ModelCapability =
  | 'chat'
  | 'streaming'
  | 'vision'
  | 'coding'
  | 'reasoning'
  | 'audio'
  | 'search'
  | 'image';

export interface ModelRegistryEntry {
  id: string;
  name: string;
  provider: ProviderId;
  providerLabel: string;
  accessTier: 'free' | 'paid';
  connected: boolean;
  capabilities: ModelCapability[];
  contextWindow?: number;
  avgLatencyMs: number | null;
  quotaNote: string;
  reasonUnavailable?: string;
}

export interface ProviderStatus {
  id: string;
  name: string;
  category: 'llm' | 'video' | 'avatar';
  configured: boolean;
  connected: boolean;
  freeTierAvailable: boolean;
  paidRequired: boolean;
  modelsCount: number;
  latencyMs: number | null;
  rateLimitNote: string;
  envVarName: string;
  statusMessage: string;
  lastTestedAt: string | null;
}

export type VideoProviderId =
  | 'kling'
  | 'hailuo'
  | 'luma'
  | 'runway'
  | 'pika'
  | 'pixverse';

export type AvatarProviderId = 'vidnoz' | 'heygen' | 'did';

export type StudioId =
  | 'image-gen'
  | 'image-understand'
  | 'voice-gen'
  | 'stt'
  | 'coding'
  | 'document'
  | 'pdf'
  | 'research'
  | 'translator'
  | 'study'
  | 'social'
  | 'shorts'
  | 'reels'
  | 'google-flow';

export interface ProviderTestResult {
  provider: string;
  modelId: string;
  ok: boolean;
  latencyMs: number;
  statusCode: number;
  message: string;
  sampleOutput?: string;
  testedAt: string;
}

export interface GroundingLink {
  title: string;
  uri: string;
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
}

export interface ChatMessageRecord {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: string;
  modelId?: string;
  latencyMs?: number;
  groundingLinks?: GroundingLink[];
  createdAt: string;
}

export interface ChatThreadRecord {
  id: string;
  title: string;
  provider: string;
  modelId: string;
  mode: RouterMode;
  messageCount: number;
  updatedAt: string;
}

export interface StudioProjectRecord {
  id: string;
  studioType: string;
  title: string;
  prompt: string;
  output: string;
  provider: string;
  modelId: string;
  updatedAt: string;
}

export interface UsageLogRecord {
  id: string;
  provider: string;
  modelId: string;
  studioType: string;
  latencyMs: number;
  freeTier: boolean;
  status: 'success' | 'error' | 'rate_limited';
  createdAt: string;
}
