/**
 * Dutch/Belgian/German surname prefixes (tussenvoegsels).
 * These should be included as part of the surname when used in salutations.
 */
const TUSSENVOEGSEL = new Set([
  "van", "de", "den", "der", "van de", "van den", "van der", "van het",
  "von", "vom", "zu", "zur", "du", "del", "della", "delle", "degli",
  "op", "ter", "ten", "te", "het", "'t", "af", "av",
]);

/**
 * Extract the surname portion of a name suitable for email salutations
 * (e.g., "Dear Prof. <surname>").
 *
 * Handles:
 * - Dutch tussenvoegsels: "Albert I. J. M. van Dijk" → "van Dijk"
 * - Hyphenated surnames: "García-López" → "García-López"
 * - Compound given names: "Jean-Christophe Calvet" → "Calvet"
 * - Initials-only first names: "W.G.M. Bastiaanssen" → "Bastiaanssen"
 * - Chinese names (Western order): "Mingan Shao" → "Shao"
 */
export function extractSalutationLastName(fullName: string): string {
  if (!fullName?.trim()) return "";

  // Normalize: unify various hyphen/em-dash characters to ASCII -
  const cleaned = fullName.trim()
    .replace(/\u2010|\u2011|\u2012|\u2013|\u2014/g, "-")
    .replace(/\s+/g, " ");

  const tokens = cleaned.split(" ");
  if (tokens.length === 1) return tokens[0];

  // Walk backwards from the end, absorbing tussenvoegsel prefixes
  let surnameStart = tokens.length - 1;

  while (surnameStart > 1) {
    const prev = tokens[surnameStart - 1].toLowerCase().replace(/\./g, "");
    if (TUSSENVOEGSEL.has(prev)) {
      surnameStart--;
    } else {
      break;
    }
  }

  const surname = tokens.slice(surnameStart).join(" ");

  // If the result is just a single initial (e.g., "J."), fall back to the whole last token
  if (/^[A-Z]\.$/.test(surname)) {
    return tokens[tokens.length - 1];
  }

  return surname;
}

/**
 * Normalize a full name into a canonical form for dedup/comparison:
 * - NFD decompose + strip combining diacritics
 * - lowercase
 * - remove punctuation (Unicode-aware: keep letters, digits, spaces)
 * - collapse whitespace
 *
 * Unicode \p{L} ensures characters like ł (Polish), ø (Danish/Norwegian),
 * ð/þ (Icelandic) are preserved rather than stripped.
 */
export function getCanonicalName(name: string): string {
  if (!name) return "";
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}0-9\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ── Chinese name detection for L3 conservative matching ──────────────────

/**
 * High-frequency Chinese surname Pinyin list (~100 surnames).
 * These cover the vast majority of Chinese names that appear in
 * Western-order (given-name surname) English publications.
 *
 * Source: top 100 surnames of China (covering ~85% of population).
 * Multi-char included: ouyang, situ, sima, zhuge, shangguan, xiahou.
 */
const COMMON_CN_SURNAMES = new Set([
  // Top 20
  "li", "wang", "zhang", "liu", "chen", "yang", "huang", "zhao", "wu", "zhou",
  "xu", "sun", "ma", "zhu", "hu", "guo", "he", "gao", "lin", "luo",
  // 21-40
  "zheng", "liang", "xie", "song", "tang", "han", "cao", "deng", "xiao", "feng",
  "zeng", "cheng", "cai", "pan", "yuan", "yu", "dong", "su", "ye", "lu",
  // 41-60
  "wei", "jiang", "tian", "du", "ding", "shen", "ren", "yao", "fang", "jin",
  "shi", "cui", "jia", "xue", "bai", "fan", "meng", "yin", "mao", "dai",
  // 61-80
  "tan", "peng", "gong", "duan", "qiu", "qin", "xiang", "wan", "lei", "long",
  "gu", "guan", "kang", "fu", "lai", "wen", "chang", "yan", "ai", "ni",
  // 81-100
  "shao", "hou", "qian", "qi", "tong", "you", "lian", "zou", "tao", "zhong",
  "lv",
  // Multi-char surnames (uncommon but distinctive)
  "ouyang", "situ", "sima", "zhuge", "shangguan", "xiahou",
]);

/**
 * Check if a full name likely belongs to a Chinese scholar by testing
 * whether the surname (last token, lowercase) is in the common CN surnames set.
 *
 * This is intentionally conservative:
 *   - Wei Li → surname "li" → Chinese → strict fullName||inst match
 *   - Yann Kerr → surname "kerr" → NOT Chinese → surname||inst + givenNamePrefix
 */
export function isChineseName(fullName: string): boolean {
  if (!fullName?.trim()) return false;
  const tokens = fullName.trim().toLowerCase().split(/\s+/);
  if (tokens.length < 2) return false; // single token → ambiguous
  const surname = tokens[tokens.length - 1];
  return COMMON_CN_SURNAMES.has(surname);
}

/**
 * Extract the given name (all tokens except the surname).
 * "Yann H. Kerr" → "yann h"
 * "Jean-Christophe Calvet" → "jean-christophe"
 * "Mingan Shao" → "mingan"
 */
export function extractGivenName(fullName: string): string {
  if (!fullName?.trim()) return "";
  const tokens = fullName.trim().toLowerCase().split(/\s+/);
  if (tokens.length <= 1) return "";
  return tokens.slice(0, -1).join(" ");
}

/**
 * Compare two given names by their first significant character (prefix match).
 * Handles compound/hyphenated/abbreviated names:
 *   "jean-christophe" vs "j-c"   → 'j' === 'j', one is initial → true
 *   "albert" vs ""               → false
 *   "y.h." vs "yann"             → 'y' === 'y', one is initial → true
 *   "wei" vs "wei"               → both full → exact match       → true
 *   "albert" vs "anna"           → 'a' === 'a', both full, differ → false
 *
 * Enhancement: after first-letter match, if BOTH first alphabetic words
 * have >1 char (i.e. neither is a bare initial), require exact equality
 * to prevent false matches like Albert/Anna.
 */
export function givenNamePrefixMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const firstWord = (s: string) => {
    const m = s.toLowerCase().match(/[a-z]+/);
    return m ? m[0] : "";
  };
  const wa = firstWord(a);
  const wb = firstWord(b);
  if (wa === "" || wb === "") return false;
  // First-letter prefix check
  if (wa[0] !== wb[0]) return false;
  // If both first words have >1 char, require exact equality
  if (wa.length > 1 && wb.length > 1) {
    return wa === wb;
  }
  return true;
}


