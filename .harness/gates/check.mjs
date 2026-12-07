#!/usr/bin/env node
/**
 * Harness 统一门禁执行器
 *
 * 用法：
 *   node .harness/gates/check.mjs              # 执行全部已启用门禁
 *   node .harness/gates/check.mjs --fast       # 跳过较慢的检查（test / e2e）
 *   node .harness/gates/check.mjs --only lint  # 只执行某一阶段
 *   node .harness/gates/check.mjs --keep-going # 某阶段失败后继续执行后续阶段
 *
 * 配置来源：.harness/config.json
 */
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const argv = process.argv.slice(2);

const fast = argv.includes("--fast");
const keepGoing = argv.includes("--keep-going");
const onlyIndex = argv.indexOf("--only");
const only = onlyIndex >= 0 ? argv[onlyIndex + 1] : null;

const ORDER = ["openspec", "format", "lint", "typecheck", "api-contract", "test", "e2e"];
const FAST_SKIPPED = new Set(["test", "e2e"]);

const configPath = join(root, ".harness", "config.json");
if (!existsSync(configPath)) {
  console.error(`[gate] 找不到配置文件：${configPath}`);
  process.exit(2);
}

let config;
try {
  config = JSON.parse(readFileSync(configPath, "utf8"));
} catch (error) {
  console.error(`[gate] 配置文件解析失败：${error.message}`);
  process.exit(2);
}

const gates = config.gates ?? {};

function normalize(spec) {
  if (!spec) return [];
  if (Array.isArray(spec)) return spec;
  if (spec.skip === true) return [];
  return Array.isArray(spec.commands) ? spec.commands : [];
}

const unknown = Object.keys(gates).filter((name) => !ORDER.includes(name));
if (unknown.length > 0) {
  console.warn(`[gate] 忽略未知门禁阶段：${unknown.join(", ")}（可用：${ORDER.join(", ")}）`);
}

const selected = [];
for (const name of ORDER) {
  if (!(name in gates)) continue;
  if (only && name !== only) continue;
  if (fast && FAST_SKIPPED.has(name)) continue;
  const commands = normalize(gates[name]).filter((cmd) => typeof cmd === "string" && cmd.trim());
  if (commands.length === 0) continue;
  selected.push({ name, commands });
}

if (selected.length === 0) {
  console.log("[gate] 没有启用任何门禁。请在 .harness/config.json 的 gates 中配置命令。");
  process.exit(0);
}

console.log(`[gate] 项目根：${root}`);
console.log(`[gate] 执行阶段：${selected.map((g) => g.name).join(" → ")}${fast ? "（--fast）" : ""}`);

const results = [];
let failed = false;

for (const { name, commands } of selected) {
  let stageFailed = false;

  for (const command of commands) {
    console.log(`\n[gate] ▶ ${name}: ${command}`);
    const startedAt = Date.now();
    const result = spawnSync(command, {
      cwd: root,
      shell: true,
      stdio: "inherit",
      env: process.env,
    });
    const elapsed = Date.now() - startedAt;
    const ok = result.status === 0;

    results.push({ name, command, ok, elapsed });
    if (!ok) {
      stageFailed = true;
      failed = true;
      console.error(`[gate] ✖ ${name} 失败（exit ${result.status ?? "null"}，${elapsed}ms）`);
      break;
    }
  }

  if (stageFailed && !keepGoing) {
    console.error("[gate] 已停止后续门禁。修复后重跑，或加 --keep-going 查看全部问题。");
    break;
  }
}

const passed = results.filter((r) => r.ok).length;
console.log("\n[gate] ===== 结果汇总 =====");
for (const r of results) {
  const mark = r.ok ? "✔" : "✖";
  console.log(`  ${mark} ${r.name.padEnd(10)} ${String(r.elapsed).padStart(6)}ms  ${r.command}`);
}
console.log(`[gate] 通过 ${passed}/${results.length}`);

if (failed) {
  console.error("\n[gate] 门禁未通过。禁止跳过或弱化检查，请修复根因。");
  process.exit(1);
}

console.log("\n[gate] 全部门禁通过。");
