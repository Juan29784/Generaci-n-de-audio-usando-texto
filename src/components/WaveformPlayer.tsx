import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { GeneratedClip } from '../types/audio';
import { extractWaveformPeaks, formatDuration } from '../utils/audio';

export interface PlaybackCommand {
  clipId: string;
  action: 'play' | 'toggle';
  nonce: number;
}

interface WaveformPlayerProps {
  clip: GeneratedClip | null;
  isGenerating: boolean;
  generationProgress?: { current: number; total: number } | null;
  errorMessage?: string | null;
  playbackCommand?: PlaybackCommand | null;
  onCancelGeneration?: () => void;
  onDismissError?: () => void;
  onDurationResolved?: (clipId: string, duration: number) => void;
  onPlayingChange?: (playingClipId: string | null) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];

export function WaveformPlayer({
  clip,
  isGenerating,
  generationProgress,
  errorMessage,
  playbackCommand,
  onCancelGeneration,
  onDismissError,
  onDurationResolved,
  onPlayingChange,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pendingAutoPlayRef = useRef<boolean>(false);
  const prevClipIdRef = useRef<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);

  useEffect(() => {
    setIsPlaying(false);
    onPlayingChange?.(null);
    setCurrentTime(0);
    setDuration(clip?.durationSec ?? 0);
    setPeaks([]);

    if (!clip) {
      prevClipIdRef.current = null;
      pendingAutoPlayRef.current = false;
      return;
    }

    let cancelled = false;
    fetch(clip.audioUrl)
      .then((res) => res.blob())
      .then((blob) => extractWaveformPeaks(blob, 68))
      .then(({ peaks: decodedPeaks, duration: decodedDuration }) => {
        if (cancelled) return;
        setPeaks(decodedPeaks);
        if (Number.isFinite(decodedDuration) && decodedDuration > 0) {
          setDuration(decodedDuration);
          onDurationResolved?.(clip.id, decodedDuration);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPeaks(Array.from({ length: 68 }, (_, i) => 0.25 + ((i * 19) % 55) / 100));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clip?.id, clip?.audioUrl]);

  useEffect(() => {
    if (!playbackCommand || !clip || playbackCommand.clipId !== clip.id) {
      return;
    }

    const audio = audioRef.current;
    const isSameLoadedClip = prevClipIdRef.current === clip.id;
    prevClipIdRef.current = clip.id;

    if (!isSameLoadedClip || !audio || audio.readyState < 2) {
      pendingAutoPlayRef.current = true;
      if (audio && audio.readyState >= 2) {
        pendingAutoPlayRef.current = false;
        audio.play().catch(() => undefined);
      }
      return;
    }

    if (playbackCommand.action === 'toggle' && !audio.paused) {
      audio.pause();
    } else {
      if (audio.ended) {
        audio.currentTime = 0;
      }
      audio.play().catch(() => undefined);
    }
  }, [playbackCommand?.nonce, clip?.id]);

  useEffect(() => {
    if (clip?.id) {
      prevClipIdRef.current = clip.id;
    }
  }, [clip?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, clip?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
  }, [isMuted, clip?.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const barCount = peaks.length;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

    peaks.forEach((peak, idx) => {
      const barRatio = idx / barCount;
      const isPlayed = barRatio <= progress;
      const barHeight = Math.max(4, peak * (height - 8));
      const x = idx * (barWidth + gap);
      const y = (height - barHeight) / 2;

      ctx.fillStyle = isPlayed ? '#2563EB' : '#CBD5E1';
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 1.5);
      ctx.fill();
    });
  }, [peaks, currentTime, duration]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !clip) return;
    if (isPlaying) {
      audio.pause();
    } else {
      if (audio.ended) {
        audio.currentTime = 0;
      }
      audio.play().catch(() => undefined);
    }
  };

  const handleRestart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    audio.play().catch(() => undefined);
  };

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas || !audio || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const clickRatio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const nextTime = clickRatio * duration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  if (isGenerating) {
    const isMultiChunk = Boolean(generationProgress && generationProgress.total > 1);
    const ratio = isMultiChunk
      ? Math.min(1, generationProgress!.current / generationProgress!.total)
      : 0;

    return (
      <div className="bg-white border border-blue-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="text-sm font-semibold text-slate-900">
            {isMultiChunk
              ? `Generando fragmento ${generationProgress!.current} de ${generationProgress!.total}`
              : 'Sintetizando audio...'}
          </span>
          <span className="font-mono text-xs text-blue-700 font-medium tabular-nums whitespace-nowrap shrink-0">
            {isMultiChunk ? `${Math.round(ratio * 100)}%` : 'WAV · 24 kHz'}
          </span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden mb-4">
          {isMultiChunk ? (
            <div
              className="h-full w-full bg-blue-600 origin-left transition-transform duration-200"
              style={{ transform: `scaleX(${Math.max(0.04, ratio)})` }}
            />
          ) : (
            <div className="h-full w-1/2 bg-blue-600 rounded-full origin-left animate-progress-sweep" />
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-600">
            {isMultiChunk
              ? 'Los fragmentos se unirán en un único archivo WAV continuo.'
              : 'Procesando voz y generando archivo WAV de alta calidad.'}
          </span>
          {onCancelGeneration && (
            <button
              type="button"
              onClick={onCancelGeneration}
              className="px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancelar
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!clip) {
    if (errorMessage) {
      return (
        <div className="bg-white border border-red-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-slate-900">Reproductor maestro</h3>
            <span className="font-mono text-xs text-red-600">Error de síntesis</span>
          </div>
          <div
            role="alert"
            className="border border-red-200 rounded-lg py-6 px-4 bg-red-50/80 text-left space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-red-900">
                  No se pudo generar el audio
                </p>
                <p className="text-xs text-red-800 leading-relaxed">{errorMessage}</p>
              </div>
            </div>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="text-xs font-medium text-red-700 hover:text-red-900 underline cursor-pointer"
              >
                Ocultar aviso
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-slate-900">Reproductor maestro</h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums">WAV · 24 kHz · 16-bit</span>
        </div>
        <div className="border border-dashed border-slate-200 rounded-lg py-10 px-4 text-center bg-slate-50/70">
          <p className="text-sm font-medium text-slate-700 mb-1">
            Sin audio generado todavía
          </p>
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            Escribe o carga un ejemplo en el editor y pulsa Generar audio para escuchar y descargar la pista WAV.
          </p>
        </div>
      </div>
    );
  }

  const safeFilename = `${clip.title
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'estudio-vocal'}.wav`;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-900 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-red-600 mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cerrar
            </button>
          )}
        </div>
      )}
      <audio
        key={clip.id}
        ref={audioRef}
        src={clip.audioUrl}
        preload="auto"
        onCanPlay={(e) => {
          e.currentTarget.playbackRate = playbackRate;
          e.currentTarget.muted = isMuted;
          if (pendingAutoPlayRef.current) {
            pendingAutoPlayRef.current = false;
            e.currentTarget.play().catch(() => undefined);
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          onPlayingChange?.(clip.id);
        }}
        onPause={() => {
          setIsPlaying(false);
          onPlayingChange?.(null);
        }}
        onEnded={() => {
          setIsPlaying(false);
          onPlayingChange?.(null);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
            onDurationResolved?.(clip.id, d);
          }
        }}
      />

      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900 truncate">{clip.title}</h3>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
            <span>{clip.voiceSummary}</span>
            <span aria-hidden="true">·</span>
            <span>{clip.mode === 'dialogue' ? 'Diálogo' : 'Narración'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">24 kHz WAV</span>
          </div>
        </div>
        <span className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0 pt-0.5">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </span>
      </div>

      <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-3 mb-4">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="w-full h-16 cursor-pointer block"
          aria-label="Forma de onda interactiva del audio"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            title="Reiniciar desde el inicio"
            aria-label="Reiniciar reproducción"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            title={isMuted ? 'Activar sonido' : 'Silenciar'}
            aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/70"
            role="group"
            aria-label="Velocidad de reproducción"
          >
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={`px-2 py-1.5 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playbackRate === rate
                    ? 'bg-white text-slate-900 shadow-xs font-medium'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          <a
            href={clip.audioUrl}
            download={safeFilename}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar WAV</span>
          </a>
        </div>
      </div>
    </div>
  );
}
