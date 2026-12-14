import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ProviderId, ProviderTestResult } from '../shared/types';

export const AdminRegistryView: React.FC = () => {
  const {
    providers,
    models,
    usageLogs,
    platformConfig,
    isAdmin,
    user,
    refreshRegistry,
    testModel,
    updateAdminPlatformMode,
    registryLoading,
  } = useApp();

  const [testResults, setTestResults] = useState<Record<string, ProviderTestResult>>({});
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);

  const runLiveTest = async (providerId: ProviderId, modelId: string) => {
    setTestingKey(providerId);
    const res = await testModel(providerId, modelId);
    setTestResults((prev) => ({ ...prev, [providerId]: res }));
    setTestingKey(null);
  };

  const runAllConnectedTests = async () => {
    const targets: Array<{ provider: ProviderId; modelId: string }> = [];
    for (const p of providers) {
      if (p.category !== 'llm' || !p.connected) continue;
      const firstModel = models.find(
        (m) => m.provider === p.id && m.connected && (!platformConfig.freeModeOnly || m.accessTier === 'free')
      );
      if (firstModel) {
        targets.push({ provider: p.id as ProviderId, modelId: firstModel.id });
      }
    }
    for (const t of targets) {
      await runLiveTest(t.provider, t.modelId);
    }
  };

  const handleToggleFreeMode = async () => {
    setAdminMsg(null);
    const nextFreeMode = !platformConfig.freeModeOnly;
    const res = await updateAdminPlatformMode(nextFreeMode);
    if (!res.ok) {
      setAdminMsg(res.error || 'Failed to update platform mode.');
    } else {
      setAdminMsg(
        nextFreeMode
          ? 'Free Mode enforced: paid integrations disabled.'
          : 'Admin Paid Mode unlocked for configured keys.'
      );
    }
  };

  return (
    <div className="space-y-8">
      {/* Admin & Free Mode Governance */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {platformConfig.freeModeOnly ? (
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-500" />
            )}
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Provider Registry &amp; Admin Console
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {platformConfig.freeModeOnly
              ? 'Free Mode is locked ON by default. Paid API keys and credits remain disabled unless unlocked by verified Administrator.'
              : 'Paid integrations unlocked by Administrator. Free Mode fallback restrictions lifted for configured keys.'}
          </p>
          {adminMsg && (
            <p className="mt-2 text-xs font-medium text-blue-600 dark:text-blue-400">
              {adminMsg}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshRegistry(true)}
            disabled={registryLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${registryLoading ? 'animate-spin' : ''}`} />
            Refresh Registry
          </button>

          <button
            type="button"
            onClick={() => void runAllConnectedTests()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            Test Connected APIs
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => void handleToggleFreeMode()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              {platformConfig.freeModeOnly ? 'Unlock Paid Mode' : 'Enforce Free Mode'}
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400 px-2">
              {user ? 'Standard Account (Read-Only Admin)' : 'Sign in as Admin to unlock Paid Mode'}
            </span>
          )}
        </div>
      </section>

      {/* Provider Health Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Live Integration Health &amp; Secret Status
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {providers.length} Integrations
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#081022]">
                <th className="py-3 px-4 font-medium">Provider</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Server Key</th>
                <th className="py-3 px-4 font-medium text-right">Latency</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {providers.map((p) => {
                const liveRes = testResults[p.id];
                const defaultModel = models.find(
                  (m) =>
                    m.provider === p.id &&
                    m.connected &&
                    (!platformConfig.freeModeOnly || m.accessTier === 'free')
                );
                return (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      <div>{p.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                        {liveRes ? liveRes.message : p.statusMessage}
                      </div>
                    </td>
                    <td className="py-3 px-4 uppercase text-[11px] text-slate-500 dark:text-slate-400">
                      {p.category}
                    </td>
                    <td className="py-3 px-4">
                      {p.connected ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <WifiOff className="w-3.5 h-3.5" />
                          {p.configured ? 'Gated (Free Mode)' : 'Unconfigured'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {p.envVarName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {liveRes
                        ? `${liveRes.latencyMs}ms`
                        : p.latencyMs !== null
                          ? `${p.latencyMs}ms`
                          : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {p.category === 'llm' && p.connected && defaultModel ? (
                        <button
                          type="button"
                          onClick={() => void runLiveTest(p.id as ProviderId, defaultModel.id)}
                          disabled={testingKey === p.id}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {testingKey === p.id ? 'Testing...' : 'Live Test'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Requires Key</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Usage Telemetry Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Usage Tracking &amp; Latency Log
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {usageLogs.length} Events
          </span>
        </div>

        {usageLogs.length === 0 ? (
          <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
            No API requests recorded in this session yet. Send a chat or run a studio to record real latency and quota metrics.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#081022]">
                  <th className="py-3 px-4 font-medium">Studio / Mode</th>
                  <th className="py-3 px-4 font-medium">Provider</th>
                  <th className="py-3 px-4 font-medium">Model ID</th>
                  <th className="py-3 px-4 font-medium">Tier</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {usageLogs.slice(0, 20).map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">{u.studioType}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{u.provider}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {u.modelId}
                    </td>
                    <td className="py-2.5 px-4">{u.freeTier ? 'Free' : 'Paid'}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={
                          u.status === 'success'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {u.latencyMs}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
