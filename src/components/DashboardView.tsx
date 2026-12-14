import React from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Code2,
  Film,
  FileText,
  Globe,
  Image,
  Languages,
  MessageSquare,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { StudioId } from '../shared/types';

const QUICK_STUDIOS: Array<{
  id: StudioId;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'coding', title: 'Coding Assistant', desc: 'Architecture, debugging, and production code', icon: Code2 },
  { id: 'research', title: 'Research Assistant', desc: 'Live Google Search grounded synthesis', icon: Globe },
  { id: 'pdf', title: 'PDF Analysis', desc: 'Upload PDFs for structured Q&A and extraction', icon: FileText },
  { id: 'voice-gen', title: 'AI Voice Generation', desc: 'Playable & downloadable WAV speech synthesis', icon: Volume2 },
  { id: 'stt', title: 'Speech-to-Text', desc: 'Transcribe voice recordings or audio files', icon: Mic },
  { id: 'image-understand', title: 'Image Understanding', desc: 'Multimodal vision OCR and scene breakdown', icon: Image },
  { id: 'translator', title: 'Translator', desc: 'Natural multi-language translation with tone', icon: Languages },
  { id: 'google-flow', title: 'Google Flow Prompts', desc: 'Frame-accurate Veo & Flow cinematography prompts', icon: Sparkles },
];

export const DashboardView: React.FC = () => {
  const {
    setActiveSection,
    setActiveStudioId,
    providers,
    models,
    platformConfig,
    chats,
    projects,
    usageLogs,
    setModelSelectorOpen,
  } = useApp();

  const connectedProviders = providers.filter((p) => p.connected);
  const freeConnectedModels = models.filter((m) => m.connected && m.accessTier === 'free');
  const openRouterDiscovered = models.filter((m) => m.provider === 'openrouter').length;

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                Built by Sakil Ahmed
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                SAKVO AI — Your World. Your Intelligence.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Unified multi-provider AI chat, live-grounded research, multimodal voice &amp; vision studios, and cinema-grade video &amp; avatar production planning—running Free Mode by default with zero hidden charges.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveSection('chat')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white transition-all whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-4 h-4" />
                Open AI Chat
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('studios')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Explore All 14 Studios
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setModelSelectorOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors whitespace-nowrap shrink-0"
              >
                <Bot className="w-4 h-4" />
                Select Model
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full">
            <img
              src="/src/assets/images/sakvo_hero_visual_1797248161057.jpg"
              alt="SAKVO AI neural architecture visual"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060B18]/80 via-[#060B18]/20 to-transparent lg:bg-gradient-to-r lg:from-[#0C152B] lg:via-transparent lg:to-transparent pointer-events-none" />
          </div>
        </div>
      </section>

      {/* Live Status Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Access Policy</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
            {platformConfig.freeModeOnly ? 'Free Mode Active' : 'Admin Paid Mode'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {platformConfig.freeModeOnly ? 'Zero paid API fallback' : 'Paid providers unlocked'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Connected Free Models</span>
            <CheckCircle2 className="w-4 h-4 text-blue-500" />
          </div>
          <p className="mt-2 font-display text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {freeConnectedModels.length} Models
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {connectedProviders.length} active · {openRouterDiscovered} OpenRouter :free indexed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Saved Workspace</div>
          <p className="mt-2 font-display text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {chats.length} Chats · {projects.length} Projects
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Persistent history synced
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Recorded Requests</div>
          <p className="mt-2 font-display text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {usageLogs.length} Runs
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Real measured API telemetry
          </p>
        </div>
      </section>

      {/* Specialized Creative & Productivity Studios */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              AI Studios &amp; Production Suites
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Launch specialized tools backed by real server-side APIs
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection('video')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Film className="w-3.5 h-3.5 text-blue-500" />
              Video Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('avatar')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <UserCheck className="w-3.5 h-3.5 text-violet-500" />
              Avatar Studio
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {QUICK_STUDIOS.map((st) => {
            const Icon = st.icon;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setActiveStudioId(st.id);
                  setActiveSection('studios');
                }}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-4 hover:border-blue-500/60 transition-colors group"
              >
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {st.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {st.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Saved Studio Projects */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Recent Saved Projects
          </h2>
          <button
            type="button"
            onClick={() => setActiveSection('studios')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Open Studios
          </button>
        </div>

        {projects.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No saved studio outputs yet. Run any studio (Coding, Research, PDF, Voice, Video Plan) and click Save Project to keep it here.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {projects.slice(0, 5).map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {p.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {p.studioType} · {p.provider} · <span className="font-mono">{p.modelId}</span>
                  </p>
                </div>
                <span className="text-xs text-slate-400 tabular-nums shrink-0">
                  {new Date(p.updatedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
