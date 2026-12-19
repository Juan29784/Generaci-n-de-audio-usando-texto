import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { DialogueSpeaker, DialogueTurn, VoiceName } from '../types/audio';
import { DIALOGUE_PRESETS, EXPRESSIVE_CUES, VOICE_OPTIONS } from '../data/presets';

interface DialogueEditorProps {
  speakers: [DialogueSpeaker, DialogueSpeaker];
  turns: DialogueTurn[];
  onSpeakersChange: (next: [DialogueSpeaker, DialogueSpeaker]) => void;
  onTurnsChange: (next: DialogueTurn[]) => void;
  onApplyPreset: (presetId: string) => void;
}

export function DialogueEditor({
  speakers,
  turns,
  onSpeakersChange,
  onTurnsChange,
  onApplyPreset,
}: DialogueEditorProps) {
  const [focusedTurnId, setFocusedTurnId] = useState<string | null>(turns[0]?.id ?? null);

  const updateSpeaker = (index: 0 | 1, patch: Partial<DialogueSpeaker>) => {
    const next: [DialogueSpeaker, DialogueSpeaker] = [
      index === 0 ? { ...speakers[0], ...patch } : speakers[0],
      index === 1 ? { ...speakers[1], ...patch } : speakers[1],
    ];
    onSpeakersChange(next);
  };

  const updateTurn = (id: string, patch: Partial<DialogueTurn>) => {
    onTurnsChange(turns.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const addTurn = () => {
    const lastTurn = turns[turns.length - 1];
    const nextSpeaker: 'A' | 'B' = lastTurn?.speakerId === 'A' ? 'B' : 'A';
    const newId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onTurnsChange([...turns, { id: newId, speakerId: nextSpeaker, text: '' }]);
    setFocusedTurnId(newId);
  };

  const removeTurn = (id: string) => {
    if (turns.length <= 1) return;
    onTurnsChange(turns.filter((t) => t.id !== id));
  };

  const insertCue = (token: string) => {
    const targetId = focusedTurnId && turns.some((t) => t.id === focusedTurnId)
      ? focusedTurnId
      : turns[turns.length - 1]?.id;
    if (!targetId) return;
    onTurnsChange(
      turns.map((t) => {
        if (t.id !== targetId) return t;
        const separator = t.text && !t.text.endsWith(' ') ? ' ' : '';
        return { ...t, text: `${t.text}${separator}${token} ` };
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Guion a dos voces</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configura dos hablantes distintos y alterna sus intervenciones con matices naturales.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {DIALOGUE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset.id)}
              className="px-3 py-2 min-h-[36px] text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-slate-200">
        {speakers.map((speaker, idx) => {
          const index = idx as 0 | 1;
          return (
            <div key={speaker.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Hablante {speaker.id}
                </span>
                <span className="font-mono text-xs text-slate-500">{speaker.voiceName}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`speaker-name-${speaker.id}`}
                    className="block text-xs text-slate-600 mb-1"
                  >
                    Nombre en guion
                  </label>
                  <input
                    id={`speaker-name-${speaker.id}`}
                    type="text"
                    value={speaker.name}
                    maxLength={24}
                    onChange={(e) => updateSpeaker(index, { name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    placeholder={`Hablante ${speaker.id}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor={`speaker-voice-${speaker.id}`}
                    className="block text-xs text-slate-600 mb-1"
                  >
                    Voz asignada
                  </label>
                  <select
                    id={`speaker-voice-${speaker.id}`}
                    value={speaker.voiceName}
                    onChange={(e) =>
                      updateSpeaker(index, { voiceName: e.target.value as VoiceName })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.register})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor={`speaker-style-${speaker.id}`}
                  className="block text-xs text-slate-600 mb-1"
                >
                  Estilo vocal (opcional)
                </label>
                <input
                  id={`speaker-style-${speaker.id}`}
                  type="text"
                  value={speaker.style}
                  maxLength={140}
                  onChange={(e) => updateSpeaker(index, { style: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  placeholder="Ej. Entusiasta, cercano y bien articulado"
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Etiquetas expresivas (se insertan en la intervención activa)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {EXPRESSIVE_CUES.map((cue) => (
              <button
                key={cue.token}
                type="button"
                onClick={() => insertCue(cue.token)}
                className="px-2.5 py-1.5 min-h-[32px] rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={`Insertar ${cue.token}`}
              >
                {cue.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/40 overflow-hidden">
          {turns.map((turn, idx) => {
            const isSelectedA = turn.speakerId === 'A';
            return (
              <div
                key={turn.id}
                className={`p-3.5 transition-colors ${
                  focusedTurnId === turn.id ? 'bg-white' : 'bg-transparent'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400 tabular-nums w-5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => updateTurn(turn.id, { speakerId: 'A' })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelectedA
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {speakers[0].name || 'Hablante A'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTurn(turn.id, { speakerId: 'B' })}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          !isSelectedA
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {speakers[1].name || 'Hablante B'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeTurn(turn.id)}
                    disabled={turns.length <= 1}
                    aria-label="Eliminar intervención"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={turn.text}
                  onFocus={() => setFocusedTurnId(turn.id)}
                  onChange={(e) => updateTurn(turn.id, { text: e.target.value })}
                  placeholder={`Escribe lo que dirá ${
                    isSelectedA ? speakers[0].name || 'Hablante A' : speakers[1].name || 'Hablante B'
                  }...`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addTurn}
          disabled={turns.length >= 30}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir intervención</span>
        </button>
      </div>
    </div>
  );
}
