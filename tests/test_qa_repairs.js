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
