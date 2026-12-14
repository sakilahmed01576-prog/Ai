import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Camera,
  Download,
  Film,
  Lock,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatAttachment, VideoProviderId } from '../shared/types';

const CAMERA_MOVEMENTS = [
  'Slow Anamorphic Dolly In',
  'Orbital 180-Degree Arc',
  'Low-Angle Tracking Shot',
  'Aerial Crane Reveal',
  'Handheld Documentary Follow',
  'Static Locked Tripod',
];

const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '21:9', '4:5'];

export const VideoStudioView: React.FC = () => {
  const { providers, saveStudioProject, projects, recordUsage } = useApp();
  const videoProviders = providers.filter((p) => p.category === 'video');

  const [mode, setMode] = useState<'text-to-video' | 'image-to-video'>('text-to-video');
  const [concept, setConcept] = useState('');
  const [characterNotes, setCharacterNotes] = useState('');
  const [camera, setCamera] = useState(CAMERA_MOVEMENTS[0]);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [selectedProvider, setSelectedProvider] = useState<VideoProviderId>('runway');
  const [refImage, setRefImage] = useState<ChatAttachment | null>(null);

  const [planOutput, setPlanOutput] = useState('');
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [renderStatus, setRenderStatus] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const videoHistory = projects.filter((p) => p.studioType === 'video-plan');

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      setRefImage({
        name: file.name,
        mimeType: file.type || 'image/png',
        base64Data: res.includes(',') ? res.split(',')[1] : res,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleGeneratePlan = async () => {
    if (!concept.trim() || loadingPlan) return;
    setLoadingPlan(true);
    setRenderStatus(null);
    setSavedFlag(false);
    try {
      const resp = await fetch('/api/studio/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioId: 'video-plan',
          prompt: concept.trim(),
          extraContext: [
            `Workflow: ${mode}`,
            `Target Provider: ${selectedProvider}`,
            `Camera Movement: ${camera}`,
            `Aspect Ratio: ${aspectRatio}`,
            characterNotes.trim() ? `Character Consistency Sheet: ${characterNotes.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          attachment: mode === 'image-to-video' ? refImage : undefined,
        }),
      });
      const data = (await resp.json()) as {
        text?: string;
        error?: string;
        provider?: string;
        modelId?: string;
        latencyMs?: number;
      };
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      setPlanOutput(data.text || '');
      await recordUsage({
        provider: data.provider || 'google',
        modelId: data.modelId || 'gemini-4-hydrogen',
        studioType: 'video-plan',
        latencyMs: data.latencyMs || 0,
        freeTier: true,
        status: 'success',
      });
    } catch (err) {
      setRenderStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleDispatchRender = async (providerId: VideoProviderId) => {
    setRenderStatus(null);
    try {
      const resp = await fetch('/api/studio/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerId,
          prompt: concept.trim() || planOutput.slice(0, 500),
          aspectRatio,
        }),
      });
      const data = (await resp.json()) as { error?: string; id?: string; state?: string };
      if (!resp.ok) {
        setRenderStatus(data.error || `Provider returned HTTP ${resp.status}`);
      } else {
        setRenderStatus(`Job submitted (${data.id || 'pending'}): ${data.state || 'queued'}`);
      }
    } catch (err) {
      setRenderStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSavePlan = async () => {
    if (!planOutput) return;
    await saveStudioProject({
      studioType: 'video-plan',
      title: `Video Plan (${aspectRatio}): ${concept.slice(0, 50)}`,
      prompt: concept,
      output: planOutput,
      provider: 'google',
      modelId: 'gemini-4-hydrogen',
    });
    setSavedFlag(true);
  };

  const handleDownloadBrief = () => {
    if (!planOutput) return;
    const blob = new Blob([planOutput], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sakvo-video-plan-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Studio Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              AI Video Studio
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Plan cinematic scenes, camera trajectories, and character consistency sheets with connected free AI models, and connect official video rendering engines when API keys and credits are configured.
            </p>
          </div>
          <div className="lg:col-span-5 min-h-[180px]">
            <img
              src="/src/assets/images/sakvo_video_studio_1797248161417.jpg"
              alt="SAKVO AI cinema camera studio"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 6 Separate Video Provider Integration Cards */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Video Generation Engines
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videoProviders.map((vp) => (
            <div
              key={vp.id}
              className={`rounded-xl border p-4 bg-white dark:bg-[#0C152B] flex flex-col justify-between transition-colors ${
                selectedProvider === vp.id
                  ? 'border-blue-500'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {vp.name}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      vp.connected
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    {vp.connected ? 'Connected' : 'Setup Required'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {vp.statusMessage}
                </p>
                <p className="mt-1 text-[11px] font-mono text-slate-400">
                  Secret: {vp.envVarName}
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedProvider(vp.id as VideoProviderId)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Target in Planner
                </button>
                <button
                  type="button"
                  onClick={() => void handleDispatchRender(vp.id as VideoProviderId)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                >
                  Generate Video
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {renderStatus && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{renderStatus}</span>
        </div>
      )}

      {/* Real Working Scene & Prompt Planner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 space-y-4">
          <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#081022]">
            {(['text-to-video', 'image-to-video'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMode(tab)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  mode === tab
                    ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab === 'text-to-video' ? 'Text-to-Video' : 'Image-to-Video'}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Scene Concept &amp; Action
            </label>
            <textarea
              rows={3}
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder="Describe the scene, lighting, mood, and action beats..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          {mode === 'image-to-video' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Reference Frame
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
                <Upload className="w-4 h-4" />
                {refImage ? refImage.name : 'Upload keyframe image'}
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5" />
                  Camera Movement
                </span>
              </label>
              <select
                value={camera}
                onChange={(e) => setCamera(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {CAMERA_MOVEMENTS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Aspect Ratio
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {ASPECT_RATIOS.map((ar) => (
                  <option key={ar} value={ar}>
                    {ar}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Character Consistency Sheet (Optional)
            </label>
            <input
              type="text"
              value={characterNotes}
              onChange={(e) => setCharacterNotes(e.target.value)}
              placeholder="Wardrobe, age, hair, recurring props..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleGeneratePlan()}
            disabled={loadingPlan || !concept.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white transition-all"
          >
            <Sparkles className="w-4 h-4" />
            {loadingPlan ? 'Building Scene Plan...' : 'Generate Scene Plan & Prompts'}
          </button>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-500" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Scene Plan &amp; Prompt Sheet
              </h3>
            </div>
            {planOutput && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSavePlan()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savedFlag ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBrief}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .md
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 pt-4 overflow-y-auto min-h-[260px]">
            {planOutput ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{planOutput}</ReactMarkdown>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Enter your concept and click Generate Scene Plan &amp; Prompts to create a structured shot list, camera choreography, and engine-ready prompts.
              </p>
            )}
          </div>

          {videoHistory.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Saved Video Plans ({videoHistory.length})
              </h4>
              <div className="space-y-1.5">
                {videoHistory.slice(0, 4).map((vh) => (
                  <button
                    key={vh.id}
                    type="button"
                    onClick={() => setPlanOutput(vh.output)}
                    className="w-full text-left text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#081022] hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors truncate"
                  >
                    {vh.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
