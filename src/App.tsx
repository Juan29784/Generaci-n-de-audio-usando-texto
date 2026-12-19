import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { DialogueEditor } from './components/DialogueEditor';
import { HistoryList } from './components/HistoryList';
import { WaveformPlayer } from './components/WaveformPlayer';
import type { PlaybackCommand } from './components/WaveformPlayer';
import {
  DIALOGUE_PRESETS,
  EXPRESSIVE_CUES,
  STYLE_PRESETS,
  TONE_MODES,
  VOICE_OPTIONS,
} from './data/presets';
import type {
  DialogueSpeaker,
  DialogueTurn,
  GeneratedClip,
  StudioMode,
  VoiceCategory,
  VoiceName,
} from './types/audio';
import {
  base64ToBlob,
  concatenateWavBlobs,
  estimateReadingSeconds,
  formatDuration,
  splitTextIntoChunks,
} from './utils/audio';

const MAX_SINGLE_CHARS = 1_000_000;

const INITIAL_SPEAKERS: [DialogueSpeaker, DialogueSpeaker] = DIALOGUE_PRESETS[0].speakers;
const INITIAL_TURNS: DialogueTurn[] = DIALOGUE_PRESETS[0].turns.map((t, idx) => ({
  id: `init-turn-${idx}`,
  speakerId: t.speakerId,
  text: t.text,
}));

interface ImportedDocInfo {
  fileName: string;
  totalPages: number | null;
  usedOcrFallback: boolean;
}

function parseDialogueFromText(rawText: string): {
  speakers?: [string, string];
  turns: Array<{ speakerId: 'A' | 'B'; text: string }>;
} {
  const lines = rawText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const detectedNames: string[] = [];
  const parsed: Array<{ name: string; text: string }> = [];

  for (const line of lines) {
    const match = line.match(/^([A-ZÁÉÍÓÚÑa-záéíóúñ0-9 ._-]{1,24}):\s+(.+)$/);
    if (match) {
      const name = match[1].trim();
      const content = match[2].trim();
      if (!detectedNames.includes(name) && detectedNames.length < 2) {
        detectedNames.push(name);
      }
      parsed.push({ name, text: content });
    } else if (parsed.length > 0) {
      parsed[parsed.length - 1].text += ` ${line}`;
    }
  }

  if (parsed.length >= 2 && detectedNames.length >= 2) {
    const [nameA, nameB] = detectedNames;
    return {
      speakers: [nameA, nameB],
      turns: parsed.slice(0, 30).map((p) => ({
        speakerId: p.name === nameB ? 'B' : 'A',
        text: p.text,
      })),
    };
  }

  // Fallback: split paragraphs into turns if no explicit "Speaker:" prefixes were found
  const paragraphs = rawText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 30);

  return {
    turns: paragraphs.map((p, idx) => ({
      speakerId: idx % 2 === 0 ? 'A' : 'B',
      text: p,
    })),
  };
}

async function parseJsonResponse<T extends { error?: string }>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(
      res.ok
        ? 'El servidor devolvió una respuesta inválida.'
        : `Error del servidor (${res.status}). Inténtalo de nuevo en unos segundos.`
    );
  }
}

export default function App() {
  const [mode, setMode] = useState<StudioMode>('single');

  // Single-speaker state
  const [text, setText] = useState<string>(STYLE_PRESETS[0].sampleText);
  const [voiceName, setVoiceName] = useState<VoiceName>(STYLE_PRESETS[0].recommendedVoice);
  const [stylePrompt, setStylePrompt] = useState<string>(STYLE_PRESETS[0].stylePrompt);
  const [expressiveMode, setExpressiveMode] = useState<boolean>(false);
  const [activeToneId, setActiveToneId] = useState<string | null>(TONE_MODES[0].id);
  const [voiceCategory, setVoiceCategory] = useState<VoiceCategory>('all');

  // Dual-speaker dialogue state
  const [speakers, setSpeakers] = useState<[DialogueSpeaker, DialogueSpeaker]>(INITIAL_SPEAKERS);
  const [turns, setTurns] = useState<DialogueTurn[]>(INITIAL_TURNS);

  // PDF / file import state
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [importedDoc, setImportedDoc] = useState<ImportedDocInfo | null>(null);

  // Generation & player state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [previewingVoice, setPreviewingVoice] = useState<VoiceName | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clips, setClips] = useState<GeneratedClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);
  const [playbackCommand, setPlaybackCommand] = useState<PlaybackCommand | null>(null);

  const createdUrlsRef = useRef<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      createdUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null,
    [clips, activeClipId]
  );

  const filteredVoices = useMemo(() => {
    if (voiceCategory === 'all') return VOICE_OPTIONS;
    return VOICE_OPTIONS.filter((v) => v.category === voiceCategory);
  }, [voiceCategory]);

  const singleWordCount = useMemo(
    () => text.trim().split(/\s+/).filter(Boolean).length,
    [text]
  );

  const dialogueCharCount = useMemo(
    () => turns.reduce((acc, t) => acc + t.text.trim().length, 0),
    [turns]
  );

  const estimatedSec = useMemo(() => {
    if (mode === 'single') {
      return estimateReadingSeconds(text);
    }
    const combined = turns.map((t) => t.text).join(' ');
    return estimateReadingSeconds(combined);
  }, [mode, text, turns]);

  const registerAudioClip = (
    audioSource: string | Blob,
    mimeType: string,
    meta: Omit<GeneratedClip, 'id' | 'audioUrl' | 'mimeType' | 'createdAt' | 'durationSec'>,
    autoPlay = false
  ) => {
    const blob =
      audioSource instanceof Blob
        ? audioSource
        : base64ToBlob(audioSource, mimeType || 'audio/wav');
    const audioUrl = URL.createObjectURL(blob);
    createdUrlsRef.current.push(audioUrl);

    const now = new Date();
    const createdAt = now.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newClip: GeneratedClip = {
      ...meta,
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      audioUrl,
      mimeType: mimeType || 'audio/wav',
      createdAt,
      durationSec: null,
    };

    setClips((prev) => [newClip, ...prev]);
    setActiveClipId(newClip.id);
    if (autoPlay) {
      setPlaybackCommand({
        clipId: newClip.id,
        action: 'play',
        nonce: Date.now(),
      });
    }
  };

  const applyExtractedText = (
    extracted: string,
    docInfo: ImportedDocInfo
  ) => {
    setImportedDoc(docInfo);

    if (mode === 'single') {
      if (extracted.length > MAX_SINGLE_CHARS) {
        setText(extracted.slice(0, MAX_SINGLE_CHARS));
        setErrorMessage(
          `El documento supera los ${MAX_SINGLE_CHARS.toLocaleString('es-ES')} caracteres; se cargaron los primeros ${MAX_SINGLE_CHARS.toLocaleString('es-ES')} caracteres para generar una pista continua.`
        );
      } else {
        setText(extracted);
      }
      return;
    }

    const parsed = parseDialogueFromText(extracted);
    if (parsed.speakers) {
      setSpeakers((prev) => [
        { ...prev[0], name: parsed.speakers![0] },
        { ...prev[1], name: parsed.speakers![1] },
      ]);
    }
    if (parsed.turns.length > 0) {
      setTurns(
        parsed.turns.map((t, idx) => ({
          id: `pdf-turn-${Date.now()}-${idx}`,
          speakerId: t.speakerId,
          text: t.text,
        }))
      );
    }
  };

  const handleFileUpload = async (file: File) => {
    setErrorMessage(null);
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isPlainText =
      file.type.startsWith('text/') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md');

    if (!isPdf && !isPlainText) {
      setErrorMessage('Formato no compatible. Sube un archivo PDF (.pdf) o texto plano (.txt, .md).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('El archivo supera el límite máximo de 25 MB.');
      return;
    }

    setIsImportingFile(true);
    try {
      if (isPlainText) {
        const content = (await file.text()).trim();
        if (!content) {
          throw new Error('El archivo de texto está vacío.');
        }
        applyExtractedText(content, {
          fileName: file.name,
          totalPages: null,
          usedOcrFallback: false,
        });
        return;
      }

      const arrayBuffer = await file.arrayBuffer();
      const res = await fetch('/api/pdf/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf' },
        body: arrayBuffer,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo leer el archivo PDF.');
      }

      applyExtractedText(data.text, {
        fileName: file.name,
        totalPages: typeof data.totalPages === 'number' ? data.totalPages : null,
        usedOcrFallback: Boolean(data.usedOcrFallback),
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Ocurrió un error al procesar el archivo.'
      );
    } finally {
      setIsImportingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
  };

  const handleGenerate = async () => {
    setErrorMessage(null);

    if (mode === 'single') {
      const trimmed = text.trim();
      if (!trimmed) {
        setErrorMessage('Escribe, pega o sube un PDF antes de generar el audio.');
        return;
      }
      if (trimmed.length > MAX_SINGLE_CHARS) {
        setErrorMessage(
          `El texto supera el límite máximo de ${MAX_SINGLE_CHARS.toLocaleString('es-ES')} caracteres.`
        );
        return;
      }

      const chunks = splitTextIntoChunks(trimmed, 4200);
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);
      setGenerationProgress({ current: 1, total: chunks.length });

      try {
        const chunkBlobs: Blob[] = [];
        let lastMimeType = 'audio/wav';
        let lastModelUsed = expressiveMode ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

        for (let i = 0; i < chunks.length; i++) {
          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          setGenerationProgress({ current: i + 1, total: chunks.length });

          const res = await fetch('/api/tts/single', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              text: chunks[i],
              voiceName,
              style: stylePrompt.trim(),
              expressive: expressiveMode,
            }),
          });
          const data = await parseJsonResponse<{
            audioBase64?: string;
            mimeType?: string;
            modelUsed?: string;
            error?: string;
          }>(res);
          if (!res.ok) {
            throw new Error(data.error || 'No se pudo generar el audio.');
          }
          if (!data.audioBase64) {
            throw new Error('El servidor no devolvió datos de audio.');
          }
          lastMimeType = data.mimeType || 'audio/wav';
          lastModelUsed = data.modelUsed || lastModelUsed;
          chunkBlobs.push(base64ToBlob(data.audioBase64, lastMimeType));
        }

        const finalBlob = await concatenateWavBlobs(chunkBlobs);
        const firstLine = importedDoc?.fileName
          ? importedDoc.fileName.replace(/\.[^.]+$/, '')
          : trimmed.split('\n')[0] ?? trimmed;
        const title = firstLine.length > 52 ? `${firstLine.slice(0, 52)}...` : firstLine;
        const previewSnippet =
          trimmed.length > 260 ? `${trimmed.slice(0, 260)}...` : trimmed;

        registerAudioClip(finalBlob, lastMimeType, {
          mode: 'single',
          title,
          textPreview: previewSnippet,
          voiceSummary: voiceName,
          styleSummary: stylePrompt.trim() || 'Estándar',
          modelUsed: lastModelUsed,
          charCount: trimmed.length,
          payload: {
            mode: 'single',
            text: trimmed,
            voiceName,
            style: stylePrompt.trim(),
            expressive: expressiveMode,
          },
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setErrorMessage('Síntesis cancelada por el usuario.');
        } else {
          setErrorMessage(
            err instanceof Error ? err.message : 'Ocurrió un error al sintetizar el audio.'
          );
        }
      } finally {
        abortControllerRef.current = null;
        setIsGenerating(false);
        setGenerationProgress(null);
      }
      return;
    }

    // Dialogue mode
    const validTurns = turns.filter((t) => t.text.trim().length > 0);
    if (validTurns.length === 0) {
      setErrorMessage('Añade texto en al menos una intervención del diálogo.');
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGenerating(true);
    setGenerationProgress({ current: 1, total: 1 });
    try {
      const spA = speakers[0].name.trim() || 'Hablante A';
      const spB = speakers[1].name.trim() || 'Hablante B';

      const res = await fetch('/api/tts/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          speakers: [
            { name: spA, voiceName: speakers[0].voiceName, style: speakers[0].style },
            { name: spB, voiceName: speakers[1].voiceName, style: speakers[1].style },
          ],
          turns: validTurns.map((t) => ({
            speaker: t.speakerId === 'A' ? spA : spB,
            text: t.text.trim(),
          })),
        }),
      });
      const data = await parseJsonResponse<{
        audioBase64?: string;
        mimeType?: string;
        modelUsed?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo generar el diálogo.');
      }
      if (!data.audioBase64) {
        throw new Error('El servidor no devolvió datos de audio para el diálogo.');
      }

      const preview = validTurns.map((t) => t.text.trim()).join(' · ');
      registerAudioClip(data.audioBase64, data.mimeType || 'audio/wav', {
        mode: 'dialogue',
        title: `Diálogo: ${spA} y ${spB}`,
        textPreview: preview,
        voiceSummary: `${speakers[0].voiceName} + ${speakers[1].voiceName}`,
        styleSummary: `${validTurns.length} intervenciones`,
        modelUsed: data.modelUsed || 'gemini-3.8-flash-tts',
        charCount: dialogueCharCount,
        payload: {
          mode: 'dialogue',
          speakers: [
            { ...speakers[0], name: spA },
            { ...speakers[1], name: spB },
          ],
          turns: validTurns,
        },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMessage('Síntesis cancelada por el usuario.');
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Ocurrió un error al generar el diálogo.'
        );
      }
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handlePreviewVoice = async (voiceId: VoiceName) => {
    const voice = VOICE_OPTIONS.find((v) => v.id === voiceId);
    if (!voice) return;

    setErrorMessage(null);
    setPreviewingVoice(voiceId);
    try {
      const res = await fetch('/api/tts/single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: voice.sampleCue,
          voiceName: voice.id,
          style: 'Tono natural de muestra en español, claro y cercano',
          expressive: false,
        }),
      });
      const data = await parseJsonResponse<{
        audioBase64?: string;
        mimeType?: string;
        modelUsed?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo reproducir la muestra de voz.');
      }
      if (!data.audioBase64) {
        throw new Error('La respuesta no incluyó audio para la muestra de voz.');
      }

      registerAudioClip(
        data.audioBase64,
        data.mimeType || 'audio/wav',
        {
          mode: 'single',
          title: `Muestra de voz: ${voice.name}`,
          textPreview: voice.sampleCue,
          voiceSummary: voice.name,
          styleSummary: voice.register,
          modelUsed: data.modelUsed || 'gemini-3.8-flash-lite-tts',
          charCount: voice.sampleCue.length,
          payload: {
            mode: 'single',
            text: voice.sampleCue,
            voiceName: voice.id,
            style: 'Tono natural de muestra en español',
            expressive: false,
          },
        },
        true
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cargar la muestra de voz.'
      );
    } finally {
      setPreviewingVoice(null);
    }
  };

  const applyToneMode = (toneId: string) => {
    const tone = TONE_MODES.find((t) => t.id === toneId);
    if (!tone) return;
    setActiveToneId(tone.id);
    setStylePrompt(tone.stylePrompt);
    setExpressiveMode(tone.expressive);
    setErrorMessage(null);
  };

  const applySinglePreset = (presetId: string) => {
    const preset = STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setText(preset.sampleText);
    setStylePrompt(preset.stylePrompt);
    setVoiceName(preset.recommendedVoice);
    setExpressiveMode(Boolean(preset.expressive));
    setActiveToneId(null);
    setImportedDoc(null);
    setErrorMessage(null);
  };

  const applyDialoguePreset = (presetId: string) => {
    const preset = DIALOGUE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSpeakers(preset.speakers);
    setTurns(
      preset.turns.map((t, idx) => ({
        id: `turn-${Date.now()}-${idx}`,
        speakerId: t.speakerId,
        text: t.text,
      }))
    );
    setImportedDoc(null);
    setErrorMessage(null);
  };

  const insertSingleCue = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token} `);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const before = text.slice(0, start);
    const after = text.slice(end);
    const spacer = before && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : '';
    const nextText = `${before}${spacer}${token} ${after}`;
    setText(nextText);
    setExpressiveMode(true);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + spacer.length + token.length + 1;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleLoadIntoEditor = (clip: GeneratedClip) => {
    setImportedDoc(null);
    if (clip.payload.mode === 'single') {
      setMode('single');
      setText(clip.payload.text);
      setVoiceName(clip.payload.voiceName);
      setStylePrompt(clip.payload.style);
      setExpressiveMode(clip.payload.expressive);
    } else {
      setMode('dialogue');
      setSpeakers(clip.payload.speakers);
      setTurns(clip.payload.turns);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDurationResolved = (clipId: string, duration: number) => {
    setClips((prev) =>
      prev.map((c) => (c.id === clipId && c.durationSec == null ? { ...c, durationSec: duration } : c))
    );
  };

  const handlePlayToggleClip = (clip: GeneratedClip) => {
    setActiveClipId(clip.id);
    setPlaybackCommand({
      clipId: clip.id,
      action: 'toggle',
      nonce: Date.now(),
    });
  };

  const handleDeleteClip = (clipId: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === clipId);
      if (target) {
        URL.revokeObjectURL(target.audioUrl);
        createdUrlsRef.current = createdUrlsRef.current.filter((u) => u !== target.audioUrl);
      }
      const next = prev.filter((c) => c.id !== clipId);
      if (activeClipId === clipId) {
        setActiveClipId(next[0]?.id ?? null);
      }
      if (playingClipId === clipId) {
        setPlayingClipId(null);
      }
      return next;
    });
  };

  const handleClearHistory = () => {
    setClips((prev) => {
      prev.forEach((c) => URL.revokeObjectURL(c.audioUrl));
      createdUrlsRef.current = [];
      return [];
    });
    setActiveClipId(null);
    setPlayingClipId(null);
    setPlaybackCommand(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Hidden file input shared by single & dialogue PDF import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md,application/pdf,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleFileUpload(file);
          }
        }}
      />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#estudio"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Estudio Vocal
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#estudio"
              onClick={() => setMode('single')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Narración
            </a>
            <a
              href="#estudio"
              onClick={() => setMode('dialogue')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Diálogo
            </a>
            <a
              href="#voces"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Voces
            </a>
            <a
              href="#historial"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Historial
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || isImportingFile}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generando...</span>
                </>
              ) : (
                <>
                  <AudioLines className="w-4 h-4" />
                  <span>Generar audio</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="estudio" className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-8 space-y-8">
        {/* Intro & Mode Switcher */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
              Transforma texto o guiones en PDF a audio natural
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">
              Sube un guion de exposición en PDF o escribe tu texto, elige una voz enfocada en ponencias o audioguías y descarga la pista WAV resultante.
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-xl bg-slate-200/70 border border-slate-200 self-start lg:self-auto"
            role="tablist"
            aria-label="Modo de síntesis"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => {
                setMode('single');
                setErrorMessage(null);
              }}
              className={`px-4 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Narración (1 voz)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'dialogue'}
              onClick={() => {
                setMode('dialogue');
                setErrorMessage(null);
              }}
              className={`px-4 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'dialogue'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Diálogo (2 voces)
            </button>
          </div>
        </section>

        {/* Error feedback */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start justify-between gap-4 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-900 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Main 2-column studio grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 columns: Editor with PDF drag & drop */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) {
                handleFileUpload(file);
              }
            }}
            className={`lg:col-span-7 bg-white border rounded-xl p-6 space-y-6 transition-colors ${
              isDragOver ? 'border-blue-600 bg-blue-50/20' : 'border-slate-200'
            }`}
          >
            {/* PDF / Document Import Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isImportingFile || isGenerating}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isImportingFile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Leyendo PDF...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Subir PDF o TXT</span>
                    </>
                  )}
                </button>

                {importedDoc ? (
                  <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate font-medium text-slate-800">
                      {importedDoc.fileName}
                    </span>
                    {importedDoc.totalPages != null && (
                      <span className="whitespace-nowrap shrink-0 tabular-nums">
                        · {importedDoc.totalPages}{' '}
                        {importedDoc.totalPages === 1 ? 'página' : 'páginas'}
                      </span>
                    )}
                    {importedDoc.usedOcrFallback && (
                      <span className="whitespace-nowrap shrink-0">· Lectura visual</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setImportedDoc(null)}
                      aria-label="Ocultar aviso de archivo"
                      className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    Arrastra un guion en PDF aquí para extraer el texto automáticamente.
                  </span>
                )}
              </div>
            </div>

            {mode === 'single' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Texto o guion de exposición
                    </h2>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
                      <span>
                        {text.length.toLocaleString('es-ES')} /{' '}
                        {MAX_SINGLE_CHARS.toLocaleString('es-ES')} caracteres
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{singleWordCount} palabras</span>
                      <span aria-hidden="true">·</span>
                      <span>~{formatDuration(estimatedSec)} estimados</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applySinglePreset(preset.id)}
                        className="px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="single-script" className="sr-only">
                    Contenido de texto para transformar en audio
                  </label>
                  <textarea
                    id="single-script"
                    ref={textareaRef}
                    rows={9}
                    maxLength={MAX_SINGLE_CHARS}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Escribe, pega o sube un PDF con tu guion de exposición..."
                    className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-[15px] text-slate-900 leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div className="space-y-4 pt-3 border-t border-slate-200">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-slate-700">
                        Modo o tono de interpretación (conserva tu texto)
                      </span>
                      {activeToneId && (
                        <button
                          type="button"
                          onClick={() => {
                            const tone = TONE_MODES.find((t) => t.id === activeToneId);
                            if (tone?.recommendedVoice) {
                              setVoiceName(tone.recommendedVoice);
                            }
                          }}
                          className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          Usar voz sugerida (
                          {TONE_MODES.find((t) => t.id === activeToneId)?.recommendedVoice})
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TONE_MODES.map((tone) => {
                        const isActive = activeToneId === tone.id;
                        return (
                          <button
                            key={tone.id}
                            type="button"
                            onClick={() => applyToneMode(tone.id)}
                            className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isActive
                                ? 'border-blue-600 bg-blue-50 text-blue-700'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            {tone.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-8">
                      <label
                        htmlFor="style-instruction"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Descripción personalizada de voz, edad o emoción
                      </label>
                      <input
                        id="style-instruction"
                        type="text"
                        value={stylePrompt}
                        maxLength={220}
                        onChange={(e) => {
                          setStylePrompt(e.target.value);
                          setActiveToneId(null);
                        }}
                        placeholder="Ej. Persona mayor sabia y nostálgica, tono misterioso y pausado"
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div className="sm:col-span-4 flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => setExpressiveMode((v) => !v)}
                        aria-pressed={expressiveMode}
                        className={`h-10 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          expressiveMode
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Diseño de voz {expressiveMode ? 'activo' : 'desactivado'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-xs text-slate-500">
                    Insertar matiz en el cursor (activa modo expresivo):
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EXPRESSIVE_CUES.map((cue) => (
                      <button
                        key={cue.token}
                        type="button"
                        onClick={() => insertSingleCue(cue.token)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {cue.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <DialogueEditor
                speakers={speakers}
                turns={turns}
                onSpeakersChange={setSpeakers}
                onTurnsChange={setTurns}
                onApplyPreset={applyDialoguePreset}
              />
            )}

            {isGenerating && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-900">
                    {generationProgress && generationProgress.total > 1
                      ? `Procesando fragmento ${generationProgress.current} de ${generationProgress.total}`
                      : 'Sintetizando audio con voz seleccionada...'}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-blue-700 font-medium tabular-nums">
                      {generationProgress && generationProgress.total > 1
                        ? `${Math.round(
                            (generationProgress.current / generationProgress.total) * 100
                          )}%`
                        : 'En curso'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelGeneration}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
                  {generationProgress && generationProgress.total > 1 ? (
                    <div
                      className="h-full w-full bg-blue-600 origin-left transition-transform duration-200"
                      style={{
                        transform: `scaleX(${Math.max(
                          0.04,
                          generationProgress.current / generationProgress.total
                        )})`,
                      }}
                    />
                  ) : (
                    <div className="h-full w-1/2 bg-blue-600 rounded-full origin-left animate-progress-sweep" />
                  )}
                </div>
              </div>
            )}

            {!isGenerating && errorMessage && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-500 tabular-nums">
                {mode === 'single'
                  ? `Voz seleccionada: ${voiceName}`
                  : `Voces: ${speakers[0].name} (${speakers[0].voiceName}) y ${speakers[1].name} (${speakers[1].voiceName})`}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setImportedDoc(null);
                    if (mode === 'single') {
                      setText('');
                    } else {
                      setTurns([{ id: `turn-${Date.now()}`, speakerId: 'A', text: '' }]);
                    }
                  }}
                  className="px-4 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating || isImportingFile}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {generationProgress && generationProgress.total > 1
                          ? `Sintetizando ${generationProgress.current}/${generationProgress.total}...`
                          : 'Sintetizando audio...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <AudioLines className="w-4 h-4" />
                      <span>Transformar a audio</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right 5 columns: Sticky Player + Voice Selector */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-6">
            <WaveformPlayer
              clip={activeClip}
              isGenerating={isGenerating}
              generationProgress={generationProgress}
              errorMessage={errorMessage}
              playbackCommand={playbackCommand}
              onCancelGeneration={handleCancelGeneration}
              onDismissError={() => setErrorMessage(null)}
              onDurationResolved={handleDurationResolved}
              onPlayingChange={setPlayingClipId}
            />

            <section id="voces" className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="space-y-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Catálogo de voces ({filteredVoices.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {mode === 'single'
                      ? 'Incluye voces maduras y mayores, de exposición oral y narrativas.'
                      : 'Prueba cualquier voz antes de asignarla a los dos hablantes.'}
                  </p>
                </div>

                <div
                  className="inline-flex flex-wrap p-0.5 rounded-lg bg-slate-100 border border-slate-200/70"
                  role="tablist"
                  aria-label="Filtrar voces por categoría"
                >
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'mayores', label: 'Mayores' },
                      { id: 'exposicion', label: 'Exposición' },
                      { id: 'narrativa', label: 'Narrativa' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setVoiceCategory(cat.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        voiceCategory === cat.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100 mt-1 max-h-[440px] overflow-y-auto pr-1">
                {filteredVoices.map((voice) => {
                  const isSelected = mode === 'single' && voiceName === voice.id;
                  const isPreviewing = previewingVoice === voice.id;

                  return (
                    <div
                      key={voice.id}
                      className={`py-3 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (mode === 'single') {
                            setVoiceName(voice.id);
                          } else {
                            setSpeakers((prev) => [
                              { ...prev[0], voiceName: voice.id },
                              prev[1],
                            ]);
                          }
                        }}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-slate-900">
                            {voice.name}
                          </span>
                          <span className="text-xs text-slate-500">· {voice.register}</span>
                          {isSelected && (
                            <span className="text-xs font-medium text-blue-700">
                              · Activa
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-slate-700 mt-0.5">
                          {voice.bestFor}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {voice.description}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePreviewVoice(voice.id)}
                        disabled={previewingVoice !== null || isGenerating}
                        aria-label={`Probar voz ${voice.name}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {isPreviewing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isPreviewing ? 'Cargando' : 'Probar'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* Session History */}
        <HistoryList
          clips={clips}
          activeClipId={activeClip?.id ?? null}
          playingClipId={playingClipId}
          onPlayToggleClip={handlePlayToggleClip}
          onLoadIntoEditor={handleLoadIntoEditor}
          onDeleteClip={handleDeleteClip}
          onClearHistory={handleClearHistory}
        />
      </main>
    </div>
  );
}
