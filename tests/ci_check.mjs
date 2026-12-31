#!/usr/bin/env node
/**
 * 맘케어컨설팅 — 경량 정적 CI 검사 스크립트
 * ---------------------------------------------------------------------------
 * · Node 20+ 내장 모듈만 사용 (외부 의존성 0, npm install 불필요)
 * · 실행:  node tests/ci_check.mjs        (어느 작업 디렉터리에서 실행해도 저장소 루트 기준)
 * · 종료 코드:  모든 검사 통과 0 / 하나라도 실패 1
 *
 * 검사 범위
 *  1) data/*.json 파싱 + 필수 필드 스키마 검증
 *  2) 개인정보 회귀 방지 — 후기 원문 닉네임 재유입 차단·마스킹 확인·전화번호 화이트리스트
 *  3) index.html · sw.js · js/app.js · css/style.css · manifest.webmanifest 의 로컬 에셋 참조 존재(404 0건)
 *  4) JS 문법 검사 (node --check)
 *  5) sw.js 캐시 버스팅 버전 존재·일치, PWA 매니페스트 스키마, 민감정보(API 키 패턴 등) 0건
 * ---------------------------------------------------------------------------
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ==========================================================================
 * 공통 유틸
 * ========================================================================== */

const results = [];

function record(group, name, fn) {
  try {
    const out = fn();
    const summary = typeof out === 'string' ? out : (out && out.summary) || 'OK';
    const details = (out && out.details) || [];
    results.push({ group, name, pass: true, summary, details });
  } catch (err) {
    const details = (err && err.details) || [];
    results.push({
      group,
      name,
      pass: false,
      summary: (err && err.message) || String(err),
      details,
    });
  }
}

function fail(message, details) {
  const err = new Error(message);
  if (Array.isArray(details) && details.length) err.details = details;
  throw err;
}

function assert(condition, message, details) {
  if (!condition) fail(message, details);
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isHttpsUrl(v) {
  if (!isNonEmptyString(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname;
  } catch {
    return false;
  }
}

function isValidYmd(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function readRel(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function listFilesRel(dirRel, filterFn) {
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isFile() && filterFn(d.name))
    .map((d) => `${dirRel}/${d.name}`)
    .sort();
}

const jsonCache = new Map();
function parseJsonFile(rel) {
  if (jsonCache.has(rel)) {
    const hit = jsonCache.get(rel);
    if (hit.error) throw hit.error;
    return hit.value;
  }
  let text;
  try {
    text = readRel(rel);
  } catch (err) {
    const e = new Error(`${rel} 파일을 읽을 수 없습니다: ${err.message}`);
    jsonCache.set(rel, { error: e });
    throw e;
  }
  try {
    const value = JSON.parse(text);
    jsonCache.set(rel, { value });
    return value;
  } catch (err) {
    const e = new Error(`${rel} JSON 파싱 실패: ${err.message}`);
    jsonCache.set(rel, { error: e });
    throw e;
  }
}

/* ==========================================================================
 * 1. 데이터 JSON — 파싱 & 스키마
 * ========================================================================== */

const DATA_DIR = 'data';
const EXPECTED_DATA_FILES = ['activities.json', 'faq.json', 'reviews.json'];
const dataFiles = (() => {
  const abs = path.join(ROOT, DATA_DIR);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((n) => n.endsWith('.json'))
    .sort();
})();

record('데이터 JSON', 'data/*.json 필수 파일 존재', () => {
  assert(dataFiles.length > 0, 'data/ 디렉터리에 JSON 파일이 없습니다');
  const missing = EXPECTED_DATA_FILES.filter((f) => !dataFiles.includes(f));
  assert(missing.length === 0, `필수 데이터 파일 누락: ${missing.join(', ')}`);
  return `data/*.json ${dataFiles.length}개 (${dataFiles.join(', ')})`;
});

for (const file of dataFiles) {
  const rel = `${DATA_DIR}/${file}`;
  record('데이터 JSON', `JSON 파싱 · ${rel}`, () => {
    const data = parseJsonFile(rel);
    assert(isPlainObject(data), '최상위가 JSON 객체가 아닙니다');
    const itemCount = Array.isArray(data.items) ? data.items.length : null;
    return itemCount === null
      ? 'JSON 파싱 OK'
      : `JSON 파싱 OK · items ${itemCount}개`;
  });
}

function schemaActivities(d) {
  const errs = [];
  if (!isPlainObject(d)) return ['최상위가 객체가 아닙니다'];
  const cats = Array.isArray(d.categories) ? d.categories : [];
  if (!(Array.isArray(d.categories) && cats.length > 0 && cats.every(isNonEmptyString))) {
    errs.push('categories: 비어 있지 않은 문자열 배열이어야 합니다');
  }
  if (!isNonEmptyString(d.note)) errs.push('note: 비어 있지 않은 문자열이어야 합니다');
  if (!(Array.isArray(d.items) && d.items.length > 0)) errs.push('items: 비어 있지 않은 배열이어야 합니다');

  const catSet = new Set(cats);
  const ids = new Set();
  const ytIds = new Set();
  const items = Array.isArray(d.items) ? d.items : [];

  items.forEach((it, i) => {
    const tag = `items[${i}]${it && it.id ? ` (${it.id})` : ''}`;
    if (!isPlainObject(it)) {
      errs.push(`${tag}: 객체가 아닙니다`);
      return;
    }
    if (!(isNonEmptyString(it.id) && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(it.id))) {
      errs.push(`${tag}: id 누락 또는 형식 오류(영문·숫자·-·_)`);
    } else if (ids.has(it.id)) {
      errs.push(`${tag}: id 중복`);
    } else {
      ids.add(it.id);
    }
    // 날짜는 YYYY.MM / YYYY.MM.DD 형식. 진행 중인 경력(현재)은 '현재' 허용
    const dateOk = isNonEmptyString(it.date) && (it.date === '현재' || /^\d{4}(?:\.\d{1,2}){0,2}$/.test(it.date));
    if (!dateOk) {
      errs.push(`${tag}: date 형식 오류 (YYYY.MM · YYYY.MM.DD · 현재)`);
    }
    if (!(isNonEmptyString(it.category) && catSet.has(it.category))) {
      errs.push(`${tag}: category가 categories에 없습니다 (${JSON.stringify(it.category)})`);
    }
    if (!isNonEmptyString(it.title)) errs.push(`${tag}: title 누락`);
    if (!isNonEmptyString(it.subtitle)) errs.push(`${tag}: subtitle 누락`);
    // link는 없거나(null) { label, url(https) } 객체여야 한다
    if (it.link !== null && it.link !== undefined) {
      if (!isPlainObject(it.link) || !isNonEmptyString(it.link.label) || !isHttpsUrl(it.link.url)) {
        errs.push(`${tag}: link { label, url(https) } 형식 오류`);
      }
    }

    const isMedia = it.category === '동영상' || it.category === 'Shorts';
    if (isMedia) {
      if (!(isNonEmptyString(it.youtubeId) && /^[A-Za-z0-9_-]{11}$/.test(it.youtubeId))) {
        errs.push(`${tag}: youtubeId(11자) 누락/형식 오류`);
      } else if (ytIds.has(it.youtubeId)) {
        errs.push(`${tag}: youtubeId 중복 (${it.youtubeId})`);
      } else {
        ytIds.add(it.youtubeId);
      }
      if (!isNonEmptyString(it.views)) errs.push(`${tag}: views 누락 (동영상/Shorts)`);
      if (!isNonEmptyString(it.flag)) errs.push(`${tag}: flag 누락 (동영상/Shorts)`);
    }

    for (const key of ['place', 'affiliation', 'summary', 'note', 'views', 'flag']) {
      if (it[key] !== undefined && typeof it[key] !== 'string') {
        errs.push(`${tag}: ${key}는 문자열이어야 합니다`);
      }
    }
  });
  return errs;
}

function schemaFaq(d) {
  const errs = [];
  if (!isPlainObject(d)) return ['최상위가 객체가 아닙니다'];
  for (const key of ['title', 'source', 'disclaimer']) {
    if (!isNonEmptyString(d[key])) errs.push(`${key}: 비어 있지 않은 문자열이어야 합니다`);
  }
  const cats = Array.isArray(d.categories) ? d.categories : [];
  if (!(Array.isArray(d.categories) && cats.length > 0 && cats.every(isNonEmptyString))) {
    errs.push('categories: 비어 있지 않은 문자열 배열이어야 합니다');
  }
  if (!(Array.isArray(d.items) && d.items.length > 0)) errs.push('items: 비어 있지 않은 배열이어야 합니다');

  const catSet = new Set(cats);
  const ids = new Set();
  (Array.isArray(d.items) ? d.items : []).forEach((it, i) => {
    const tag = `items[${i}]${it && it.id ? ` (${it.id})` : ''}`;
    if (!isPlainObject(it)) {
      errs.push(`${tag}: 객체가 아닙니다`);
      return;
    }
    if (!isNonEmptyString(it.id)) {
      errs.push(`${tag}: id 누락`);
    } else if (ids.has(it.id)) {
      errs.push(`${tag}: id 중복`);
    } else {
      ids.add(it.id);
    }
    if (!(isNonEmptyString(it.category) && catSet.has(it.category))) {
      errs.push(`${tag}: category가 categories에 없습니다 (${JSON.stringify(it.category)})`);
    }
    if (!isNonEmptyString(it.question)) errs.push(`${tag}: question 누락`);
    if (!(isNonEmptyString(it.answer) && it.answer.trim().length >= 10)) {
      errs.push(`${tag}: answer 누락 또는 너무 짧음`);
    }
  });
  return errs;
}

function schemaReviews(d) {
  const errs = [];
  if (!isPlainObject(d)) return ['최상위가 객체가 아닙니다'];
  if (!isNonEmptyString(d.note)) errs.push('note: 비어 있지 않은 문자열이어야 합니다');
  if (
    !isPlainObject(d.cta) ||
    !isNonEmptyString(d.cta.label) ||
    !(isNonEmptyString(d.cta.href) && /^(?:sms:|tel:|https:\/\/)/.test(d.cta.href))
  ) {
    errs.push('cta: { label, href(sms:·tel:·https://) } 누락/형식 오류');
  }
  if (!(Array.isArray(d.items) && d.items.length > 0)) errs.push('items: 비어 있지 않은 배열이어야 합니다');

  const ids = new Set();
  (Array.isArray(d.items) ? d.items : []).forEach((it, i) => {
    const tag = `items[${i}]${it && it.id ? ` (${it.id})` : ''}`;
    if (!isPlainObject(it)) {
      errs.push(`${tag}: 객체가 아닙니다`);
      return;
    }
    if (!isNonEmptyString(it.id)) {
      errs.push(`${tag}: id 누락`);
    } else if (ids.has(it.id)) {
      errs.push(`${tag}: id 중복`);
    } else {
      ids.add(it.id);
    }
    if (!isValidYmd(it.date)) errs.push(`${tag}: date 누락/형식 오류 (YYYY-MM-DD)`);
    for (const key of ['source', 'sourceType', 'title', 'quote', 'author', 'linkLabel']) {
      if (!isNonEmptyString(it[key])) errs.push(`${tag}: ${key} 누락`);
    }
    if (isNonEmptyString(it.sourceType) && !/^[a-z][a-z0-9-]*$/.test(it.sourceType)) {
      errs.push(`${tag}: sourceType 형식 오류 (소문자 영문)`);
    }
    if (!isHttpsUrl(it.url)) errs.push(`${tag}: url 누락/형식 오류 (https)`);
  });
  return errs;
}

const SCHEMAS = {
  'activities.json': {
    fn: schemaActivities,
    label: 'activities.json',
  },
  'faq.json': {
    fn: schemaFaq,
    label: 'faq.json',
  },
  'reviews.json': {
    fn: schemaReviews,
    label: 'reviews.json',
  },
};

for (const file of EXPECTED_DATA_FILES) {
  const rel = `${DATA_DIR}/${file}`;
  record('데이터 JSON', `스키마 검증 · ${rel}`, () => {
    const data = parseJsonFile(rel);
    const errs = SCHEMAS[file].fn(data);
    assert(errs.length === 0, `${rel}: 스키마 오류 ${errs.length}건`, errs.map((e) => `• ${e}`));
    const n = Array.isArray(data.items) ? data.items.length : 0;
    return `필수 필드 OK · 항목 ${n}개`;
  });
}

/* ==========================================================================
 * 2. 개인정보 회귀 방지
 * ========================================================================== */

const SITE_TEXT_FILES = (() => {
  const files = ['index.html', 'sw.js', 'manifest.webmanifest'];
  for (const f of dataFiles) files.push(`${DATA_DIR}/${f}`);
  for (const f of listFilesRel('js', (n) => n.endsWith('.js'))) files.push(f);
  for (const f of listFilesRel('css', (n) => n.endsWith('.css'))) files.push(f);
  return files.filter((f) => fs.existsSync(path.join(ROOT, f)));
})();

// 후기 원문에서 마스킹된 개인 닉네임 — 원문 표기가 다시 들어오면 실패한다.
// 새 후기의 닉네임을 마스킹할 때는 원문 닉네임을 여기 blocklist에 추가할 것.
const NICKNAME_BLOCKLIST = ['토르이모'];

// 사이트에 공개해도 되는 전화번호(센터 대표번호) — 숫자만 정규화한 형태
const ALLOWED_PHONE_DIGITS = new Set(['01088924925']);

function scanFiles(files, lineFn) {
  const hits = [];
  for (const rel of files) {
    const text = readRel(rel);
    const lines = text.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const res = lineFn(line, rel, idx + 1);
      if (res) hits.push(...res.map((h) => `${rel}:${idx + 1} — ${h}`));
    });
  }
  return hits;
}

record('개인정보 회귀 방지', '후기 원문 닉네임 재유입 차단 (blocklist)', () => {
  const hits = scanFiles(SITE_TEXT_FILES, (line) => {
    const found = NICKNAME_BLOCKLIST.filter((word) => line.includes(word));
    return found.length ? found.map((w) => `원문 닉네임 "${w}" 발견`) : null;
  });
  assert(hits.length === 0, `원문 닉네임 재유입 ${hits.length}건`, hits);
  return `${SITE_TEXT_FILES.length}개 파일 스캔 · 원문 닉네임 0건 (blocklist ${NICKNAME_BLOCKLIST.length}개)`;
});

function walkStrings(value, onString, pathStr = '$') {
  if (typeof value === 'string') {
    onString(value, pathStr);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => walkStrings(v, onString, `${pathStr}[${i}]`));
  } else if (isPlainObject(value)) {
    for (const [k, v] of Object.entries(value)) walkStrings(v, onString, `${pathStr}.${k}`);
  }
}

record('개인정보 회귀 방지', '후기 인용 닉네임 마스킹(*) 확인', () => {
  const reviews = parseJsonFile(`${DATA_DIR}/reviews.json`);
  const quoted = [];
  walkStrings(reviews, (str, p) => {
    for (const m of str.matchAll(/[‘“]([^’”]{1,40})[’”]/g)) {
      quoted.push({ path: p, inner: m[1], raw: m[0] });
    }
  });
  const errs = [];
  for (const q of quoted) {
    if (!q.inner.includes('*')) {
      errs.push(`${q.path}: 인용 표기 ${q.raw} 에 마스킹(*)이 없습니다`);
    }
  }
  assert(errs.length === 0, `마스킹되지 않은 인용 닉네임 ${errs.length}건`, errs);
  const masked = quoted.filter((q) => q.inner.includes('*')).length;
  return quoted.length === 0
    ? '인용 닉네임 없음 — 마스킹 위반 0건'
    : `인용 닉네임 ${quoted.length}건 중 마스킹 ${masked}건 확인 · 위반 0건`;
});

record('개인정보 회귀 방지', '전화번호 화이트리스트 (센터 번호 외 0건)', () => {
  // 긴 숫자열(예: 지도 CID 7326002818971841496) 안의 부분 일치는 제외한다
  const phoneRe = /(?<!\d)(?:\+?82[-.\s]?)?0?1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g;
  const hits = [];
  for (const rel of SITE_TEXT_FILES) {
    const text = readRel(rel);
    for (const m of text.matchAll(phoneRe)) {
      let digits = m[0].replace(/\D/g, '');
      if (digits.startsWith('82')) digits = '0' + digits.slice(2);
      if (!ALLOWED_PHONE_DIGITS.has(digits)) {
        hits.push(`${rel}: 허용되지 않은 전화번호 ${m[0]}`);
      }
    }
  }
  assert(hits.length === 0, `센터 번호 외 전화번호 ${hits.length}건`, hits);
  return `${SITE_TEXT_FILES.length}개 파일 스캔 · 허용 외 번호 0건`;
});

/* ==========================================================================
 * 3. 로컬 에셋 참조 존재 (404 0건)
 * ========================================================================== */

function isLocalRef(ref) {
  if (typeof ref !== 'string') return false;
  const r = ref.trim();
  if (!r) return false;
  if (/^(?:#|data:|blob:|mailto:|tel:|sms:|javascript:)/i.test(r)) return false;
  if (/^(?:https?:)?\/\//i.test(r)) return false;
  // 템플릿 플레이스홀더·공백 포함 값은 로컬 경로가 아니다
  if (/[{}<>]/.test(r) || /\s/.test(r)) return false;
  return true;
}

function resolveLocalRef(ref, baseDir) {
  let clean = ref.trim().split('#')[0].split('?')[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    /* keep as-is */
  }
  if (clean.startsWith('/')) clean = clean.slice(1);
  else clean = path.posix.join(baseDir || '.', clean);
  clean = path.posix.normalize(clean);
  if (clean === '.' || clean === '' || clean === './') clean = 'index.html';
  if (clean.endsWith('/')) clean += 'index.html';
  return clean;
}

function refsFromHtml(html) {
  const refs = [];
  for (const m of html.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)) {
    refs.push(m[1]);
  }
  for (const m of html.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) {
    for (const cand of m[1].split(',')) {
      const u = cand.trim().split(/\s+/)[0];
      if (u) refs.push(u);
    }
  }
  return refs;
}

function refsFromJsLiterals(code) {
  const refs = [];
  for (const m of code.matchAll(/['"`](\.\.?\/[^'"`\s]+)['"`]/g)) {
    refs.push(m[1]);
  }
  return refs;
}

function refsFromCss(css) {
  const refs = [];
  for (const m of css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
    refs.push(m[2].trim());
  }
  for (const m of css.matchAll(/@import\s+(?:url\()?\s*['"]([^'"]+)['"]/gi)) {
    refs.push(m[1]);
  }
  return refs;
}

function auditRefs(refs, baseDir) {
  const unique = new Set();
  const missing = [];
  for (const raw of refs) {
    if (!isLocalRef(raw)) continue;
    const rel = resolveLocalRef(raw, baseDir);
    if (unique.has(rel)) continue;
    unique.add(rel);
    if (rel.startsWith('..')) {
      missing.push(`${raw} → 저장소 밖 경로 (${rel})`);
      continue;
    }
    const abs = path.join(ROOT, rel);
    let ok = false;
    try {
      const st = fs.statSync(abs);
      ok = st.isFile() && st.size > 0;
    } catch {
      ok = false;
    }
    if (!ok) missing.push(`${raw} → ${rel} 없음(또는 0바이트)`);
  }
  return { refs: unique.size, missing, files: [...unique] };
}

function auditAllAssets() {
  const groups = [];
  // index.html — 문서 기준 상대경로(루트)
  groups.push({
    key: 'index',
    name: 'index.html 로컬 참조 존재 (src·href·srcset)',
    baseDir: '',
    refs: refsFromHtml(readRel('index.html')),
  });
  // sw.js — 서비스 워커 스크립트 위치(루트) 기준
  groups.push({
    key: 'sw',
    name: 'sw.js 로컬 참조 존재 (CORE·fetch 경로)',
    baseDir: '',
    refs: refsFromJsLiterals(readRel('sw.js')),
  });
  // js/*.js — 문서(base) 기준 상대경로(루트)
  for (const rel of listFilesRel('js', (n) => n.endsWith('.js'))) {
    groups.push({
      key: rel,
      name: `${rel} 로컬 참조 존재`,
      baseDir: '',
      refs: refsFromJsLiterals(readRel(rel)),
    });
  }
  // css/*.css — 스타일시트 위치 기준
  for (const rel of listFilesRel('css', (n) => n.endsWith('.css'))) {
    groups.push({
      key: rel,
      name: `${rel} url() 로컬 참조 존재`,
      baseDir: path.posix.dirname(rel),
      refs: refsFromCss(readRel(rel)),
    });
  }
  // manifest.webmanifest — 매니페스트 위치(루트) 기준
  {
    const man = parseJsonFile('manifest.webmanifest');
    const refs = [];
    if (typeof man.start_url === 'string') refs.push(man.start_url);
    for (const icon of Array.isArray(man.icons) ? man.icons : []) {
      if (icon && typeof icon.src === 'string') refs.push(icon.src);
    }
    groups.push({
      key: 'manifest',
      name: 'manifest.webmanifest 로컬 참조 존재 (start_url·icons)',
      baseDir: '',
      refs,
    });
  }
  for (const g of groups) g.audit = auditRefs(g.refs, g.baseDir);
  return groups;
}

let assetGroupsCache = null;
function getAssetGroups() {
  if (!assetGroupsCache) assetGroupsCache = auditAllAssets();
  return assetGroupsCache;
}

record('로컬 에셋 참조 (404 0건)', 'index.html 로컬 참조 존재 (src·href·srcset)', () => {
  const g = getAssetGroups().find((x) => x.key === 'index');
  assert(g.audit.missing.length === 0, `index.html: 누락 ${g.audit.missing.length}건 (404)`, g.audit.missing);
  return `로컬 참조 ${g.audit.refs}개 모두 존재 · 404 0건`;
});

record('로컬 에셋 참조 (404 0건)', 'sw.js 로컬 참조 존재 (CORE·fetch 경로)', () => {
  const g = getAssetGroups().find((x) => x.key === 'sw');
  assert(g.audit.refs > 0, 'sw.js에서 로컬 참조를 찾지 못했습니다');
  assert(g.audit.missing.length === 0, `sw.js: 누락 ${g.audit.missing.length}건 (404)`, g.audit.missing);
  return `로컬 참조 ${g.audit.refs}개 모두 존재 · 404 0건`;
});

for (const rel of listFilesRel('js', (n) => n.endsWith('.js'))) {
  record('로컬 에셋 참조 (404 0건)', `${rel} 로컬 참조 존재`, () => {
    const g = getAssetGroups().find((x) => x.key === rel);
    assert(g.audit.missing.length === 0, `${rel}: 누락 ${g.audit.missing.length}건 (404)`, g.audit.missing);
    return `로컬 참조 ${g.audit.refs}개 모두 존재 · 404 0건`;
  });
}

for (const rel of listFilesRel('css', (n) => n.endsWith('.css'))) {
  record('로컬 에셋 참조 (404 0건)', `${rel} url() 로컬 참조 존재`, () => {
    const g = getAssetGroups().find((x) => x.key === rel);
    assert(g.audit.missing.length === 0, `${rel}: 누락 ${g.audit.missing.length}건 (404)`, g.audit.missing);
    return g.audit.refs === 0
      ? 'CSS 내 로컬 url() 참조 없음 · 404 0건'
      : `로컬 참조 ${g.audit.refs}개 모두 존재 · 404 0건`;
  });
}

record('로컬 에셋 참조 (404 0건)', 'manifest.webmanifest 로컬 참조 존재 (start_url·icons)', () => {
  const g = getAssetGroups().find((x) => x.key === 'manifest');
  assert(g.audit.missing.length === 0, `manifest: 누락 ${g.audit.missing.length}건 (404)`, g.audit.missing);
  return `로컬 참조 ${g.audit.refs}개 모두 존재 · 404 0건`;
});

record('로컬 에셋 참조 (404 0건)', '전체 로컬 참조 404 합계 0건', () => {
  const groups = getAssetGroups();
  const totalRefs = new Set();
  const missing = [];
  for (const g of groups) {
    for (const f of g.audit.files) totalRefs.add(f);
    for (const m of g.audit.missing) missing.push(`[${g.key}] ${m}`);
  }
  assert(missing.length === 0, `로컬 참조 누락 총 ${missing.length}건 (404)`, missing);
  const fileCount = totalRefs.size;
  return `참조원 ${groups.length}곳 · 고유 로컬 경로 ${fileCount}개 · 404 0건`;
});

/* ==========================================================================
 * 4. JS 문법 검사 (node --check)
 * ========================================================================== */

const JS_SYNTAX_TARGETS = []; // repo-root relative
if (fs.existsSync(path.join(ROOT, 'sw.js'))) JS_SYNTAX_TARGETS.push('sw.js');
for (const rel of listFilesRel('js', (n) => n.endsWith('.js'))) JS_SYNTAX_TARGETS.push(rel);

for (const rel of JS_SYNTAX_TARGETS) {
  record('JS 문법 (node --check)', `문법 검사 · ${rel}`, () => {
    const abs = path.join(ROOT, rel);
    try {
      execFileSync(process.execPath, ['--check', abs], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      const stderr = ((err && err.stderr) || (err && err.stdout) || '').toString().trim();
      fail(`${rel} 문법 오류 (node --check 실패)`, stderr ? stderr.split(/\r?\n/).slice(0, 20) : []);
    }
    const bytes = fs.statSync(abs).size;
    return `node --check 통과 (${bytes.toLocaleString('ko-KR')} bytes)`;
  });
}

/* ==========================================================================
 * 5. 서비스 워커 · 버전 · 매니페스트 · 민감정보
 * ========================================================================== */

record('서비스 워커·버전·민감정보', 'manifest.webmanifest 스키마', () => {
  const man = parseJsonFile('manifest.webmanifest');
  const errs = [];
  if (!isPlainObject(man)) errs.push('최상위가 객체가 아닙니다');
  else {
    if (!isNonEmptyString(man.name)) errs.push('name 누락');
    if (!isNonEmptyString(man.short_name)) errs.push('short_name 누락');
    if (!isNonEmptyString(man.start_url)) errs.push('start_url 누락');
    if (!['standalone', 'fullscreen', 'minimal-ui', 'browser'].includes(man.display)) {
      errs.push('display 값이 잘못됐습니다');
    }
    if (!(Array.isArray(man.icons) && man.icons.length > 0)) {
      errs.push('icons 배열이 비어 있습니다');
    } else {
      man.icons.forEach((ic, i) => {
        if (!isPlainObject(ic) || !isNonEmptyString(ic.src) || !isNonEmptyString(ic.sizes) || !isNonEmptyString(ic.type)) {
          errs.push(`icons[${i}]: src/sizes/type 누락`);
        }
      });
    }
  }
  assert(errs.length === 0, `manifest 스키마 오류 ${errs.length}건`, errs);
  return `필수 필드 OK · 아이콘 ${man.icons.length}개`;
});

record('서비스 워커·버전·민감정보', 'index.html JSON-LD 파싱', () => {
  const html = readRel('index.html');
  const blocks = [...html.matchAll(/<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert(blocks.length > 0, 'application/ld+json 블록이 없습니다');
  const errs = [];
  blocks.forEach((block, i) => {
    let d;
    try {
      d = JSON.parse(block);
    } catch (err) {
      errs.push(`JSON-LD #${i + 1} 파싱 실패: ${err.message}`);
      return;
    }
    if (!d || typeof d !== 'object' || !isNonEmptyString(d['@context']) || !isNonEmptyString(d['@type']) || !isNonEmptyString(d.name)) {
      errs.push(`JSON-LD #${i + 1}: @context/@type/name 누락`);
    }
  });
  assert(errs.length === 0, 'JSON-LD 오류', errs);
  return `JSON-LD ${blocks.length}개 파싱 OK`;
});

function readSwVersionInfo() {
  const sw = readRel('sw.js');
  const versionMatch = sw.match(/const\s+VERSION\s*=\s*['"]momcare-v(\d+\.\d+\.\d+)['"]/);
  const qMatch = sw.match(/const\s+Q\s*=\s*['"]\?v=(\d+\.\d+\.\d+)['"]/);
  const cacheLine = (sw.match(/const\s+CACHE\s*=\s*[^;]+;/) || [''])[0];
  return {
    sw,
    version: versionMatch ? versionMatch[1] : null,
    qVersion: qMatch ? qMatch[1] : null,
    cacheLine,
  };
}

record('서비스 워커·버전·민감정보', 'sw.js 캐시 버스팅 VERSION·Q·CACHE 존재', () => {
  const info = readSwVersionInfo();
  const errs = [];
  if (!info.version) errs.push("const VERSION = 'momcare-vX.Y.Z' 형식을 찾지 못했습니다");
  if (!info.qVersion) errs.push("const Q = '?v=X.Y.Z' 형식을 찾지 못했습니다");
  if (info.version && info.qVersion && info.version !== info.qVersion) {
    errs.push(`VERSION(${info.version})과 Q(?v=${info.qVersion})가 다릅니다`);
  }
  if (!/VERSION/.test(info.cacheLine) && !(info.version && info.cacheLine.includes(info.version))) {
    errs.push('CACHE 이름이 VERSION을 사용하지 않습니다');
  }
  assert(errs.length === 0, `sw.js 버전 정의 오류 ${errs.length}건`, errs);
  return `VERSION momcare-v${info.version} = Q ?v=${info.qVersion} · CACHE가 VERSION 참조`;
});

record('서비스 워커·버전·민감정보', '캐시 버스팅 ?v= 버전 일치 (index.html·manifest·sw)', () => {
  const info = readSwVersionInfo();
  assert(info.version, 'sw.js에서 VERSION을 확인하지 못해 버전 일치를 검사할 수 없습니다');
  const version = info.version;
  const sources = ['index.html', 'manifest.webmanifest', 'sw.js'];
  const mismatches = [];
  let count = 0;
  for (const rel of sources) {
    const text = readRel(rel);
    for (const m of text.matchAll(/\?v=(\d+(?:\.\d+)+)/g)) {
      count += 1;
      if (m[1] !== version) mismatches.push(`${rel}: ?v=${m[1]} (현재 ${version})`);
    }
  }
  assert(count > 0, '?v= 캐시 버스팅 표기가 하나도 없습니다');
  assert(mismatches.length === 0, `버전 불일치 ?v= 표기 ${mismatches.length}건`, mismatches);

  const html = readRel('index.html');
  const mustHave = [
    ['css/style.css', new RegExp(`css/style\\.css\\?v=${version.replace(/\./g, '\\.')}`)],
    ['js/app.js', new RegExp(`js/app\\.js\\?v=${version.replace(/\./g, '\\.')}`)],
  ];
  const missing = mustHave.filter(([, re]) => !re.test(html)).map(([name]) => `index.html에 ${name}?v=${version} 표기 없음`);
  assert(missing.length === 0, '핵심 자산 버전 표기 누락', missing);
  return `?v= 표기 ${count}곳 모두 ${version} 일치 · CSS/JS 버전 쿼리 확인`;
});

const SECRET_PATTERNS = [
  { name: 'Google API 키', re: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'AWS 액세스 키', re: /(?:AKIA|ASIA)[0-9A-Z]{16}/g },
  { name: 'GitHub 토큰', re: /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/g },
  { name: 'Slack 토큰', re: /xox[baprs]-[A-Za-z0-9-]{10,}/g },
  { name: 'sk- API 키', re: /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}/g },
  { name: 'Stripe 비밀 키', re: /(?:sk|rk)_live_[A-Za-z0-9]{16,}/g },
  { name: 'PEM 개인키', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'Bearer 토큰', re: /Bearer\s+[A-Za-z0-9._-]{20,}/g },
  {
    name: '비밀값 대입',
    re: /(?:api[_-]?key|secret[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token|password|passwd)\s*[:=]\s*['"][^'"\s]{8,}['"]/gi,
  },
  { name: 'URL 쿼리 키', re: /[?&](?:api[_-]?key|apikey|access_token|token|secret)=[A-Za-z0-9_-]{8,}/gi },
];

record('서비스 워커·버전·민감정보', '민감정보(API 키·토큰·개인키) 0건', () => {
  const files = SITE_TEXT_FILES.filter((f) => !f.startsWith('tests/'));
  const hits = [];
  for (const rel of files) {
    const lines = readRel(rel).split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const p of SECRET_PATTERNS) {
        p.re.lastIndex = 0;
        const m = p.re.exec(line);
        if (m) hits.push(`${rel}:${idx + 1} — ${p.name} 패턴 (${m[0].slice(0, 12)}…)`);
      }
    });
  }
  assert(hits.length === 0, `민감정보 패턴 ${hits.length}건 발견`, hits);
  return `${files.length}개 파일 스캔 (패턴 ${SECRET_PATTERNS.length}종) · 민감정보 0건`;
});

/* ==========================================================================
 * 출력
 * ========================================================================== */

function printReport() {
  const order = [...new Set(results.map((r) => r.group))];
  let n = 0;
  console.log('');
  console.log('맘케어컨설팅 — 경량 정적 CI 검사');
  console.log(`Node ${process.version} · 저장소 루트 ${ROOT}`);
  for (const group of order) {
    console.log('');
    console.log(`[${group}]`);
    for (const r of results.filter((x) => x.group === group)) {
      n += 1;
      console.log(`  ${r.pass ? '✅ PASS' : '❌ FAIL'} ${String(n).padStart(2, '0')}. ${r.name} — ${r.summary}`);
      const shown = r.details.slice(0, 30);
      for (const d of shown) console.log(`          └ ${d}`);
      if (r.details.length > shown.length) {
        console.log(`          └ … 외 ${r.details.length - shown.length}건`);
      }
    }
  }
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  const pct = results.length ? Math.round((passed / results.length) * 100) : 0;
  console.log('');
  console.log('─'.repeat(64));
  console.log(`총 ${results.length}개 검사 · 통과 ${passed} · 실패 ${failed} · ${pct}%`);
  if (failed === 0) {
    console.log(`✅ ALL PASS — 정적 CI 검사 ${passed}/${results.length} 통과`);
  } else {
    console.log(`❌ FAIL — ${failed}개 검사 실패`);
    process.exitCode = 1;
  }
}

try {
  printReport();
} catch (err) {
  console.error('CI 검사 스크립트 실행 중 예기치 않은 오류:', err);
  process.exitCode = 1;
}
