import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ModelRegistryEntry, ProviderId, RouterMode } from '../shared/types';

const MODES: Array<{ id: RouterMode; label: string; hint: string }> = [
  { id: 'auto', label: 'Auto Mode', hint: 'Balanced intelligence & latency' },
  { id: 'fast', label: 'Fast Mode', hint: 'Lowest latency free models' },
  { id: 'advanced', label: 'Advanced Mode', hint: 'Deep reasoning models' },
  { id: 'coding', label: 'Coding Mode', hint: 'Code generation & debugging' },
  { id: 'vision', label: 'Vision Mode', hint: 'Multimodal image input' },
];

const PROVIDERS: Array<{ id: 'all' | ProviderId; label: string }> = [
  { id: 'all', label: 'All Providers' },
  { id: 'google', label: 'Google Gemini' },
  { id: 'openrouter', label: 'OpenRouter :free' },
  { id: 'groq', label: 'Groq' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'qwen', label: 'Qwen' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic' },
];

export const ModelSelectorModal: React.FC = () => {
  const {
    isModelSelectorOpen,
    setModelSelectorOpen,
    models,
    providers,
    routerMode,
    setRouterMode,
    selectedModelId,
    setSelectedModelId,
    platformConfig,
    refreshRegistry,
    testModel,
    registryLoading,
  } = useApp();

  const [providerFilter, setProviderFilter] = useState<'all' | ProviderId>('all');
  const [search, setSearch] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testFeedback, setTestFeedback] = useState<Record<string, string>>({});

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((m) => {
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.id.toLowerCase().includes(q) && !m.providerLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [models, providerFilter, search]);

  if (!isModelSelectorOpen) return null;

  const handleTest = async (m: ModelRegistryEntry) => {
    setTestingId(m.id);
    const res = await testModel(m.provider, m.id);
    setTestFeedback((prev) => ({
      ...prev,
      [m.id]: res.ok
        ? `Verified in ${res.latencyMs}ms (${res.sampleOutput || 'OK'})`
        : res.message,
    }));
    setTestingId(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SAKVO AI Model Selector"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-semibold">AI Model Selector & Smart Router</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {platformConfig.freeModeOnly
                ? 'Free Mode Active · Only verified connected free-tier models are selectable'
                : 'Admin Paid Mode Enabled · Free and configured paid models available'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshRegistry(true)}
              disabled={registryLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${registryLoading ? 'animate-spin' : ''}`} />
              Sync Catalog
            </button>
            <button
              type="button"
              onClick={() => setModelSelectorOpen(false)}
              aria-label="Close model selector"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/60 dark:bg-[#081022]">
          <div className="flex flex-wrap items-center gap-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setRouterMode(m.id)}
                title={m.hint}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  routerMode === m.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-[#0C152B] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-blue-500/50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {PROVIDERS.map((p) => {
                const status = providers.find((ps) => ps.id === p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProviderFilter(p.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      providerFilter === p.id
                        ? 'bg-slate-900 text-white dark:bg-blue-500/20 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {p.label}
                    {status ? ` (${status.modelsCount})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search model ID or name..."
                aria-label="Search models"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C152B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
          {filteredModels.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No models match the active filter. Check provider API key status in Admin Console.
            </div>
          ) : (
            filteredModels.map((m) => {
              const isBlockedPaid = m.accessTier === 'paid' && platformConfig.freeModeOnly;
              const selectable = m.connected && !isBlockedPaid && m.capabilities.includes('chat');
              const isSelected = selectedModelId === m.id;
              const feedback = testFeedback[m.id];

              return (
                <div
                  key={`${m.provider}:${m.id}`}
                  className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isSelected ? 'bg-blue-500/8 dark:bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                        {m.name}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                        {m.providerLabel}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-medium ${
                          m.accessTier === 'free'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {m.accessTier === 'free' ? 'Free Tier' : 'Paid API'}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <code className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {m.id}
                      </code>
                      <span aria-hidden="true">·</span>
                      <span>{m.capabilities.join(', ')}</span>
                      {m.contextWindow ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {Math.round(m.contextWindow / 1000)}k ctx
                          </span>
                        </>
                      ) : null}
                      {m.avgLatencyMs !== null ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {m.avgLatencyMs}ms
                          </span>
                        </>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      {m.connected && !isBlockedPaid ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Connected
                        </span>
                      ) : isBlockedPaid ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <Lock className="w-3.5 h-3.5" />
                          Locked in Free Mode
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <WifiOff className="w-3.5 h-3.5" />
                          {m.reasonUnavailable || 'Not connected'}
                        </span>
                      )}
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {feedback || m.quotaNote}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {m.connected && !isBlockedPaid && m.capabilities.includes('chat') && (
                      <button
                        type="button"
                        onClick={() => void handleTest(m)}
                        disabled={testingId === m.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        {testingId === m.id ? 'Testing...' : 'Test'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!selectable}
                      onClick={() => {
                        setSelectedModelId(m.id);
                        setModelSelectorOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : selectable
                            ? 'bg-slate-900 dark:bg-blue-600/20 text-white dark:text-blue-300 hover:bg-slate-800 dark:hover:bg-blue-600 dark:hover:text-white'
                            : 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          Active
                        </>
                      ) : selectable ? (
                        <>
                          <Cpu className="w-3.5 h-3.5" />
                          Select
                        </>
                      ) : (
                        'Unavailable'
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
