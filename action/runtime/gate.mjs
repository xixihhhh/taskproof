// action/gate.ts
import { spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdtempSync, realpathSync as realpathSync2, rmSync, writeFileSync } from "node:fs";
import { join as join2 } from "node:path";
import { fileURLToPath } from "node:url";

// src/core/local-file.ts
import { lstatSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
function workspaceFile(root, file, extensions, limit) {
  const parts = file.replace(/^\.\//, "").split("/");
  if (!extensions.some((ext) => file.endsWith(ext)) || isAbsolute(file) || file.length > 1024 || /[\\:%?*#\x00-\x1f\x7f]/.test(file) || parts.some((s) => !s || s === ".." || s === "."))
    throw new Error("Expected a relative local " + extensions.join(" or ") + " file within the working directory");
  const base = realpathSync(root);
  let path = base;
  for (const [index, part] of parts.entries()) {
    path = join(path, part);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) throw new Error("Symbolic links are not allowed");
    if (index === parts.length - 1) {
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit) throw new Error("Expected one regular file within the size limit");
    } else if (!stat.isDirectory()) throw new Error("Expected a directory");
  }
  const real = realpathSync(path);
  const inside = relative(base, real);
  if (!inside || inside === ".." || inside.startsWith(".." + sep) || isAbsolute(inside))
    throw new Error("File outside the working directory");
  return real;
}

// action/gate.ts
var env = process.env;
var outcomes = ["passed", "failed", "unverified", "error"];
var temp = realpathSync2(env.RUNNER_TEMP);
if (/[\r\n*]/.test(temp)) throw new Error("Invalid runner directory");
var work = mkdtempSync(join2(temp, "taskproof-"));
var xmlPath = join2(mkdtempSync(join2(temp, "taskproof-junit-")), "regression.junit.xml");
var code = 3;
var rules = 0;
var violations = 0;
var missing = 0;
try {
  const workspace = realpathSync2(env.GITHUB_WORKSPACE);
  const task = workspaceFile(workspace, env.PROOF_TASK ?? "", [".yaml", ".yml"], 512e3);
  const file = join2(work, "task.yaml");
  copyFileSync(task, file);
  const release = env.PROOF_RELEASE ?? "fixed-release";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(release)) throw new Error();
  const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));
  const args = ["--max-old-space-size=256", cli, "test", file, "--json", "--release", release];
  if (env.PROOF_ADAPTER) {
    if (!["push", "workflow_dispatch"].includes(env.GITHUB_EVENT_NAME ?? "")) throw new Error();
    workspaceFile(workspace, env.PROOF_ADAPTER, [".mjs"], 1048576);
    args.push("--adapter=" + env.PROOF_ADAPTER);
  }
  const result = spawnSync(process.execPath, args, {
    cwd: workspace,
    encoding: "utf8",
    timeout: 9e4,
    killSignal: "SIGKILL",
    maxBuffer: 16777216,
    shell: false,
    stdio: ["ignore", "pipe", "ignore"],
    env: { HOME: work, TMPDIR: work, TEMP: work, TMP: work, TASKPROOF_ACTION_TMP: work }
  });
  if (result.error || result.status === null || ![0, 1, 2].includes(result.status)) throw new Error();
  const report = JSON.parse(result.stdout);
  if (report.schemaVersion !== "taskproof.run.v1" || report.status !== outcomes[result.status] || !Number.isInteger(report.ruleCount) || report.ruleCount < 1 || report.ruleCount > 200 || !Array.isArray(report.findings) || report.findings.length > 1e6) throw new Error();
  const bad = report.findings.filter((f) => f.kind === "violation").length;
  const gaps = report.findings.filter((f) => f.kind === "missing").length;
  if (bad + gaps !== report.findings.length || result.status !== (bad ? 1 : gaps ? 2 : 0)) throw new Error();
  code = result.status;
  rules = report.ruleCount;
  violations = bad;
  missing = gaps;
} catch {
  console.error("TaskProof could not verify this input. Check the task, adapter path and trusted event type.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
var status = outcomes[code];
var tag = code === 1 ? "failure" : "error";
var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="TaskProof" tests="1" failures="' + Number(code === 1) + '" errors="' + Number(code >= 2) + '">\n  <testcase classname="TaskProof" name="regression">' + (code === 0 ? "" : "<" + tag + ' message="' + status + '"/>') + "</testcase>\n</testsuite>\n";
writeFileSync(xmlPath, xml, { flag: "wx", mode: 384 });
var summary = [
  "### TaskProof · " + status,
  "",
  "| passed | failed | unverified | Rules | Violations | Missing | Exit |",
  "|---:|---:|---:|---:|---:|---:|---:|",
  "| " + [Number(code === 0), Number(code === 1), Number(code === 2), rules, violations, missing, code].join(" | ") + " |",
  "",
  "<details><summary>Redacted JUnit XML</summary>",
  "",
  "~~~xml",
  xml.trim(),
  "~~~",
  "",
  "</details>",
  ""
].join("\n");
appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
appendFileSync(env.GITHUB_OUTPUT, "status=" + status + "\nexit-code=" + code + "\njunit=" + xmlPath + "\n");
process.exitCode = code;
