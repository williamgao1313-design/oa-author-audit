/**
 * Institution name tokenization and similarity.
 *
 * Normalizes institution strings into significant tokens, then exposes a
 * three-way classifier used by the identity policy. The raw Jaccard score is
 * kept separate from the classifier so callers can choose their own threshold.
 */

const INST_STOPWORDS = new Set([
  "university", "institute", "college", "school",
  "the", "and", "for", "of", "at", "in", "univ", "inst",
  "&", "a", "an", "i",
]);

/**
 * Known institution abbreviations → full name.
 * Only applied when the entire input string matches (after lowercasing),
 * so "MIT Lab at Stanford" is not expanded, but "MIT" is.
 *
 * Ambiguous abbreviations (e.g. "NTU", "UCL") are intentionally omitted
 * to let the Jaccard similarity judge naturally.
 */
const INSTITUTION_ABBREVIATIONS: Record<string, string> = {
  "mit": "massachusetts institute of technology",
  "caltech": "california institute of technology",
  "eth zurich": "swiss federal institute of technology zurich",
  "ethz": "eth zurich",
  "ucla": "university of california los angeles",
  "uc berkeley": "university of california berkeley",
  "ucsd": "university of california san diego",
  "uc davis": "university of california davis",
  "uc irvine": "university of california irvine",
  "ucsf": "university of california san francisco",
  "nyu": "new york university",
  "cmu": "carnegie mellon university",
  "epfl": "ecole polytechnique federale de lausanne",
  "cuhk": "chinese university of hong kong",
  "hkust": "hong kong university of science and technology",
  "nus": "national university of singapore",
  "kaist": "korea advanced institute of science and technology",
  "iit": "indian institute of technology",
  "eth": "eth zurich",
  "gatech": "georgia institute of technology",
  "ttu": "texas tech university",
};

/**
 * Tokenize an institution name into a Set of significant normalized tokens.
 * - Lowercases
 * - Expands known abbreviations to their full form
 * - Strips punctuation (replaces non-word chars with spaces)
 * - Splits on whitespace
 * - Filters stopwords and tokens shorter than 2 characters
 * - Returns empty Set for undefined / "unknown" inputs
 */
export function tokenizeInstitution(inst: string | undefined): Set<string> {
  if (!inst || /^unknown$/i.test(inst.trim())) return new Set();

  let normalized = inst.toLowerCase().trim();

  // Expand known abbreviations (only when the whole string matches)
  const expanded = INSTITUTION_ABBREVIATIONS[normalized];
  if (expanded) normalized = expanded;

  return new Set(
    normalized
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !INST_STOPWORDS.has(w))
  );
}

/**
 * Compute Jaccard similarity between two institution names.
 * Returns 0.0 (no overlap) to 1.0 (identical significant tokens).
 * Returns 0 when either side has no significant tokens.
 */
export function institutionSimilarity(a: string | undefined, b: string | undefined): number {
  const ta = tokenizeInstitution(a);
  const tb = tokenizeInstitution(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let intersection = 0;
  for (const t of ta) {
    if (tb.has(t)) intersection++;
  }
  const union = ta.size + tb.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Normalize an institution name into a canonical comparison key
 * (lowercase, alnum-only, leading "the" stripped).
 * Returns "" for undefined / empty input.
 */
export const normalizeInstitutionKey = (inst: string | undefined): string => {
  if (!inst) return "";
  return inst
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/^the\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
};

// ── Three-way institution classification ─────────────────────────────────
// Any-token overlap is too weak for identity: "University of California,
// Berkeley" and "... Los Angeles" share tokens, as do "Shanghai Jiao Tong
// University" and "Shanghai University". This classifier therefore returns
// same / uncertain / different and never treats a weak overlap as proof.
//
// It does not change the numeric semantics of institutionSimilarity() or
// tokenizeInstitution():
//   same      = 明确相同 → 允许支撑自动身份判断
//   uncertain = 证据不足/仅部分重叠 → 进 review，不自动 merge
//   different = 明确不同（零共享 token）→ 反证，不自动 merge
export type InstitutionClass = "same" | "uncertain" | "different";

/** 「明确相同」的 Jaccard 下限；低于它一律进 review（宁可 False Separate，不要 False Merge）。 */
export const SAME_INSTITUTION_JACCARD = 0.75;

export function classifyInstitution(a: string | undefined, b: string | undefined): InstitutionClass {
  const ta = tokenizeInstitution(a);
  const tb = tokenizeInstitution(b);
  // 任一侧无可比 token（空 / unknown / 全是停用词）→ 无法验证，不得当作「相同」
  if (ta.size === 0 || tb.size === 0) return "uncertain";

  const ka = normalizeInstitutionKey(a);
  const kb = normalizeInstitutionKey(b);
  if (ka && kb && ka === kb) return "same";

  let intersection = 0;
  for (const t of ta) if (tb.has(t)) intersection++;
  if (intersection === 0) return "different";

  const union = ta.size + tb.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;
  return jaccard >= SAME_INSTITUTION_JACCARD ? "same" : "uncertain";
}
