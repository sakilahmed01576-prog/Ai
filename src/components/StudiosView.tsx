import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSearch,
  FileText,
  Globe,
  Image,
  Languages,
  Lock,
  Mic,
  Save,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatAttachment, GroundingLink, StudioId } from '../shared/types';

interface StudioMeta {
  id: StudioId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  kind: 'text' | 'vision' | 'tts' | 'stt' | 'image-gen' | 'pdf' | 'doc';
}

const STUDIOS: StudioMeta[] = [
  { id: 'coding', label: 'Coding Assistant', desc: 'Generate, debug, and refactor code', icon: Code2, kind: 'text' },
  { id: 'research', label: 'Research Assistant', desc: 'Live Google Search grounded answers', icon: Globe, kind: 'text' },
  { id: 'pdf', label: 'PDF Analysis', desc: 'Upload real PDF files for Q&A & extraction', icon: FileSearch, kind: 'pdf' },
  { id: 'document', label: 'Document Assistant', desc: 'Upload or paste documents to summarize or rewrite', icon: FileText, kind: 'doc' },
  { id: 'image-understand', label: 'AI Image Understanding', desc: 'Upload images for OCR, object & scene analysis', icon: Image, kind: 'vision' },
  { id: 'image-gen', label: 'AI Image Generation', desc: 'Raster generation (requires Admin Paid Mode)', icon: Wand2, kind: 'image-gen' },
  { id: 'voice-gen', label: 'AI Voice Generation', desc: 'Playable & downloadable WAV speech synthesis', icon: Volume2, kind: 'tts' },
  { id: 'stt', label: 'Speech-to-Text', desc: 'Microphone recording or audio file transcription', icon: Mic, kind: 'stt' },
  { id: 'translator', label: 'Translator', desc: 'Natural multi-language translation with tone', icon: Languages, kind: 'text' },
  { id: 'study', label: 'Study Assistant', desc: 'Concept breakdowns, flashcards & quizzes', icon: BookOpen, kind: 'text' },
  { id: 'social', label: 'Social Media Creator', desc: 'Multi-platform posts & engagement hooks', icon: Share2, kind: 'text' },
  { id: 'shorts', label: 'YouTube Shorts Creator', desc: '60s hook-driven vertical video scripts', icon: Video, kind: 'text' },
  { id: 'reels', label: 'Facebook Reels Creator', desc: 'Caption-first vertical Reels scripts', icon: Video, kind: 'text' },
  { id: 'google-flow', label: 'Google Flow Prompt Generator', desc: 'Structured Veo / Flow cinematography prompts', icon: Sparkles, kind: 'text' },
];

export const StudiosView: React.FC = () => {
  const {
    activeStudioId,
    setActiveStudioId,
    platformConfig,
    projects,
    saveStudioProject,
    deleteStudioProject,
    recordUsage,
  } = useApp();

  const currentStudio = STUDIOS.find((s) => s.id === activeStudioId) || STUDIOS[0];

  const [prompt, setPrompt] = useState('');
  const [extraField, setExtraField] = useState('');
  const [voiceName, setVoiceName] = useState('Kore');
  const [ttsModel, setTtsModel] = useState<'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'>('gemini-3.8-flash-lite-tts');
  const [aspectRatio, setAspectRatio] = useState('1:1');

  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [outputText, setOutputText] = useState('');
  const [groundingLinks, setGroundingLinks] = useState<GroundingLink[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const handleSelectStudio = (id: StudioId) => {
    setActiveStudioId(id);
    setOutputText('');
    setGroundingLinks([]);
    setAudioUrl(null);
    setGeneratedImageUrl(null);
    setErrorMsg(null);
    setLatencyMs(null);
    setSavedFlag(false);
    setAttachment(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('File size must be 10 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const base64Data = res.includes(',') ? res.split(',')[1] : res;
      setAttachment({
        name: file.name,
        mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'text/plain'),
        base64Data,
      });
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          setAttachment({
            name: `mic-recording-${Date.now()}.webm`,
            mimeType: 'audio/webm',
            base64Data: res.includes(',') ? res.split(',')[1] : res,
          });
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Microphone unavailable: ${err.message}`
          : 'Microphone access denied.'
      );
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleRunStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setErrorMsg(null);
    setSavedFlag(false);
    setGroundingLinks([]);
    setAudioUrl(null);
    setGeneratedImageUrl(null);

    try {
      if (currentStudio.kind === 'vision') {
        const resp = await fetch('/api/studio/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, attachment }),
        });
        const data = (await resp.json()) as {
          text?: string;
          error?: string;
          latencyMs?: number;
          modelId?: string;
        };
        if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
        setOutputText(data.text || '');
        setLatencyMs(data.latencyMs ?? null);
        await recordUsage({
          provider: 'google',
          modelId: data.modelId || 'gemini-4-hydrogen',
          studioType: currentStudio.id,
          latencyMs: data.latencyMs || 0,
          freeTier: true,
          status: 'success',
        });
      } else if (currentStudio.kind === 'tts') {
        const resp = await fetch('/api/studio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: prompt,
            voiceName,
            style: extraField,
            modelId: ttsModel,
          }),
        });
        const data = (await resp.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
          latencyMs?: number;
          modelId?: string;
        };
        if (!resp.ok || !data.audioBase64) throw new Error(data.error || `HTTP ${resp.status}`);
        setAudioUrl(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        setOutputText(`Synthesized WAV voiceover using ${voiceName} (${ttsModel}).`);
        setLatencyMs(data.latencyMs ?? null);
        await recordUsage({
          provider: 'google',
          modelId: data.modelId || ttsModel,
          studioType: currentStudio.id,
          latencyMs: data.latencyMs || 0,
          freeTier: true,
          status: 'success',
        });
      } else if (currentStudio.kind === 'stt') {
        const resp = await fetch('/api/studio/stt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attachment,
            languageHint: extraField,
          }),
        });
        const data = (await resp.json()) as {
          text?: string;
          error?: string;
          latencyMs?: number;
          modelId?: string;
        };
        if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
        setOutputText(data.text || '');
        setLatencyMs(data.latencyMs ?? null);
        await recordUsage({
          provider: 'google',
          modelId: data.modelId || 'gemini-3.5-transcribe',
          studioType: currentStudio.id,
          latencyMs: data.latencyMs || 0,
          freeTier: true,
          status: 'success',
        });
      } else if (currentStudio.kind === 'image-gen') {
        const resp = await fetch('/api/studio/image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, aspectRatio }),
        });
        const data = (await resp.json()) as {
          imageDataUrl?: string;
          error?: string;
          latencyMs?: number;
          modelId?: string;
        };
        if (!resp.ok || !data.imageDataUrl) throw new Error(data.error || `HTTP ${resp.status}`);
        setGeneratedImageUrl(data.imageDataUrl);
        setOutputText('Image generated via Gemini 3.1 Flash Lite Image.');
        setLatencyMs(data.latencyMs ?? null);
        await recordUsage({
          provider: 'google',
          modelId: data.modelId || 'gemini-3.1-flash-lite-image',
          studioType: currentStudio.id,
          latencyMs: data.latencyMs || 0,
          freeTier: false,
          status: 'success',
        });
      } else {
        const resp = await fetch('/api/studio/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studioId: currentStudio.id,
            prompt:
              prompt.trim() ||
              (attachment ? `Analyze and summarize the attached file: ${attachment.name}` : ''),
            extraContext: extraField,
            attachment,
            useGoogleSearch: currentStudio.id === 'research',
          }),
        });
        const data = (await resp.json()) as {
          text?: string;
          groundingLinks?: GroundingLink[];
          error?: string;
          provider?: string;
          modelId?: string;
          latencyMs?: number;
        };
        if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
        setOutputText(data.text || '');
        setGroundingLinks(data.groundingLinks || []);
        setLatencyMs(data.latencyMs ?? null);
        await recordUsage({
          provider: data.provider || 'google',
          modelId: data.modelId || 'gemini-4-hydrogen',
          studioType: currentStudio.id,
          latencyMs: data.latencyMs || 0,
          freeTier: true,
          status: 'success',
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!outputText) return;
    await saveStudioProject({
      studioType: currentStudio.id,
      title: `${currentStudio.label}: ${(prompt || attachment?.name || 'Untitled').slice(0, 48)}`,
      prompt: prompt || attachment?.name || currentStudio.label,
      output: outputText,
      provider: 'google',
      modelId:
        currentStudio.kind === 'tts'
          ? ttsModel
          : currentStudio.kind === 'stt'
            ? 'gemini-3.5-transcribe'
            : 'gemini-4-hydrogen',
    });
    setSavedFlag(true);
  };

  const handleCopyOutput = async () => {
    if (!outputText) return;
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadOutput = () => {
    if (!outputText) return;
    const blob = new Blob([outputText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sakvo-${currentStudio.id}-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Studio Selector Rail */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-3 lg:max-h-[75vh] lg:overflow-y-auto">
        <h2 className="px-3 py-1.5 font-display text-xs font-semibold text-slate-500 dark:text-slate-400">
          All 14 AI Studios
        </h2>
        <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0">
          {STUDIOS.map((st) => {
            const Icon = st.icon;
            const active = st.id === currentStudio.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSelectStudio(st.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 lg:w-full ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Studio Workbench */}
      <div className="lg:col-span-9 space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {currentStudio.label}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {currentStudio.desc}
              </p>
            </div>
            {latencyMs !== null && (
              <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                {latencyMs}ms
              </span>
            )}
          </div>

          {currentStudio.kind === 'image-gen' && platformConfig.freeModeOnly && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Paid API Key Required for Raster Image Generation</p>
                <p className="mt-1">
                  Free Mode is active by default with zero paid API fallback. Gemini 3.1 Flash Lite Image &amp; Nano Banana 3 require a billing-enabled key and Admin Paid Mode enablement in Admin Console.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleRunStudio(e)} className="space-y-4">
            {(currentStudio.kind === 'vision' ||
              currentStudio.kind === 'pdf' ||
              currentStudio.kind === 'doc' ||
              currentStudio.kind === 'stt') && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                    <Upload className="w-4 h-4 text-blue-500" />
                    {attachment
                      ? attachment.name
                      : currentStudio.kind === 'vision'
                        ? 'Upload Image'
                        : currentStudio.kind === 'pdf'
                          ? 'Upload PDF Document'
                          : currentStudio.kind === 'stt'
                            ? 'Upload Audio File'
                            : 'Upload Document (.txt, .md, .csv, .pdf)'}
                    <input
                      type="file"
                      accept={
                        currentStudio.kind === 'vision'
                          ? 'image/*'
                          : currentStudio.kind === 'pdf'
                            ? 'application/pdf'
                            : currentStudio.kind === 'stt'
                              ? 'audio/*'
                              : '.txt,.md,.csv,.json,.pdf,.ts,.js,.py'
                      }
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  {currentStudio.kind === 'stt' && (
                    <button
                      type="button"
                      onClick={recording ? stopRecording : () => void startRecording()}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                        recording
                          ? 'bg-red-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {recording ? (
                        <>
                          <Square className="w-3.5 h-3.5" />
                          Stop Recording
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-blue-500" />
                          Record Microphone
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}

            {currentStudio.kind === 'tts' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Voice Persona
                  </label>
                  <select
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs"
                  >
                    {['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    TTS Model
                  </label>
                  <select
                    value={ttsModel}
                    onChange={(e) =>
                      setTtsModel(e.target.value as 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts')
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs"
                  >
                    <option value="gemini-3.8-flash-lite-tts">Gemini 3.8 Flash Lite TTS</option>
                    <option value="gemini-3.8-flash-tts">Gemini 3.8 Flash TTS (Voice Design)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Delivery Style (Optional)
                  </label>
                  <input
                    type="text"
                    value={extraField}
                    onChange={(e) => setExtraField(e.target.value)}
                    placeholder="e.g., Warm documentary narrator"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            {currentStudio.kind === 'image-gen' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Aspect Ratio
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                  className="w-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs"
                >
                  {['1:1', '16:9', '9:16', '4:3', '3:4'].map((ar) => (
                    <option key={ar} value={ar}>
                      {ar}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(currentStudio.id === 'translator' ||
              currentStudio.id === 'coding' ||
              currentStudio.id === 'study' ||
              currentStudio.id === 'social') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {currentStudio.id === 'translator'
                    ? 'Target Language & Tone'
                    : currentStudio.id === 'coding'
                      ? 'Language / Stack'
                      : currentStudio.id === 'study'
                        ? 'Format (Breakdown, Flashcards, Quiz)'
                        : 'Target Platform & Audience'}
                </label>
                <input
                  type="text"
                  value={extraField}
                  onChange={(e) => setExtraField(e.target.value)}
                  placeholder={
                    currentStudio.id === 'translator'
                      ? 'e.g., Bengali · Natural conversational tone'
                      : currentStudio.id === 'coding'
                        ? 'e.g., TypeScript + Express'
                        : currentStudio.id === 'study'
                          ? 'e.g., 5 active-recall flashcards + mini quiz'
                          : 'e.g., LinkedIn & X · Tech founders'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3 py-2 text-xs"
                />
              </div>
            )}

            {currentStudio.kind !== 'stt' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {currentStudio.kind === 'tts' ? 'Text to Speak' : 'Prompt / Instructions'}
                </label>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={`Enter your request for ${currentStudio.label}...`}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#081022] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white transition-all"
            >
              <Sparkles className="w-4 h-4" />
              {loading ? 'Processing...' : `Run ${currentStudio.label}`}
            </button>
          </form>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {(outputText || audioUrl || generatedImageUrl) && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Studio Output
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyOutput()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savedFlag ? 'Saved' : 'Save Project'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadOutput}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-blue-600 text-white hover:bg-blue-500"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                </div>
              </div>

              {audioUrl && (
                <div className="space-y-2">
                  <audio controls src={audioUrl} className="w-full" />
                  <a
                    href={audioUrl}
                    download={`sakvo-voice-${voiceName}.wav`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download WAV Audio
                  </a>
                </div>
              )}

              {generatedImageUrl && (
                <div className="space-y-2">
                  <img
                    src={generatedImageUrl}
                    alt="Generated studio output"
                    className="max-w-md rounded-xl border border-slate-200 dark:border-slate-800"
                  />
                  <a
                    href={generatedImageUrl}
                    download={`sakvo-image-${Date.now()}.png`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Image
                  </a>
                </div>
              )}

              {outputText && (
                <div className="prose prose-sm dark:prose-invert max-w-none bg-slate-50 dark:bg-[#081022] rounded-xl p-4 border border-slate-200 dark:border-slate-800">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{outputText}</ReactMarkdown>
                </div>
              )}

              {groundingLinks.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Verified Web Sources
                  </p>
                  <ul className="space-y-1">
                    {groundingLinks.map((g) => (
                      <li key={g.uri}>
                        <a
                          href={g.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {g.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Saved Studio Projects */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C152B] p-6">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Saved Studio Projects ({projects.length})
          </h2>
          {projects.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Save outputs from any studio to access them across sessions.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {projects.slice(0, 10).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt(p.prompt);
                      setOutputText(p.output);
                    }}
                    className="min-w-0 text-left flex-1"
                  >
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.studioType} · {p.modelId}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteStudioProject(p.id)}
                    aria-label={`Delete project ${p.title}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
