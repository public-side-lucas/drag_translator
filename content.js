(function () {
  "use strict";

  let popover = null;

  // ── TTS 상태 ─────────────────────────────────────────────────
  const audioCache = new Map();   // text → Blob (세션 캐시, Gemini용)
  let activeBtn       = null;
  let activeAudio     = null;     // Gemini 오디오 엘리먼트
  let activeUtterance = null;     // speechSynthesis 발화

  // 2자리 ISO → BCP47 (브라우저 TTS 보이스 매칭용)
  const LANG_TO_BCP47 = {
    en: "en-US", ko: "ko-KR", ja: "ja-JP", zh: "zh-CN",
    es: "es-ES", fr: "fr-FR", de: "de-DE", pt: "pt-BR",
    ru: "ru-RU", vi: "vi-VN", th: "th-TH", ar: "ar-SA",
    hi: "hi-IN", it: "it-IT",
  };

  // PCM(base64) → WAV Blob (16-bit, mono, sampleRate)
  function pcmToWav(pcmBase64, sampleRate) {
    const binary = atob(pcmBase64);
    const pcm = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) pcm[i] = binary.charCodeAt(i);

    const dataSize = pcm.length;
    const buf  = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buf);

    const writeStr = (off, s) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };

    // RIFF header
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    // fmt chunk
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);              // PCM chunk size
    view.setUint16(20, 1, true);               // PCM format
    view.setUint16(22, 1, true);               // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);  // byte rate (sr * blockAlign)
    view.setUint16(32, 2, true);               // block align (mono * 16bit/8)
    view.setUint16(34, 16, true);              // bits per sample
    // data chunk
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);
    new Uint8Array(buf, 44).set(pcm);

    return new Blob([buf], { type: "audio/wav" });
  }

  function resetBtn(btn) {
    if (!btn) return;
    btn.classList.remove("dt-tts-loading", "dt-tts-playing");
    btn.textContent = "🔊";
    btn.disabled = false;
  }

  function stopAll() {
    if (activeAudio) {
      try { activeAudio.pause(); } catch (_) {}
      activeAudio.src = "";
      activeAudio = null;
    }
    if (activeUtterance) {
      try { speechSynthesis.cancel(); } catch (_) {}
      activeUtterance = null;
    }
    if (activeBtn) {
      resetBtn(activeBtn);
      activeBtn = null;
    }
  }
  // 외부 호출 호환
  const stopAudio = stopAll;

  function showBtnError(btn, msg) {
    if (activeBtn !== btn) return;
    btn.classList.remove("dt-tts-loading", "dt-tts-playing");
    btn.textContent = "⚠";
    btn.title = msg || "TTS 실패";
    setTimeout(() => {
      if (btn) {
        btn.textContent = "🔊";
        btn.title = "듣기";
      }
    }, 1800);
    activeBtn = null;
    activeAudio = null;
    activeUtterance = null;
  }

  // ── Gemini API 경로 ──────────────────────────────────────────
  async function runGemini(text, btn) {
    let blob = audioCache.get(text);
    if (!blob) {
      const response = await new Promise((resolve, reject) => {
        try {
          chrome.runtime.sendMessage({ type: "TTS", text }, (res) => {
            if (chrome.runtime.lastError) {
              return reject(new Error(chrome.runtime.lastError.message));
            }
            resolve(res);
          });
        } catch (e) { reject(e); }
      });
      if (!response?.success) {
        throw new Error(response?.error || "TTS 실패");
      }
      blob = pcmToWav(response.audioBase64, response.sampleRate);
      audioCache.set(text, blob);
    }

    if (activeBtn !== btn) return; // 중간에 다른 버튼 클릭됨

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudio = audio;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      if (activeBtn === btn) stopAll();
    };
    audio.addEventListener("ended", cleanup);
    audio.addEventListener("error", cleanup);

    btn.classList.remove("dt-tts-loading");
    btn.classList.add("dt-tts-playing");
    btn.textContent = "⏸";

    await audio.play();
  }

  // ── speechSynthesis 경로 ─────────────────────────────────────
  async function getVoices() {
    let voices = speechSynthesis.getVoices();
    if (voices.length > 0) return voices;
    return new Promise((resolve) => {
      const handler = () => {
        speechSynthesis.removeEventListener("voiceschanged", handler);
        resolve(speechSynthesis.getVoices());
      };
      speechSynthesis.addEventListener("voiceschanged", handler);
      setTimeout(() => resolve(speechSynthesis.getVoices()), 800);
    });
  }

  async function runBrowser(text, btn, lang) {
    if (!window.speechSynthesis) {
      throw new Error("이 브라우저는 음성 합성을 지원하지 않습니다.");
    }

    const voices = await getVoices();
    if (activeBtn !== btn) return;

    const utt = new SpeechSynthesisUtterance(text);
    if (lang) {
      const bcp47 = LANG_TO_BCP47[lang] || lang;
      utt.lang = bcp47;
      const v = voices.find((vv) => vv.lang.toLowerCase().startsWith(lang.toLowerCase()));
      if (v) utt.voice = v;
    }
    activeUtterance = utt;

    return new Promise((resolve, reject) => {
      utt.onstart = () => {
        if (activeBtn !== btn) return;
        btn.classList.remove("dt-tts-loading");
        btn.classList.add("dt-tts-playing");
        btn.textContent = "⏸";
      };
      utt.onend = () => {
        if (activeBtn === btn) stopAll();
        resolve();
      };
      utt.onerror = (e) => {
        // cancel()로 중단된 경우는 정상 처리
        if (e.error === "interrupted" || e.error === "canceled") {
          resolve();
          return;
        }
        if (activeBtn === btn) stopAll();
        reject(new Error(e.error || "BROWSER_TTS_ERROR"));
      };
      speechSynthesis.speak(utt);
    });
  }

  // ── 통합 디스패처 ────────────────────────────────────────────
  async function playTTS(text, btn, lang) {
    // 같은 버튼 재클릭 → 정지 (토글)
    if (activeBtn === btn) {
      stopAll();
      return;
    }
    stopAll();

    activeBtn = btn;
    btn.classList.add("dt-tts-loading");
    btn.textContent = "⟲";

    const { ttsEngine } = await chrome.storage.local.get("ttsEngine");
    const engine = ttsEngine || "auto";

    try {
      if (engine === "browser") {
        await runBrowser(text, btn, lang);
      } else {
        try {
          await runGemini(text, btn);
        } catch (e) {
          // 자동 모드 + 폴백 가능한 에러 → speechSynthesis로
          const msg = (e.message || "").toLowerCase();
          const fallbackable = engine === "auto" && (
            e.message === "MONTHLY_LIMIT_REACHED" ||
            e.message === "API_KEY_MISSING" ||
            msg.includes("quota") ||
            msg.includes("network") ||
            msg.includes("failed to fetch")
          );
          if (fallbackable) {
            console.info("[Drag Translator] Gemini 폴백 → speechSynthesis:", e.message);
            await runBrowser(text, btn, lang);
          } else {
            throw e;
          }
        }
      }
    } catch (e) {
      console.warn("[Drag Translator] TTS error:", e);
      showBtnError(btn, e.message);
    }
  }


  // ── 언어 뱃지 색상 팔레트 ─────────────────────────────────────
  const LANG_COLORS = {
    en: { color: "#4a9eff", border: "rgba(74,158,255,0.2)",  bg: "rgba(74,158,255,0.06)" },
    ko: { color: "#a78bfa", border: "rgba(167,139,250,0.2)", bg: "rgba(167,139,250,0.06)" },
    ja: { color: "#f472b6", border: "rgba(244,114,182,0.2)", bg: "rgba(244,114,182,0.06)" },
    zh: { color: "#fb923c", border: "rgba(251,146,60,0.2)",  bg: "rgba(251,146,60,0.06)" },
    es: { color: "#facc15", border: "rgba(250,204,21,0.2)",  bg: "rgba(250,204,21,0.06)" },
    fr: { color: "#34d399", border: "rgba(52,211,153,0.2)",  bg: "rgba(52,211,153,0.06)" },
    de: { color: "#f87171", border: "rgba(248,113,113,0.2)", bg: "rgba(248,113,113,0.06)" },
    pt: { color: "#22d3ee", border: "rgba(34,211,238,0.2)",  bg: "rgba(34,211,238,0.06)" },
    ru: { color: "#c084fc", border: "rgba(192,132,252,0.2)", bg: "rgba(192,132,252,0.06)" },
    vi: { color: "#a3e635", border: "rgba(163,230,53,0.2)",  bg: "rgba(163,230,53,0.06)" },
    th: { color: "#fbbf24", border: "rgba(251,191,36,0.2)",  bg: "rgba(251,191,36,0.06)" },
    ar: { color: "#38bdf8", border: "rgba(56,189,248,0.2)",  bg: "rgba(56,189,248,0.06)" },
    hi: { color: "#fb7185", border: "rgba(251,113,133,0.2)", bg: "rgba(251,113,133,0.06)" },
    it: { color: "#4ade80", border: "rgba(74,222,128,0.2)",  bg: "rgba(74,222,128,0.06)" },
  };
  const DEFAULT_COLOR = { color: "#888", border: "rgba(136,136,136,0.2)", bg: "rgba(136,136,136,0.06)" };

  function createPopover() {
    const el = document.createElement("div");
    el.id = "drag-translator-popover";
    el.innerHTML = `
      <div class="dt-header">
        <span class="dt-icon">⟲</span>
        <span class="dt-label">번역 중...</span>
        <button class="dt-close" id="dt-close-btn">✕</button>
      </div>
      <div class="dt-body"></div>
      <div class="dt-footer">
        <span class="dt-source"></span>
        <button class="dt-tts dt-tts-sm" id="dt-source-tts" type="button" title="원문 듣기" hidden>🔊</button>
      </div>
    `;
    el.querySelector("#dt-close-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      hidePopover();
    });
    document.body.appendChild(el);
    return el;
  }

  function getOrCreate() {
    if (!popover || !document.body.contains(popover)) {
      popover = createPopover();
    }
    return popover;
  }

  function positionPopover(el, rect) {
    const PAD = 12, PW = 340;
    // 높이는 동적이므로 실제 높이 사용
    const PH = el.offsetHeight || 160;
    let top  = rect.bottom + window.scrollY + PAD;
    let left = rect.left + window.scrollX + rect.width / 2 - PW / 2;
    if (rect.bottom + PH + PAD > window.innerHeight) {
      top = rect.top + window.scrollY - PH - PAD;
    }
    left = Math.max(PAD, Math.min(left, window.innerWidth - PW - PAD));
    el.style.top  = `${top}px`;
    el.style.left = `${left}px`;
  }

  // ── 상태 변경 ─────────────────────────────────────────────────
  function setState(el, state) {
    el.classList.remove("dt-loading", "dt-done", "dt-error");
    el.classList.add(state);
  }

  function buildLoadingRows(el, langs) {
    const body = el.querySelector(".dt-body");
    body.innerHTML = "";
    langs.forEach((code, i) => {
      if (i > 0) {
        const div = document.createElement("div");
        div.className = "dt-divider";
        body.appendChild(div);
      }
      const row = document.createElement("div");
      row.className = "dt-row";
      row.id = `dt-lang-${code}`;

      const c = LANG_COLORS[code] || DEFAULT_COLOR;
      row.innerHTML = `
        <span class="dt-lang" style="color:${c.color};border-color:${c.border};background:${c.bg}">${code.toUpperCase()}</span>
        <span class="dt-text"></span>
        <button class="dt-tts" type="button" title="듣기" hidden>🔊</button>
      `;
      body.appendChild(row);
    });
  }

  function setLoading(el, langs) {
    setState(el, "dt-loading");
    el.querySelector(".dt-icon").textContent = "⟲";
    el.querySelector(".dt-label").textContent = "번역 중...";
    el.querySelector(".dt-source").textContent = "";
    const srcBtn = el.querySelector("#dt-source-tts");
    if (srcBtn) srcBtn.hidden = true;
    stopAudio();
    buildLoadingRows(el, langs);
  }

  function setResult(el, { translations, langs, original }) {
    setState(el, "dt-done");
    el.querySelector(".dt-icon").textContent = "✓";
    el.querySelector(".dt-label").textContent = "번역 완료";

    for (const code of langs) {
      const row = el.querySelector(`#dt-lang-${code}`);
      if (!row) continue;

      const textEl = row.querySelector(".dt-text");
      const ttsBtn = row.querySelector(".dt-tts");
      const t = translations[code];

      if (t && t.success) {
        textEl.textContent = t.text;
        textEl.style.color = "#e0e0e0";

        // 번역 결과 듣기 버튼 활성화 (언어 코드 전달 → 브라우저 TTS 보이스 매칭)
        if (ttsBtn) {
          ttsBtn.hidden = false;
          ttsBtn.onclick = (e) => {
            e.stopPropagation();
            playTTS(t.text, ttsBtn, code);
          };
        }
      } else {
        textEl.textContent = "번역 실패";
        textEl.style.color = "#ef4444";
        if (ttsBtn) ttsBtn.hidden = true;
      }
    }

    const preview = original.length > 30 ? original.slice(0, 30) + "…" : original;
    el.querySelector(".dt-source").textContent = `"${preview}"`;

    // 원문 듣기 버튼 활성화
    const srcBtn = el.querySelector("#dt-source-tts");
    if (srcBtn) {
      srcBtn.hidden = false;
      srcBtn.onclick = (e) => {
        e.stopPropagation();
        playTTS(original, srcBtn);
      };
    }
  }

  function setError(el, message) {
    setState(el, "dt-error");
    el.querySelector(".dt-icon").textContent = "✕";
    el.querySelector(".dt-label").textContent =
      message === "API_KEY_MISSING" ? "API 키 없음" : "번역 실패";

    const body = el.querySelector(".dt-body");
    body.innerHTML = `
      <div class="dt-row">
        <span class="dt-text" style="color:#ef4444;font-size:12px">${
          message === "API_KEY_MISSING" ? "익스텐션 아이콘 → API 키 입력" : message
        }</span>
      </div>
    `;
    el.querySelector(".dt-source").textContent = "";
    const srcBtn = el.querySelector("#dt-source-tts");
    if (srcBtn) srcBtn.hidden = true;
    stopAudio();
  }

  function showPopover(text, rect) {
    const el = getOrCreate();

    // 저장된 언어 목록 가져오기
    chrome.storage.local.get("targetLangs", ({ targetLangs }) => {
      const langs = targetLangs && targetLangs.length > 0 ? targetLangs : ["en", "ko"];
      positionPopover(el, rect);
      el.classList.add("dt-visible");
      setLoading(el, langs);

      // 위치 재조정 (로딩 행이 렌더된 뒤)
      requestAnimationFrame(() => positionPopover(el, rect));

      try {
        chrome.runtime.sendMessage({ type: "TRANSLATE", text });
      } catch (e) {
        setError(el, "페이지를 새로고침(F5) 후 다시 시도해주세요.");
      }
    });
  }

  function hidePopover() {
    stopAudio();
    popover?.classList.remove("dt-visible");
  }

  // background → content 결과 수신
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type !== "TRANSLATION_RESULT") return;
    const el = getOrCreate();
    el.classList.add("dt-visible");
    if (message.success) {
      setResult(el, message.data);
    } else {
      setError(el, message.error ?? "알 수 없는 오류");
    }
  });

  // 드래그 감지 (Command/Control 을 누른 채 드래그해야 번역)
  let modKeyOnDown = false;

  document.addEventListener("mousedown", (e) => {
    modKeyOnDown = e.metaKey || e.ctrlKey;
  });

  document.addEventListener("mouseup", (e) => {
    if (popover?.contains(e.target)) return;
    if (!modKeyOnDown || (!e.metaKey && !e.ctrlKey)) return;
    modKeyOnDown = false;
    setTimeout(() => {
      const selection = window.getSelection();
      const text = selection?.toString().trim();
      if (!text || text.length < 2) return;
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      showPopover(text, rect);
    }, 50);
  });

  // 스크롤 시 위치 재계산
  window.addEventListener("scroll", () => {
    if (!popover?.classList.contains("dt-visible")) return;
    const sel = window.getSelection();
    if (sel?.rangeCount) {
      positionPopover(popover, sel.getRangeAt(0).getBoundingClientRect());
    }
  }, { passive: true });

  // ESC 키로 팝오버 닫기
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!popover?.classList.contains("dt-visible")) return;
    hidePopover();
  });

})();
