/**
 * Pure, deterministic patching of an AI rewrite suggestion onto a resume's
 * experience list. Used by both Resume Studio inline Copilot and DiagnosisPage.
 */
function normalizeText(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function bigrams(text: string): Set<string> {
  const clean = normalizeText(text).replace(/\s/g, '');
  const set = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

function similarity(a: string, b: string): number {
  const sa = bigrams(a);
  const sb = bigrams(b);
  if (!sa.size || !sb.size) return 0;
  let hits = 0;
  for (const token of sa) {
    if (sb.has(token)) hits++;
  }
  return (2 * hits) / (sa.size + sb.size);
}

export function locateRewriteIndex(experiences: string[], original: string): number {
  const cleanOriginal = normalizeText(original);
  if (!cleanOriginal) return -1;

  const directIndex = experiences.findIndex((item) => {
    const norm = normalizeText(item);
    return (
      norm === cleanOriginal ||
      (norm.length > 6 && (norm.includes(cleanOriginal) || cleanOriginal.includes(norm)))
    );
  });
  if (directIndex >= 0) return directIndex;

  let bestIndex = -1;
  let bestScore = 0;
  experiences.forEach((item, idx) => {
    const score = similarity(item, original);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = idx;
    }
  });
  return bestIndex >= 0 && bestScore >= 0.42 ? bestIndex : -1;
}

export function applyRewriteToExperiences(
  experiences: string[],
  original: string,
  rewrite: string,
): { next: string[]; appliedIndex: number; mode: 'replaced' | 'appended' } {
  const cleanRewrite = rewrite.trim();
  const list = [...experiences];

  const matchedIndex = locateRewriteIndex(list, original);
  if (matchedIndex >= 0) {
    list[matchedIndex] = cleanRewrite;
    return { next: list, appliedIndex: matchedIndex, mode: 'replaced' };
  }

  // Replace single blank slot or append
  const blankIndex = list.findIndex((item) => !item.trim());
  if (blankIndex >= 0) {
    list[blankIndex] = cleanRewrite;
    return { next: list, appliedIndex: blankIndex, mode: 'replaced' };
  }
  list.push(cleanRewrite);
  return { next: list, appliedIndex: list.length - 1, mode: 'appended' };
}

/**
 * Deduplicate skills and tools on a JD so identical arrays never render twice.
 */
export function partitionJobSkills(skills: string[], tools: string[]) {
  const norm = (v: string) => v.normalize('NFKC').trim().toLowerCase();
  const seen = new Set<string>();
  const primarySkills: string[] = [];
  for (const raw of skills || []) {
    const s = raw.trim();
    const k = norm(s);
    if (!s || seen.has(k)) continue;
    seen.add(k);
    primarySkills.push(s);
  }
  const extraTools: string[] = [];
  for (const raw of tools || []) {
    const t = raw.trim();
    const k = norm(t);
    if (!t || seen.has(k)) continue;
    seen.add(k);
    extraTools.push(t);
  }
  return {
    skills: primarySkills,
    extraTools,
    all: [...primarySkills, ...extraTools],
  };
}
