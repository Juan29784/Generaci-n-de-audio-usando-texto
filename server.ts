import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { extractText } from 'unpdf';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST?.trim() || '0.0.0.0';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const ALLOWED_VOICES = new Set([
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
  'Gacrux',
  'Algenib',
  'Sadaltager',
  'Rasalgethi',
  'Sulafat',
  'Vindemiatrix',
  'Schedar',
  'Orus',
  'Aoede',
  'Leda',
]);
const MAX_SINGLE_CHARS = 1_000_000;
const CHUNK_CHAR_LIMIT = 4200;

function parseRetryDelayMs(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : String(err);
  const inSecMatch = msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (inSecMatch) {
    return Math.ceil(Number(inSecMatch[1]) * 1000);
  }
  const jsonDelayMatch = msg.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (jsonDelayMatch) {
    return Math.ceil(Number(jsonDelayMatch[1]) * 1000);
  }
  return null;
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (/GenerateRequestsPerDay|PerDay|daily/i.test(msg)) {
    return true;
  }
  const delayMs = parseRetryDelayMs(err);
  return delayMs != null && delayMs > 60_000;
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;
  return status === 429 || msg.includes('RESOURCE_EXHAUSTED');
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (isDailyQuotaError(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : undefined;
      const isTransient =
        status === 429 ||
        status === 503 ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const hintedDelay = parseRetryDelayMs(err);
      const backoffDelay = 1500 * Math.pow(2, attempt - 1);
      const waitMs =
        hintedDelay != null && hintedDelay > 0 && hintedDelay <= 12000
          ? hintedDelay + 300
          : backoffDelay;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

function splitTextIntoChunks(text: string, maxChars = CHUNK_CHAR_LIMIT): string[] {
  const normalized = text.trim();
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

function findWavDataOffset(buf: Buffer): { sizeOffset: number; dataStart: number } {
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      return { sizeOffset: offset + 4, dataStart: offset + 8 };
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return { sizeOffset: 40, dataStart: 44 };
}

function concatenateWavBuffers(wavBuffers: Buffer[]): Buffer {
  if (wavBuffers.length === 1) return wavBuffers[0];

  const first = wavBuffers[0];
  const firstInfo = findWavDataOffset(first);
  const header = Buffer.from(first.subarray(0, firstInfo.dataStart));
  const pcmParts: Buffer[] = [first.subarray(firstInfo.dataStart)];

  for (let i = 1; i < wavBuffers.length; i++) {
    const info = findWavDataOffset(wavBuffers[i]);
    pcmParts.push(wavBuffers[i].subarray(info.dataStart));
  }

  const totalPcmBytes = pcmParts.reduce((sum, part) => sum + part.length, 0);
  const combined = Buffer.concat([header, ...pcmParts]);
  combined.writeUInt32LE(combined.length - 8, 4);
  combined.writeUInt32LE(totalPcmBytes, firstInfo.sizeOffset);
  return combined;
}

function normalizeExtractedPdfText(pages: string[]): string {
  const cleanedPages = pages
    .map((page) =>
      page
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    )
    .filter(Boolean);
  return cleanedPages.join('\n\n');
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new HttpError(
      500,
      'No se encontró una clave de API válida (GEMINI_API_KEY). Verifica tu configuración en Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface SingleTtsBody {
  text?: string;
  voiceName?: string;
  style?: string;
  expressive?: boolean;
}

interface DialogueSpeaker {
  name: string;
  voiceName: string;
  style?: string;
}

interface DialogueTurn {
  speaker: string;
  text: string;
  style?: string;
}

interface DialogueTtsBody {
  speakers?: DialogueSpeaker[];
  turns?: DialogueTurn[];
}

function extractAudioPart(response: unknown): { data: string; mimeType: string } | null {
  const res = response as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { data?: string; mimeType?: string };
        }>;
      };
    }>;
  };

  const parts = res.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      return {
        data: part.inlineData.data,
        mimeType: part.inlineData.mimeType || 'audio/wav',
      };
    }
  }
  return null;
}

function formatApiError(err: unknown): { status: number; message: string } {
  if (err instanceof HttpError) {
    return { status: err.status, message: err.message };
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusFromErr =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;

  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    statusFromErr === 403
  ) {
    return {
      status: 403,
      message:
        'La clave de API fue rechazada o no tiene permisos. Revisa GEMINI_API_KEY en el panel Settings > Secrets.',
    };
  }

  if (rawMessage.includes('RESOURCE_EXHAUSTED') || statusFromErr === 429) {
    const retryMs = parseRetryDelayMs(err);
    const retrySec = retryMs ? Math.max(1, Math.ceil(retryMs / 1000)) : null;
    if (isDailyQuotaError(err)) {
      return {
        status: 429,
        message:
          'Se alcanzó el límite diario de solicitudes gratuitas de Gemini para este modelo de voz (10 por día). Selecciona una clave de API con facturación habilitada en Settings > Secrets o inténtalo de nuevo tras el reinicio de cuota.',
      };
    }
    return {
      status: 429,
      message: retrySec && retrySec <= 120
        ? `Se alcanzó el límite temporal de solicitudes de la API. Espera ${retrySec} segundos e inténtalo de nuevo.`
        : 'Se alcanzó el límite temporal de solicitudes de la API. Espera unos segundos e inténtalo de nuevo.',
    };
  }

  if (rawMessage.includes('NOT_FOUND') || statusFromErr === 404) {
    return {
      status: 404,
      message: 'El modelo de voz solicitado no está disponible en este entorno.',
    };
  }

  console.error('[Estudio Vocal API Error]', err);

  return {
    status: statusFromErr && statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 500,
    message: rawMessage || 'Error inesperado al generar el audio.',
  };
}

function getExpectedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hostHeader = req.get('host')?.trim();
  if (forwardedHost) hosts.add(forwardedHost.toLowerCase());
  if (hostHeader) hosts.add(hostHeader.toLowerCase());

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      hosts.add(new URL(appUrl).host.toLowerCase());
    } catch {
      // Ignore invalid APP_URL values
    }
  }
  return hosts;
}

function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const origin = req.get('origin');
  if (!origin) {
    next();
    return;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHosts = getExpectedHosts(req);
    if (expectedHosts.size === 0 || !expectedHosts.has(originHost)) {
      res.status(403).json({
        error: 'Solicitud bloqueada por origen no autorizado.',
      });
      return;
    }
    next();
  } catch {
    res.status(403).json({
      error: 'Solicitud bloqueada por encabezado de origen inválido.',
    });
  }
}

function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const hits = new Map<string, number[]>();

  const pruneTimer = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const recent = timestamps.filter((t) => t > cutoff);
      if (recent.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, recent);
      }
    }
  }, options.windowMs);
  pruneTimer.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    const recent = (hits.get(clientKey) ?? []).filter((t) => t > cutoff);

    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }

    recent.push(now);
    hits.set(clientKey, recent);
    next();
  };
}

function applySecurityHeaders(_req: Request, res: Response, next: NextFunction): void {
  const scriptSrc = IS_PRODUCTION
    ? "script-src 'self'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  const connectSrc = IS_PRODUCTION ? "connect-src 'self'" : "connect-src 'self' ws: wss:";

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "media-src 'self' blob: data:",
      connectSrc,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);
  app.use('/api', verifySameOrigin);
  app.use(express.json({ limit: '5mb' }));

  const pdfRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 15,
    message: 'Demasiados archivos PDF enviados seguidos. Espera un momento e inténtalo de nuevo.',
  });
  const ttsRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    message: 'Demasiadas solicitudes de audio seguidas. Espera un momento e inténtalo de nuevo.',
  });

  app.use('/api/tts', ttsRateLimiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post(
    '/api/pdf/extract',
    pdfRateLimiter,
    express.raw({ type: 'application/pdf', limit: '25mb' }),
    async (req: Request, res: Response) => {
      try {
        const buffer = req.body;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          throw new HttpError(400, 'No se recibió un archivo PDF válido.');
        }

        const header = buffer.subarray(0, 5).toString('ascii');
        if (header !== '%PDF-') {
          throw new HttpError(400, 'El archivo seleccionado no tiene un encabezado PDF válido.');
        }

        const { totalPages, text: pages } = await extractText(new Uint8Array(buffer), {
          mergePages: false,
        });

        let extractedText = normalizeExtractedPdfText(pages);
        let usedOcrFallback = false;

        // If the PDF is a scan without selectable text, transcribe its spoken text via Gemini
        if (!extractedText) {
          usedOcrFallback = true;
          const ai = createGeminiClient();
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'application/pdf',
                    data: buffer.toString('base64'),
                  },
                },
                {
                  text: 'Extrae únicamente el texto legible de este PDF respetando los párrafos y el orden de lectura, sin añadir comentarios ni formato Markdown adicional.',
                },
              ],
            },
          });
          extractedText = (response.text ?? '').trim();
        }

        if (!extractedText) {
          throw new HttpError(
            422,
            'No se pudo detectar texto legible dentro del PDF. Verifica que el documento contenga texto o páginas nítidas.'
          );
        }

        res.json({
          text: extractedText,
          totalPages,
          charCount: extractedText.length,
          usedOcrFallback,
        });
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post('/api/tts/single', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as SingleTtsBody;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const voiceName = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Kore';
      const style = typeof body.style === 'string' ? body.style.trim() : '';
      const expressive = Boolean(body.expressive);

      if (!text) {
        throw new HttpError(400, 'Escribe un texto para poder transformarlo en audio.');
      }
      if (text.length > MAX_SINGLE_CHARS) {
        throw new HttpError(
          400,
          `El texto supera el límite de ${MAX_SINGLE_CHARS.toLocaleString('es-ES')} caracteres por clip.`
        );
      }
      if (!ALLOWED_VOICES.has(voiceName)) {
        throw new HttpError(400, `La voz "${voiceName}" no es válida.`);
      }

      const hasExpressiveTags = /<(laugh|breath|gasp)>|\|(mhm|yeah)\|/i.test(text);
      let activeModel =
        expressive || hasExpressiveTags ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

      const ai = createGeminiClient();
      const textChunks = splitTextIntoChunks(text);
      const wavBuffers: Buffer[] = [];
      let resolvedMimeType = 'audio/wav';

      const synthesizeChunk = async (
        model: string,
        part: { text: string; speechMetadata?: { style: string } }
      ) =>
        withRetry(() =>
          ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [part],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          })
        );

      for (const chunkText of textChunks) {
        const part: { text: string; speechMetadata?: { style: string } } = { text: chunkText };
        if (style) {
          part.speechMetadata = { style };
        }

        let response;
        try {
          response = await synthesizeChunk(activeModel, part);
        } catch (err) {
          // Free-tier daily quota is tracked per model; try alternate TTS model if available
          if (isQuotaOrRateLimitError(err) && activeModel === 'gemini-3.8-flash-lite-tts') {
            activeModel = 'gemini-3.8-flash-tts';
            response = await synthesizeChunk(activeModel, part);
          } else {
            throw err;
          }
        }

        const audio = extractAudioPart(response);
        if (!audio) {
          throw new HttpError(
            502,
            'El modelo no devolvió datos de audio. Intenta reformular ligeramente el texto.'
          );
        }
        resolvedMimeType = audio.mimeType;
        wavBuffers.push(Buffer.from(audio.data, 'base64'));
      }

      const finalBuffer = concatenateWavBuffers(wavBuffers);
      const modelUsed = activeModel;

      res.json({
        audioBase64: finalBuffer.toString('base64'),
        mimeType: resolvedMimeType,
        modelUsed,
        chunkCount: textChunks.length,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/tts/dialogue', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as DialogueTtsBody;
      const speakers = Array.isArray(body.speakers) ? body.speakers : [];
      const turns = Array.isArray(body.turns) ? body.turns : [];

      if (speakers.length !== 2) {
        throw new HttpError(400, 'El modo diálogo requiere exactamente 2 voces configuradas.');
      }

      const normalizedSpeakers = speakers.map((sp) => ({
        name: typeof sp.name === 'string' ? sp.name.trim() : '',
        voiceName: typeof sp.voiceName === 'string' ? sp.voiceName.trim() : 'Kore',
        style: typeof sp.style === 'string' ? sp.style.trim() : '',
      }));

      if (!normalizedSpeakers[0].name || !normalizedSpeakers[1].name) {
        throw new HttpError(400, 'Ambos hablantes deben tener un nombre válido.');
      }
      if (normalizedSpeakers[0].name.toLowerCase() === normalizedSpeakers[1].name.toLowerCase()) {
        throw new HttpError(400, 'Los nombres de los dos hablantes deben ser distintos.');
      }
      for (const sp of normalizedSpeakers) {
        if (!ALLOWED_VOICES.has(sp.voiceName)) {
          throw new HttpError(400, `La voz "${sp.voiceName}" no es válida.`);
        }
      }

      const validTurns = turns
        .map((t) => ({
          speaker: typeof t.speaker === 'string' ? t.speaker.trim() : '',
          text: typeof t.text === 'string' ? t.text.trim() : '',
          style: typeof t.style === 'string' ? t.style.trim() : '',
        }))
        .filter((t) => t.text.length > 0);

      if (validTurns.length === 0) {
        throw new HttpError(400, 'Añade al menos una intervención con texto en el guion.');
      }
      if (validTurns.length > 30) {
        throw new HttpError(400, 'El guion supera el máximo de 30 intervenciones por clip.');
      }

      const speakerMap = new Map(normalizedSpeakers.map((s) => [s.name, s]));
      const parts = validTurns.map((turn) => {
        const spConfig = speakerMap.get(turn.speaker) ?? normalizedSpeakers[0];
        const effectiveStyle = turn.style || spConfig.style;
        const part: {
          text: string;
          speechMetadata: { speaker: string; style?: string };
        } = {
          text: `${spConfig.name}: ${turn.text}`,
          speechMetadata: {
            speaker: spConfig.name,
          },
        };
        if (effectiveStyle) {
          part.speechMetadata.style = effectiveStyle;
        }
        return part;
      });

      const ai = createGeminiClient();
      const modelUsed = 'gemini-3.8-flash-tts';

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: modelUsed,
          contents: [
            {
              role: 'user',
              parts,
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: normalizedSpeakers.map((sp) => ({
                  speaker: sp.name,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: sp.voiceName },
                  },
                })),
              },
            },
          },
        })
      );

      const audio = extractAudioPart(response);
      if (!audio) {
        throw new HttpError(
          502,
          'El modelo no devolvió datos de audio para el diálogo. Revisa el guion e inténtalo de nuevo.'
        );
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mimeType,
        modelUsed,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Estudio Vocal server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
