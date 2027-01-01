const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const pricesPath = path.join(root, "new-car-prices-2027-01.json");
const usedPath = path.join(root, "market-database.json");
const data = JSON.parse(fs.readFileSync(pricesPath, "utf8"));
const used = JSON.parse(fs.readFileSync(usedPath, "utf8"));

assert.equal(data.schema, "mtech-new-car-prices-v1");
assert.equal(data.referenceMonth, "2027-01");
assert.equal(data.currency, "EGP");
assert.equal(data.recordsCount, data.records.length);
assert.ok(data.records.length >= 200, "Expected a broad multi-brand new-car snapshot");
assert.ok(data.sources.some(s => s.id === "elabiadauto-2026-12-30-31"));
assert.ok(data.sources.some(s => s.id === "autoexpress-2026-12-26"));
assert.ok(data.caveats.some(s => s.includes("does not prove")));
const seen = new Set();
for (const r of data.records) {
  assert.ok(r.brand && r.model && r.trim, "Every new-car row needs brand/model/trim");
  assert.ok(r.modelYear === null || (Number.isInteger(r.modelYear) && r.modelYear >= 2025 && r.modelYear <= 2027));
  assert.ok(Number.isInteger(r.price) && r.price > 0);
  assert.equal(r.currency, "EGP");
  assert.equal(r.referenceMonth, "2027-01");
  assert.equal(r.priceType, "starting_price");
  assert.ok(["published_official_list_pending_january_reconfirmation","official_distributor_list_published_dec30_31_pending_january_reconfirmation"].includes(r.priceStatus));
  assert.ok(r.sourceUrl.startsWith("https://"));
  const key = [r.brand.toLowerCase(), r.model.toLowerCase(), r.trim.toLowerCase()].join("|");
  assert.ok(!seen.has(key), "Duplicate new-car trim: " + key);
  seen.add(key);
}
assert.equal(used.schema, "mtech-market-v1");
assert.ok(used.records.every(r => !r.condition || /used|مستعمل/i.test(r.condition)),
  "New-car prices must never be inserted into the used-car database");
console.log("January 2027 new-car price snapshot checks passed: multi-brand rows; isolated from used-car database.");
