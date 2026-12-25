/* Builds one project from the files a person added. Input files, oldest first:
   { key, name, parsed, role: "base" | "later", doc: { type, num, title }, date, edits }
   Later files replace sheets and spec sections with the same number, and the differences become a change record. */
const Project = (() => {
  const norm = Engine_norm();
  function Engine_norm() { return (typeof Engine !== "undefined" ? Engine : require("./engine.js")).norm; }
  const W = 1200;                                          // every sheet is drawn 1200 units wide
  const KIND = { RFI: "RFI", ASI: "Change", CO: "Change", Addendum: "Change", Submittal: "Submittal", Other: "Other" };
  const docId = d => { const n = String(d.num || "").trim(), p = k => /^\d+$/.test(n) ? n.replace(/^0+(?=\d)/, "").padStart(k, "0") : n;
    return d.type === "RFI" ? "RFI-" + p(3) : d.type === "ASI" || d.type === "CO" ? `${d.type}-${p(2)}` : d.type === "Addendum" ? "Addendum " + p(1) : d.type === "Submittal" ? "Submittal " + n : n ? "Document " + n : "Document"; };
  const words = t => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const inside = (b, x, y) => x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3];
  const textIn = (sheet, box) => [...new Set(sheet.texts.filter(t => inside(box, t[0], t[1])).map(t => t[2]))].join(". ").slice(0, 6000);

  // One file's sheets with the person's corrections applied, in 1200-wide units.
  function sheetsOf(f) {
    const ed = f.edits || {};
    return f.parsed.sheets.map(s => {
      const fix = (ed.sheets || {})[s.page] || {}, id = (fix.id || s.id).trim(), k = W / s.w, added = (ed.added || []).filter(a => a.page === s.page);
      const scale = b => b.map(v => Math.round(v * k));
      const auto = s.details.filter(d => !added.some(a => a.num === d.num) && !(ed.removed || []).includes(s.page + "/" + d.num));
      const make = (num, title, box, scaleText) => ({ id: `${num}/${id}`, title, on: id, box: scale(box), scale: scaleText || "", text: textIn(s, box),
        refs: s.callouts.filter(c => inside(box, c.x, c.y)).map(c => `${c.num}/${c.sheet}`) });
      const details = [...auto.map(d => make(d.num, d.title, d.box, d.scale)), ...added.map(a => ({ ...make(a.num, a.title, a.box.map(v => v / k)), drawn: true }))];
      const all = [...auto.map(d => d.box), ...added.map(a => a.box.map(v => v / k))], free = (x, y) => !all.some(b => inside(b, x, y));
      return { id, title: fix.title || s.title, file: f.key, page: s.page, h: Math.round(s.h * k), unknown: s.unknown && !fix.id, details,
        rooms: s.rooms.map(r => ({ ...r, box: scale(r.box) })), callouts: s.callouts.map(c => ({ ...c, x: Math.round(c.x * k), y: Math.round(c.y * k), r: Math.max(9, Math.round(c.r * k)) })),
        text: [...new Set(s.texts.filter(t => free(t[0], t[1])).map(t => t[2]))].join(". ").slice(0, 6000), refs: s.callouts.filter(c => free(c.x, c.y)).map(c => `${c.num}/${c.sheet}`) };
    });
  }

  function notesChanged(a, b) {
    const split = t => [...new Set(t.split(". ").map(x => x.trim()).filter(x => x.length > 3))], A = split(a), B = split(b);
    const inA = new Set(A.map(words)), inB = new Set(B.map(words));
    return [A.filter(x => !inB.has(words(x))), B.filter(x => !inA.has(words(x)))];
  }
  const cut = (t, n = 700) => t.length > n ? t.slice(0, n) + "…" : t;

  function assemble(files, name = "My project") {
    const sheets = new Map(), specs = new Map(), docs = [], problems = [], taken = new Set();
    files.slice().sort((a, b) => (a.role === "later") - (b.role === "later") || (a.date || "").localeCompare(b.date || "") || a.order - b.order).forEach(f => {
      const later = f.role === "later", changes = [], refs = [], note = p => problems.push({ file: f.key, name: f.name, ...p });
      f.parsed.problems.forEach(p => { const fix = ((f.edits || {}).sheets || {})[p.page]; if (!(fix && fix.id)) note(p); });
      sheetsOf(f).forEach(s => {
        const k = norm(s.id), old = sheets.get(k);
        if (old && !later) { note({ page: s.page, why: `Sheet ${s.id} is already in ${old.name || "another file"}. The first copy is shown.` }); return; }
        if (later) {
          if (!old) changes.push([s.id, "", "New sheet."]);
          else {
            s.prev = { file: old.file, page: old.page, h: old.h };
            const before = changes.length;
            s.details.forEach(d => { const o = old.details.find(x => norm(x.id) === norm(d.id));
              if (!o) return changes.push([d.id, "", "New detail."]);
              const [gone, came] = notesChanged(o.text, d.text);
              if (gone.length || came.length) changes.push([d.id, cut(gone.join("; "), 400), cut(came.join("; "), 400) || "Notes removed."]); });
            old.details.filter(o => !s.details.some(d => norm(d.id) === norm(o.id))).forEach(o => changes.push([s.id, `${o.id} ${o.title}`, "Detail not found on the reissued sheet."]));
            changes.push([s.id, "", changes.length === before ? "Sheet reissued. No text changes were found, so compare the line work." : "Sheet reissued."]);
          }
        }
        s.name = f.name; sheets.set(k, s);
      });
      f.parsed.sections.forEach(s => {
        const old = specs.get(s.id), cur = { ...s, file: f.key, name: f.name };
        if (old && !later) { note({ page: s.page, why: `Section ${s.id} is already in ${old.name}. The first copy is shown.` }); return; }
        if (later && !old) changes.push([s.id, "", "New section."]);
        if (later && old) {
          const a = new Map(old.paras.map(p => [norm(p.num), p])), b = new Set(s.paras.map(p => norm(p.num))), before = changes.length;
          s.paras.forEach(p => { const o = a.get(norm(p.num)); if (!o) changes.push([`${s.id}, ${p.num}`, "", "New paragraph."]); else if (words(o.text) !== words(p.text)) changes.push([`${s.id}, ${p.num}`, cut(o.text), cut(p.text)]); });
          old.paras.filter(p => !b.has(norm(p.num))).forEach(p => changes.push([s.id, `${p.num}  ${cut(p.text, 300)}`, "Paragraph deleted."]));
          changes.push([s.id, "", changes.length === before ? "Section reissued with no text changes." : "Section reissued."]);
        }
        specs.set(s.id, cur);
      });
      const d = f.doc || f.parsed.doc;
      if (later || f.parsed.doc) {
        let id = docId(d || { type: "Other", num: "" }), k = 2; const first = id; while (taken.has(id)) id = `${first} (${k++})`; taken.add(id);
        const type = later && KIND[d.type] === "Other" ? "Change" : KIND[d.type];
        docs.push({ id, type, title: d.title || f.name, date: f.date, file: f.key, page: (f.parsed.doc || {}).page || 1, refs, text: f.parsed.doc ? f.parsed.doc.text : "",
          ...(f.parsed.doc && f.parsed.doc.answer ? { answer: f.parsed.doc.answer } : {}), status: type === "RFI" ? (f.parsed.doc.answer ? "Answered" : "Open") : type === "Submittal" ? "In review" : "Issued", ...(changes.length ? { changes } : {}) });
      }
    });

    const list = [...sheets.values()], rooms = new Map(), known = new Set(list.map(s => norm(s.id))), have = new Set(list.flatMap(s => s.details.map(d => norm(d.id)))), lost = {};
    // A room is shown on every plan that tags it, but it belongs to the main floor plan, not the life safety plan.
    const rank = s => (/life|safety|code|egress|finish|furniture|equip/i.test(s.title) ? 2 : 0) + (/^A/i.test(s.id) ? 0 : 1), tags = [];
    list.slice().sort((a, b) => rank(a) - rank(b)).forEach(s => s.rooms.forEach(r => { const t = [r.id, r.title, ...r.box, s.id]; tags.push(t); if (!rooms.has(r.id)) rooms.set(r.id, t); }));
    list.forEach(s => {
      // Every callout should land on a detail. One that doesn't was not recognized, or the drawings disagree.
      s.callouts = s.callouts.filter(c => known.has(norm(c.sheet)));
      s.callouts.forEach(c => { const id = `${c.num}/${c.sheet}`; if (!have.has(norm(id))) (lost[norm(id)] = lost[norm(id)] || { num: c.num, sheet: c.sheet, on: new Set() }).on.add(s.id); });
    });
    Object.values(lost).forEach(l => { const t = sheets.get(norm(l.sheet)); (t.missing = t.missing || []).push(l.num);
      problems.push({ file: t.file, name: t.name, page: t.page, sheet: t.id, num: l.num, why: `Detail ${l.num}/${t.id} is called out on ${[...l.on].slice(0, 4).join(", ")} but was not found on ${t.id}.` }); });
    const plan = [...new Set(tags.map(t => t[6]))];
    return { project: name, mine: true, problems, plans: plan.length ? plan : list.filter(s => /floor plan|^plan/i.test(s.title)).map(s => s.id),
      sheets: list.map(s => [s.id, s.title, { file: s.file, page: s.page, h: s.h, prev: s.prev, unknown: s.unknown, missing: s.missing, callouts: s.callouts, text: s.text, refs: s.refs }]),
      regions: list.flatMap(s => s.details), rooms: [...rooms.values()].sort((a, b) => a[0].localeCompare(b[0])), tags,
      specs: [...specs.values()].sort((a, b) => a.id.localeCompare(b.id)).map(s => [s.id, s.title, s.paras.map(p => [p.num, p.text, p.art, p.page]), { file: s.file, page: s.page, last: s.last }]),
      docs, notes: [] };
  }
  // A first guess at what a file is, which the person can change.
  function guess(parsed) {
    const d = parsed.doc, later = d && ["ASI", "CO", "Addendum"].includes(d.type);
    return { role: later ? "later" : "base", doc: d ? { type: d.type, num: d.num, title: d.title } : { type: "Other", num: "", title: parsed.name.replace(/\.pdf$/i, "") } };
  }
  return { assemble, guess, docId };
})();
if (typeof module !== "undefined") module.exports = Project;
