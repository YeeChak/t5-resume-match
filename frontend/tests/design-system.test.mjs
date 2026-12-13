import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const tokensPath = path.join(root, 'src', 'design-system', 'tokens.css');
const css = fs.readFileSync(tokensPath, 'utf8');

function extractBlock(source, selector) {
  const idx = source.indexOf(selector);
  assert.notEqual(idx, -1, `Missing selector block: ${selector}`);
  const start = source.indexOf('{', idx);
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(start + 1, i);
    }
  }
  throw new Error(`Unclosed CSS block for ${selector}`);
}

function parseTokens(block) {
  const map = new Map();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    map.set(match[1], match[2].trim());
  }
  return map;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  assert.equal(clean.length, 6, `Expected 6-digit hex, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]) {
  const ch = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function contrast(a, b) {
  const l1 = luminance(hexToRgb(a));
  const l2 = luminance(hexToRgb(b));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const lightTokens = parseTokens(extractBlock(css, ':root {'));
const darkTokens = parseTokens(extractBlock(css, ":root[data-theme='dark']"));

// 1. Required Warm Atelier Studio Semantic Token Parity (Light + Dark)
const requiredSemanticTokens = [
  '--bg-canvas',
  '--bg-paper',
  '--bg-surface',
  '--bg-subtle',
  '--ink-primary',
  '--ink-secondary',
  '--ink-muted',
  '--action-bg',
  '--action-ink',
  '--accent',
  '--accent-ink',
  '--success',
  '--warning',
  '--modified',
  '--danger',
];

for (const token of requiredSemanticTokens) {
  assert.ok(lightTokens.has(token), `Light theme missing ${token}`);
  assert.ok(darkTokens.has(token), `Dark theme missing ${token}`);
}

// 2. Lock Warm Editorial Brand Identity (prevent regression back to cold gray admin UI)
assert.equal(lightTokens.get('--bg-canvas')?.toUpperCase(), '#F6F3EC', 'Light canvas must remain Warm Rag Paper #F6F3EC');
assert.equal(lightTokens.get('--bg-paper')?.toUpperCase(), '#FFFEFB', 'Light paper must remain Warm Archival Paper #FFFEFB');
assert.equal(lightTokens.get('--accent')?.toUpperCase(), '#B34522', 'Light brand accent must remain Burnished Terracotta #B34522');
assert.equal(darkTokens.get('--bg-canvas')?.toUpperCase(), '#141210', 'Dark canvas must remain Evening Study Walnut #141210');
assert.equal(darkTokens.get('--bg-paper')?.toUpperCase(), '#1D1A17', 'Dark paper must remain Warm Walnut Paper #1D1A17');
assert.equal(darkTokens.get('--accent')?.toUpperCase(), '#E37E5B', 'Dark brand accent must remain Warm Terracotta #E37E5B');
assert.match(lightTokens.get('--font-display') || '', /Instrument Serif|Noto Serif SC/, 'Editorial serif display font token required');
assert.match(lightTokens.get('--font-serif') || '', /Newsreader|Noto Serif SC/, 'Editorial serif document font token required');

// 3. Programmatic WCAG AA/AAA Contrast Enforcement (Light + Dark, 20 checks)
const contrastMatrix = [
  ['--ink-primary', '--bg-paper', 14.0],
  ['--ink-secondary', '--bg-paper', 7.0],
  ['--ink-muted', '--bg-paper', 4.5],
  ['--ink-muted', '--bg-canvas', 4.5],
  ['--action-ink', '--action-bg', 14.0],
  ['--accent', '--bg-paper', 4.5],
  ['--success', '--bg-paper', 4.5],
  ['--warning', '--bg-paper', 4.5],
  ['--modified', '--bg-paper', 4.5],
  ['--danger', '--bg-paper', 4.5],
];

for (const [fg, bg, min] of contrastMatrix) {
  const lightRatio = contrast(lightTokens.get(fg), lightTokens.get(bg));
  assert.ok(
    lightRatio >= min,
    `Light WCAG contrast failed for ${fg} on ${bg}: ${lightRatio.toFixed(2)} < ${min}`,
  );
  const darkRatio = contrast(darkTokens.get(fg), darkTokens.get(bg));
  assert.ok(
    darkRatio >= min,
    `Dark WCAG contrast failed for ${fg} on ${bg}: ${darkRatio.toFixed(2)} < ${min}`,
  );
}

// 4. Guard against regressions to v1 Codex green, v2 Cobalt Blue, or v4 Cold Gray Admin Panel
const dsDir = path.join(root, 'src', 'design-system');
const allDsCss = fs
  .readdirSync(dsDir)
  .filter((f) => f.endsWith('.css'))
  .map((f) => fs.readFileSync(path.join(dsDir, f), 'utf8'))
  .join('\n')
  .toLowerCase();

const bannedColors = [
  '#1b5e4b', '#275641', '#d4e6d6', '#f6f7f4', // v1 Codex green
  '#2451f5', '#1a40d6', '#f4f5f8',            // v2 enterprise blue
  '#f7f7f5', '#0d0d0f', '#bd3e2b',            // v4 cold gray admin panel
];
for (const hex of bannedColors) {
  assert.ok(!allDsCss.includes(hex), `Banned regression color ${hex} found in design-system CSS`);
}

// 5. Enforce 100% token-driven TSX: zero hardcoded hex colors & zero template eyebrows
function collectFiles(dir, ext) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectFiles(full, ext));
    else if (entry.name.endsWith(ext)) results.push(full);
  }
  return results;
}

const tsxFiles = collectFiles(path.join(root, 'src'), '.tsx');
const bannedEyebrows = [
  'ACTIVE DOSSIER ·',
  'CAREER FIT ·',
  'MARKET INTELLIGENCE ·',
  'CRAFT SIGNALS ·',
  'EDITORIAL REDLINE ·',
];

for (const file of tsxFiles) {
  const src = fs.readFileSync(file, 'utf8');
  const hexMatch = src.match(/#[0-9a-fA-F]{6}\b/);
  assert.equal(
    hexMatch,
    null,
    `Hardcoded hex color ${hexMatch?.[0]} found in ${path.relative(root, file)}; use semantic CSS tokens instead`,
  );
  for (const eyebrow of bannedEyebrows) {
    assert.ok(
      !src.includes(eyebrow),
      `Decorative template eyebrow "${eyebrow}" found in ${path.relative(root, file)}`,
    );
  }
}

console.log(
  `PASS: Vitae Warm Atelier Studio design-system guardrails verified (${contrastMatrix.length * 2} WCAG checks, ${tsxFiles.length} TSX files token-clean).`,
);
