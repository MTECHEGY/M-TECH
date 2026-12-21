const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "market-engine.js"), "utf8");
const sandbox = {
  window: {},
  console,
  Date,
  Math,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  RegExp,
  Promise,
  parseInt,
  isFinite,
  setTimeout,
  clearTimeout
};
vm.runInNewContext(source, sandbox, { filename: "market-engine.js" });

const engine = sandbox.window.MTechMarketEngine;
assert.ok(engine, "Market engine must expose MTechMarketEngine");
assert.equal(typeof engine.evaluate, "function");
assert.equal(typeof engine.identify, "function");
assert.equal(typeof engine.listMarketModels, "function");

(async () => {
  await engine.ready;
  const db = engine.databaseInfo();
  assert.ok(db.records >= 3, "Embedded database must contain comparable listings");
  assert.ok(db.benchmarks >= 0);
  assert.ok(Array.isArray(engine.listMarketModels()));
  assert.ok(engine.listMarketModels().length > 0);

  const missing = engine.evaluate({ carModel: "", modelYear: "2020" }, null);
  assert.equal(missing.ok, false);
  assert.equal(missing.status, "missing");

  // Exact monthly market index: same brand, model and year; no cross-model borrowing.
  const base = { carModel: "Nissan Sunny", modelYear: "2020" };
  const low = engine.evaluate(base, { isFinal: true, score: 55 });
  const mid = engine.evaluate(base, { isFinal: true, score: 85 });
  const high = engine.evaluate(base, { isFinal: true, score: 95 });

  for (const result of [low, mid, high]) {
    assert.equal(result.ok, true, "Known exact-year market reference should resolve");
    assert.equal(result.status, "priced");
    assert.ok(result.min <= result.average && result.average <= result.max,
      "Market range must remain ordered");
    assert.ok(result.fair >= result.min && result.fair <= result.max,
      "Suggested fair price must stay inside the published range");
  }
  assert.ok(low.fair <= mid.fair && mid.fair <= high.fair,
    "A better final condition score must not reduce the suggested fair price");
  assert.equal(low.sourceType, "market_index");
  assert.equal(mid.sourceType, "market_index");
  assert.equal(high.sourceType, "market_index");

  console.log("Market engine regression checks passed: API, embedded database, missing input, exact-year index, range bounds, and condition-score monotonicity.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
