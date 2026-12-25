/* The project index: turns documents into nodes and finds links between them.
   Three kinds of link:
     cited     - the text names the other item ("4/A-501", "07 62 00, 2.3.B", "RFI-012")
     suggested - the two share distinctive terms; every suggestion says which
     yours     - a person confirmed or added it. A dismissed link stays hidden. */
const Engine = (() => {
  // Construction phrases that count more than ordinary words, with common site wording.
  const PHRASES = {
    "sill pan": /\b(sill )?pans?\b|sill flashing/, "end dam": /end ?dams?/, "weep": /\bweeps?\b/,
    "storefront": /store ?fronts?|curtain ?wall/, "jamb": /\bjambs?\b/, "storefront head": /storefront head|head flashing/,
    "perimeter joint": /perimeter|exterior joints?/,
    "sealant": /sealants?|caulk(ing)?/, "silicone": /silicone/, "polyurethane": /(poly)?urethane/, "backer rod": /backer ?rods?/,
    "self-adhered flashing": /self.adhered|peel.and.stick/, "air barrier": /air barrier|fluid.applied|weather barrier|\bwrb\b/,
    "coping": /copings?|parapet cap/, "parapet": /parapets?/, "cleat": /cleats?/, "dissimilar metals": /dissimilar|galvani[sz]ed|galvanic/,
    "stainless steel": /stainless/, "roof membrane": /\btpo\b|roof(ing)? membrane/, "roof drain": /roof drains?|drain ring|strainer|\bdrains?\b/,
    "overflow": /overflow/, "insulation": /insulation|polyiso\w*/, "threshold": /thresholds?/, "sweep": /\bsweeps?\b/,
    "closer": /\bclosers?\b/, "automatic operator": /operator|actuator/, "panic device": /panic|exit device/, "hinge": /hinges?/,
    "opening force": /opening force|accessib\w+/, "glass": /\bglass\b|glazing|\bigu\b/, "shim": /\bshims?\b/, "anchor": /anchors?|fasteners?/,
    "blocking": /(wood|over|treated) blocking/, "water test": /(water|flood) test|leak/, "mockup": /mock.?ups?/, "adhesion": /adhesion|pull test/,
    "card reader": /card reader|access control|electrified/, "entrance door": /entrance doors?|entry doors?/, "cold weather": /degrees f|\bcold\b|freezing/
  };
  const STOP = new Set(("about above after also been before below both called calls confirm could does each every from have into item more most must need needs " +
    "note noted notes only other over please same section shall should show shown shows some specification than that their them then there these they this those " +
    "under until used were what when where which will with within would your provide required maximum minimum detail room rooms inch inches foot type " +
    "applies response revise change asked place planned early include including").split(" "));

  const stem = w => w.replace(/(ing|ed|es|s)$/, "");
  function terms(text) {
    const t = text.toLowerCase(), out = new Map();
    for (const k in PHRASES) if (PHRASES[k].test(t)) out.set(k, 2.2);
    for (const w of t.match(/[a-z]{4,}/g) || [])
      if (!STOP.has(w) && ![...out.keys()].some(k => k.includes(stem(w)))) out.set("~" + stem(w), .6);
    return out;
  }

  // Find every citation in a text. Returns [{id, start, end}] for ids that exist.
  function citations(text, has) {
    const hits = [], add = (id, m, len) => has(id) && !hits.some(h => m.index < h.end && m.index + len > h.start) &&
      hits.push({ id, start: m.index, end: m.index + len });
    const scan = (re, f) => { for (const m of text.matchAll(re)) f(m); };
    scan(/\bSubmittal (\d\d) ?(\d\d) ?(\d\d)-(\d+)/gi, m => add(`Submittal ${m[1]} ${m[2]} ${m[3]}-${m[4]}`, m, m[0].length));
    scan(/\b(RFI|ASI|CO|FN)[- #]*(\d+)\b/gi, m => {
      const k = m[1].toUpperCase(), n = String(+m[2]);
      for (const p of [m[2], n.padStart(2, "0"), n.padStart(3, "0")]) if (has(`${k}-${p}`)) return add(`${k}-${p}`, m, m[0].length);
    });
    scan(/\bAddendum (\d+)/gi, m => add("Addendum " + +m[1], m, m[0].length));
    scan(/\b(\d{1,2}) ?\/ ?([A-Z])-?(\d{3})\b/gi, m => add(`${m[1]}/${m[2].toUpperCase()}-${m[3]}`, m, m[0].length));
    scan(/\b([A-Z])-?(\d{3})\b/g, m => add(`${m[1]}-${m[2]}`, m, m[0].length));
    scan(/\b(\d\d) ?(\d\d) ?(\d\d)\b(?:,? *(?:paragraph |para\.? )?(\d\.\d+\.[A-Z])\b)?/g, m => {
      const s = `${m[1]} ${m[2]} ${m[3]}`;
      if (m[4] && has(`${s}, ${m[4]}`)) add(`${s}, ${m[4]}`, m, m[0].length); else add(s, m, 8);
    });
    scan(/\b(?:Door )?(\d{3}[A-Z])\b/gi, m => add("Door " + m[1].toUpperCase(), m, m[0].length));
    scan(/\bRooms? \d{3}(?:(?:,? and |, )\d{3}\b)*/gi, m => {
      for (const n of m[0].matchAll(/\d{3}/g)) add("Room " + n[0], { index: m.index + n.index }, 3);
    });
    return hits.sort((a, b) => a.start - b.start);
  }

  function build(data, state = {}) {
    const nodes = new Map(), user = state.links || {};
    const add = n => nodes.set(n.id, Object.assign({ children: [], text: "" }, n));
    data.sheets.forEach(([id, title]) => add({ id, title, kind: "sheet" }));
    data.rooms.forEach(([id, title, ...box]) => add({ id, title, kind: "area", parent: "A-101", box }));
    data.regions.forEach(r => add({ ...r, kind: "drawing", parent: r.sheet || r.id.split("/")[1],
      text: r.text || r.notes.map(n => n[0]).join(". ") + ". " + r.where }));
    data.specs.forEach(([id, title, paras]) => {
      add({ id, title, kind: "section" });
      paras.forEach(([n, text]) => add({ id: `${id}, ${n}`, num: n, title, text, kind: "spec", parent: id }));
    });
    const KIND = { RFI: "rfi", Change: "change", Submittal: "submittal", "Field note": "note" };
    [...data.docs, ...(state.docs || []), ...data.notes, ...(state.notes || [])]
      .forEach(d => add({ ...d, kind: KIND[d.type] || "doc" }));
    nodes.forEach(n => n.parent && nodes.get(n.parent).children.push(n.id));

    const has = id => nodes.has(id);
    const full = n => [n.title, n.text, n.answer, ...(n.changes || []).map(c => c[2])].filter(Boolean).join(". ");
    const prep = n => {
      // Submittals belong to the section in their number.
      const sec = /^Submittal (\d\d \d\d \d\d)-/.exec(n.id || "");
      n.cites = new Set([...citations([n.text, n.answer].filter(Boolean).join(" "), has).map(c => c.id),
        ...(n.refs || []), ...(n.changes || []).map(c => c[0]), ...(n.room ? [n.room] : []), ...(sec ? [sec[1]] : [])].filter(has));
      n.cites.delete(n.id);
      n.terms = terms(full(n));
      return n;
    };
    nodes.forEach(prep);
    const df = {};
    nodes.forEach(n => n.terms.forEach((_, t) => df[t] = (df[t] || 0) + 1));
    const w = (t, base) => base * Math.log(1 + nodes.size / (df[t] || 1));
    const weigh = n => { n.len = Math.sqrt([...n.terms].reduce((s, [t, b]) => s + w(t, b) ** 2, 0)) || 1; return n; };
    nodes.forEach(weigh);
    const back = new Map();
    nodes.forEach(n => n.cites.forEach(c => back.has(c) ? back.get(c).push(n.id) : back.set(c, [n.id])));

    const roomsOf = n => [...n.cites].filter(c => c.startsWith("Room "));
    const key = (a, b) => [a, b].sort().join("|");

    function score(a, b) {
      let s = 0; const shared = [];
      a.terms.forEach((base, t) => { if (b.terms.has(t)) { const x = w(t, base) ** 2; s += x; shared.push([t, x]); } });
      if (!shared.some(([t]) => t[0] !== "~")) return null;       // ordinary words alone are not a link
      s /= a.len * b.len;
      if (roomsOf(a).some(r => b.cites.has(r))) s += .05;
      shared.sort((x, y) => y[1] - x[1]);
      return { score: s, why: shared.filter(([t]) => t[0] !== "~").slice(0, 3).map(([t]) => t) };
    }

    // Direct links of one node, before roll-up.
    function direct(n) {
      const out = new Map(), put = (id, l) => { if (id !== n.id && has(id) && !out.has(id)) out.set(id, { id, from: n.id, ...l }); };
      nodes.forEach(o => { if (n.id && user[key(n.id, o.id)] === "yes") put(o.id, { how: "yours", score: 3 }); });
      n.cites.forEach(c => put(c, { how: "cited", score: 2 }));
      (back.get(n.id) || []).forEach(c => put(c, { how: "cited", score: 2 }));
      if (!["area", "sheet", "section"].includes(n.kind)) nodes.forEach(o => {
        if (["area", "sheet", "section"].includes(o.kind) || o.id === n.id || out.has(o.id)) return;
        if (o.parent && o.parent === n.parent) return;            // neighbours are already on screen
        const s = score(n, o);
        if (s && s.score >= .2) put(o.id, { how: "suggested", ...s });
      });
      return [...out.values()];
    }

    function related(target) {
      const n = typeof target === "string" ? nodes.get(target) : weigh(prep({ children: [], text: "", ...target }));
      if (!n) return { links: [], hidden: [] };
      const group = [n, ...n.children.map(c => nodes.get(c))], best = new Map(), hidden = [];
      group.forEach(g => direct(g).forEach(l => {
        if (l.id === n.id || n.children.includes(l.id)) return;
        if (g !== n && l.how === "suggested") { if (l.score < .3) return; }
        if (user[key(l.from, l.id)] === "no") return hidden.push(l);
        const old = best.get(l.id); if (!old || l.score > old.score) best.set(l.id, l);
      }));
      return { links: [...best.values()].sort((a, b) => b.score - a.score), hidden };
    }

    // Items issued during construction that change this node.
    function revisions(id) {
      const n = nodes.get(id), ids = [id, ...(n ? n.children : [])], out = [];
      nodes.forEach(d => {
        if (d.kind !== "change") return;
        (d.changes || []).forEach(c => ids.includes(c[0]) && out.push({ by: d.id, date: d.date, target: c[0], was: c[1], now: c[2] }));
        // A change document with no before/after still flags what it cites, so nobody misses it.
        if (!d.changes) [...d.cites].filter(c => ids.includes(c) && ["drawing", "spec"].includes(nodes.get(c).kind))
          .forEach(c => out.push({ by: d.id, date: d.date, target: c }));
      });
      return out.sort((a, b) => a.date < b.date ? -1 : 1);
    }

    function search(q, limit = 12) {
      q = q.trim().toLowerCase(); if (!q) return [];
      const words = q.split(/\s+/), qt = terms(q), out = [];
      nodes.forEach(n => {
        const id = n.id.toLowerCase(), hay = (id + " " + full(n)).toLowerCase();
        let s = id === q ? 9 : id.includes(q) ? 5 : 0;
        if (words.every(x => hay.includes(x))) s += 2;
        qt.forEach((b, t) => { if (t[0] !== "~" && n.terms.has(t)) s += 1; });
        if (s) out.push([s, n]);
      });
      return out.sort((a, b) => b[0] - a[0]).slice(0, limit).map(x => x[1]);
    }
    return { nodes, related, revisions, search, key, cite: t => citations(t, has) };
  }
  return { build, citations, terms };
})();
if (typeof module !== "undefined") module.exports = Engine;
