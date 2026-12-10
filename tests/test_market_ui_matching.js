const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
function extractFunction(name) {
  const start = html.indexOf("function " + name + "(");
  assert.notEqual(start, -1, name + " must exist in index.html");
  const open = html.indexOf("{", start);
  let depth = 0, quote = "", escaped = false;
  for (let i = open; i < html.length; i++) {
    const ch = html[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error("Unclosed function: " + name);
}

const marketNorm = value => String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
const context = { marketNorm, String, Number };
for (const [name, exposed] of [
  ["marketBrandKey", "brandKey"],
  ["marketModelAliasNames", "aliasNames"],
  ["marketModelMatchesName", "matches"],
  ["marketMonthIsRecent", "monthIsRecent"],
  ["marketMonthlyIndexFor", "monthlyIndex"],
  ["marketHasEnoughListings", "enough"]
]) {
  vm.runInNewContext(extractFunction(name) + "\nthis." + name + " = " + name + "; this." + exposed + " = " + name + ";", context);
}


const tl2018 = { brand: "هيونداي", target: "توسان tl", year: 2018 };
assert.deepEqual(Array.from(context.aliasNames(tl2018)), ["Tucson GDI"]);
assert.equal(context.matches(tl2018, "Tucson GDI"), true);
assert.equal(context.matches(tl2018, "Tucson"), false, "TL must not borrow generic/NX4 records");

const tl2019 = { brand: "هيونداي", target: "توسان tl", year: 2019 };
assert.equal(context.matches(tl2019, "Tucson GDI"), true);

const nx4_2021 = { brand: "هيونداي", target: "توسان nx4", year: 2021 };
assert.deepEqual(Array.from(context.aliasNames(nx4_2021)), ["Tucson"]);
assert.equal(context.matches(nx4_2021, "Tucson"), true);
assert.equal(context.matches(nx4_2021, "Tucson GDI"), false, "NX4 must not borrow TL/GDI records");

const generic2020 = { brand: "هيونداي", target: "توسان", year: 2020 };
assert.equal(context.matches(generic2020, "Tucson GDI"), true);
const generic2022 = { brand: "هيونداي", target: "توسان", year: 2022 };
assert.equal(context.matches(generic2022, "Tucson"), true);

assert.equal(context.matches({ brand: "هيونداي", target: "توسان tl", year: 2021 }, "Tucson"), false,
  "an explicitly selected TL model must not be remapped to NX4 by a mismatched year");
assert.equal(context.matches({ brand: "هيونداي", target: "توسان nx4", year: 2019 }, "Tucson GDI"), false,
  "an explicitly selected NX4 model must not be remapped to TL by a mismatched year");


assert.equal(context.brandKey("هيونداي"), "hyundai");
assert.equal(context.brandKey("Hyundai"), "hyundai");
assert.equal(context.brandKey("نيسان"), "nissan");
assert.equal(context.brandKey("Nissan"), "nissan");


const marketDb = JSON.parse(fs.readFileSync("market-database.json", "utf8"));
context.marketModelInfo = fields => fields.info;
context.evNow = () => null;
context.rememberMissingMarketModel = () => 1;
vm.runInNewContext(extractFunction("marketCompare") + "\nthis.compare = marketCompare;", context);
const tucson2018Rows = marketDb.records.filter(r =>
  context.brandKey(r.brand) === context.brandKey(tl2018.brand) &&
  context.matches(tl2018, r.carModel) && Number(r.year) === 2018
);
assert.equal(tucson2018Rows.length, 3, "Tucson TL 2018 must resolve to the three real Tucson GDI listings");
assert.deepEqual(tucson2018Rows.map(r => Number(r.price)).sort((a,b)=>a-b), [1200000,1280000,1325000]);

const tucson2019Rows = marketDb.records.filter(r =>
  context.brandKey(r.brand) === context.brandKey(tl2019.brand) &&
  context.matches(tl2019, r.carModel) && Number(r.year) === 2019
);
assert.equal(tucson2019Rows.length, 4, "Tucson TL 2019 must resolve to its four exact-year GDI listings");
assert.deepEqual(tucson2019Rows.map(r => Number(r.price)).sort((a,b)=>a-b), [1180000,1330000,1330000,1450000]);

assert.equal(context.enough([{listing_id:"1"},{listing_id:"2"}]), false);
assert.equal(context.enough([{listing_id:"1"},{listing_id:"2"},{listing_id:"3"}]), true);
assert.equal(context.enough([{listing_id:"1"},{listing_id:"1"},{listing_id:"2"}]), false,
  "duplicate listing IDs must not count as independent market comparables");

const sunny2020 = { brand: "نيسان", target: "صني n17", year: 2020 };

const uiTucson2018 = context.compare({ info: tl2018 }, marketDb);
assert.equal(uiTucson2018.found, true);
assert.equal(uiTucson2018.marketIndex, true);
assert.equal(uiTucson2018.count, null);
assert.equal(uiTucson2018.low, 1213000);
assert.equal(uiTucson2018.average, 1228000);
assert.equal(uiTucson2018.high, 1242000);

const uiTucson2019 = context.compare({ info: tl2019 }, marketDb);
assert.equal(uiTucson2019.found, true);
assert.equal(uiTucson2019.marketIndex, true);
assert.equal(uiTucson2019.count, null);
assert.equal(uiTucson2019.low, 1242000);
assert.equal(uiTucson2019.average, 1282000);
assert.equal(uiTucson2019.high, 1334000);


const currentSunnyIndex = {
  brand: "Nissan", carModel: "Sunny", year: 2020,
  min: 553000, average: 577000, max: 601000, month: "2026-11",
  source: "Hatla2ee monthly used-price index"
};
const currentDb = { updatedAt: "2026-12-06T00:00:00.000Z", marketRanges: [currentSunnyIndex] };
assert.equal(context.monthlyIndex(sunny2020, currentDb), currentSunnyIndex,
  "a fresh exact-year monthly index should be selected through Arabic model and brand aliases");
assert.equal(context.monthIsRecent("2026-10", "2026-12-06T00:00:00.000Z"), true);
assert.equal(context.monthIsRecent("2026-09", "2026-12-06T00:00:00.000Z"), false,
  "the rolling three-month window must use the database snapshot date rather than a device clock");
assert.equal(context.monthlyIndex(sunny2020, { marketRanges: [{ ...currentSunnyIndex, month: "2026-08" }] }), null,
  "monthly indexes older than the rolling three-month window must be ignored");
assert.equal(context.monthlyIndex(sunny2020, { marketRanges: [{ ...currentSunnyIndex, month: "2027-01" }] }), null,
  "future monthly indexes must be ignored");
assert.equal(context.monthlyIndex(sunny2020, { marketRanges: [{ ...currentSunnyIndex, min: 700000, average: 600000 }] }), null,
  "invalid price ordering must never be accepted");

const uiSunny2020 = context.compare({ info: sunny2020 }, marketDb);
assert.equal(uiSunny2020.found, true);
assert.equal(uiSunny2020.marketIndex, true);
assert.equal(uiSunny2020.count, null);
assert.equal(uiSunny2020.low, 553000);
assert.equal(uiSunny2020.average, 577000);
assert.equal(uiSunny2020.high, 601000);

const monthlyIndexCases = [
  [{ brand: "إم جي", target: "5", year: 2021 }, "5"],
  [{ brand: "كيا", target: "سيراتو", year: 2017 }, "Cerato"],
  [{ brand: "رينو", target: "لوجان", year: 2019 }, "Logan"],
  [{ brand: "تويوتا", target: "كورولا e210", year: 2024 }, "Corolla"],
  [{ brand: "تويوتا", target: "كورولا e210", year: 2025 }, "Corolla"],
  [{ brand: "تويوتا", target: "كورولا e210", year: 2026 }, "Corolla"],
  [{ brand: "كيا", target: "سبورتاج nq5", year: 2024 }, "Sportage"],
  [{ brand: "كيا", target: "سبورتاج nq5", year: 2025 }, "Sportage"]
];
for (const [info, expectedModel] of monthlyIndexCases) {
  const index = context.monthlyIndex(info, marketDb);
  assert.ok(index, "monthly index should resolve for " + info.brand + " " + info.target + " " + info.year);
  assert.equal(index.carModel, expectedModel);
}



console.log("Market UI model, brand and monthly-index matching regression tests passed.");
