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
      else if (ch === "\\\\") escaped = true;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error("Unclosed function: " + name);
}

const marketNorm = value => String(value || "").toLowerCase().replace(/\\s+/g, " ").trim();
const context = { marketNorm, String, Number };
vm.runInNewContext(
  extractFunction("marketModelAliasNames") + "\\n" +
  extractFunction("marketModelMatchesName") +
  "\\nthis.aliasNames = marketModelAliasNames; this.matches = marketModelMatchesName;",
  context
);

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

console.log("Tucson market-generation matching regression tests passed.");
