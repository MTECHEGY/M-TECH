const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1] || "") && !/type=["']application\/json["']/i.test(match[1] || ""));
assert.ok(scripts.length >= 1, "Expected inline application scripts");
for (const [index, match] of scripts.entries()) {
  new vm.Script(match[2], { filename: "index.html:inline-" + index });
}
new vm.Script(sw, { filename: "sw.js" });
const appScript = scripts[scripts.length - 1][2];
const stableStart = appScript.indexOf("function vTextHash");
const stableEnd = appScript.indexOf("let vSigMemo", stableStart);
assert.ok(stableStart >= 0 && stableEnd > stableStart, "Expected full report fingerprint helpers");
const stableContext = {};
vm.runInNewContext(appScript.slice(stableStart, stableEnd) + ";this.vStable=vStable;", stableContext);
assert.equal(JSON.stringify(stableContext.vStable({ b: 2, a: 1 })), JSON.stringify(stableContext.vStable({ a: 1, b: 2 })), "Fingerprint must be key-order stable");
assert.notEqual(JSON.stringify(stableContext.vStable({ photos: ["photo-A"] })), JSON.stringify(stableContext.vStable({ photos: ["photo-B"] })), "Photo edits must change the fingerprint");

const clearStart = appScript.indexOf("function clearMicronDerived");
const clearEnd = appScript.indexOf("\\nfunction setMaterial", clearStart);
assert.ok(clearStart >= 0 && clearEnd > clearStart, "Expected micron-derived status reset helper");
const clearContext = { REPAIR_TAG_RE: /^(?:رش|ورنيش|معجون|مرمات|تغيير|تطبيق|لحام|استعدال|خرابيش|ملاحظة)/ };
vm.runInNewContext(appScript.slice(clearStart, clearEnd) + ";this.clearMicronDerived=clearMicronDerived;", clearContext);
const cleared = clearContext.clearMicronDerived({ status: "red", _micronDerived: true, tags: ["رش", "فابريكا", "مردود على البارد"] }, { hints: ["فابريكا"] });
assert.equal(cleared.status, null);
assert.deepEqual(Array.from(cleared.tags), []);
const manualStatus = clearContext.clearMicronDerived({ status: "red", _micronDerived: false, tags: ["لحام"] }, {});
assert.equal(manualStatus.status, "red", "Independent manual structural status must be preserved");

assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
assert.match(html, /serviceWorker\.register\(['"]\.\/sw\.js/);
assert.match(html, /finally\{S\.pdfBusy=false;renderReportToolbar\(\)\}/);
assert.match(html, /function vStable\(value\)/);
assert.match(html, /let vSigMemo=/);
assert.match(html, /zincProfile!=="manual"\|\|entry\.zincExpected===true/);
assert.match(html, /new URL\("market-database\.json",document\.baseURI\)/);
assert.match(html, /state:vStable\(S\.state\|\|\{\}\)/);
assert.match(html, /aiResult:vStable\(S\.aiResult\|\|null\)/);
assert.match(html, /48\*60\*60\*1000/);
assert.match(html, /state:"expired"/);
assert.match(html, /function clearMicronDerived/);
assert.match(html, /if\(!p\.valid\)return clearMicronDerived/);
assert.match(html, /zincExpected===true/);
assert.match(html, /function serializeDraftWrite/);
assert.match(html, /serializeDraftWrite\(\(\)=>idbSet\(K_DRAFT/);
assert.match(html, /mtech-offline-market-database/);
assert.match(html, /function downloadAppCopy\(\)/);
assert.match(sw, /mtech-app-shell-v2/);
assert.match(sw, /market-database\.json/);
assert.match(sw, /request\.mode === 'navigate'/);
assert.doesNotMatch(sw, /unregister\s*\(/);
assert.equal(manifest.display, "standalone");
assert.equal(manifest.dir, "rtl");

console.log("M-Tech QA repair checks passed: inline JS syntax, report signature/expiry, micron/material state, manual zinc, serialized persistence, and offline PWA assets.");
