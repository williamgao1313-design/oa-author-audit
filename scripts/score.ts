import { readFileSync } from "node:fs";
import { resolve } from "node:path";

interface LabeledPair {
  pair_id: string;
  stratum: string;
  label: "same" | "different";
}

interface AuditResult {
  pair_id: string;
  action: "merge" | "split" | "review";
}

interface Bucket {
  n: number;
  merge: number;
  split: number;
  review: number;
  correct: number;
  falseMerge: number;
  falseSplit: number;
}

const auditPath = resolve(process.argv[2] ?? "out/audit.json");
const labelsPath = resolve(process.argv[3] ?? "cases/labeled.json");

const audit = JSON.parse(readFileSync(auditPath, "utf8")) as { results: AuditResult[] };
const labels = JSON.parse(readFileSync(labelsPath, "utf8")) as LabeledPair[];

if (!Array.isArray(audit.results) || !Array.isArray(labels)) {
  console.error("Expected { results: [] } and a labels array.");
  process.exit(1);
}

const predictions = new Map(audit.results.map((r) => [r.pair_id, r.action]));
const empty = (): Bucket => ({
  n: 0,
  merge: 0,
  split: 0,
  review: 0,
  correct: 0,
  falseMerge: 0,
  falseSplit: 0,
});

const total = empty();
const byStratum = new Map<string, Bucket>();

for (const pair of labels) {
  const action = predictions.get(pair.pair_id);
  if (!action) {
    console.warn(`missing prediction: ${pair.pair_id}`);
    continue;
  }
  const bucket = byStratum.get(pair.stratum) ?? empty();
  byStratum.set(pair.stratum, bucket);

  for (const b of [total, bucket]) {
    b.n += 1;
    b[action] += 1;
    if (pair.label === "same") {
      if (action === "merge") b.correct += 1;
      if (action === "split") b.falseSplit += 1;
    } else {
      if (action === "split") b.correct += 1;
      if (action === "merge") b.falseMerge += 1;
    }
  }
}

function summarize(b: Bucket) {
  const decided = b.n - b.review;
  return {
    n: b.n,
    merge: b.merge,
    split: b.split,
    review: b.review,
    coverage: b.n ? decided / b.n : 0,
    accuracy: decided ? b.correct / decided : 0,
    falseMerge: b.falseMerge,
    falseSplit: b.falseSplit,
    reviewRate: b.n ? b.review / b.n : 0,
  };
}

console.log(JSON.stringify({
  audit: auditPath,
  labels: labelsPath,
  total: summarize(total),
  by_stratum: Object.fromEntries([...byStratum].map(([k, v]) => [k, summarize(v)])),
}, null, 2));
