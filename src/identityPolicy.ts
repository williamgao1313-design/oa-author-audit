/**
 * ORCID-first identity policy for OpenAlex author profiles.
 *
 * 2026-12-10 audit conclusion: ORCID is the load-bearing signal. Without it,
 * non-HEP split profiles are indistinguishable from different people. This
 * module turns that finding into a pure decision function:
 *
 *   same ORCID + compatible name            -> merge
 *   different ORCID + compatible name
 *     + different institution
 *     + no shared work / coauthor           -> split
 *   everything else (incl. missing ORCID)   -> review
 *
 * It deliberately does NOT use field/topic as identity evidence: the same
 * ORCID holder can span fields, and "same institution + different field" was
 * the source of 11/14 false splits in the non-HEP 100-pair audit.
 *
 * This is a policy module, not a drop-in replacement for a production
 * matcher: it is meant to be called by an audit CLI or by a human review
 * workflow.
 */

import { classifyInstitution, type InstitutionClass } from "./institutionSimilarity";
import { getCanonicalName, isChineseName } from "./nameUtils";

export type IdentityAction = "merge" | "split" | "review";
export type IdentityConfidence = "high" | "medium" | "low";

export interface IdentityWork {
  /** OpenAlex work id, bare or URL form. */
  id?: string;
  title?: string;
}

export interface IdentityRecord {
  name: string;
  orcid?: string;
  openalexId?: string;
  institution?: string;
  works?: IdentityWork[];
  coauthors?: string[];
}

/** Pre-computed signals for callers that already have the counts. */
export interface IdentitySignals {
  sharedWorks?: number;
  sharedCoauthors?: number;
}

export interface IdentityEvidence {
  bothOrcid: boolean;
  sameOrcid: boolean;
  /** null when at least one side has no valid ORCID. */
  orcidNameCompatible: boolean | null;
  nameCompatible: boolean;
  institution: InstitutionClass;
  sharedWorks: number;
  sharedCoauthors: number;
}

export interface IdentityDecision {
  action: IdentityAction;
  confidence: IdentityConfidence;
  /** Stable machine-readable reason codes; first entry is the primary reason. */
  reasons: string[];
  evidence: IdentityEvidence;
}

const ORCID_RE = /^\d{15}[\dX]$/;

function compactOrcid(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/orcid\.org\//i, "")
    .replace(/-/g, "")
    .toUpperCase();
}

/**
 * Validate an ORCID iD with the ISO 7064 MOD 11-2 checksum.
 * Accepts formatted (0000-0002-1825-0097), bare (0000000218250097),
 * or URL (https://orcid.org/0000-0002-1825-0097) input.
 */
export function isValidOrcid(value: string | undefined): boolean {
  if (!value) return false;
  const compact = compactOrcid(value);
  if (!ORCID_RE.test(compact)) return false;

  let total = 0;
  for (let i = 0; i < 15; i++) {
    total = (total + Number(compact[i])) * 2;
  }
  const remainder = total % 11;
  const check = (12 - remainder) % 11;
  const expected = check === 10 ? "X" : String(check);
  return compact[15] === expected;
}

/** Normalize to the canonical 0000-0000-0000-000X form; invalid → undefined. */
export function normalizeOrcid(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const compact = compactOrcid(value);
  if (!isValidOrcid(compact)) return undefined;
  return `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8, 12)}-${compact.slice(12)}`;
}

/**
 * Compare two author names for identity purposes.
 *
 * Rules:
 * - exact canonical equality wins;
 * - Chinese names: same token multiset (handles "Wei Li" vs "Li Wei");
 * - other names: surname must match; given names compare token by token,
 *   allowing initials/prefixes ("J. Smith" vs "John Smith") and missing
 *   middle names, but rejecting two full given names that differ
 *   ("Martin Wolf" vs "Moritz Wolf").
 */
export function namesCompatible(a: string, b: string): boolean {
  // getCanonicalName removes hyphens without a space; normalize them first so
  // "Yuan-Tang Chou" and "Yuan Tang Chou" tokenize the same.
  const ca = getCanonicalName(a.replace(/[-‐‑‒–—]/g, " "));
  const cb = getCanonicalName(b.replace(/[-‐‑‒–—]/g, " "));
  if (!ca || !cb) return false;
  if (ca === cb) return true;

  const ta = ca.split(" ");
  const tb = cb.split(" ");

  if (isChineseName(a) || isChineseName(b)) {
    if (ta.length !== tb.length) return false;
    return [...ta].sort().join(" ") === [...tb].sort().join(" ");
  }

  if (ta.length < 2 || tb.length < 2) return false;
  if (ta[ta.length - 1] !== tb[tb.length - 1]) return false;

  const ga = ta.slice(0, -1);
  const gb = tb.slice(0, -1);
  const n = Math.min(ga.length, gb.length);
  for (let i = 0; i < n; i++) {
    const x = ga[i];
    const y = gb[i];
    if (x === y) continue;
    if (x.length === 1 || y.length === 1) {
      if (x[0] !== y[0]) return false;
      continue;
    }
    return false;
  }
  return true;
}

function workKey(work: IdentityWork): string | undefined {
  if (work.id) {
    return work.id.trim().replace(/^https?:\/\/openalex\.org\//i, "").toUpperCase();
  }
  if (work.title) {
    return getCanonicalName(work.title);
  }
  return undefined;
}

function countSharedWorks(a: IdentityRecord, b: IdentityRecord): number {
  const aKeys = new Set((a.works || []).map(workKey).filter(Boolean) as string[]);
  if (aKeys.size === 0) return 0;
  let shared = 0;
  for (const key of new Set((b.works || []).map(workKey).filter(Boolean) as string[])) {
    if (aKeys.has(key)) shared++;
  }
  return shared;
}

function coauthorKeys(record: IdentityRecord): Set<string> {
  return new Set((record.coauthors || []).map(getCanonicalName).filter(Boolean));
}

function countSharedCoauthors(a: IdentityRecord, b: IdentityRecord): number {
  const aKeys = coauthorKeys(a);
  if (aKeys.size === 0) return 0;
  let shared = 0;
  for (const key of coauthorKeys(b)) {
    if (aKeys.has(key)) shared++;
  }
  return shared;
}

function decision(
  action: IdentityAction,
  confidence: IdentityConfidence,
  reasons: string[],
  evidence: IdentityEvidence,
): IdentityDecision {
  return { action, confidence, reasons, evidence };
}

/**
 * Decide whether two source-author records are the same person.
 *
 * The function is intentionally asymmetric in what it will auto-merge:
 * - same ORCID + compatible name is strong enough to merge;
 * - different ORCIDs are not a negative on their own (ORCID can be
 *   misattached, and one person can have multiple ORCIDs), so split
 *   requires an independent separator: different institution AND no shared
 *   work/coauthor;
 * - missing ORCID always goes to review.
 */
export function decideIdentity(
  a: IdentityRecord,
  b: IdentityRecord,
  signals: IdentitySignals = {},
): IdentityDecision {
  const orcidA = normalizeOrcid(a.orcid);
  const orcidB = normalizeOrcid(b.orcid);
  const bothOrcid = Boolean(orcidA && orcidB);
  const sameOrcid = Boolean(orcidA && orcidB && orcidA === orcidB);
  const nameCompatible = namesCompatible(a.name, b.name);
  const institution = classifyInstitution(a.institution, b.institution);
  const sharedWorks = signals.sharedWorks ?? countSharedWorks(a, b);
  const sharedCoauthors = signals.sharedCoauthors ?? countSharedCoauthors(a, b);

  const evidence: IdentityEvidence = {
    bothOrcid,
    sameOrcid,
    orcidNameCompatible: bothOrcid ? nameCompatible : null,
    nameCompatible,
    institution,
    sharedWorks,
    sharedCoauthors,
  };

  if (sameOrcid) {
    if (!nameCompatible) {
      return decision("review", "high", ["orcid_name_mismatch"], evidence);
    }
    if (institution === "different") {
      // ORCID is stronger than affiliation history: a real move is common.
      return decision("merge", "high", ["same_orcid", "institution_conflict"], evidence);
    }
    return decision("merge", "high", ["same_orcid"], evidence);
  }

  if (!bothOrcid) {
    return decision("review", "low", ["orcid_missing"], evidence);
  }

  // Both ORCIDs are valid and different.
  if (!nameCompatible) {
    return decision("review", "medium", ["different_orcid_name_mismatch"], evidence);
  }
  if (institution === "different" && sharedWorks === 0 && sharedCoauthors === 0) {
    return decision("split", "high", ["different_orcid_disjoint"], evidence);
  }
  if (sharedWorks > 0 || sharedCoauthors > 0) {
    return decision("review", "medium", ["different_orcid_shared_evidence"], evidence);
  }
  if (institution === "same") {
    return decision("review", "medium", ["different_orcid_same_institution"], evidence);
  }
  return decision("review", "medium", ["different_orcid_ambiguous"], evidence);
}
