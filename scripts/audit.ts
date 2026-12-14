import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { decideIdentity, type IdentityRecord } from "../src/identityPolicy";

interface AuditPair {
  pair_id?: string;
  stratum?: string;
  a: IdentityRecord;
  b: IdentityRecord;
  signals?: {
    sharedWorks?: number;
    sharedCoauthors?: number;
  };
}

const inputPath = resolve(process.argv[2] ?? "cases/labeled.json");
const outputPath = resolve(process.argv[3] ?? "out/audit.json");
const pairs = JSON.parse(readFileSync(inputPath, "utf8")) as AuditPair[];

if (!Array.isArray(pairs)) {
  console.error(`Expected a JSON array in ${inputPath}`);
  process.exit(1);
}

const counts = { merge: 0, split: 0, review: 0 };
const results = pairs.map((pair, index) => {
  const decision = decideIdentity(pair.a, pair.b, pair.signals ?? {});
  counts[decision.action] += 1;
  return {
    pair_id: pair.pair_id ?? `row-${index + 1}`,
    stratum: pair.stratum ?? null,
    action: decision.action,
    confidence: decision.confidence,
    reasons: decision.reasons,
    evidence: decision.evidence,
  };
});

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(
  outputPath,
  JSON.stringify(
    {
      input: inputPath,
      generated_at: new Date().toISOString(),
      policy: "orcid-first-v0.1",
      counts,
      results,
    },
    null,
    2,
  ) + "\n",
  "utf8",
);

console.log(`input:  ${inputPath}`);
console.log(`output: ${outputPath}`);
console.log(`pairs:  ${pairs.length} (merge=${counts.merge}, split=${counts.split}, review=${counts.review})`);
