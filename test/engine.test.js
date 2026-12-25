const test = require("node:test"), assert = require("node:assert");
const D = require("../js/data.js"), E = require("../js/engine.js");
const P = E.build(D), top = (t, kind, n = 3, p = P) =>
  p.related(t).links.filter(l => p.nodes.get(l.id).kind === kind).slice(0, n).map(l => l.id);

test("reads citations in several written forms", () => {
  const ids = P.cite("See 4/A-501, 076200 2.3.B, rfi 12, ASI-1 and Rooms 101, 103 at door 101A").map(c => c.id);
  assert.deepEqual(ids, ["4/A-501", "07 62 00, 2.3.B", "RFI-012", "ASI-01", "Room 101", "Room 103", "Door 101A"]);
});
test("does not invent links to items that do not exist", () => assert.deepEqual(P.cite("9/A-999, RFI-400, 12 34 56"), []));
test("every citation in the sample data's changes and refs resolves", () => {
  for (const d of [...D.docs, ...D.notes]) for (const id of [...(d.refs || []), ...(d.changes || []).map(c => c[0])]) assert.ok(P.nodes.has(id), id);
});
test("links run both ways", () => {
  assert.ok(P.related("4/A-501").links.some(l => l.id === "RFI-012" && l.how === "cited"));
  assert.ok(P.related("RFI-012").links.some(l => l.id === "4/A-501"));
});
test("RFI-019 names no sheet or section, yet finds the jamb and the sealant spec", () => {
  assert.equal(P.nodes.get("RFI-019").cites.size, 0);
  assert.equal(top("RFI-019", "drawing", 1)[0], "3/A-501");
  assert.ok(top("RFI-019", "spec").includes("07 92 00, 2.2.A"));
  assert.ok(top("RFI-019", "submittal").includes("Submittal 07 92 00-001"));
});
test("RFI-021 finds the drain detail", () => assert.equal(top("RFI-021", "drawing", 1)[0], "6/A-501"));
test("changes are layered over the original", () => {
  assert.equal(P.revisions("08 41 13, 2.4.A")[0].by, "ASI-01");
  assert.equal(P.revisions("08 41 13").length, 1);
  assert.equal(P.revisions("07 92 00").length, 0);
});
test("a half-typed field note brings up useful items", () => {
  const n = { kind: "note", type: "Field note", room: "Room 101", text: "caulk around storefront looks like urethane" };
  assert.ok(top(n, "spec").includes("07 92 00, 2.2.A"));
  assert.ok(top(n, "rfi").includes("RFI-019"));
});
test("a saved note links back from the area and from what it cites", () => {
  const p = E.build(D, { notes: [{ id: "FN-003", type: "Field note", title: "x", date: "2026-12-25", room: "Room 101", text: "Loose sweep", refs: ["5/A-501"] }] });
  for (const id of ["Room 101", "5/A-501"]) assert.ok(p.related(id).links.some(l => l.id === "FN-003"), id);
});
test("dismissed links stay hidden and confirmed links rank first", () => {
  const k = P.key("RFI-019", "3/A-501"), no = E.build(D, { links: { [k]: "no" } }), yes = E.build(D, { links: { [k]: "yes" } });
  assert.ok(!no.related("RFI-019").links.some(l => l.id === "3/A-501"));
  assert.equal(no.related("RFI-019").hidden.length, 1);
  assert.equal(yes.related("RFI-019").links[0].id, "3/A-501");
});
test("suggestions stay focused", () => P.nodes.forEach(n => {
  if (["sheet", "section", "area"].includes(n.kind)) return;
  const c = P.related(n.id).links.filter(l => l.how === "suggested").length; assert.ok(c <= 24, `${n.id} has ${c}`);
}));
