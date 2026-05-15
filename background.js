// background.js - Service Worker

const MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-pro",
];

// TTS 모델: Flash가 빠르고 저렴. 쿼터 소진 시 Pro로 폴백.
const TTS_MODELS = [
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts",
];
const DEFAULT_VOICE = "Kore";          // 차분하고 또렷한 보이스
const DEFAULT_TTS_LIMIT = 100;         // 월 100회 (보수적 기본값)

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// ── TTS 사용량 추적 ──────────────────────────────────────────
function getCurrentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

async function getTTSUsage() {
  const month = getCurrentMonth();
  const { ttsUsage } = await chrome.storage.local.get("ttsUsage");
  if (ttsUsage && ttsUsage.month === month) return ttsUsage;
  return { month, count: 0 };
}

async function incrementTTSUsage() {
  const usage = await getTTSUsage();
  usage.count += 1;
  await chrome.storage.local.set({ ttsUsage: usage });
  return usage;
}

async function getTTSStatus() {
  const { ttsEngine, ttsMonthlyLimit } = await chrome.storage.local.get([
    "ttsEngine", "ttsMonthlyLimit",
  ]);
  const usage = await getTTSUsage();
  return {
    engine: ttsEngine || "auto",
    limit: ttsMonthlyLimit ?? DEFAULT_TTS_LIMIT,
    count: usage.count,
    month: usage.month,
  };
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === "TRANSLATE") {
    const tabId = sender.tab?.id;
    if (!tabId) return;
    handleTranslation(message.text)
      .then((data) => chrome.tabs.sendMessage(tabId, { type: "TRANSLATION_RESULT", success: true, data }))
      .catch((err) => chrome.tabs.sendMessage(tabId, { type: "TRANSLATION_RESULT", success: false, error: err.message }));
  }

  if (message.type === "VALIDATE_KEY") {
    const tabId = sender.tab?.id;
    validateApiKey(message.apiKey)
      .then((result) => { if (tabId) chrome.tabs.sendMessage(tabId, { type: "VALIDATE_RESULT", ...result }); })
      .catch(() => { if (tabId) chrome.tabs.sendMessage(tabId, { type: "VALIDATE_RESULT", valid: false }); });
  }
});

// TTS / 상태 조회는 sendResponse 패턴(요청-응답 1:1) 사용
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "TTS") {
    handleTTS(message.text)
      .then((data) => sendResponse({ success: true, ...data }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
  if (message.type === "GET_TTS_STATUS") {
    getTTSStatus()
      .then((data) => sendResponse({ success: true, ...data }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

async function callGemini(apiKey, model, body) {
  const res = await fetch(`${BASE_URL}/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `HTTP ${res.status}`);
  }
  return res.json();
}

// ── 출력 토큰 동적 계산 ──────────────────────────────────────
// 입력 길이 × 언어 수 × 안전 계수(2.5) + 여유분 + JSON 구조 오버헤드
function calcMaxOutputTokens(inputLen, langCount) {
  const estimated = Math.ceil(inputLen * langCount * 2.5) + 256;
  return Math.min(8192, Math.max(1024, estimated));
}

async function validateApiKey(key) {
  const body = { contents: [{ parts: [{ text: "hi" }] }], generationConfig: { maxOutputTokens: 5 } };
  for (const model of MODELS) {
    try {
      await callGemini(key, model, body);
      return { valid: true, model };
    } catch (e) {
      const skip = e.message.includes("quota") || e.message.includes("Quota") ||
                   e.message.includes("RESOURCE_EXHAUSTED") || e.message.includes("not found");
      if (skip) continue;
      return { valid: false, error: e.message };
    }
  }
  return { valid: false, error: "모든 모델의 무료 할당량이 소진되었습니다. 잠시 후 다시 시도해주세요." };
}

// ── JSON 파싱 (다단계 fallback) ────────────────────────────────
function parseTranslation(raw, langCodes) {
  if (!raw) return null;

  let parsed = null;

  // 1단계: 마크다운 코드블록 제거 후 직접 파싱
  const step1 = raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
  try { parsed = JSON.parse(step1); } catch (_) {}

  // 2단계: 문자열 내부 줄바꿈 정규화 후 파싱
  if (!parsed) {
    const step2 = step1.replace(/\n/g, "\\n").replace(/\r/g, "");
    try { parsed = JSON.parse(step2); } catch (_) {}
  }

  // 3단계: { ... } 블록만 추출 후 파싱
  if (!parsed) {
    const braceMatch = step1.match(/\{[\s\S]*\}/);
    if (braceMatch) {
      try { parsed = JSON.parse(braceMatch[0]); } catch (_) {}
    }
  }

  // 4단계: 정규식으로 각 언어 키 추출
  if (!parsed) {
    parsed = {};
    for (const code of langCodes) {
      const re = new RegExp(`"${code}"\\s*:\\s*"([\\s\\S]*?)(?:"\\s*[,}])`);
      const m = raw.match(re);
      if (m) parsed[code] = m[1].trim();
    }
    // 하나도 못 찾으면 실패
    if (Object.keys(parsed).length === 0) return null;
  }

  if (typeof parsed !== "object") return null;

  // 결과: 각 언어별로 성공/실패 분류
  const results = {};
  for (const code of langCodes) {
    if (parsed[code] && typeof parsed[code] === "string" && parsed[code].trim()) {
      results[code] = { success: true, text: parsed[code].trim() };
    } else {
      results[code] = { success: false, text: "번역 실패" };
    }
  }

  // 최소 1개 이상 성공해야 유효
  const anySuccess = Object.values(results).some((r) => r.success);
  return anySuccess ? results : null;
}

async function handleTranslation(text) {
  const { apiKey, preferredModel, targetLangs } =
    await chrome.storage.local.get(["apiKey", "preferredModel", "targetLangs"]);
  if (!apiKey) throw new Error("API_KEY_MISSING");

  const langs = targetLangs && targetLangs.length > 0 ? targetLangs : ["en", "ko"];
  const trimmed = text.trim().slice(0, 500);

  const prompt = `You are a professional translator. Translate the text below into these languages: ${langs.join(", ")}.
Return a JSON object whose keys are exactly the language codes (${langs.join(", ")}) and values are the translated strings.

Text to translate:
${trimmed}`;

  // Structured Output: 모델이 항상 유효한 JSON만 뱉도록 스키마 강제
  const responseSchema = {
    type: "OBJECT",
    properties: Object.fromEntries(
      langs.map((c) => [c, { type: "STRING" }]),
    ),
    required: [...langs],
    propertyOrdering: [...langs],
  };

  const buildBody = (maxTokens) => ({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: maxTokens,
      responseMimeType: "application/json",
      responseSchema,
    },
  });

  const tryOrder = preferredModel
    ? [preferredModel, ...MODELS.filter((m) => m !== preferredModel)]
    : MODELS;

  // 1차 토큰 예산 + 잘림 발생 시 1회 확장 재시도
  const baseTokens = calcMaxOutputTokens(trimmed.length, langs.length);
  const tokenBudgets = [baseTokens, Math.min(8192, baseTokens * 2)];

  let lastError = null;

  for (const model of tryOrder) {
    let quotaSkip = false;

    for (const maxTokens of tokenBudgets) {
      try {
        const data = await callGemini(apiKey, model, buildBody(maxTokens));
        const candidate = data?.candidates?.[0];
        const raw = candidate?.content?.parts?.[0]?.text ?? "";
        const finishReason = candidate?.finishReason;

        // 토큰 한도로 잘렸으면 더 큰 예산으로 재시도
        if (finishReason === "MAX_TOKENS") {
          lastError = new Error("OUTPUT_TRUNCATED");
          continue;
        }

        const result = parseTranslation(raw, langs);
        if (!result) {
          lastError = new Error("PARSE_ERROR: " + raw.slice(0, 100));
          // 파싱 실패도 출력 잘림이 원인일 수 있으니 토큰 늘려 재시도
          continue;
        }

        chrome.storage.local.set({ preferredModel: model });
        return { translations: result, langs, original: trimmed };
      } catch (e) {
        const skip = e.message.includes("quota") || e.message.includes("Quota") ||
                     e.message.includes("RESOURCE_EXHAUSTED") || e.message.includes("not found");
        if (skip) { quotaSkip = true; break; } // 다음 모델로
        lastError = e;
        // 일시적 에러는 같은 모델에서 다음 토큰 예산으로 재시도
      }
    }

    if (quotaSkip) {
      chrome.storage.local.remove("preferredModel");
      continue;
    }

    // 같은 모델에서 토큰 확장까지 시도해도 실패면 다음 모델로 넘어감
  }

  if (lastError?.message === "OUTPUT_TRUNCATED") {
    throw new Error("선택한 문장이 너무 깁니다. 더 짧게 선택해 주세요.");
  }
  if (lastError?.message?.startsWith("PARSE_ERROR")) {
    throw lastError;
  }
  throw lastError || new Error("모든 모델의 할당량이 소진됐습니다. 잠시 후 다시 시도해주세요.");
}

// ── TTS (Gemini 2.5 Preview TTS) ──────────────────────────────
async function handleTTS(text) {
  const { apiKey, ttsVoice, ttsMonthlyLimit } = await chrome.storage.local.get([
    "apiKey", "ttsVoice", "ttsMonthlyLimit",
  ]);
  if (!apiKey) throw new Error("API_KEY_MISSING");

  const trimmed = (text ?? "").trim().slice(0, 500);
  if (!trimmed) throw new Error("EMPTY_TEXT");

  // 월 한도 체크 (0 = 무제한)
  const limit = ttsMonthlyLimit ?? DEFAULT_TTS_LIMIT;
  if (limit > 0) {
    const usage = await getTTSUsage();
    if (usage.count >= limit) throw new Error("MONTHLY_LIMIT_REACHED");
  }

  const voice = ttsVoice || DEFAULT_VOICE;

  const body = {
    contents: [{ parts: [{ text: trimmed }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice },
        },
      },
    },
  };

  for (const model of TTS_MODELS) {
    try {
      const data = await callGemini(apiKey, model, body);
      const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) throw new Error("TTS 응답에 오디오가 없습니다.");

      // mimeType 예시: "audio/L16;codec=pcm;rate=24000"
      const sampleRate = parseInt(
        inlineData.mimeType?.match(/rate=(\d+)/)?.[1] ?? "24000",
        10,
      );

      // 성공한 호출만 카운트
      const usage = await incrementTTSUsage();
      return { audioBase64: inlineData.data, sampleRate, usage };
    } catch (e) {
      const skip = e.message.includes("quota") || e.message.includes("Quota") ||
                   e.message.includes("RESOURCE_EXHAUSTED") || e.message.includes("not found");
      if (skip) continue;
      throw e;
    }
  }
  throw new Error("TTS 할당량이 소진됐습니다. 잠시 후 다시 시도해주세요.");
}
