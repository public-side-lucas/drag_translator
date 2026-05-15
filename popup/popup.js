// popup.js
const MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"];
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// ── 지원 언어 목록 ──────────────────────────────────────────────
const LANGUAGES = [
  { code: "en", label: "English",    flag: "🇺🇸" },
  { code: "ko", label: "한국어",      flag: "🇰🇷" },
  { code: "ja", label: "日本語",      flag: "🇯🇵" },
  { code: "zh", label: "中文",        flag: "🇨🇳" },
  { code: "es", label: "Español",    flag: "🇪🇸" },
  { code: "fr", label: "Français",   flag: "🇫🇷" },
  { code: "de", label: "Deutsch",    flag: "🇩🇪" },
  { code: "pt", label: "Português",  flag: "🇧🇷" },
  { code: "ru", label: "Русский",    flag: "🇷🇺" },
  { code: "vi", label: "Tiếng Việt", flag: "🇻🇳" },
  { code: "th", label: "ไทย",        flag: "🇹🇭" },
  { code: "ar", label: "العربية",    flag: "🇸🇦" },
  { code: "hi", label: "हिन्दी",       flag: "🇮🇳" },
  { code: "it", label: "Italiano",   flag: "🇮🇹" },
];

const DEFAULT_LANGS = ["en", "ko"];

// ── TTS 엔진 옵션 ──────────────────────────────────────────────
const TTS_ENGINES = [
  { value: "auto",    label: "⚡ 자동",      desc: "Gemini → 한도 초과 시 브라우저" },
  { value: "gemini",  label: "🌟 Gemini",   desc: "고품질 / API 사용" },
  { value: "browser", label: "🌐 브라우저", desc: "무료 / speechSynthesis" },
];
const DEFAULT_ENGINE = "auto";
const DEFAULT_TTS_LIMIT = 100;

const input     = document.getElementById("apiKeyInput");
const saveBtn   = document.getElementById("saveBtn");
const status    = document.getElementById("status");
const toggleBtn = document.getElementById("toggleBtn");
const langGrid  = document.getElementById("langGrid");

const ttsEngineGrid = document.getElementById("ttsEngineGrid");
const ttsLimitInput = document.getElementById("ttsLimitInput");
const ttsUsageBar   = document.getElementById("ttsUsageBar");
const ttsUsageText  = document.getElementById("ttsUsageText");
const ttsUsageMonth = document.getElementById("ttsUsageMonth");

let selectedLangs  = [...DEFAULT_LANGS];
let selectedEngine = DEFAULT_ENGINE;

// ── 언어 칩 렌더링 ──────────────────────────────────────────────
function renderLangChips() {
  langGrid.innerHTML = "";
  for (const lang of LANGUAGES) {
    const chip = document.createElement("div");
    chip.className = "lang-chip" + (selectedLangs.includes(lang.code) ? " selected" : "");
    chip.textContent = `${lang.flag} ${lang.label}`;
    chip.dataset.code = lang.code;
    chip.addEventListener("click", () => toggleLang(lang.code, chip));
    langGrid.appendChild(chip);
  }
}

function toggleLang(code, chip) {
  if (selectedLangs.includes(code)) {
    if (selectedLangs.length <= 1) {
      showStatus("최소 1개 언어를 선택해야 합니다", "error");
      return;
    }
    selectedLangs = selectedLangs.filter((c) => c !== code);
    chip.classList.remove("selected");
  } else {
    selectedLangs.push(code);
    chip.classList.add("selected");
  }
  // 실시간 저장
  chrome.storage.local.set({ targetLangs: selectedLangs });
}

// ── TTS 엔진 칩 (단일 선택) ─────────────────────────────────────
function renderEngineChips() {
  ttsEngineGrid.innerHTML = "";
  for (const eng of TTS_ENGINES) {
    const chip = document.createElement("div");
    chip.className = "lang-chip" + (selectedEngine === eng.value ? " selected" : "");
    chip.textContent = eng.label;
    chip.title = eng.desc;
    chip.dataset.value = eng.value;
    chip.addEventListener("click", () => {
      selectedEngine = eng.value;
      chrome.storage.local.set({ ttsEngine: eng.value });
      renderEngineChips();
    });
    ttsEngineGrid.appendChild(chip);
  }
}

// ── TTS 사용량 게이지 ───────────────────────────────────────────
function renderTTSUsage(limit, count, month) {
  const isUnlimited = limit === 0;
  const ratio = isUnlimited ? 0 : Math.min(count / limit, 1);
  const over  = !isUnlimited && count >= limit;

  ttsUsageBar.classList.toggle("over", over);
  ttsUsageBar.firstElementChild.style.width = `${ratio * 100}%`;

  if (isUnlimited) {
    ttsUsageText.innerHTML = `이번 달 사용: <b>${count}</b>회 <span style="color:#666">(무제한)</span>`;
  } else {
    ttsUsageText.innerHTML = `이번 달 사용: <b class="${over ? "over" : ""}">${count}</b> / ${limit}회`;
  }
  ttsUsageMonth.textContent = month || "—";
}

async function refreshTTSStatus() {
  try {
    const res = await chrome.runtime.sendMessage({ type: "GET_TTS_STATUS" });
    if (res?.success) renderTTSUsage(res.limit, res.count, res.month);
  } catch (_) { /* SW 미가동 등 */ }
}

// ── 초기 로드 ───────────────────────────────────────────────────
chrome.storage.local.get(
  ["apiKey", "targetLangs", "ttsEngine", "ttsMonthlyLimit"],
  ({ apiKey, targetLangs, ttsEngine, ttsMonthlyLimit }) => {
    if (apiKey) {
      input.value = apiKey;
      showStatus("✓ API 키가 저장되어 있습니다", "success", false);
    }
    if (targetLangs && targetLangs.length > 0) selectedLangs = targetLangs;
    selectedEngine = ttsEngine || DEFAULT_ENGINE;
    ttsLimitInput.value = ttsMonthlyLimit ?? DEFAULT_TTS_LIMIT;
    renderLangChips();
    renderEngineChips();
    refreshTTSStatus();
  },
);

// ── 한도 입력 변경 시 즉시 저장 ──────────────────────────────────
ttsLimitInput.addEventListener("change", () => {
  let v = parseInt(ttsLimitInput.value, 10);
  if (isNaN(v) || v < 0) v = 0;
  if (v > 10000) v = 10000;
  ttsLimitInput.value = v;
  chrome.storage.local.set({ ttsMonthlyLimit: v });
  refreshTTSStatus();
});

// 다른 탭/팝오버에서 사용량이 바뀌면 실시간 반영
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.ttsUsage || changes.ttsMonthlyLimit) refreshTTSStatus();
});

// ── 비밀번호 토글 ───────────────────────────────────────────────
toggleBtn.addEventListener("click", () => {
  const isHidden = input.type === "password";
  input.type = isHidden ? "text" : "password";
  toggleBtn.textContent = isHidden ? "🙈" : "👁";
});

// ── 저장 ────────────────────────────────────────────────────────
saveBtn.addEventListener("click", async () => {
  const key = input.value.trim();
  if (!key) { showStatus("API 키를 입력해주세요", "error"); return; }
  if (!key.startsWith("AIza")) { showStatus("올바른 형식이 아닙니다 (AIza...)", "error"); return; }

  saveBtn.disabled = true;
  saveBtn.textContent = "검증 중...";

  try {
    const result = await validateWithFallback(key);

    if (!result.valid) {
      showStatus(`❌ ${result.error}`, "error");
      return;
    }

    await chrome.storage.local.set({
      apiKey: key,
      preferredModel: result.model,
      targetLangs: selectedLangs,
    });
    showStatus(`✓ 저장 완료! (${result.model}) 텍스트를 Cmd/Ctrl+드래그해보세요`, "success");
  } catch (e) {
    await chrome.storage.local.set({ apiKey: key, targetLangs: selectedLangs });
    showStatus("✓ 저장 완료 (검증 건너뜀)", "success");
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "저장";
  }
});

input.addEventListener("keydown", (e) => { if (e.key === "Enter") saveBtn.click(); });

// ── API 키 검증 ─────────────────────────────────────────────────
async function validateWithFallback(key) {
  for (const model of MODELS) {
    showStatus(`🔍 ${model} 확인 중...`, "success", false);
    try {
      const res = await fetch(`${BASE_URL}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: "hi" }] }],
          generationConfig: { maxOutputTokens: 5 },
        }),
      });

      if (res.ok) return { valid: true, model };

      const err = await res.json().catch(() => ({}));
      const msg = err?.error?.message || `HTTP ${res.status}`;
      const isQuota = msg.includes("quota") || msg.includes("Quota") || msg.includes("RESOURCE_EXHAUSTED");
      const isNotFound = msg.includes("not found") || msg.includes("404");

      if (isQuota || isNotFound) continue;
      return { valid: false, error: msg };
    } catch (e) {
      continue;
    }
  }
  return {
    valid: false,
    error: "모든 모델의 무료 할당량이 소진됐습니다. 잠시 후 다시 시도하거나 새 프로젝트로 키를 발급받으세요.",
  };
}

function showStatus(msg, type, autoHide = true) {
  status.textContent = msg;
  status.className = `status ${type}`;
  if (autoHide) setTimeout(() => { status.textContent = ""; status.className = "status"; }, 5000);
}
