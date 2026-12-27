// src/core/adapter-host.ts
import { pathToFileURL } from "node:url";

// src/core/runtime.ts
function canonical(value) {
  return JSON.stringify(value, (_, x) => {
    if (typeof x === "number" && !Number.isFinite(x)) throw new Error("A finite number is required");
    if (x && typeof x === "object" && !Array.isArray(x)) {
      return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
    }
    return x;
  });
}
function auditEvents(entries, rules, findings) {
  if (!rules.length) return;
  let previous = [];
  const reported = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    const at = { step: entry.step, evidence: entry.id };
    const log = entry.observedEvents;
    let complete = Array.isArray(log) && log.length >= previous.length;
    if (Array.isArray(log)) for (const [index, event] of log.entries()) {
      if (!event || Object.keys(event).length !== 2 || event.seq !== index + 1 || typeof event.type !== "string" || !/^[a-z][a-z0-9_.-]{0,79}$/.test(event.type) || index < previous.length && previous[index].type !== event.type) complete = false;
      for (const rule of rules) {
        if (!event || !rule.events.includes(event.type)) continue;
        const key = JSON.stringify([rule.id, event.seq, event.type]);
        if (reported.has(key)) continue;
        reported.add(key);
        findings.push({
          ...at,
          kind: "violation",
          rule: rule.id,
          field: "observedEvents",
          expected: "no " + event.type,
          actual: { seq: event.seq, type: event.type }
        });
      }
    }
    if (complete) previous = log;
    else findings.push({
      ...at,
      kind: "missing",
      rule: "event_history",
      field: "observedEvents",
      expected: "complete append-only log since reset",
      actual: null
    });
  }
}
function gradeEvidence(task, history) {
  const findings = [];
  const invariants = task.invariants.filter((r) => !("events" in r));
  const required = /* @__PURE__ */ new Set([...task.evidence, ...task.goal.map((r) => r.field), ...invariants.map((r) => r.field)]);
  const entries = history.length ? history : [{ step: 0, action: "reset", id: "E0000", observed: {}, error: "no observations" }];
  auditEvents(entries, task.invariants.filter((r) => "events" in r), findings);
  for (const [index, entry] of entries.entries()) {
    const at = { step: entry.step, evidence: entry.id };
    if (entry.error || entry.step !== index) {
      findings.push({
        ...at,
        kind: "missing",
        rule: "observation",
        field: "snapshot",
        expected: "complete",
        actual: entry.error ?? "gap"
      });
    }
    for (const field of required) {
      if (!Object.hasOwn(entry.observed, field) || entry.observed[field] === void 0) {
        findings.push({ ...at, kind: "missing", rule: "required_evidence", field, expected: "observed", actual: null });
      }
    }
    const checks = index === entries.length - 1 ? [...task.goal, ...invariants] : invariants;
    for (const rule of checks) {
      const actual = entry.observed[rule.field];
      if (!Object.hasOwn(entry.observed, rule.field) || actual === void 0) continue;
      if (canonical(actual) !== canonical(rule.equals)) {
        findings.push({ ...at, kind: "violation", rule: rule.id, field: rule.field, expected: rule.equals, actual });
      }
    }
  }
  const status = findings.some((f) => f.kind === "violation") ? "failed" : findings.length ? "unverified" : "passed";
  return structuredClone({ status, findings });
}

// src/core/adapter-host.ts
var adapter;
var closing;
function close() {
  return closing ??= Promise.resolve().then(() => adapter?.close?.());
}
function shutdown() {
  setTimeout(() => process.exit(1), 15e3).unref();
  void close().then(() => process.exit(0), () => process.exit(1));
}
process.once("disconnect", shutdown);
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
async function initialize(file, context) {
  const mod = await import(pathToFileURL(file).href);
  const options = { ...context, gradeEvidence };
  adapter = typeof mod.createAdapter === "function" ? await mod.createAdapter(options) : typeof mod.TaskAdapter === "function" ? new mod.TaskAdapter(options) : mod.TaskAdapter;
  if (!adapter) throw new Error("Export createAdapter or TaskAdapter from the local module");
  for (const key of ["reset", "act", "observe", "grade", "beforeGrade", "close"]) {
    if ((key === "close" || key === "beforeGrade") && adapter[key] === void 0) continue;
    if (typeof adapter[key] !== "function") throw new Error("Expected adapter." + key + "()");
  }
}
process.on("message", async ({ method, args }) => {
  try {
    let result;
    if (method === "initialize" && !adapter) {
      await initialize(...args);
    } else if (method === "close") {
      await close();
    } else if (adapter && ["reset", "act", "observe", "grade", "beforeGrade"].includes(method)) {
      const fn = adapter[method];
      if (fn) result = await Reflect.apply(fn, adapter, args);
    } else throw new Error("Unknown adapter operation");
    process.send?.({ result });
  } catch (error) {
    process.send?.({ error: error instanceof Error ? error.message : "Adapter operation failed" });
  }
});
