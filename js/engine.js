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
    "perimeter joint": /perimeter|exterior joints?|around (the )?(storefront|windows?|doors?|frames?|openings?)/,
    "sealant": /sealants?|caulk(ing)?/, "silicone": /silicone/, "polyurethane": /(poly)?urethane/, "backer rod": /backer ?rods?/,
    "self-adhered flashing": /self.adhered|peel.and.stick/, "air barrier": /air barrier|fluid.applied|weather barrier|\bwrb\b/,
    "coping": /copings?|parapet cap/, "parapet": /parapets?/, "cleat": /cleats?/, "dissimilar metals": /dissimilar|galvani[sz]ed|galvanic/,
    "stainless steel": /stainless/, "roof membrane": /\btpo\b|roof(ing)? membrane/, "roof drain": /roof drains?|drain ring|strainer|overflow (drain|inlet)/,
    "overflow": /overflow/, "insulation": /insulation|polyiso\w*/, "threshold": /thresholds?/, "sweep": /\bsweeps?\b/,
    "closer": /\bclosers?\b/, "automatic operator": /operator|actuator/, "panic device": /panic|exit device/, "hinge": /hinges?/,
    "opening force": /opening force|accessib\w+/, "glass": /\bglass\b|glazing|\bigu\b/, "shim": /\bshims?\b/, "anchor": /anchors?|fasteners?/,
    "blocking": /(wood|over|treated) blocking/, "water test": /(water|flood) test|leak/, "mockup": /mock.?ups?/, "adhesion": /adhesion|pull test/,
    "card reader": /card reader|access control|electrified/, "entrance door": /entrance doors?|entry doors?/, "cold weather": /degrees f|\bcold\b|freezing/,
    "gypsum board": /gyp(sum)?\.? ?(wall)? ?(board|bd)|\bgwb\b|drywall|type .?x\b/, "metal stud": /(metal|steel) studs?/, "wood framing": /wood studs?|kd wood|rough carpentry/,
    "sheathing": /sheathing|wall sheeting|plywood|\bosb\b/, "mineral wool": /mineral wool|batt insulation/, "concrete slab": /slab.on.grade|concrete slab|slab edge/, "footing": /footings?|foundation wall/,
    "reinforcing": /rebar|reinforcing (steel|bar)|welded wire/, "vapor retarder": /vapou?r (retarder|barrier)/, "drainage fill": /drainage fill|perforated|filter fabric|crushed stone|geotextile/,
    "waterproofing": /waterproofing|damp?proofing/, "masonry": /masonry|\bcmu\b|\bbrick/, "eifs": /e\.?i\.?f\.?s\b|exterior insulation and finish/, "siding": /siding|fiber.cement/,
    "gutter": /gutters?|downspouts?/, "metal panel": /metal (wall |roof )?panels?/, "hollow metal": /hollow metal|\bhm (door|frame|head|jamb)/, "overhead door": /overhead (coiling )?doors?|coiling door|o\.h\. door/,
    "window": /\bwindows?\b/, "tile": /(ceramic|porcelain|quarry) til|\btile\b/, "carpet": /carpet/, "resilient flooring": /\blvt\b|vinyl (floor|composition|plank)|resilient (floor|base)|sheet vinyl/,
    "paint": /\bpaint(ed|ing)?\b/, "acoustical ceiling": /acoustical (panel|tile|ceiling)|suspended ceiling|\bact\b/, "frp panel": /\bfrp\b|fiberglass reinforced/, "toilet partition": /toilet (partition|compartment)/,
    "grab bar": /grab bars?/, "casework": /casework|cabinets?\b(?! and closets)/, "countertop": /counter ?tops?/, "signage": /signage|\bsigns?\b/, "fire extinguisher": /fire extinguisher/, "firestopping": /fire.?stop/,
    "handrail": /handrails?|guard ?rails?/, "stair": /\bstairs?\b|\btreads?\b/, "elevator": /elevator/, "sprinkler": /sprinklers?/, "fire alarm": /fire alarm/, "water heater": /water heaters?/, "floor drain": /floor drains?/,
    "cleanout": /clean ?outs?/, "duct": /\bducts?\b|ductwork/, "conduit": /conduits?|raceways?/, "panelboard": /panel ?boards?/, "light fixture": /light(ing)? fixtures?|luminaires?/, "asphalt paving": /asphalt/,
    "fence": /\bfenc(e|es|ing)\b/, "gate": /\bgates?\b/, "steel lintel": /lintels?|structural steel|\bhss/, "joist": /\bjoists?\b/, "metal deck": /(metal|steel|roof) deck/, "epoxy": /epoxy/, "pipe": /\bpiping\b|\bpipes?\b/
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

  // A-501, A501 and a501 are one sheet; 2.03.A and 2.3.A are one paragraph.
  const norm = id => id.toUpperCase().replace(/[-\s]/g, "").replace(/\.0(\d)/g, ".$1");

  // Find every citation in a text. find(id) returns the real id, or nothing when there is no such item.
  function citations(text, find) {
    const has = id => !!find(id);
    const hits = [], add = (raw, m, len) => { const id = find(raw); return id && put(id, m, len); };
    const put = (id, m, len) => !hits.some(h => m.index < h.end && m.index + len > h.start) &&
      hits.push({ id, start: m.index, end: m.index + len });
    const scan = (re, f) => { for (const m of text.matchAll(re)) f(m); };
    scan(/\bSubmittal (\d\d) ?(\d\d) ?(\d\d)-(\d+)/gi, m => add(`Submittal ${m[1]} ${m[2]} ${m[3]}-${m[4]}`, m, m[0].length));
    scan(/\b(RFI|ASI|CO|FN)[- #]*(\d+)\b/gi, m => {
      const k = m[1].toUpperCase(), n = String(+m[2]);
      for (const p of [m[2], n.padStart(2, "0"), n.padStart(3, "0")]) if (has(`${k}-${p}`)) return add(`${k}-${p}`, m, m[0].length);
    });
    scan(/\bAddendum (\d+)/gi, m => add("Addendum " + +m[1], m, m[0].length));
    scan(/\b([A-Z]{0,2}\d{1,2}[A-Z]?|[A-Z]) ?\/ ?([A-Z]{1,3}-?\d{1,3}(?:\.\d{1,2})?[A-Z]?)\b/gi, m => add(`${m[1]}/${m[2]}`, m, m[0].length));
    scan(/\b[A-Z]{1,3}-?\d{1,3}(?:\.\d{1,2})?[A-Z]?\b/g, m => add(m[0], m, m[0].length));
    scan(/\b(\d\d) ?(\d\d) ?(\d\d)(\.\d\d)?\b(?:,? *(?:paragraph |para\.? |article )?(\d\.\d+(?:\.[A-Z])?)\b)?/g, m => {
      const s = `${m[1]} ${m[2]} ${m[3]}` + (m[4] || "");
      if (m[5] && has(`${s}, ${m[5]}`)) add(`${s}, ${m[5]}`, m, m[0].length); else add(s, m, /^\d\d \d/.test(m[0]) ? s.length : s.length - (m[0].slice(0, 9).match(/ /g) ? 1 : 2));
    });
    scan(/\b(?:Door )?(\d{3}[A-Z])\b/gi, m => add("Door " + m[1].toUpperCase(), m, m[0].length));
    scan(/\b(?:Rooms?|RM\.?) \d{3,4}(?:(?:,? and |, )\d{3,4}\b)*/gi, m => {
      for (const n of m[0].matchAll(/\d{3,4}/g)) add("Room " + n[0], { index: m.index + n.index }, n[0].length);
    });
    return hits.sort((a, b) => a.start - b.start);
  }

  function build(data, state = {}) {
    const nodes = new Map(), user = state.links || {};
    const add = n => nodes.set(n.id, Object.assign({ children: [], text: "" }, n));
    data.sheets.forEach(([id, title, more]) => add({ id, title, kind: "sheet", ...more }));
    data.rooms.forEach(([id, title, x, y, w, h, on]) => add({ id, title, kind: "area", parent: on || "A-101", box: [x, y, w, h] }));
    data.regions.forEach(r => add({ ...r, kind: "drawing", parent: r.on || r.sheet || r.id.split("/")[1],
      text: r.text !== undefined ? r.text : r.notes.map(n => n[0]).join(". ") + ". " + r.where }));
    data.specs.forEach(([id, title, paras, more]) => {
      add({ id, title, kind: "section", ...more });
      paras.forEach(([n, text, art, page]) => add({ id: `${id}, ${n}`, num: n, title, text, art, page, kind: "spec", parent: id }));
    });
    const KIND = { RFI: "rfi", Change: "change", Submittal: "submittal", "Field note": "note" };
    [...data.docs, ...(state.docs || []), ...data.notes, ...(state.notes || [])]
      .forEach(d => add({ ...d, kind: KIND[d.type] || "doc" }));
    nodes.forEach(n => n.parent && nodes.get(n.parent).children.push(n.id));

    const alias = new Map(); nodes.forEach((_, id) => { const k = norm(id); if (!alias.has(k)) alias.set(k, id); });
    const has = id => nodes.has(id), find = id => nodes.has(id) ? id : alias.get(norm(id));
    const full = n => [n.title, n.art, n.text, n.answer, ...(n.changes || []).map(c => c[2])].filter(Boolean).join(". ");
    const prep = n => {
      // Submittals belong to the section in their number.
      const sec = /^Submittal (\d\d \d\d \d\d)-/.exec(n.id || "");
      n.cites = new Set([...citations([n.text, n.answer].filter(Boolean).join(" "), find).map(c => c.id),
        ...(n.refs || []), ...(n.changes || []).map(c => c[0]), ...(n.room ? [n.room] : []), ...(sec ? [sec[1]] : [])].map(find).filter(Boolean));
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

    const users = new Map();
    Object.entries(user).forEach(([k, v]) => { const [a, b] = k.split("|"); [[a, b], [b, a]].forEach(([x, y]) => { if (!users.has(x)) users.set(x, []); users.get(x).push([y, v]); }); });
    const post = new Map();                                // phrase -> nodes using it
    nodes.forEach(n => { if (!["area", "sheet", "section"].includes(n.kind)) n.terms.forEach((_, t) => { if (t[0] !== "~") post.has(t) ? post.get(t).push(n) : post.set(t, [n]); }); });
    const roomsOf = n => [...n.cites].filter(c => c.startsWith("Room "));
    const key = (a, b) => [a, b].sort().join("|");

    function score(a, b) {
      let s = 0; const shared = [];
      a.terms.forEach((base, t) => { if (b.terms.has(t)) { const x = w(t, base) ** 2; s += x; shared.push([t, x]); } });
      if (!shared.some(([t]) => t[0] !== "~")) return null;       // ordinary words alone are not a link
      s /= a.len * b.len;
      const phrases = shared.filter(([t]) => t[0] !== "~");
      for (const n of [a, b]) if (n.kind === "spec") {
        // One shared phrase is weak evidence unless the section is about that very thing.
        if (phrases.length === 1) s *= PHRASES[phrases[0][0]].test((n.title + " " + (n.art || "")).toLowerCase()) ? 1.1 : .6;
        if (n.num[0] === "1") s *= .9;                      // products and execution matter more than paperwork
        if (n.id.startsWith("01 ")) s *= .7;
      }
      if (roomsOf(a).some(r => b.cites.has(r))) s += .05;
      shared.sort((x, y) => y[1] - x[1]);
      return { score: s, why: shared.filter(([t]) => t[0] !== "~").slice(0, 3).map(([t]) => t) };
    }

    // Direct links of one node, before roll-up.
    function direct(n) {
      const out = new Map(), put = (id, l) => { if (id !== n.id && has(id) && !out.has(id)) out.set(id, { id, from: n.id, ...l }); };
      (users.get(n.id) || []).forEach(([o, v]) => v === "yes" && put(o, { how: "yours", score: 3 }));
      n.cites.forEach(c => put(c, { how: "cited", score: 2 }));
      (back.get(n.id) || []).forEach(c => put(c, { how: "cited", score: 2 }));
      if (!["area", "sheet", "section"].includes(n.kind)) {
        const seen = new Set(), found = [];
        n.terms.forEach((_, t) => (post.get(t) || []).forEach(o => {
          if (seen.has(o) || o.id === n.id || out.has(o.id)) return; seen.add(o);
          if (o.parent && o.parent === n.parent) return;          // neighbours are already on screen
          const s = score(n, o); if (s && s.score >= .2) found.push({ id: o.id, how: "suggested", ...s, kind: o.kind, parent: o.parent });
        }));
        // A long specification must not flood the list: a few paragraphs per section, a dozen of each kind.
        const count = {}, room = (k, max) => (count[k] = (count[k] || 0) + 1) <= max;
        found.sort((a, b) => b.score - a.score).forEach(({ kind, parent, ...l }) => (kind !== "spec" || room(parent, 3)) && room(kind, 12) && put(l.id, l));
      }
      return [...out.values()];
    }

    const memo = new Map();
    function related(target) {
      if (typeof target !== "string") return find1(target);
      if (!memo.has(target)) memo.set(target, find1(target));
      return memo.get(target);
    }
    function find1(target) {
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

    const changes = [...nodes.values()].filter(n => n.kind === "change");
    // Items issued during construction that change this node.
    function revisions(id) {
      const n = nodes.get(id), ids = [id, ...(n ? n.children : [])], out = [];
      changes.forEach(d => {
        (d.changes || []).forEach(c => ids.includes(c[0]) && out.push({ by: d.id, date: d.date, target: c[0], was: c[1], now: c[2] }));
        // A change document with no before/after still flags what it cites, so nobody misses it.
        if (!d.changes) [...d.cites].filter(c => ids.includes(c) && ["drawing", "spec", "sheet"].includes(nodes.get(c).kind))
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
    return { nodes, related, revisions, search, key, cite: t => citations(t, find), find };
  }
  return { build, citations, terms, norm };
})();
if (typeof module !== "undefined") module.exports = Engine;
