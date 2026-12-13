/**
 * Pure word/CJK-character inline diff and fact-check marker utilities.
 * Shared across Resume Studio inline AI Copilot and full-screen Diagnosis Workbench.
 */

export type DiffSegment = {
  type: 'eq' | 'del' | 'ins';
  text: string;
};

export type FactSegment = {
  text: string;
  isMarker: boolean;
};

const FACT_MARKER_RE = /(【(?:待补充|待核实|待确认)[^】]*】)/g;
const FACT_MARKER_TEST_RE = /^【(?:待补充|待核实|待确认)/;

function tokenizeForDiff(text: string): string[] {
  return text.match(/[A-Za-z0-9_+#.-]+|[\u4e00-\u9fff]|[^\s\u4e00-\u9fffA-Za-z0-9]|\s+/g) || [];
}

export function computeDiff(original: string, suggested: string): DiffSegment[] {
  const a = tokenizeForDiff(original);
  const b = tokenizeForDiff(suggested);
  if (a.length * b.length > 90000) {
    return [
      { type: 'del', text: original },
      { type: 'ins', text: suggested },
    ];
  }
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffSegment[] = [];
  const push = (type: DiffSegment['type'], token: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += token;
    else out.push({ type, text: token });
  };
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      push('eq', a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push('del', a[i]);
      i++;
    } else {
      push('ins', b[j]);
      j++;
    }
  }
  while (i < m) push('del', a[i++]);
  while (j < n) push('ins', b[j++]);
  return out;
}

export function extractFactMarkers(text: string): string[] {
  return text.match(FACT_MARKER_RE) || [];
}

export function splitByFactMarkers(text: string): FactSegment[] {
  return text
    .split(FACT_MARKER_RE)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      isMarker: FACT_MARKER_TEST_RE.test(part),
    }));
}
