/**
 * identityPolicy 单测 —— ORCID-first 身份决策纯函数（离线，不碰网络/DB）
 * Run: npx tsx tests/identityPolicy.test.ts
 */
import {
  decideIdentity,
  isValidOrcid,
  namesCompatible,
  normalizeOrcid,
  type IdentityRecord,
} from "../src/identityPolicy";

let passed = 0;
let failed = 0;
function assertEq(label: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}\n    expected: ${e}\n    actual:   ${a}`);
    failed++;
  }
}

function rec(over: Partial<IdentityRecord> & { name: string }): IdentityRecord {
  return { ...over };
}

console.log("\n[1] ORCID 校验与归一");
{
  assertEq("有效 ORCID", isValidOrcid("0000-0002-1825-0097"), true);
  assertEq("裸数字有效", isValidOrcid("0000000218250097"), true);
  assertEq("校验位错", isValidOrcid("0000-0002-1825-0098"), false);
  assertEq("格式长度错", isValidOrcid("0000-0002-1825-009"), false);
  assertEq("空值", isValidOrcid(undefined), false);
  assertEq("归一为带连字符", normalizeOrcid("https://orcid.org/0000-0002-1825-0097"), "0000-0002-1825-0097");
  assertEq("非法 → undefined", normalizeOrcid("0000-0002-1825-0098"), undefined);
}

console.log("\n[2] 姓名兼容");
{
  assertEq("完全相同", namesCompatible("Yann Kerr", "Yann Kerr"), true);
  assertEq("首字母 vs 全名", namesCompatible("J. Smith", "John Smith"), true);
  assertEq("中间名省略", namesCompatible("John Smith", "John A. Smith"), true);
  assertEq("中间名首字母冲突", namesCompatible("John A. Smith", "John B. Smith"), false);
  assertEq("两个不同的全名", namesCompatible("Martin Wolf", "Moritz Wolf"), false);
  assertEq("姓不同", namesCompatible("Yann Kerr", "Yann Kerr-Smith"), false);
  assertEq("中文名倒序", namesCompatible("Wei Li", "Li Wei"), true);
  assertEq("中文名不同", namesCompatible("Wei Li", "Wei Zhang"), false);
  assertEq("连字符/空格等价", namesCompatible("Yuan-Tang Chou", "Yuan Tang Chou"), true);
}

console.log("\n[3] 决策：同 ORCID");
{
  const a = rec({ name: "Wei Li", orcid: "0000-0002-1825-0097", institution: "Tsinghua University" });
  const b = rec({ name: "Wei Li", orcid: "0000-0002-1825-0097", institution: "Peking University" });
  const d = decideIdentity(a, b);
  assertEq("同 ORCID + 姓名兼容 → merge", d.action, "merge");
  assertEq("机构不同只作冲突标记", d.reasons.includes("institution_conflict"), true);

  const badName = decideIdentity(
    rec({ name: "Wei Li", orcid: "0000-0002-1825-0097" }),
    rec({ name: "John Smith", orcid: "0000-0002-1825-0097" }),
  );
  assertEq("同 ORCID + 姓名不兼容 → review", badName.action, "review");
  assertEq("原因 orcid_name_mismatch", badName.reasons[0], "orcid_name_mismatch");
}

console.log("\n[4] 决策：不同 ORCID");
{
  const base = {
    name: "Wei Li",
    institution: "Tsinghua University",
    works: [{ id: "W1" }, { id: "W2" }],
  };
  const other = {
    name: "Wei Li",
    orcid: "0000-0002-1825-0097",
    institution: "Peking University",
    works: [{ id: "W3" }],
  };
  const split = decideIdentity(
    rec({ ...base, orcid: "0000-0001-2345-6789" }),
    rec(other),
  );
  assertEq("不同 ORCID + 不同机构 + 无共享 → split", split.action, "split");
  assertEq("split 高置信", split.confidence, "high");

  const sameInst = decideIdentity(
    rec({ ...base, orcid: "0000-0001-2345-6789" }),
    rec({ ...other, institution: "Tsinghua University" }),
  );
  assertEq("同机构 → 不自动 split，review", sameInst.action, "review");
  assertEq("原因 same institution", sameInst.reasons[0], "different_orcid_same_institution");

  const shared = decideIdentity(
    rec({ ...base, orcid: "0000-0001-2345-6789", works: [{ id: "W1" }, { id: "W2" }] }),
    rec({ ...other, works: [{ id: "W1" }] }),
  );
  assertEq("不同 ORCID 但有共享 work → review", shared.action, "review");
  assertEq("原因 shared evidence", shared.reasons[0], "different_orcid_shared_evidence");

  const badName = decideIdentity(
    rec({ ...base, orcid: "0000-0001-2345-6789" }),
    rec({ ...other, name: "John Smith" }),
  );
  assertEq("不同 ORCID + 姓名不兼容 → review", badName.action, "review");
}

console.log("\n[5] 决策：缺 ORCID 一律 review");
{
  const a = rec({ name: "Wei Li", institution: "Tsinghua University", works: [{ id: "W1" }] });
  const b = rec({ name: "Wei Li", orcid: "0000-0002-1825-0097", institution: "Tsinghua University", works: [{ id: "W1" }] });
  const one = decideIdentity(a, b);
  assertEq("一侧有 ORCID → review", one.action, "review");
  assertEq("原因 orcid_missing", one.reasons[0], "orcid_missing");

  const none = decideIdentity(
    rec({ name: "Wei Li", institution: "Tsinghua University" }),
    rec({ name: "Wei Li", institution: "Tsinghua University" }),
  );
  assertEq("两侧无 ORCID → review", none.action, "review");
  assertEq("低置信", none.confidence, "low");
}

console.log("\n[6] 决策：非法 ORCID 视同缺失");
{
  const d = decideIdentity(
    rec({ name: "Wei Li", orcid: "0000-0002-1825-0098" }),
    rec({ name: "Wei Li", orcid: "0000-0002-1825-0097" }),
  );
  assertEq("校验位错 → review", d.action, "review");
  assertEq("bothOrcid=false", d.evidence.bothOrcid, false);
}

console.log(`\n${failed === 0 ? "所有断言通过" : "有断言失败"}：${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
