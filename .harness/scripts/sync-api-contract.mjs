#!/usr/bin/env node
/**
 * 重新生成契约快照 docs/api/openapi.json
 *
 * 用法（在仓库根执行）：
 *   node .harness/scripts/sync-api-contract.mjs
 *
 * 走的是后端快照测试的写模式，因此不启动服务、不占用 8081。
 */
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const snapshot = join(root, "docs", "api", "openapi.json");

const command = [
  "mvn -f backend/pom.xml -q",
  '"-Dtest=ApiContractSnapshotTest"',
  '"-DapiDoc.write=true"',
  `"-DapiDoc.snapshot=${snapshot}"`,
  "test",
].join(" ");

console.log(`[api-contract] 生成契约快照：${snapshot}`);

const result = spawnSync(command, {
  cwd: root,
  stdio: "inherit",
  shell: true,
  env: process.env,
});

if (result.status !== 0) {
  console.error("[api-contract] 生成失败，未写入快照。");
  process.exit(result.status ?? 1);
}

console.log("[api-contract] 快照已更新。派生前端类型请执行：npm --prefix frontend run api:types");
