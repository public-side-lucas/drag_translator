# Drag Translator — 전용 목적 & 권한 요청 이유

Chrome 웹 스토어 개발자 대시보드의 "스토어 등록 정보(Privacy practices)" 탭에
그대로 붙여넣을 수 있도록, 항목별로 한국어/영어 버전을 모두 작성했습니다.

---

## 1. 전용 목적 (Single Purpose)

### 🇰🇷 한국어

Drag Translator는 **"웹페이지에서 드래그한 텍스트를 여러 언어로 즉시 번역해 팝오버로 보여주는 것"**
단 하나의 목적을 가진 확장 프로그램입니다.

사용자가 Cmd(Mac) 또는 Ctrl(Windows) 키를 누른 채 웹페이지의 텍스트를 드래그 선택하면,
선택된 원문을 Google Gemini API로 전송해 사용자가 사전에 지정한 14개 언어 중 원하는 언어들로
번역한 결과를 선택 영역 근처에 뜨는 팝오버 UI로 보여줍니다. 그 외의 기능
(광고 차단, 브라우저 히스토리 조작, 탭 관리, 데이터 수집 등)은 일체 수행하지 않습니다.

### 🇺🇸 English

Drag Translator has a **single, focused purpose**: translating text that the user
drag-selects on any webpage into multiple languages, and displaying the results
in an in-page popover.

When the user holds Cmd (Mac) or Ctrl (Windows) and drag-selects text, the selected
string is sent to the Google Gemini API, and the translations (into up to 14 languages
the user has chosen) are rendered in a compact popover anchored to the selection.
The extension performs no other function — no ad blocking, no history manipulation,
no tab management, no data collection.

---

## 2. 권한별 요청 사유 (Permission Justification)

manifest.json이 선언한 권한: `storage`, host_permissions 1개, 그리고
`<all_urls>` content script 매칭. 각각에 대해 최소 권한 원칙(Principle of Least Privilege)을
따르는 이유를 명시합니다.

### 2-1. `storage` 권한

#### 🇰🇷 한국어
사용자가 입력한 **Gemini API 키**와 **선호 번역 언어 목록**을 브라우저 로컬에만 저장하기 위해
`chrome.storage.local` API를 사용합니다. 저장된 값은 오직 사용자의 브라우저 내에만 존재하며,
외부 서버로 전송되지 않습니다. 확장 프로그램을 껐다 켜거나 브라우저를 재시작해도 설정이
유지되도록 하는 데 필수적인 권한입니다.

저장되는 키는 다음 3가지 뿐입니다:
- `apiKey`: 사용자의 Gemini API 키 (사용자 본인 소유)
- `targetLangs`: 사용자가 선택한 번역 대상 언어 코드 배열 (예: `["en", "ko", "ja"]`)
- `preferredModel`: API 키 검증 시 선택된 Gemini 모델 문자열

#### 🇺🇸 English
We use `chrome.storage.local` to persist **the user's Gemini API key** and their
**preferred target languages** on-device. These values never leave the user's
browser — we don't sync them, we don't transmit them. This permission is essential
so that settings survive browser restarts and extension reloads.

Only three keys are stored:
- `apiKey` — the user's own Gemini API key
- `targetLangs` — an array of language codes the user chose (e.g. `["en", "ko", "ja"]`)
- `preferredModel` — the Gemini model that succeeded during key validation

### 2-2. Host permission: `https://generativelanguage.googleapis.com/*`

#### 🇰🇷 한국어
번역 기능을 제공하려면 사용자가 선택한 텍스트를 Google의 공식 Gemini API 엔드포인트로
전송해야 합니다. `https://generativelanguage.googleapis.com`은 Google Gemini의
공식 도메인이며, 이 도메인에 대한 host 권한 없이는 `fetch` 요청이 CORS 정책상
실패합니다. 이 권한은 오직 번역 요청과 API 키 검증 요청에만 사용되며, 다른
호스트에는 어떤 데이터도 전송하지 않습니다. (`host_permissions` 배열에 해당 도메인
딱 하나만 선언되어 있습니다.)

#### 🇺🇸 English
To provide translation, the extension must call Google's official Gemini API
endpoint, hosted at `https://generativelanguage.googleapis.com`. Without host
permission for that exact domain, the `fetch` request is blocked by CORS. This
permission is used only for (1) translation requests and (2) one-time API-key
validation. No request is ever sent to any other host — the `host_permissions`
array contains exactly one entry.

### 2-3. Content script with `<all_urls>` match

#### 🇰🇷 한국어
사용자가 "모든 웹사이트에서" 드래그 번역을 쓸 수 있어야 하는 것이 이 확장의 핵심
가치이므로, `content_scripts.matches` 는 `<all_urls>` 로 지정되어 있습니다.
그러나 content script가 하는 일은 다음 3가지로 엄격히 제한됩니다:

1. `mousedown`/`mouseup`/`keydown` 이벤트를 리스닝해 **Cmd·Ctrl + 드래그** 제스처 감지
2. 감지된 텍스트(사용자가 직접 선택한 영역)만 `chrome.runtime.sendMessage` 로 백그라운드에 전달
3. 번역 결과가 돌아오면 팝오버 DOM 요소 하나를 `document.body` 에 주입해 렌더링

페이지의 다른 내용을 스크랩하거나, 쿠키·localStorage·폼 입력값을 읽거나, 네트워크
요청을 가로채는 동작은 일체 하지 않습니다. 또한 사용자가 `Cmd/Ctrl` 수정 키를
누르지 않고 일반적으로 드래그한 경우에는 아무 동작도 하지 않습니다.

#### 🇺🇸 English
Because the core value proposition is "works on any page," the content script
is declared with `<all_urls>`. However, the content script does only three things:

1. Listens for `mousedown`, `mouseup`, and `keydown` events to detect the
   **Cmd/Ctrl + drag** gesture (and ESC to dismiss).
2. Forwards the user-selected text (and only that text) to the background service
   worker via `chrome.runtime.sendMessage`.
3. When a translation result arrives, injects a single popover DOM element into
   `document.body` to render it.

It does not scrape page content, read cookies, localStorage, or form values, or
intercept network requests. Without the Cmd/Ctrl modifier held during drag,
the extension does nothing.

### 2-4. Remote code 사용 여부

#### 🇰🇷 한국어
**원격 코드를 사용하지 않습니다.** 모든 JavaScript는 확장 프로그램 패키지에
정적으로 포함되어 있으며, `eval`, `new Function`, 외부 스크립트 로딩 등은 사용하지
않습니다. Google Gemini API로는 오직 JSON 데이터만 주고받습니다.

#### 🇺🇸 English
**No remote code.** All JavaScript is statically bundled in the extension package.
We do not use `eval`, `new Function`, or dynamically load external scripts.
All communication with the Gemini API is JSON-only.

---

## 3. 데이터 사용 및 개인정보 정책 (Data Usage)

스토어 대시보드의 "개인정보 보호" 섹션 체크리스트와 정확히 매칭되는 답변입니다.

### 🇰🇷 한국어

| 항목 | 수집 여부 | 설명 |
|------|:--:|------|
| 개인 식별 정보(PII) | ✗ | 수집하지 않습니다. |
| 사용자 활동 로그 | ✗ | 어떠한 분석 도구도 내장되어 있지 않습니다. |
| 웹사이트 콘텐츠 | △ (일시적) | 사용자가 직접 드래그 선택한 텍스트만, 번역 요청 시점에 Google Gemini API로 전송됩니다. 우리 서버에 저장·기록되지 않으며, 요청이 끝나면 메모리에서 사라집니다. |
| 인증 정보 | △ (로컬 저장) | 사용자의 Gemini API 키는 `chrome.storage.local`에만 저장됩니다. 외부 서버로 전송·동기화되지 않습니다. |
| 위치, 금융, 건강 정보 등 | ✗ | 수집·전송하지 않습니다. |
| 데이터 판매 | ✗ | 절대 판매하지 않습니다. |
| 제3자와 공유 | ✗ | Google(번역을 수행하는 API 제공자) 외에 어떤 제3자에게도 전달하지 않습니다. |
| 광고 목적 사용 | ✗ | 사용하지 않습니다. |

**공개 서약 (Chrome Web Store 개발자 프로그램 정책 준수):**
- 인증된 용도 이외의 목적으로 사용자 데이터를 사용·전송하지 않습니다.
- 사용자 데이터를 제3자에게 판매하거나 이전하지 않습니다.
- 사용자 데이터를 신용 조사, 대출 심사, 광고 목적으로 사용하지 않습니다.

### 🇺🇸 English

| Item | Collected? | Notes |
|------|:--:|------|
| Personal identifiers | ✗ | Not collected. |
| Activity / analytics | ✗ | No analytics SDK is embedded. |
| Website content | △ (transient) | Only the text the user deliberately drag-selects is sent to Google's Gemini API at the moment of translation. It is not stored on any server we control. |
| Credentials | △ (local only) | The user's Gemini API key is stored in `chrome.storage.local` and never synced or transmitted off-device. |
| Location, finance, health, etc. | ✗ | Not collected or transmitted. |
| Data sale | ✗ | We never sell user data. |
| Third-party sharing | ✗ | No third party other than Google (as the API provider) ever sees the data. |
| Advertising | ✗ | Not used for ads. |

**Developer Program Policies pledge:**
- We do not use or transfer user data for purposes unrelated to the extension's single purpose.
- We do not sell or transfer user data to third parties.
- We do not use user data for creditworthiness, lending, or advertising.

---

## 4. 요약표 — Chrome Web Store 양식에 복사용

| Chrome 스토어 양식 필드 | 값 |
|-------------------------|---|
| **Single purpose** | Translate drag-selected text into multiple languages via an in-page popover. |
| **`storage` justification** | Persist the user's own Gemini API key and preferred target languages locally on-device so settings survive restarts. No sync or remote storage. |
| **Host permission `https://generativelanguage.googleapis.com/*` justification** | Required to call Google's official Gemini API endpoint. Used exclusively for translation requests and API-key validation. |
| **Broad host permission (content script `<all_urls>`)** | The extension's value is enabling drag-to-translate on any site. The script only listens for Cmd/Ctrl+drag + ESC, forwards the selected text, and renders a single popover. It reads no other page content. |
| **Remote code use** | None. All code is statically bundled. |
| **Data handling** | The selected text is sent only to Google's Gemini API at translation time. The API key is stored locally via `chrome.storage.local`. No analytics, no tracking, no third-party sharing. |
