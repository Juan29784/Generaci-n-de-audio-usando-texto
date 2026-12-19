import { useMemo, useState } from 'react';
import { Download, Pause, Play, RotateCw, Search, Trash2 } from 'lucide-react';
import type { GeneratedClip } from '../types/audio';
import { formatDuration } from '../utils/audio';

interface HistoryListProps {
  clips: GeneratedClip[];
  activeClipId: string | null;
  playingClipId: string | null;
  onPlayToggleClip: (clip: GeneratedClip) => void;
  onLoadIntoEditor: (clip: GeneratedClip) => void;
  onDeleteClip: (clipId: string) => void;
  onClearHistory: () => void;
}

export function HistoryList({
  clips,
  activeClipId,
  playingClipId,
  onPlayToggleClip,
  onLoadIntoEditor,
  onDeleteClip,
  onClearHistory,
}: HistoryListProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'single' | 'dialogue'>('all');

  const filteredClips = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clips.filter((c) => {
      if (modeFilter !== 'all' && c.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.textPreview.toLowerCase().includes(q) ||
        c.voiceSummary.toLowerCase().includes(q)
      );
    });
  }, [clips, query, modeFilter]);

  return (
    <section id="historial" className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Historial de la sesión ({clips.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pistas de audio generadas en esta sesión, listas para reproducir, descargar o eliminar individualmente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por texto o voz..."
              className="h-9 pl-8 pr-3 w-52 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200/70">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'single', label: 'Narración' },
                { id: 'dialogue', label: 'Diálogo' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  modeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {clips.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Vaciar todo</span>
            </button>
          )}
        </div>
      </div>

      {clips.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm font-medium text-slate-700 mb-1">
            Aún no hay audios en el historial
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Cada texto o guion que sintetices aparecerá aquí con su duración exacta, descarga directa y botón para eliminarlo.
          </p>
        </div>
      ) : filteredClips.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-slate-600">
            No hay pistas que coincidan con tu búsqueda.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredClips.map((clip) => {
            const isActive = clip.id === activeClipId;
            const isPlaying = clip.id === playingClipId;
            const safeFilename = `${clip.title
              .toLowerCase()
              .replace(/[^a-z0-9áéíóúñ]+/gi, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 40) || 'estudio-vocal'}.wav`;

            return (
              <div
                key={clip.id}
                className={`py-4 px-2 -mx-2 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                  isActive ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-slate-900 truncate max-w-md">
                      {clip.title}
                    </span>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      · {clip.voiceSummary}
                    </span>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      · {clip.mode === 'dialogue' ? 'Diálogo 2 voces' : 'Narración'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
                      · {clip.createdAt}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 truncate">
                    {clip.textPreview}
                  </p>

                  <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>{clip.charCount.toLocaleString('es-ES')} caracteres</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Duración: {clip.durationSec != null ? formatDuration(clip.durationSec) : '--:--'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayToggleClip(clip)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isPlaying
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : isActive
                          ? 'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                          : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isPlaying ? 'Pausar' : 'Escuchar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLoadIntoEditor(clip)}
                    title="Cargar texto en el editor"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Cargar</span>
                  </button>

                  <a
                    href={clip.audioUrl}
                    download={safeFilename}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>WAV</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    aria-label={`Eliminar ${clip.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
