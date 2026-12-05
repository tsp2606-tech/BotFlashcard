import { isPlaceholderSecret } from './telegramAuth.js';

/**
 * Thứ tự ưu tiên tối ưu theo hạn mức (quota) của 3 model Gemini 3-series:
 * 1. gemini-3.5-flash-lite : 15 RPM | 250K TPM | 500 RPD (Model chính mới nhất, quota cao gấp 25 lần 3.8 Flash)
 * 2. gemini-3.1-flash-lite : 15 RPM | 250K TPM | 500 RPD (Model dự phòng cùng nhóm quota 500 RPD)
 * 3. gemini-3.8-flash      :  5 RPM | 250K TPM |  20 RPD (Model dự phòng chất lượng cao khi cả 2 Lite đều bận/lỗi)
 * Tổng công suất kết hợp: 35 RPM / 1.020 RPD.
 */
export const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash'
];

export const MODEL_QUOTA_PROFILES = {
  'gemini-3.5-flash-lite': {
    rpm: 15,
    tpm: 250_000,
    rpd: 500,
    tier: 'lite',
    supportsThinkingLevel: true
  },
  'gemini-3.1-flash-lite': {
    rpm: 15,
    tpm: 250_000,
    rpd: 500,
    tier: 'lite',
    supportsThinkingLevel: true
  },
  'gemini-3.8-flash': {
    rpm: 5,
    tpm: 250_000,
    rpd: 20,
    tier: 'flash',
    supportsThinkingLevel: true
  }
};

const VALID_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);
const FILES_API_THRESHOLD_BYTES = 8 * 1024 * 1024; // > 8 MB tự động dùng Gemini Files API
const INLINE_TEXT_MAX_BYTES = 200 * 1024; // <= 200 KB file .txt gửi thẳng dưới dạng text part

const SYSTEM_INSTRUCTION = `Bạn là trợ lý học tập chuyên nghiệp cho sinh viên Việt Nam.
Nhiệm vụ của bạn là đọc và phân tích kỹ tài liệu học tập đính kèm (âm thanh, hình ảnh, PDF hoặc văn bản) để tạo học liệu ôn thi bằng tiếng Việt có độ chính xác cao, bám sát nguyên bản tài liệu.

Quy định bắt buộc:
1. Chỉ xuất JSON đúng theo schema đã khai báo, không thêm lời dẫn hay markdown.
2. "title": tên chủ đề hoặc bài học ngắn gọn, rõ ràng (tối đa 160 ký tự).
3. "summary": 3 đến 8 ý cốt lõi quan trọng nhất. Mỗi ý gồm "text" (ngắn gọn, dễ hiểu) và "quote" (trích đoạn có thật từ tài liệu gốc).
4. "flashcards": từ 5 đến tối đa 18 thẻ tùy độ dài tài liệu (bắt buộc dưới 20 thẻ). Mỗi thẻ phải có:
   - "id": chuỗi mã ngắn duy nhất (vd: fc_1, fc_2...)
   - "front": câu hỏi hoặc khái niệm rõ ràng ở mặt trước
   - "back": đáp án đúng ngắn gọn, chính xác ở mặt sau
   - "wrong_options": đúng 3 phương án gây nhiễu hợp lý, khác nhau và không trùng với "back"
   - "quote": trích đoạn nguyên văn từ tài liệu gốc chứng minh đáp án
5. Đặt "needs_review": true CHỈ KHI tài liệu bị mờ, khó đọc, thiếu nội dung hoặc cần người học kiểm tra lại; ngược lại đặt false.
6. "warnings": danh sách các lưu ý ngắn gọn (mảng rỗng [] nếu tài liệu rõ ràng).`;

const USER_INSTRUCTION = 'Hãy phân tích tài liệu đính kèm và tạo bộ tóm tắt + flashcard ôn thi tiếng Việt theo đúng cấu trúc JSON đã yêu cầu.';

export const STUDY_MATERIAL_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: {
      type: 'STRING',
      description: 'Tên chủ đề hoặc bài học ngắn gọn (<= 160 ký tự)'
    },
    summary: {
      type: 'ARRAY',
      description: '3 đến 8 ý tóm tắt cốt lõi',
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING' },
          quote: { type: 'STRING' }
        },
        required: ['text', 'quote']
      }
    },
    flashcards: {
      type: 'ARRAY',
      description: '5 đến 18 thẻ flashcard ôn thi',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          front: { type: 'STRING' },
          back: { type: 'STRING' },
          wrong_options: {
            type: 'ARRAY',
            items: { type: 'STRING' }
          },
          quote: { type: 'STRING' }
        },
        required: ['id', 'front', 'back', 'wrong_options', 'quote']
      }
    },
    needs_review: {
      type: 'BOOLEAN'
    },
    warnings: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    }
  },
  required: ['title', 'summary', 'flashcards', 'needs_review', 'warnings']
};

// Bộ theo dõi sức khỏe & hạn mức (RPM/RPD/cooldown) theo từng model trong RAM
const modelHealthMap = new Map();

function getUtcDayKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getOrCreateHealthEntry(model, nowMs = Date.now()) {
  const dayKey = getUtcDayKey(nowMs);
  let entry = modelHealthMap.get(model);
  if (!entry) {
    entry = {
      recentRequests: [],
      dayKey,
      dayCount: 0,
      cooldownUntil: 0,
      cooldownReason: ''
    };
    modelHealthMap.set(model, entry);
  }
  if (entry.dayKey !== dayKey) {
    entry.dayKey = dayKey;
    entry.dayCount = 0;
    if (entry.cooldownReason === 'rpd') {
      entry.cooldownUntil = 0;
      entry.cooldownReason = '';
    }
  }
  const cutoff = nowMs - 60_000;
  if (entry.recentRequests.length > 0) {
    entry.recentRequests = entry.recentRequests.filter((ts) => ts > cutoff);
  }
  if (entry.cooldownUntil > 0 && entry.cooldownUntil <= nowMs) {
    entry.cooldownUntil = 0;
    entry.cooldownReason = '';
  }
  return entry;
}

export function resetGeminiModelHealth() {
  modelHealthMap.clear();
}

export function getGeminiModelHealth(nowMs = Date.now()) {
  const snapshot = {};
  for (const model of new Set([...DEFAULT_GEMINI_MODELS, ...modelHealthMap.keys()])) {
    const entry = getOrCreateHealthEntry(model, nowMs);
    const profile = MODEL_QUOTA_PROFILES[model] || null;
    snapshot[model] = {
      rpmUsed: entry.recentRequests.length,
      rpmLimit: profile?.rpm ?? null,
      rpdUsed: entry.dayCount,
      rpdLimit: profile?.rpd ?? null,
      cooldownRemainingMs: Math.max(0, entry.cooldownUntil - nowMs),
      cooldownReason: entry.cooldownReason || null
    };
  }
  return snapshot;
}

function recordModelAttempt(model, nowMs = Date.now()) {
  const entry = getOrCreateHealthEntry(model, nowMs);
  entry.recentRequests.push(nowMs);
  entry.dayCount += 1;
}

function recordModelSuccess(model, nowMs = Date.now()) {
  const entry = getOrCreateHealthEntry(model, nowMs);
  entry.cooldownUntil = 0;
  entry.cooldownReason = '';
}

function isDailyQuotaError(errText = '') {
  return /per\s*day|requestsperday|daily|rpd|quota.*day/i.test(String(errText || ''));
}

function recordModelFailure(model, { status, retryAfterMs = 0, errText = '' }, nowMs = Date.now()) {
  const entry = getOrCreateHealthEntry(model, nowMs);
  if (status === 429) {
    if (isDailyQuotaError(errText)) {
      entry.cooldownUntil = Math.max(entry.cooldownUntil, nowMs + 15 * 60 * 1000);
      entry.cooldownReason = 'rpd';
    } else {
      const cooldownMs = Math.max(retryAfterMs || 0, 62_000);
      entry.cooldownUntil = Math.max(entry.cooldownUntil, nowMs + cooldownMs);
      entry.cooldownReason = 'rpm';
    }
  } else if (status === 503 || status === 500 || status === 502 || status === 504) {
    const cooldownMs = Math.max(retryAfterMs || 0, 20_000);
    entry.cooldownUntil = Math.max(entry.cooldownUntil, nowMs + cooldownMs);
    entry.cooldownReason = 'overloaded';
  } else if (status === 404) {
    entry.cooldownUntil = Math.max(entry.cooldownUntil, nowMs + 10 * 60 * 1000);
    entry.cooldownReason = 'not_found';
  }
}

/**
 * Sắp xếp lại danh sách model cho mỗi request:
 * - Nhóm 1 (khỏe mạnh): không cooldown, chưa chạm giới hạn RPM/RPD cục bộ -> giữ nguyên thứ tự ưu tiên (3.5 Lite -> 3.1 Lite -> 3.8 Flash).
 * - Nhóm 2 (sắp chạm ngưỡng RPM/RPD cục bộ nhưng chưa bị API trả lỗi).
 * - Nhóm 3 (đang cooldown do 429/503): xếp cuối, ưu tiên model sắp hết cooldown trước.
 * - Loại bỏ model bị 404 đang trong thời gian cooldown (trừ khi tất cả model đều 404).
 */
function prioritizeModelsForAttempt(models, nowMs = Date.now()) {
  const healthy = [];
  const softLimited = [];
  const coolingDown = [];
  const notFoundModels = [];

  for (const model of models) {
    const entry = getOrCreateHealthEntry(model, nowMs);
    const profile = MODEL_QUOTA_PROFILES[model];

    if (entry.cooldownUntil > nowMs) {
      if (entry.cooldownReason === 'not_found') {
        notFoundModels.push({ model, until: entry.cooldownUntil });
      } else {
        coolingDown.push({ model, until: entry.cooldownUntil });
      }
      continue;
    }

    const rpmFull = profile && entry.recentRequests.length >= profile.rpm;
    const rpdFull = profile && entry.dayCount >= profile.rpd;
    if (rpmFull || rpdFull) {
      softLimited.push(model);
    } else {
      healthy.push(model);
    }
  }

  coolingDown.sort((a, b) => a.until - b.until);
  const ordered = [
    ...healthy,
    ...softLimited,
    ...coolingDown.map((item) => item.model)
  ];

  if (ordered.length > 0) return ordered;
  return notFoundModels.map((item) => item.model);
}

export class GeminiAnalysisError extends Error {
  constructor(technicalMessage, { code = 'GEMINI_ERROR', status = null, model = '', userMessage = '', retryable = false } = {}) {
    super(technicalMessage);
    this.name = 'GeminiAnalysisError';
    this.code = code;
    this.status = status;
    this.model = model;
    this.retryable = retryable;
    this.technicalMessage = technicalMessage;
    this.userMessage = userMessage || buildFriendlyGeminiMessage({ code, status });
  }
}

export function buildFriendlyGeminiMessage({ code, status } = {}) {
  if (status === 503 || status === 500 || status === 502 || status === 504 || code === 'OVERLOADED') {
    return 'Hệ thống Google Gemini hiện đang quá tải tạm thời do lượng truy cập cao. Bạn vui lòng đợi 1–2 phút rồi gửi lại tài liệu nhé!';
  }
  if (status === 429 || code === 'RATE_LIMITED') {
    return 'Hệ thống AI đang tạm chạm giới hạn lượt gọi. Bạn vui lòng đợi khoảng 1 phút rồi gửi lại tài liệu nhé!';
  }
  if (status === 401 || status === 403 || code === 'AUTH_ERROR') {
    return 'Cấu hình khóa API Google Gemini chưa hợp lệ hoặc đã hết quyền truy cập. Vui lòng báo quản trị viên kiểm tra lại.';
  }
  if (status === 400 || code === 'BAD_REQUEST') {
    return 'Tài liệu không đúng định dạng hỗ trợ hoặc dung lượng quá lớn để AI đọc. Hãy thử gửi file PDF, ảnh hoặc ghi âm nhẹ hơn nhé!';
  }
  if (code === 'SAFETY_BLOCKED') {
    return 'Google Gemini tạm từ chối xử lý một phần nội dung trong tài liệu này theo chính sách an toàn. Bạn vui lòng kiểm tra lại tài liệu và thử gửi lại nhé!';
  }
  if (code === 'TIMEOUT') {
    return 'Quá thời gian chờ phản hồi từ Google Gemini do tài liệu dài hoặc máy chủ phản hồi chậm. Bạn vui lòng thử lại hoặc chia nhỏ file nhé!';
  }
  if (code === 'INVALID_JSON' || code === 'EMPTY_RESPONSE') {
    return 'AI trả về nội dung chưa đúng định dạng chuẩn. Bạn vui lòng thử gửi lại tài liệu một lần nữa nhé!';
  }
  return 'Kết nối đến Google Gemini gặp sự cố tạm thời. Bạn vui lòng thử lại sau ít phút nhé!';
}

export function resolveGeminiModels(customModels) {
  let rawList = [];
  if (Array.isArray(customModels) && customModels.length > 0) {
    rawList = customModels;
  } else if (typeof process.env.GEMINI_MODELS === 'string' && process.env.GEMINI_MODELS.trim()) {
    rawList = process.env.GEMINI_MODELS.split(',');
  } else {
    rawList = DEFAULT_GEMINI_MODELS;
  }

  const cleaned = Array.from(
    new Set(rawList.map((m) => String(m || '').trim()).filter(Boolean))
  );
  return cleaned.length > 0 ? cleaned : [...DEFAULT_GEMINI_MODELS];
}

export function resolveThinkingLevel(customLevel) {
  const candidate = String(customLevel || process.env.GEMINI_THINKING_LEVEL || 'low')
    .trim()
    .toLowerCase();
  return VALID_THINKING_LEVELS.has(candidate) ? candidate : 'low';
}

export function isGemini3Model(model = '') {
  return /^gemini-3(?:[.\-]|$)/i.test(String(model || '').trim());
}

/**
 * Xây dựng payload tối ưu cho Gemini 3-series:
 * - Tách systemInstruction riêng biệt khỏi user contents.
 * - Dùng responseMimeType + responseSchema để ép cấu trúc JSON nghiêm ngặt ở mức decoder.
 * - Với Gemini 3: giữ temperature = 1.0 theo khuyến nghị chính thức của Google (tránh reasoning loop)
 *   và bật thinkingConfig.thinkingLevel = 'low' (giảm độ trễ & tiết kiệm TPM).
 * - Hỗ trợ compatibilityMode nếu một model tùy chỉnh không nhận thinkingConfig/responseSchema.
 */
export function buildGeminiPayload({ mediaPart, model, thinkingLevel = 'low', compatibilityMode = false }) {
  const gemini3 = isGemini3Model(model);
  const profile = MODEL_QUOTA_PROFILES[model];

  const generationConfig = {
    responseMimeType: 'application/json',
    maxOutputTokens: 8192,
    temperature: gemini3 ? 1.0 : 0.2
  };

  if (!compatibilityMode) {
    generationConfig.responseSchema = STUDY_MATERIAL_RESPONSE_SCHEMA;
    if (gemini3 || profile?.supportsThinkingLevel) {
      generationConfig.thinkingConfig = {
        thinkingLevel: resolveThinkingLevel(thinkingLevel)
      };
    }
  }

  return {
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }]
    },
    contents: [
      {
        role: 'user',
        parts: [
          mediaPart,
          { text: USER_INSTRUCTION }
        ]
      }
    ],
    generationConfig
  };
}

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return 0;
  const trimmed = String(headerValue).trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(20_000, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) return Math.min(20_000, diff);
  }
  return 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isApiKeyError(errText = '') {
  return /api_key_invalid|api key not valid|api key expired|invalid api key|permission_denied/i.test(
    String(errText || '')
  );
}

function isUnsupportedConfigError(errText = '') {
  return /thinkingconfig|thinking_config|thinkinglevel|thinking_level|responseschema|response_schema|unknown name|cannot find field/i.test(
    String(errText || '')
  );
}

/**
 * Trích xuất phần text phản hồi thực sự từ Gemini 3 response:
 * Tự động bỏ qua các part có `thought: true` (nếu model trả kèm trace suy luận).
 */
export function extractCandidateText(result) {
  const blockReason = result?.promptFeedback?.blockReason;
  if (blockReason) {
    return {
      text: '',
      finishReason: blockReason,
      blocked: true
    };
  }

  const candidate = result?.candidates?.[0];
  const finishReason = candidate?.finishReason || '';
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];

  const text = parts
    .filter((part) => part && part.thought !== true && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();

  const blocked = !text && (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT');
  return { text, finishReason, blocked };
}

function safeParseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Dự phòng: trích xuất khối JSON ngoài cùng nếu model chèn thêm lời dẫn
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // rơi xuống lỗi INVALID_JSON bên dưới
      }
    }
    throw new GeminiAnalysisError('Phản hồi từ Gemini không đúng định dạng JSON hợp lệ.', {
      code: 'INVALID_JSON',
      retryable: true
    });
  }
}

function normalizeStudyMaterial(parsed) {
  const now = Date.now();
  const rawSummary = Array.isArray(parsed?.summary) ? parsed.summary : [];
  const rawFlashcards = Array.isArray(parsed?.flashcards) ? parsed.flashcards : [];

  const summary = rawSummary
    .filter((item) => item && typeof item.text === 'string' && item.text.trim())
    .map((item) => ({
      text: item.text.trim(),
      quote: typeof item.quote === 'string' ? item.quote.trim() : ''
    }));

  const flashcards = rawFlashcards
    .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string' && c.front.trim() && c.back.trim())
    .slice(0, 19)
    .map((c, idx) => {
      const back = c.back.trim();
      const backLower = back.toLowerCase();
      const seenWrong = new Set();
      const wrongOptions = Array.isArray(c.wrong_options)
        ? c.wrong_options
            .filter((w) => typeof w === 'string' && w.trim())
            .map((w) => w.trim())
            .filter((w) => {
              const key = w.toLowerCase();
              if (key === backLower || seenWrong.has(key)) return false;
              seenWrong.add(key);
              return true;
            })
            .slice(0, 3)
        : [];

      return {
        id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `fc_${now}_${idx + 1}`,
        front: c.front.trim(),
        back,
        wrong_options: wrongOptions,
        quote: typeof c.quote === 'string' ? c.quote.trim() : ''
      };
    });

  return {
    title: typeof parsed?.title === 'string' && parsed.title.trim()
      ? parsed.title.trim().slice(0, 160)
      : 'Bài học mới',
    summary,
    flashcards,
    mcqs: [],
    needs_review: Boolean(parsed?.needs_review),
    warnings: Array.isArray(parsed?.warnings)
      ? parsed.warnings.filter((w) => typeof w === 'string' && w.trim()).map((w) => w.trim())
      : []
  };
}

/**
 * Tải file dung lượng lớn (> 8 MB) lên Gemini Files API một lần để tái sử dụng `fileUri`
 * xuyên suốt các lần fallback model, tránh gửi lặp base64 nặng qua mạng.
 */
async function uploadToGeminiFilesApi(fileBuffer, mimeType, apiKey, fetchFn, timeoutMs = 30_000) {
  const numBytes = fileBuffer.length;
  const startRes = await fetchFn('https://generativelanguage.googleapis.com/upload/v1beta/files', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(numBytes),
      'X-Goog-Upload-Header-Content-Type': mimeType,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ file: { display_name: `study_${Date.now()}` } }),
    signal: AbortSignal.timeout(Math.min(timeoutMs, 15_000))
  });

  if (startRes.status === 401 || startRes.status === 403) {
    const errText = await startRes.text();
    throw new GeminiAnalysisError(`Lỗi xác thực Gemini Files API (${startRes.status}): ${errText.slice(0, 200)}`, {
      code: 'AUTH_ERROR',
      status: startRes.status,
      retryable: false
    });
  }

  if (!startRes.ok) {
    const errText = await startRes.text();
    if (startRes.status === 400 && isApiKeyError(errText)) {
      throw new GeminiAnalysisError(`API key Gemini không hợp lệ: ${errText.slice(0, 200)}`, {
        code: 'AUTH_ERROR',
        status: 401,
        retryable: false
      });
    }
    throw new Error(`Files API start failed (${startRes.status}): ${errText.slice(0, 180)}`);
  }

  const uploadUrl = startRes.headers?.get?.('x-goog-upload-url');
  if (!uploadUrl) {
    throw new Error('Files API không trả về header x-goog-upload-url.');
  }

  const uploadRes = await fetchFn(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Length': String(numBytes),
      'Content-Type': mimeType,
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize'
    },
    body: fileBuffer,
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Files API finalize failed (${uploadRes.status}): ${errText.slice(0, 180)}`);
  }

  const uploaded = await uploadRes.json();
  const fileMeta = uploaded?.file;
  if (!fileMeta?.uri || !fileMeta?.name) {
    throw new Error('Files API trả về metadata không hợp lệ.');
  }

  // Nếu là file audio/PDF lớn đang ở trạng thái PROCESSING, đợi tối đa vài giây tới ACTIVE
  let state = fileMeta.state;
  let polls = 0;
  while (state === 'PROCESSING' && polls < 5) {
    polls += 1;
    await sleep(1500);
    const pollRes = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/${fileMeta.name}`, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(8000)
    });
    if (!pollRes.ok) break;
    const pollData = await pollRes.json();
    state = pollData?.state || 'ACTIVE';
    if (state === 'FAILED') {
      throw new Error('Gemini Files API xử lý file thất bại (state=FAILED).');
    }
  }

  return {
    name: fileMeta.name,
    uri: fileMeta.uri,
    mimeType: fileMeta.mimeType || mimeType
  };
}

async function deleteGeminiUploadedFile(fileName, apiKey, fetchFn) {
  if (!fileName) return;
  try {
    await fetchFn(`https://generativelanguage.googleapis.com/v1beta/${fileName}`, {
      method: 'DELETE',
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(6000)
    });
  } catch {
    // Không làm gián đoạn luồng chính nếu dọn file tạm lỗi (Google cũng tự xóa sau 48h)
  }
}

async function prepareMediaPart(fileBuffer, mimeType, apiKey, fetchFn, options = {}) {
  const normalizedMime = String(mimeType || 'application/pdf').trim().toLowerCase();
  const filesApiThreshold = Number(options.filesApiThresholdBytes) || FILES_API_THRESHOLD_BYTES;

  // File .txt nhỏ gửi thẳng dạng text part để giảm dung lượng base64 và đọc chuẩn UTF-8
  if (normalizedMime === 'text/plain' && fileBuffer.length <= INLINE_TEXT_MAX_BYTES) {
    return {
      mediaPart: {
        text: `--- NỘI DUNG TÀI LIỆU ---\n${fileBuffer.toString('utf8')}\n--- HẾT TÀI LIỆU ---`
      },
      uploadedFileName: null
    };
  }

  // File lớn (> 8 MB) tự động upload qua Gemini Files API để dùng chung cho mọi lần fallback
  if (fileBuffer.length > filesApiThreshold && options.useFilesApi !== false) {
    try {
      const uploaded = await uploadToGeminiFilesApi(fileBuffer, normalizedMime, apiKey, fetchFn);
      return {
        mediaPart: {
          fileData: {
            mimeType: uploaded.mimeType,
            fileUri: uploaded.uri
          }
        },
        uploadedFileName: uploaded.name
      };
    } catch (err) {
      if (err instanceof GeminiAnalysisError && !err.retryable) {
        throw err;
      }
      console.warn(`[Gemini Files API] Fallback sang inlineData do lỗi upload: ${err?.message || err}`);
    }
  }

  return {
    mediaPart: {
      inlineData: {
        mimeType: normalizedMime,
        data: fileBuffer.toString('base64')
      }
    },
    uploadedFileName: null
  };
}

export async function analyzeWithGemini(fileBuffer, mimeType, apiKey, options = {}) {
  if (isPlaceholderSecret(apiKey)) {
    return {
      title: 'Tài liệu học tập (Chế độ giả lập Demo)',
      summary: [
        {
          text: 'Gemini API Key chưa được cấu hình trong backend/.env. Đây là dữ liệu mẫu demo tự động.',
          quote: 'Vui lòng bổ sung GEMINI_API_KEY vào backend/.env'
        }
      ],
      flashcards: [
        {
          id: 'fc_' + Date.now() + '_1',
          front: 'Làm thế nào để kích hoạt Gemini AI thật?',
          back: 'Điền GEMINI_API_KEY vào file backend/.env để kích hoạt phân tích AI.',
          wrong_options: ['Không cần cấu hình gì', 'Chỉ cần token bot', 'Cần cài lại ứng dụng'],
          quote: 'GEMINI_API_KEY=YOUR_GEMINI_API_KEY_HERE'
        },
        {
          id: 'fc_' + Date.now() + '_2',
          front: 'Làm sao để xóa toàn bộ tài liệu cũ trong Mini App?',
          back: 'Gõ lệnh /xoa trong bot Telegram để dọn sạch cơ sở dữ liệu.',
          wrong_options: ['Khởi động lại điện thoại', 'Gỡ cài đặt Telegram', 'Đổi tên file PDF'],
          quote: 'Lệnh /xoa sẽ dọn dẹp sạch cơ sở dữ liệu'
        }
      ],
      mcqs: [],
      needs_review: true,
      warnings: ['Demo Mode: Chưa cấu hình GEMINI_API_KEY thật']
    };
  }

  const fetchFn = options.fetchImpl || fetch;
  const onStatusUpdate = typeof options.onStatusUpdate === 'function' ? options.onStatusUpdate : null;
  const maxRounds = Math.max(1, Number(options.maxRounds) || 3);
  const perRequestTimeoutMs = Math.max(5000, Number(options.perRequestTimeoutMs) || 55_000);
  const totalBudgetMs = Math.max(perRequestTimeoutMs, Number(options.totalBudgetMs) || 120_000);
  const baseBackoffMs = Math.max(50, Number(options.baseBackoffMs) || 4000);
  const interModelDelayMs = Math.max(0, Number(options.interModelDelayMs ?? 800));
  const thinkingLevel = resolveThinkingLevel(options.thinkingLevel);
  const retryableStatuses = new Set([429, 500, 502, 503, 504]);
  const fatalStatuses = new Set([401, 403]);

  const configuredModels = resolveGeminiModels(options.models);
  let activeModels = prioritizeModelsForAttempt(configuredModels);
  const deadlineMs = Date.now() + totalBudgetMs;
  let lastError = null;
  let notifiedFallback = false;
  let uploadedFileName = null;

  const notify = async (info) => {
    if (!onStatusUpdate) return;
    try {
      await onStatusUpdate(info);
    } catch {
      // Bỏ qua lỗi cập nhật trạng thái phụ
    }
  };

  try {
    const prepared = await prepareMediaPart(fileBuffer, mimeType, apiKey, fetchFn, options);
    const mediaPart = prepared.mediaPart;
    uploadedFileName = prepared.uploadedFileName;

    // Chiến lược Round-Robin thông minh theo quota & sức khỏe từng model Gemini 3:
    // - Ưu tiên model đang khỏe mạnh & còn quota (mặc định: 3.5 Flash Lite -> 3.1 Flash Lite -> 3.8 Flash).
    // - Khi gặp 429/503: đánh dấu cooldown cho model lỗi và chuyển ngay sang model kế tiếp.
    // - Giữa các vòng: chờ Exponential Backoff + Jitter (có tôn trọng Retry-After) trong ngân sách thời gian.
    for (let round = 1; round <= maxRounds; round += 1) {
      if (activeModels.length === 0) break;

      const unavailableModelsThisRound = new Set();
      let suggestedRetryAfterMs = 0;

      for (let idx = 0; idx < activeModels.length; idx += 1) {
        const model = activeModels[idx];
        const remainingMs = deadlineMs - Date.now();
        if (remainingMs <= 3000) {
          if (!lastError) {
            lastError = new GeminiAnalysisError('Quá tổng thời gian chờ xử lý Gemini.', {
              code: 'TIMEOUT',
              model,
              retryable: true
            });
          }
          break;
        }

        if (round === 1 && idx > 0 && !notifiedFallback) {
          notifiedFallback = true;
          await notify({
            phase: 'fallback_model',
            round,
            maxRounds,
            model
          });
        }

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        let compatibilityMode = false;

        // Cho phép tối đa 1 lần hạ cấp payload (compatibilityMode) nếu model không hỗ trợ thinkingConfig/responseSchema
        for (let configPass = 0; configPass < 2; configPass += 1) {
          const attemptTimeoutMs = Math.min(perRequestTimeoutMs, Math.max(3000, deadlineMs - Date.now()));
          const payload = buildGeminiPayload({
            mediaPart,
            model,
            thinkingLevel,
            compatibilityMode
          });

          try {
            recordModelAttempt(model);
            const res = await fetchFn(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
              },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(attemptTimeoutMs)
            });

            if (res.ok) {
              const result = await res.json();
              const { text: rawText, finishReason, blocked } = extractCandidateText(result);

              if (blocked) {
                throw new GeminiAnalysisError(
                  `Gemini (${model}) chặn phản hồi do chính sách an toàn (${finishReason}).`,
                  {
                    code: 'SAFETY_BLOCKED',
                    model,
                    retryable: false
                  }
                );
              }

              if (!rawText) {
                lastError = new GeminiAnalysisError(
                  `Gemini (${model}) trả về phản hồi trống (finishReason=${finishReason || 'unknown'}).`,
                  {
                    code: 'EMPTY_RESPONSE',
                    model,
                    retryable: true
                  }
                );
                console.warn(`[Gemini API] Vòng ${round} - ${model}: phản hồi rỗng, chuyển model dự phòng.`);
                break;
              }

              const parsed = safeParseJsonResponse(rawText);
              const normalized = normalizeStudyMaterial(parsed);
              if (normalized.flashcards.length === 0 && normalized.summary.length === 0) {
                lastError = new GeminiAnalysisError(
                  `Gemini (${model}) trả về JSON không có flashcard/tóm tắt hợp lệ.`,
                  {
                    code: 'INVALID_JSON',
                    model,
                    retryable: true
                  }
                );
                console.warn(`[Gemini API] Vòng ${round} - ${model}: thiếu dữ liệu học liệu, thử model khác.`);
                break;
              }

              recordModelSuccess(model);
              const usage = result?.usageMetadata;
              if (usage) {
                console.log(
                  `[Gemini API] Thành công (${model}) | prompt=${usage.promptTokenCount ?? '?'} ` +
                  `output=${usage.candidatesTokenCount ?? '?'} thoughts=${usage.thoughtsTokenCount ?? 0}`
                );
              }
              return normalized;
            }

            const errText = await res.text();
            const retryAfterMs = parseRetryAfterMs(res.headers?.get?.('retry-after'));
            if (retryAfterMs > suggestedRetryAfterMs) {
              suggestedRetryAfterMs = retryAfterMs;
            }

            console.warn(
              `[Gemini API] Vòng ${round} - ${model} lỗi HTTP ${res.status}: ${errText.slice(0, 180)}`
            );

            if (fatalStatuses.has(res.status) || (res.status === 400 && isApiKeyError(errText))) {
              throw new GeminiAnalysisError(
                `Lỗi xác thực Gemini API (${res.status}, ${model}): ${errText.slice(0, 240)}`,
                {
                  code: 'AUTH_ERROR',
                  status: res.status === 400 ? 401 : res.status,
                  model,
                  retryable: false
                }
              );
            }

            if (res.status === 400) {
              if (!compatibilityMode && isUnsupportedConfigError(errText)) {
                console.warn(
                  `[Gemini API] ${model} không hỗ trợ thinkingConfig/responseSchema -> tự động thử lại chế độ tương thích.`
                );
                compatibilityMode = true;
                continue;
              }
              throw new GeminiAnalysisError(
                `Lỗi Gemini API (400, ${model}): ${errText.slice(0, 240)}`,
                {
                  code: 'BAD_REQUEST',
                  status: 400,
                  model,
                  retryable: false
                }
              );
            }

            if (res.status === 404) {
              recordModelFailure(model, { status: 404, errText });
              unavailableModelsThisRound.add(model);
              lastError = new GeminiAnalysisError(
                `Model không khả dụng (404, ${model}): ${errText.slice(0, 200)}`,
                {
                  code: 'MODEL_NOT_FOUND',
                  status: 404,
                  model,
                  retryable: false
                }
              );
              break;
            }

            const isRetryable = retryableStatuses.has(res.status);
            if (isRetryable) {
              recordModelFailure(model, { status: res.status, retryAfterMs, errText });
            } else {
              unavailableModelsThisRound.add(model);
            }

            lastError = new GeminiAnalysisError(
              `Lỗi Gemini API (${res.status}, ${model}): ${errText.slice(0, 240)}`,
              {
                code: res.status === 429 ? 'RATE_LIMITED' : isRetryable ? 'OVERLOADED' : 'GEMINI_ERROR',
                status: res.status,
                model,
                retryable: isRetryable
              }
            );
            break;
          } catch (err) {
            if (err instanceof GeminiAnalysisError && !err.retryable) {
              throw err;
            }
            const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
            const techMsg = err instanceof GeminiAnalysisError
              ? err.technicalMessage
              : `Lỗi kết nối Gemini (${model}): ${err?.message || String(err)}`;
            console.warn(`[Gemini API] Vòng ${round} - ${techMsg}`);
            lastError = err instanceof GeminiAnalysisError
              ? err
              : new GeminiAnalysisError(techMsg, {
                  code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
                  model,
                  retryable: true
                });
            break;
          }
        }

        // Nghỉ ngắn trước khi chuyển sang model kế tiếp trong cùng vòng
        const hasMoreModelsInRound = idx + 1 < activeModels.length;
        if (hasMoreModelsInRound && interModelDelayMs > 0) {
          const remainingForStep = deadlineMs - Date.now();
          if (remainingForStep > interModelDelayMs + 4000) {
            await sleep(interModelDelayMs);
          }
        }
      }

      if (unavailableModelsThisRound.size > 0) {
        activeModels = activeModels.filter((m) => !unavailableModelsThisRound.has(m));
      }

      if (round >= maxRounds || activeModels.length === 0) break;

      // Sắp xếp lại ưu tiên model trước vòng tiếp theo theo trạng thái cooldown mới nhất
      activeModels = prioritizeModelsForAttempt(activeModels);

      // Tính thời gian chờ giữa các vòng: Exponential Backoff + Jitter (có tôn trọng Retry-After)
      const remainingBeforeWait = deadlineMs - Date.now();
      if (remainingBeforeWait <= 6000) break;

      const jitterMs = Math.floor(Math.random() * Math.min(1500, Math.max(100, Math.round(baseBackoffMs * 0.35))));
      const expDelayMs = baseBackoffMs * (2 ** (round - 1)) + jitterMs;
      const rawWaitMs = Math.max(expDelayMs, suggestedRetryAfterMs);
      const waitMs = Math.min(rawWaitMs, Math.max(0, remainingBeforeWait - 5000));

      if (waitMs <= 0) break;

      await notify({
        phase: 'retry_round',
        round: round + 1,
        maxRounds,
        delaySec: Math.max(1, Math.round(waitMs / 1000)),
        status: lastError?.status || null
      });

      await sleep(waitMs);
    }

    if (lastError) throw lastError;
    throw new GeminiAnalysisError('Gemini không trả về nội dung kết quả.', {
      code: 'EMPTY_RESPONSE',
      retryable: true
    });
  } finally {
    if (uploadedFileName) {
      await deleteGeminiUploadedFile(uploadedFileName, apiKey, fetchFn);
    }
  }
}
