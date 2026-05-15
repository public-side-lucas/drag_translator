# Drag Translator — 30초 프로모션 영상 스토리보드

Chrome 웹 스토어 권장 사양: **30초, 1920×1080 (16:9), MP4/H.264, 최대 30MB**.
YouTube 업로드 후 링크를 스토어에 등록하는 방식.

---

## 📋 전체 구성 (30초)

| 컷 | 시간 | 화면 | 내레이션(한) | 내레이션(영) | 효과음 |
|---|------|------|--------------|----------------|--------|
| 1 | 0:00–0:03 | 검은 화면 → 로고 페이드 인 → "Drag Translator" 타이포 등장 | — | — | 서브틀한 신스 휘프 |
| 2 | 0:03–0:06 | 영문 위키피디아 페이지. 커서가 문장 위로 이동 | "해외 문서를 읽다가 막힌 적 있으신가요?" | "Stuck on a foreign article?" | 타자 소리 |
| 3 | 0:06–0:11 | 사용자가 Cmd를 누르고 문장을 드래그 선택. 하이라이트 효과 | "Cmd 또는 Ctrl 키를 누른 채 드래그하세요." | "Just hold Cmd or Ctrl and drag." | 짧은 chime |
| 4 | 0:11–0:16 | 팝오버가 부드럽게 아래에서 올라오며 등장. 로딩 스켈레톤이 shimmer | "단 한 번의 동작으로…" | "A single gesture..." | 우주적인 whoosh |
| 5 | 0:16–0:22 | 스켈레톤이 영어→한국어→일본어→중국어→스페인어 순서로 실제 번역문으로 전환 (각 0.8초씩 stagger) | "14개 언어로 동시에 번역됩니다." | "...translates into 14 languages at once." | 언어별 타이핑 톡톡 |
| 6 | 0:22–0:25 | 카메라가 zoom out. 여러 웹사이트(Twitter/X, arXiv, Reddit)에서 같은 팝오버가 연속으로 나타남 | "어디서든, 어떤 페이지에서든." | "On any site. On any page." | 빠른 컷 전환음 |
| 7 | 0:25–0:28 | ESC 키 클로즈업 → 팝오버가 부드럽게 사라짐 | "ESC로 즉시 닫기." | "Hit ESC to close." | 소프트 pop |
| 8 | 0:28–0:30 | 로고 + CTA: "Chrome 웹 스토어에서 무료 설치" + 스토어 아이콘 | "지금 무료로 설치하세요." | "Install free today." | 로고 사운드 |

---

## 🎬 샷별 상세 지침

### Cut 1 — Logo Intro (0:00–0:03)
- **배경**: 순수 검정 (#000)
- **등장**: 중앙에 우리 아이콘 (A → 가) 128px 크기로 페이드 인 (0.6s)
- **텍스트**: 아이콘 오른쪽에 "Drag Translator" 왼쪽에서 슬라이드 인 (0.4s, ease-out)
- **배경 그라데이션**: 마지막 0.5초 동안 보라→파랑 ambient glow가 양옆에서 부드럽게 나타남

### Cut 2 — The Problem (0:03–0:06)
- 실제 브라우저 창(Chrome) 스크린캐스트
- Wikipedia 영어 페이지 (예: "Translation" 문서)
- 커서가 화면 중앙 문장 위에 놓임
- **카피 오버레이** (좌상단): "Stuck on a foreign article?"

### Cut 3 — The Gesture (0:06–0:11)
- 키보드 UI 오버레이 (화면 하단에 ⌘/Ctrl 키가 눌리는 시각화)
- 문장을 천천히 드래그 선택 (selection highlight = 파란 반투명)
- **하이라이트 효과**: 선택된 텍스트 주위에 미세한 glow

### Cut 4 — The Popover Appears (0:11–0:16)
- 팝오버가 `translateY(-6px) scale(0.97) opacity:0` → `translateY(0) scale(1) opacity:1` 로 등장
  (실제 CSS의 `cubic-bezier(0.16, 1, 0.3, 1)` transition 사용)
- 헤더 아이콘은 spinning `◐` (blue #4a9eff)
- 각 언어 행은 shimmer 스켈레톤 상태

### Cut 5 — Translations Fill In (0:16–0:22)
- 스태거 애니메이션: EN → KO → JA → ZH → ES 순서로 0.8초 간격
- 각 행이 바뀔 때 미세한 스케일 pulse (1.0 → 1.02 → 1.0)
- 헤더 아이콘이 `◐`(파랑 spin) → `✓`(초록)으로 전환
- 헤더 레이블: "TRANSLATING..." → "TRANSLATED"

### Cut 6 — Works Everywhere (0:22–0:25)
- 빠른 컷 전환 (각 0.6초)
  1. Twitter/X 포스트에서 번역
  2. arXiv 논문 abstract에서 번역
  3. Reddit 코멘트에서 번역
- 각 컷마다 팝오버가 같은 디자인으로 등장

### Cut 7 — ESC to Dismiss (0:25–0:28)
- ESC 키 클로즈업 (3D 키캡 애니메이션, 눌림)
- 팝오버가 `opacity: 0, translateY(-6px)` 로 사라짐
- 원본 페이지가 다시 깨끗하게 보임

### Cut 8 — Call to Action (0:28–0:30)
- **배경**: 다크 + 보라/파랑 ambient glow (marquee tile과 동일 톤)
- **중앙**: 아이콘 + "Drag Translator" 로고 락업
- **하단**: "Install free on Chrome Web Store" + Chrome 스토어 배지
- **사운드**: 짧은 로고 스팅 (1초)

---

## 🎨 시각 스타일 가이드

- **폰트**: SF Pro / Inter (서양어), Noto Sans KR (한글)
- **배경 톤**: `#0f0f0f ~ #16141e` 다크 그라데이션
- **액센트 컬러**: 언어별 브랜드 컬러 (EN=`#4a9eff`, KO=`#a78bfa`, JA=`#f472b6`, ZH=`#fb923c`, ES=`#facc15`)
- **ambient glow**: 보라 + 파랑 radial gradients, 20% opacity 이하
- **아이콘/UI**: `content.css`의 실제 스타일(`border-radius: 12px`, `box-shadow`)을 그대로 재현

## 🎵 사운드 디자인

- **BGM**: Ambient, 가벼운 신스 패드 (80-100 BPM)
  추천 무료: Epidemic Sound "Waiting Around" / YouTube Audio Library "Future Design"
- **SFX**:
  - `whoosh.wav` — 팝오버 등장 (0:11)
  - `chime_soft.wav` — 번역 완료 (0:20)
  - `key_click.wav` — ESC 눌림 (0:26)
  - `logo_sting.wav` — CTA (0:29)

## 🛠 제작 권장 툴

- **After Effects**: 팝오버 애니메이션 + 키 UI 모션
- **Figma / Rive**: 정적 목업 → 애니메이션 내보내기
- **ScreenStudio (macOS)** / **OBS**: 실제 브라우저 스크린캐스트
- **Resolve**: 최종 편집 · 컬러 · 사운드 믹스

## 📤 내보내기 사양

- **해상도**: 1920×1080
- **프레임레이트**: 60 fps (부드러운 팝오버 애니메이션 표현)
- **코덱**: H.264, CRF 18
- **오디오**: AAC 192kbps, -14 LUFS
- **길이**: 정확히 30초
- **파일 크기**: < 30MB

---

**Tip**: 스토리보드 대로 실사 촬영이 어렵다면, `screenshot_1_hero.png`, `screenshot_3_loading.png`, `screenshot_4_result.png` 3장을 가지고 After Effects에서 팝오버 등장/스켈레톤→채워짐 트랜지션만 구현해도 핵심 메시지는 전달됩니다.
