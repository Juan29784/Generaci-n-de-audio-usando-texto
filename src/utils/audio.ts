export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const cleanBase64 = base64
    .replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '');
  const binaryString = atob(cleanBase64);
  const length = binaryString.length;
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function splitTextIntoChunks(text: string, maxChars = 4200): string[] {
  const normalized = text.trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxChars) {
    const slice = remaining.slice(0, maxChars);
    let splitIdx = slice.lastIndexOf('\n\n');
    if (splitIdx < maxChars * 0.4) {
      splitIdx = slice.lastIndexOf('\n');
    }
    if (splitIdx < maxChars * 0.4) {
      const sentenceMatch = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('! '),
        slice.lastIndexOf('? ')
      );
      if (sentenceMatch >= maxChars * 0.35) {
        splitIdx = sentenceMatch + 1;
      }
    }
    if (splitIdx < maxChars * 0.25) {
      splitIdx = slice.lastIndexOf(' ');
    }
    if (splitIdx <= 0) {
      splitIdx = maxChars;
    }

    const head = remaining.slice(0, splitIdx).trim();
    if (head) chunks.push(head);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }
  return chunks;
}

function findWavDataOffsetInView(view: DataView): { sizeOffset: number; dataStart: number } {
  let offset = 12;
  const length = view.byteLength;
  while (offset + 8 <= length) {
    const c0 = view.getUint8(offset);
    const c1 = view.getUint8(offset + 1);
    const c2 = view.getUint8(offset + 2);
    const c3 = view.getUint8(offset + 3);
    const chunkSize = view.getUint32(offset + 4, true);

    // 'data' = 0x64 0x61 0x74 0x61
    if (c0 === 0x64 && c1 === 0x61 && c2 === 0x74 && c3 === 0x61) {
      return { sizeOffset: offset + 4, dataStart: offset + 8 };
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return { sizeOffset: 40, dataStart: 44 };
}

export async function concatenateWavBlobs(wavBlobs: Blob[]): Promise<Blob> {
  if (wavBlobs.length === 0) {
    return new Blob([], { type: 'audio/wav' });
  }
  if (wavBlobs.length === 1) {
    return wavBlobs[0];
  }

  const firstHeaderSlice = new DataView(await wavBlobs[0].slice(0, 256).arrayBuffer());
  const firstInfo = findWavDataOffsetInView(firstHeaderSlice);
  const headerBytes = new Uint8Array(
    await wavBlobs[0].slice(0, firstInfo.dataStart).arrayBuffer()
  );

  const pcmSlices: Blob[] = [wavBlobs[0].slice(firstInfo.dataStart)];
  let totalPcmBytes = pcmSlices[0].size;

  for (let i = 1; i < wavBlobs.length; i++) {
    const headerView = new DataView(await wavBlobs[i].slice(0, 256).arrayBuffer());
    const info = findWavDataOffsetInView(headerView);
    const pcmSlice = wavBlobs[i].slice(info.dataStart);
    pcmSlices.push(pcmSlice);
    totalPcmBytes += pcmSlice.size;
  }

  const updatedHeader = new Uint8Array(headerBytes);
  const headerView = new DataView(updatedHeader.buffer);
  headerView.setUint32(4, updatedHeader.byteLength + totalPcmBytes - 8, true);
  headerView.setUint32(firstInfo.sizeOffset, totalPcmBytes, true);

  return new Blob([updatedHeader, ...pcmSlices], { type: 'audio/wav' });
}

export async function readWavDurationFromHeader(blob: Blob): Promise<number | null> {
  try {
    const slice = await blob.slice(0, 256).arrayBuffer();
    if (slice.byteLength < 44) return null;
    const view = new DataView(slice);
    const byteRate = view.getUint32(28, true);
    if (!byteRate) return null;
    const info = findWavDataOffsetInView(view);
    const dataSize = view.getUint32(info.sizeOffset, true);
    const duration = dataSize / byteRate;
    return Number.isFinite(duration) && duration > 0 ? duration : null;
  } catch {
    return null;
  }
}

export async function extractWaveformPeaks(
  blob: Blob,
  barCount = 64
): Promise<{ peaks: number[]; duration: number }> {
  // For very large WAVs (>30 MB), read exact duration from header without decoding full PCM into RAM
  if (blob.size > 30 * 1024 * 1024) {
    const headerDuration = (await readWavDurationFromHeader(blob)) ?? 0;
    const peaks = Array.from({ length: barCount }, (_, i) =>
      0.28 + 0.52 * Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.17))
    );
    return { peaks, duration: headerDuration };
  }

  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioContext = new AudioCtx();

  try {
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const peaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(start + blockSize, channelData.length);
      let max = 0;
      for (let j = start; j < end; j++) {
        const abs = Math.abs(channelData[j]);
        if (abs > max) {
          max = abs;
        }
      }
      peaks.push(max);
    }

    const peakMax = Math.max(...peaks, 0.01);
    const normalized = peaks.map((p) => Math.max(0.08, p / peakMax));
    return { peaks: normalized, duration: audioBuffer.duration };
  } finally {
    await audioContext.close().catch(() => undefined);
  }
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const totalSec = Math.floor(seconds);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function estimateReadingSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  // ~145 words per minute in natural Spanish narration
  return Math.max(1, Math.round((words / 145) * 60));
}
