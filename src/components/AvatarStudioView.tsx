import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Download,
  Lock,
  Save,
  Sparkles,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AvatarProviderId } from '../shared/types';

const LANGUAGES = ['English', 'Bengali', 'Spanish', 'French', 'German', 'Arabic', 'Hindi', 'Japanese'];
const VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];

export const AvatarStudioView: React.FC = () => {
  const { providers, saveStudioProject, recordUsage } = useApp();
  const avatarProviders = providers.filter((p) => p.category === 'avatar');

  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState('English');
  const [voiceName, setVoiceName] = useState('Kore');
  const [scriptText, setScriptText] = useState('');
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [loadingScript, setLoadingScript] = useState(false);
  const [loadingVoice, setLoadingVoice] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const handleGenerateScriptAndSubtitles = async () => {
    if (!topic.trim() || loadingScript) return;
    setLoadingScript(true);
    setStatusNote(null);
    setSavedFlag(false);
    try {
      const resp = await fetch('/api/studio/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioId: 'avatar-script',
          prompt: topic.trim(),
          extraContext: `Language: ${language}\nInclude both: 1) Clean Spoken Presenter Script, and 2) Valid SRT Subtitles block.`,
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
      setScriptText(data.text || '');
      await recordUsage({
        provider: data.provider || 'google',
        modelId: data.modelId || 'gemini-4-hydrogen',
        studioType: 'avatar-script',
        latencyMs: data.latencyMs || 0,
        freeTier: true,
        status: 'success',
      });
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingScript(false);
    }
  };

  const handleGenerateVoiceover = async () => {
    const sourceText = (scriptText || topic).trim();
    if (!sourceText || loadingVoice) return;
    setLoadingVoice(true);
    setStatusNote(null);
    try {
      const resp = await fetch('/api/studio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText.slice(0, 1800),
          voiceName,
          style: `Clear talking presenter in ${language}`,
          modelId: 'gemini-3.8-flash-lite-tts',
        }),
      });
      const data = (await resp.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
        latencyMs?: number;
      };
      if (!resp.ok || !data.audioBase64) {
        throw new Error(data.error || `TTS failed (HTTP ${resp.status})`);
      }
      setAudioDataUrl(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      await recordUsage({
        provider: 'google',
        modelId: 'gemini-3.8-flash-lite-tts',
        studioType: 'avatar-voiceover',
        latencyMs: data.latencyMs || 0,
        freeTier: true,
        status: 'success',
      });
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingVoice(false);
    }
  };

  const handleRenderAvatar = async (providerId: AvatarProviderId) => {
    setStatusNote(null);
    try {
      const resp = await fetch('/api/studio/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerId,
          script: scriptText || topic,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      setStatusNote(data.error || `HTTP ${resp.status}`);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDownloadSrt = () => {
    if (!scriptText) return;
    const blob = new Blob([scriptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sakvo-avatar-script-${Date.now()}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              AI Avatar Studio
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Generate multilingual presenter scripts, SRT subtitles, and real downloadable WAV voiceovers via Gemini Speech—plus connect Vidnoz AI, HeyGen, or D-ID when authorized API keys are configured.
            </p>
          </div>
          <div className="lg:col-span-5 min-h-[180px]">
            <img
              src="/src/assets/images/sakvo_avatar_studio_1797248162220.jpg"
              alt="SAKVO AI avatar stage lighting setup"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Avatar Provider Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {avatarProviders.map((ap) => (
          <div
            key={ap.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-4 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {ap.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    ap.connected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  {ap.connected ? 'Connected' : 'Setup Required'}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {ap.statusMessage}
              </p>
              <p className="mt-1 text-[11px] font-mono text-slate-400">
                Secret: {ap.envVarName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRenderAvatar(ap.id as AvatarProviderId)}
              className="mt-4 w-full px-3 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              Render Talking Avatar
            </button>
          </div>
        ))}
      </section>

      {statusNote && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusNote}</span>
        </div>
      )}

      {/* Script, Subtitles & Voiceover Generator */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Presenter Topic or Raw Script
            </label>
            <textarea
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Write what your talking avatar should present..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Voiceover Persona
              </label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => void handleGenerateScriptAndSubtitles()}
              disabled={loadingScript || !topic.trim()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loadingScript ? 'Drafting...' : 'Script & Subtitles'}
            </button>

            <button
              type="button"
              onClick={() => void handleGenerateVoiceover()}
              disabled={loadingVoice || (!topic.trim() && !scriptText.trim())}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 disabled:opacity-50 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              {loadingVoice ? 'Synthesizing...' : 'Generate Voiceover'}
            </button>
          </div>

          {audioDataUrl && (
            <div className="pt-2 space-y-2">
              <audio controls src={audioDataUrl} className="w-full" />
              <a
                href={audioDataUrl}
                download={`sakvo-avatar-voice-${voiceName}.wav`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                Download WAV Voiceover
              </a>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-violet-500" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Presenter Script &amp; Subtitles Output
              </h3>
            </div>

            {scriptText && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void saveStudioProject({
                      studioType: 'avatar-script',
                      title: `Avatar (${language}): ${topic.slice(0, 48)}`,
                      prompt: topic,
                      output: scriptText,
                      provider: 'google',
                      modelId: 'gemini-4-hydrogen',
                    });
                    setSavedFlag(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savedFlag ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSrt}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .srt
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 pt-4 overflow-y-auto min-h-[260px]">
            {scriptText ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{scriptText}</ReactMarkdown>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Draft a presenter script and subtitle block, or synthesize real WAV speech directly from your script.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
