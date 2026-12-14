import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Check,
  Copy,
  Cpu,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatAttachment, ChatMessageRecord, RouterMode } from '../shared/types';

const ROUTER_MODES: Array<{ id: RouterMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'fast', label: 'Fast' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'coding', label: 'Coding' },
  { id: 'vision', label: 'Vision' },
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const ChatView: React.FC = () => {
  const {
    models,
    routerMode,
    setRouterMode,
    selectedModelId,
    manualModelLocked,
    setModelSelectorOpen,
    chats,
    activeChatId,
    setActiveChatId,
    messages,
    createChatThread,
    appendChatMessages,
    deleteChatThread,
    recordUsage,
  } = useApp();

  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingMeta, setStreamingMeta] = useState<{
    providerLabel?: string;
    modelId?: string;
    reason?: string;
  }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeModel = models.find((m) => m.id === selectedModelId) || models.find((m) => m.connected);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('Attachment must be 8 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setAttachment({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data: base64,
      });
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || streaming) return;

    setErrorMsg(null);
    setStreaming(true);
    setStreamingText('');
    setStreamingMeta({});

    const usedModelId = activeModel?.id || 'gemini-4-hydrogen';
    const usedProvider = activeModel?.provider || 'google';

    let threadId = activeChatId;
    if (!threadId) {
      threadId = await createChatThread(
        trimmed.slice(0, 64),
        usedModelId,
        usedProvider,
        routerMode
      );
    }

    const userMsg: ChatMessageRecord = {
      id: makeId('msg'),
      role: 'user',
      content: attachment ? `${trimmed}\n\n[Attached: ${attachment.name}]` : trimmed,
      createdAt: new Date().toISOString(),
    };

    const historyPayload = [
      ...messages.slice(-14).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: trimmed },
    ];

    setInput('');
    const currentAttachment = attachment;
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    let resolvedProvider: string = usedProvider;
    let resolvedModel = usedModelId;
    let resolvedLatency = 0;
    let accumulated = '';

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyPayload,
          mode: routerMode,
          modelId: manualModelLocked ? selectedModelId : undefined,
          attachment: currentAttachment,
          stream: true,
        }),
      });

      if (!resp.ok || !resp.body) {
        const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Request failed (HTTP ${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          const eventLine = lines.find((l) => l.startsWith('event:'));
          const dataLine = lines.find((l) => l.startsWith('data:'));
          if (!dataLine) continue;

          const eventType = eventLine ? eventLine.slice(6).trim() : 'message';
          const payload = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;

          if (eventType === 'meta') {
            resolvedProvider = String(payload.provider || usedProvider);
            resolvedModel = String(payload.modelId || usedModelId);
            setStreamingMeta({
              providerLabel: String(payload.providerLabel || resolvedProvider),
              modelId: resolvedModel,
              reason: String(payload.reason || ''),
            });
          } else if (eventType === 'chunk') {
            const delta = String(payload.text || '');
            accumulated += delta;
            setStreamingText(accumulated);
          } else if (eventType === 'done') {
            resolvedLatency = Number(payload.latencyMs || 0);
            resolvedProvider = String(payload.provider || resolvedProvider);
            resolvedModel = String(payload.modelId || resolvedModel);
          } else if (eventType === 'error') {
            throw new Error(String(payload.error || 'Streaming failed'));
          }
        }
      }

      const assistantMsg: ChatMessageRecord = {
        id: makeId('msg'),
        role: 'assistant',
        content: accumulated || 'No output returned by model.',
        provider: resolvedProvider,
        modelId: resolvedModel,
        latencyMs: resolvedLatency,
        createdAt: new Date().toISOString(),
      };

      await appendChatMessages(
        threadId,
        [userMsg, assistantMsg],
        resolvedModel,
        resolvedProvider,
        routerMode
      );

      await recordUsage({
        provider: resolvedProvider,
        modelId: resolvedModel,
        studioType: `chat-${routerMode}`,
        latencyMs: resolvedLatency,
        freeTier: true,
        status: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      await appendChatMessages(threadId, [userMsg], usedModelId, usedProvider, routerMode);
      await recordUsage({
        provider: resolvedProvider,
        modelId: resolvedModel,
        studioType: `chat-${routerMode}`,
        latencyMs: 0,
        freeTier: true,
        status: /quota|rate limit/i.test(msg) ? 'rate_limited' : 'error',
      });
    } finally {
      setStreaming(false);
      setStreamingText('');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-11rem)] min-h-[560px]">
      {/* Thread Sidebar */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Chat History
          </h2>
          <button
            type="button"
            onClick={() =>
              void createChatThread(
                'New Conversation',
                activeModel?.id || 'gemini-4-hydrogen',
                activeModel?.provider || 'google',
                routerMode
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/70">
          {chats.length === 0 ? (
            <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
              Start a conversation to save threads automatically.
            </p>
          ) : (
            chats.map((c) => (
              <div
                key={c.id}
                className={`p-3 flex items-center justify-between gap-2 transition-colors ${
                  activeChatId === c.id
                    ? 'bg-blue-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveChatId(c.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {c.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                    {c.modelId}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => void deleteChatThread(c.id)}
                  aria-label={`Delete chat ${c.title}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Area */}
      <section className="lg:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] flex flex-col overflow-hidden">
        {/* Top Router Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#081022]">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {ROUTER_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setRouterMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  routerMode === m.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setModelSelectorOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C152B] hover:border-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Cpu className="w-3.5 h-3.5 text-blue-500" />
            <span>{activeModel?.name || 'Select Model'}</span>
            <span className="font-mono text-[11px] text-slate-400">
              ({activeModel?.providerLabel || 'Router'})
            </span>
          </button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.length === 0 && !streaming && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                SAKVO Smart AI Chat
              </h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Currently routed via{' '}
                <span className="font-medium text-blue-600 dark:text-blue-400">
                  {activeModel?.name || 'Gemini 4 Flash'}
                </span>{' '}
                in Free Mode. Ask anything, paste code, or attach an image or PDF.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {[
                  'Explain transformer attention clearly',
                  'Write a TypeScript rate limiter with tests',
                  'Compare Gemini Flash vs Flash Lite for latency',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInput(sample)}
                    className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-[#111D38] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <div className="prose prose-sm dark:prose-invert max-w-none break-words">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                )}
              </div>

              {msg.role === 'assistant' && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  <span className="font-mono">{msg.modelId}</span>
                  {typeof msg.latencyMs === 'number' && msg.latencyMs > 0 ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-mono">{msg.latencyMs}ms</span>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-1"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ))}

          {streaming && (
            <div className="flex flex-col items-start">
              <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed bg-slate-100 dark:bg-[#111D38] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800">
                {streamingText ? (
                  <div className="prose prose-sm dark:prose-invert max-w-none break-words">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamingText}</ReactMarkdown>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Connecting to {streamingMeta.providerLabel || 'provider'}...
                  </span>
                )}
              </div>
              {streamingMeta.reason && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                  {streamingMeta.reason}
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setModelSelectorOpen(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
              >
                Switch Provider
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => void handleSend(e)}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#081022]"
        >
          {attachment && (
            <div className="mb-2 inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
              <span className="truncate max-w-xs">{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,text/*"
              onChange={handleFileChange}
              className="hidden"
              id="chat-file-upload"
            />
            <label
              htmlFor="chat-file-upload"
              title="Attach image or document"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C152B] text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer transition-colors shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </label>

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              rows={2}
              placeholder="Message SAKVO AI... (Enter to send, Shift+Enter for newline)"
              aria-label="Chat message input"
              className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C152B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />

            <button
              type="submit"
              disabled={streaming || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
