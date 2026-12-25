const test = require("node:test"), assert = require("node:assert");
global.Engine = require("../js/engine.js");
const Parse = require("../js/parse.js"), Project = require("../js/project.js");

// Made-up pages, laid out the way real sheets and manuals are.
const T = (s, x, y, h = 10, a = 0) => ({ s, x, y, w: s.length * h * .5, h, a });
const detail = (n, title, x, y, notes = []) => [T(n, x, y - 5, 12), T(title, x + 30, y - 12, 12), T('3" = 1\'-0"', x + 32, y, 10), ...notes.map((t, i) => T(t, x + 60, y - 200 + i * 20))];
const callout = (n, s, x, y) => [T(n, x, y, 10), T(s, x - 10, y + 14, 9)];
const sheet = (n, id, title, items) => ({ n, w: 2592, h: 1728, items: [...items, T(title, 2330, 1500, 18), T(id, 2330, 1640, 32), T("Cedar Hall", 2330, 1400, 18)] });
const spec = (n, id, title, body, foot = id) => ({ n, w: 612, h: 792, items: [T(`SECTION ${id} - ${title}`, 72, 90), ...body.map((s, i) => T(s, /^(PART|\d\.\d)/.test(s) ? 72 : /^[A-Z]\./.test(s) ? 86 : 115, 120 + i * 16)), T(`${title} ${foot} - 1`, 72, 760)] });
const set = [
  sheet(1, "A101", "FLOOR PLAN", [...detail("1", "FLOOR PLAN", 100, 1600), T("LOBBY", 500, 500), T("101", 505, 512), ...callout("2", "A-501", 700, 700), ...callout("9", "A501", 800, 700)]),
  sheet(2, "A501", "DETAILS", [...detail("1", "SILL", 100, 800, ["SILL PAN WITH END DAMS"]), ...detail("2", "HEAD", 1200, 800, ["STEEL LINTEL"]), ...detail("3", "COPING", 100, 1600, ["METAL COPING, CONTINUOUS CLEAT"])]),
  { n: 3, w: 2592, h: 1728, items: [] }];
const body = ["PART 1 - GENERAL", "1.1 SUMMARY", "A. Section includes sealants.", "PART 2 - PRODUCTS", "2.1 MATERIALS", "A. Silicone sealant for exterior perimeter joints.", "1. Color as selected.", "B. Backer rod: closed cell.", "2.3 ACCESSORIES", "A. Primer as recommended.", "PART 3 - EXECUTION", "3.1 INSTALLATION", "A. Do not install below 40 degrees F."];
const file = (key, pages, more = {}) => { const parsed = Parse.file(pages, key + ".pdf"); return { key, name: key, parsed, order: 1, date: "2026-01-01", ...Project.guess(parsed), ...more }; };

const base = file("set", set), manual = file("manual", [spec(1, "07 92 00", "JOINT SEALANTS", body)]);
test("reads sheet numbers, titles, details and rooms", () => {
  const s = base.parsed.sheets;
  assert.deepEqual(s.slice(0, 2).map(x => [x.id, x.title]), [["A101", "FLOOR PLAN"], ["A501", "DETAILS"]]);
  assert.deepEqual(s[1].details.map(d => d.num + d.title).sort(), ["1SILL", "2HEAD", "3COPING"]);
  assert.deepEqual(s[0].rooms.map(r => r.id + r.title), ["Room 101LOBBY"]);
});
test("detail areas do not overlap, even when titles are staggered", () => {
  const p = sheet(1, "A1", "DETAILS", [...detail("1", "ONE", 100, 400), ...detail("2", "TWO", 900, 700), ...detail("3", "THREE", 1600, 750), ...detail("4", "FOUR", 100, 900), ...detail("5", "FIVE", 100, 1600), ...detail("6", "SIX", 1300, 1600)]);
  const d = Parse.drawings([p]).sheets[0].details; assert.equal(d.length, 6);
  for (const a of d) for (const b of d) if (a !== b) { const w = Math.min(a.box[0] + a.box[2], b.box[0] + b.box[2]) - Math.max(a.box[0], b.box[0]), h = Math.min(a.box[1] + a.box[3], b.box[1] + b.box[3]) - Math.max(a.box[1], b.box[1]); assert.ok(w <= 2 || h <= 70, `${a.num} and ${b.num}: ${w} x ${h}`); }
});
test("a page with no text is reported, not dropped", () => { assert.ok(base.parsed.sheets[2].unknown); assert.match(base.parsed.problems[0].why, /No readable text/); });
test("reads spec paragraphs with sub-items and skipped article numbers", () => {
  const p = manual.parsed.sections[0].paras; assert.deepEqual(p.map(x => x.num), ["1.1.A", "2.1.A", "2.1.B", "2.3.A", "3.1.A"]);
  assert.match(p[1].text, /joints\.\n1\. Color/);
});
test("a footer that disagrees with its heading is flagged", () => assert.match(file("x", [spec(1, "26 40 00", "SERVICE", body, "26 20 00")]).parsed.problems[0].why, /headed 26 40 00, but its footer says 26 20 00/));
test("callouts link plans to details, and a callout to nothing is flagged", () => {
  const p = Project.assemble([base, manual]), b = Engine.build(p);
  assert.ok(b.related("2/A501").links.some(l => l.id === "1/A101" && l.how === "cited"));
  assert.deepEqual(p.problems.filter(x => x.num).map(x => x.num), ["9"]);
  assert.equal(b.find("A-501"), "A501"); assert.equal(b.find("07 92 00, 2.01.A"), "07 92 00, 2.1.A");
});
test("naming an unread sheet and outlining a detail are applied", () => {
  const p = Project.assemble([{ ...base, edits: { sheets: { 3: { id: "A502", title: "More details" } }, added: [{ page: 2, num: "9", title: "Added", box: [600, 100, 200, 200] }], removed: ["2/3"] } }]);
  assert.ok(p.sheets.some(s => s[0] === "A502")); const ids = p.regions.map(r => r.id); assert.ok(ids.includes("9/A501") && !ids.includes("3/A501")); assert.equal(p.problems.filter(x => x.num).length, 0);
});
test("a later file replaces what it contains and records what changed", () => {
  const swap = body.map(l => l.replace("Silicone", "Polyurethane")).filter(l => !/Backer/.test(l));
  const later = file("ASI 3", [spec(1, "07 92 00", "JOINT SEALANTS", swap), sheet(2, "A501", "DETAILS", [...detail("1", "SILL", 100, 800, ["STAINLESS SILL PAN"]), ...detail("2", "HEAD", 1200, 800, ["STEEL LINTEL"])])], { role: "later", doc: { type: "ASI", num: "3", title: "Sealant" }, date: "2026-05-01" });
  const p = Project.assemble([later, base, manual]), b = Engine.build(p), get = t => b.revisions(t).filter(r => r.target === t);
  assert.match(get("07 92 00, 2.1.A")[0].was, /Silicone/); assert.match(get("07 92 00, 2.1.A")[0].now, /Polyurethane/); assert.equal(get("07 92 00, 2.1.A")[0].by, "ASI-03");
  assert.ok(get("07 92 00").some(r => /Backer rod/.test(r.was) && /deleted/.test(r.now)));
  assert.equal(get("1/A501")[0].was, "SILL PAN WITH END DAMS"); assert.equal(get("2/A501").length, 0);
  assert.ok(get("A501").some(r => /COPING/.test(r.was)));
  assert.match(b.nodes.get("07 92 00, 2.1.A").text, /Polyurethane/); assert.equal(b.nodes.get("A501").prev.file, "set");
});
test("recognizes an RFI and splits question from answer", () => {
  const d = Parse.document([{ n: 1, w: 612, h: 792, items: ["Request for Information No. 014", "Subject: Sill pan end dams", "Question:", "Is a sealed end dam acceptable at 1/A501?", "Response:", "No. Weld the end dams."].map((s, i) => T(s, 72, 100 + i * 20)) }], "scan.pdf");
  assert.deepEqual([d.type, d.num, d.title, d.text, d.answer], ["RFI", "14", "Sill pan end dams", "Is a sealed end dam acceptable at 1/A501?", "No. Weld the end dams."]);
});
