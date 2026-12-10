const assert = require("node:assert/strict");
global.window = {
  location: { protocol: "file:" },
  matchModel(input) {
    const s = String(input || "").toLowerCase();
    if (s.includes("tiggo 7") || s.includes("تيجو 7"))
      return { brand: "شيري", matchedLabel: "شيري تيجو 7", keywords: "tiggo 7 baseline highline" };
    if (s.includes("sportage") || s.includes("سبورتاج"))
      return { brand: "كيا", matchedLabel: "كيا سبورتاج NQ5", keywords: "sportage nq5 ql" };
    if (s.includes("corolla") || s.includes("كورولا"))
      return { brand: "تويوتا", matchedLabel: "تويوتا كورولا E210", keywords: "corolla e170 e210" };
    if (s.includes("tucson") || s.includes("توسان")) {
      if (s.includes("nx4")) return { brand: "هيونداي", matchedLabel: "هيونداي توسان NX4", keywords: "tucson nx4" };
      return { brand: "هيونداي", matchedLabel: "هيونداي توسان TL", keywords: "tucson tl gdi" };
    }
    if (s.includes("sunny") || s.includes("صني"))
      return { brand: "نيسان", matchedLabel: "نيسان صني N17", keywords: "sunny n17 n16" };
    return null;
  }
};
require("../market-engine.js");
const engine = global.window.MTechMarketEngine;

(async () => {
  await engine.ready;

  const tiggo = engine.evaluate(
    { carModel: "شيري تيجو 7", modelYear: "2021", carKm: "65 ألف" },
    { isFinal: true, score: 90 }
  );
  assert.equal(tiggo.ok, true, "Tiggo 7 should be priced");
  assert.equal(tiggo.count, 4, "Tiggo 7 should use four exact-year comparables");
  assert.equal(tiggo.min, 760000);
  assert.equal(tiggo.average, 771250);
  assert.equal(tiggo.max, 790000);
  assert.equal(tiggo.currentKm, 65000, "Arabic ألف mileage should parse as thousands");
  assert.ok(tiggo.fair <= tiggo.max, "suggested price must not exceed observed market ceiling");

  const sportage = engine.evaluate(
    { carModel: "كيا سبورتاج NQ5", modelYear: "2022", carKm: "100000" },
    { isFinal: true, score: 80 }
  );
  assert.equal(sportage.ok, true);
  assert.equal(sportage.count, 4);
  assert.equal(sportage.min, 1700000);
  assert.equal(sportage.max, 1920000);

  const corolla = engine.evaluate(
    { carModel: "تويوتا كورولا E210", modelYear: "2021", carKm: "" },
    { isFinal: true, score: 85 }
  );
  assert.equal(corolla.ok, true);
  assert.equal(corolla.count, 3);
  assert.equal(corolla.currentKm, null, "blank mileage must not be treated as zero");
  assert.equal(corolla.mileagePct, 0);

  const tucson2019 = engine.evaluate(
    { carModel: "هيونداي توسان TL", modelYear: "2019", carKm: "90000" },
    { isFinal: true, score: 85 }
  );
  assert.equal(tucson2019.ok, true, "Tucson TL 2019 should use its published exact-year monthly market index");
  assert.equal(tucson2019.sourceType, "market_index");
  assert.equal(tucson2019.count, null);
  assert.equal(tucson2019.min, 1242000);
  assert.equal(tucson2019.average, 1282000);
  assert.equal(tucson2019.max, 1334000);

  const tucson2018 = engine.evaluate(
    { carModel: "هيونداي توسان TL", modelYear: "2018", carKm: "120000" },
    { isFinal: true, score: 85 }
  );
  assert.equal(tucson2018.ok, true, "Tucson TL 2018 should use its published exact-year market index");
  assert.equal(tucson2018.sourceType, "market_index");
  assert.equal(tucson2018.count, null);
  assert.equal(tucson2018.min, 1213000);
  assert.equal(tucson2018.average, 1228000);
  assert.equal(tucson2018.max, 1242000);

  const tucsonNx4 = engine.evaluate(
    { carModel: "هيونداي توسان NX4", modelYear: "2021", carKm: "50000" },
    { isFinal: true, score: 85 }
  );
  assert.equal(tucsonNx4.ok, false, "NX4 must not borrow TL/GDI prices");
  assert.equal(tucsonNx4.status, "insufficient");

  const sunny = engine.evaluate(
    { carModel: "نيسان صني N17", modelYear: "2020", carKm: "120000" },
    { isFinal: true, score: 85 }
  );
  assert.equal(sunny.ok, true, "nearest-year fallback should work when the exact year is sparse");
  assert.equal(sunny.referenceYear, 2020, "a current exact-year monthly index should outrank sparse adjacent-year listings");
  assert.equal(sunny.count, null);

  const sparse = engine.evaluate(
    { carModel: "Lifan 320", modelYear: "2011", carKm: "200000" },
    { isFinal: true, score: 90 }
  );
  assert.equal(sparse.ok, false, "one listing must never produce an invented valuation");
  assert.equal(sparse.status, "insufficient");

  const unknown = engine.evaluate(
    { carModel: "Unknown Example Vehicle", modelYear: "2020", carKm: "" },
    { isFinal: true, score: 90 }
  );
  assert.equal(unknown.ok, false);

  console.log("M-Tech market engine: 7 checks passed.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
