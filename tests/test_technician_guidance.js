const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1] || ""));
assert.ok(scripts.length >= 1, "Expected inline application scripts");
const appScript = scripts[scripts.length - 1][2];
new vm.Script(appScript, { filename: "index.html:inline-app" });

function extractRegex(prefix) {
  const index = appScript.indexOf(prefix);
  assert.notEqual(index, -1, "Missing regex declaration: " + prefix);
  const match = appScript.slice(index + prefix.length).match(/^(\/(?:\\.|[^/])+\/[a-z]*)/);
  assert.ok(match, "Could not read regex after: " + prefix);
  return new RegExp(match[1].slice(1, match[1].lastIndexOf("/")), match[1].slice(match[1].lastIndexOf("/") + 1));
}

const oilLow = extractRegex("const oilLevelLow=");
const oilSevere = extractRegex("const oilLevelSevere=");
const engineMajor = extractRegex("const ENGINE_MAJOR_RE=");

assert.ok(oilLow.test("مستوى زيت المحرك منخفض"));
assert.ok(oilLow.test("نقص زيت المحرك شديد"));
assert.ok(oilLow.test("لمبة ضغط الزيت"));
assert.ok(oilSevere.test("نقص زيت المحرك شديد"));
assert.ok(oilSevere.test("لمبة ضغط الزيت"));
assert.ok(!oilSevere.test("مستوى زيت المحرك منخفض"));
assert.ok(!engineMajor.test("مستوى زيت المحرك منخفض"), "Low oil alone must not imply internal engine damage");
assert.ok(!engineMajor.test("نقص زيت المحرك شديد"), "Severe low oil alone must not imply internal engine damage");
assert.ok(engineMajor.test("بخرة موتور"));
assert.ok(engineMajor.test("دخان أسود"));

assert.ok(/مستوى\\s*زيت\\s*المحرك\\s*منخفض/.test(html), "Oil-level low wording must be recognized");
assert.ok(/نقص\\s*زيت/.test(html), "Oil shortage wording must be recognized");
assert.ok(appScript.includes('else if(oilLevelLow)engSummary=oilLevelSevere?'), "Oil-level findings must be reported separately from internal engine damage");
assert.ok(appScript.includes('if(engMajor)pushRepair("المحرك (الموتور)"'), "Major engine faults must create an immediate repair item");
assert.ok(appScript.includes('else if(oilLevelLow)pushRepair("مستوى زيت المحرك"'), "Low oil must create its own repair item without being mislabeled as engine overhaul");
assert.ok(appScript.includes('else if(oilLevelLow)pushRepair("مستوى زيت المحرك"'));
assert.ok(appScript.includes('if(item.id==="interior"){'));
assert.ok(appScript.includes('G.cabinNotes.push(name)'));
assert.ok(appScript.includes('🪑 حالة المقصورة الداخلية:'));
assert.ok(!appScript.includes("riskFactors.push(" + String.fromCharCode(96) + "ملاحظات المقصورة الداخلية"));

console.log("Local inspection regression checks passed: oil-level severity, engine-damage separation, and cabin classification.");
