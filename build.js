#!/usr/bin/env node
/**
 * Chrome Web Store 업로드용 빌드 스크립트
 *
 * 사용법:
 *   node build.js
 *
 * 동작:
 *   1) manifest.json 에서 name / version 읽기
 *   2) 확장에 실제로 필요한 파일만 모아서 ZIP 생성
 *   3) dist/{name}-v{version}.zip 으로 저장
 *
 * 의존성 없음 (macOS / Linux 내장 zip 사용)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const DIST_DIR = path.join(ROOT, 'dist');

// Chrome 확장에 실제로 포함할 파일/폴더 (화이트리스트 방식)
const INCLUDE = [
  'manifest.json',
  'background.js',
  'content.js',
  'content.css',
  'popup',
  'icons',
];

// 절대 포함되면 안 되는 패턴 (zip -x 로 전달)
const EXCLUDE_PATTERNS = [
  '*.DS_Store',
  '__MACOSX/*',
  '*.map',
  '*.log',
];

function readManifest() {
  const manifestPath = path.join(ROOT, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('manifest.json 을 찾을 수 없습니다.');
  }
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
}

function validateIncludes() {
  const missing = INCLUDE.filter(
    (item) => !fs.existsSync(path.join(ROOT, item)),
  );
  if (missing.length > 0) {
    throw new Error(
      `다음 파일/폴더가 존재하지 않습니다:\n  - ${missing.join('\n  - ')}`,
    );
  }
}

function ensureZipBinary() {
  try {
    execSync('command -v zip', { stdio: 'ignore' });
  } catch {
    throw new Error(
      'zip 명령어를 찾을 수 없습니다. macOS/Linux 환경에서 실행해 주세요.',
    );
  }
}

function toSlug(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function build() {
  const manifest = readManifest();
  const slug = toSlug(manifest.name);
  const zipName = `${slug}-v${manifest.version}.zip`;
  const zipPath = path.join(DIST_DIR, zipName);

  console.log(`\n📦  ${manifest.name} v${manifest.version} 빌드 시작`);
  console.log(`────────────────────────────────────────`);

  validateIncludes();
  ensureZipBinary();

  if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
  }

  // 같은 이름의 기존 zip 이 있으면 덮어쓰기 위해 삭제
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }

  const includeArgs = INCLUDE.map((f) => `"${f}"`).join(' ');
  const excludeArgs = EXCLUDE_PATTERNS.map((p) => `-x "${p}"`).join(' ');

  // -r: 재귀, -X: 확장 속성/uid/gid 제거 (Chrome Web Store 권장)
  // -q: 조용히 (오류만 출력)
  const cmd = `cd "${ROOT}" && zip -r -X -q "${zipPath}" ${includeArgs} ${excludeArgs}`;

  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch (err) {
    throw new Error(`zip 명령 실행 실패: ${err.message}`);
  }

  const stat = fs.statSync(zipPath);

  console.log(`✅  빌드 완료`);
  console.log(`📁  파일 :  dist/${zipName}`);
  console.log(`📏  크기 :  ${formatSize(stat.size)}`);
  console.log(
    `\n👉  Chrome Web Store 업로드:\n    https://chrome.google.com/webstore/devconsole/\n`,
  );
}

try {
  build();
} catch (err) {
  console.error(`\n❌  빌드 실패: ${err.message}\n`);
  process.exit(1);
}
