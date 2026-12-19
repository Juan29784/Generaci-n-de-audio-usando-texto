export type VoiceName =
  | 'Kore'
  | 'Puck'
  | 'Charon'
  | 'Fenrir'
  | 'Zephyr'
  | 'Gacrux'
  | 'Algenib'
  | 'Sadaltager'
  | 'Rasalgethi'
  | 'Sulafat'
  | 'Vindemiatrix'
  | 'Schedar'
  | 'Orus'
  | 'Aoede'
  | 'Leda';

export type VoiceCategory = 'all' | 'mayores' | 'exposicion' | 'narrativa';

export type StudioMode = 'single' | 'dialogue';

export interface VoiceOption {
  id: VoiceName;
  name: string;
  register: string;
  category: Exclude<VoiceCategory, 'all'>;
  bestFor: string;
  description: string;
  sampleCue: string;
}

export interface ToneMode {
  id: string;
  label: string;
  stylePrompt: string;
  expressive: boolean;
  recommendedVoice?: VoiceName;
}

export interface StylePreset {
  id: string;
  label: string;
  stylePrompt: string;
  sampleText: string;
  recommendedVoice: VoiceName;
  expressive?: boolean;
}

export interface DialogueSpeaker {
  id: 'A' | 'B';
  name: string;
  voiceName: VoiceName;
  style: string;
}

export interface DialogueTurn {
  id: string;
  speakerId: 'A' | 'B';
  text: string;
}

export interface DialoguePreset {
  id: string;
  label: string;
  speakers: [DialogueSpeaker, DialogueSpeaker];
  turns: Array<{ speakerId: 'A' | 'B'; text: string }>;
}

export interface GeneratedClip {
  id: string;
  mode: StudioMode;
  title: string;
  textPreview: string;
  voiceSummary: string;
  styleSummary: string;
  modelUsed: string;
  audioUrl: string;
  mimeType: string;
  createdAt: string;
  durationSec: number | null;
  charCount: number;
  payload:
    | {
        mode: 'single';
        text: string;
        voiceName: VoiceName;
        style: string;
        expressive: boolean;
      }
    | {
        mode: 'dialogue';
        speakers: [DialogueSpeaker, DialogueSpeaker];
        turns: DialogueTurn[];
      };
}
