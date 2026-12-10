#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("function technicianGuidance(");
assert.notEqual(start, -1, "technicianGuidance must exist in index.html");
const end = html.indexOf("\nfunction ", start + 20);
assert.notEqual(end, -1, "technicianGuidance must end before the next function");
const source = html.slice(start, end);

const context = {
  matchModel: (label) => ({ matchedLabel: label }),
  normModel: (value) => String(value).toLowerCase()
};
vm.runInNewContext(source + "\nthis.__technicianGuidance = technicianGuidance;", context);

function guidance(model, year, itemId) {
  return context.__technicianGuidance(itemId, model, year);
}

const cases = [
  ["هيونداي إلنترا MD", 2015, "engine_bay", "إلنترا MD"],
  ["هيونداي إلنترا MD", 2016, "chassis_leg_fr", "إلنترا MD"],
  ["هيونداي إلنترا MD", "٢٠١٥", "engine_bay", "إلنترا MD"],
  ["شيفروليه أوبترا (الشكل القديم 2005–2013)", 2009, "trunk_floor", "أوبترا القديمة"],
  ["كيا ريو UB (سيدان / هاتشباك)", 2015, "chassis_leg_fr", "كيا ريو UB"],
  ["كيا ريو YB", 2020, "pillar_mr", "كيا ريو YB"],
  ["شيفروليه أفيو (تجميع مصري)", 2010, "engine_bay", "أفيو T250"],
  ["شيفروليه أفيو (تجميع مصري)", 2015, "trunk_floor", "أفيو T300"],
  ["كيا بيكانتو", 2008, "engine_bay", "بيكانتو SA"],
  ["كيا بيكانتو", 2014, "chassis_leg_fr", "بيكانتو TA"],
  ["كيا بيكانتو", 2020, "pillar_fr", "بيكانتو JA"],
  ["شيفروليه لانوس (تجميع مصري)", 2010, "chassis_leg_fr", "لانوس T150"],
  ["هيونداي فيرنا (تجميع مصري)", 2005, "front_core_support", "فيرنا LC"],
  ["هيونداي فيرنا (تجميع مصري)", 2009, "pillar_mr", "فيرنا MC"],
  ["نيسان صني N17 (تجميع مصري)", 2016, "chassis_leg_fr", "صني N17"],
  ["نيسان صني N17 (تجميع مصري)", 2018, "sill_r", "صني N17"],
  ["نيسان صني N17 (تجميع مصري)", 2017, "trunk_floor", "صني N17"]
];

for (const [model, year, itemId, expectedText] of cases) {
  const result = guidance(model, year, itemId);
  assert.ok(result, `missing guidance for ${model} ${year} / ${itemId}`);
  assert.equal(result.level, "manual-index");
  assert.ok(result.text.includes(expectedText), `wrong generation note for ${model} ${year}`);
  assert.ok(result.url.startsWith("https://"), `missing source URL for ${model}`);
  assert.ok(result.extraUrl.startsWith("https://"), `missing secondary source URL for ${model}`);
}

for (const [model, year] of [
  ["هيونداي إلنترا MD", 2017],
  ["كيا ريو UB (سيدان / هاتشباك)", 2018],
  ["كيا ريو YB", 2017],
  ["شيفروليه أفيو (تجميع مصري)", 2012],
  ["شيفروليه أفيو (تجميع مصري)", 2019],
  ["شيفروليه أوبترا (الشكل القديم 2005–2013)", 2010],
  ["شيفروليه أوبترا (الشكل القديم 2005–2013)", 2014],
  ["هيونداي إلنترا MD", 2017],
  ["كيا سيراتو TD (2009–2013)", 2013],
  ["كيا ريو YB", 2024],
  ["كيا بيكانتو", 2004],
  ["كيا بيكانتو", 2024],
  ["شيفروليه لانوس (تجميع مصري)", 2011],
  ["هيونداي فيرنا (تجميع مصري)", 2012]
]) {
  const result = guidance(model, year, "engine_bay");
  assert.notEqual(result?.level, "manual-index", `generation/year leakage for ${model} ${year}`);
}

console.log("Model-specific technician guidance regression tests passed.");
