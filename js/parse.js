/* Turns the positioned text of PDF pages into sheets, details, rooms, spec paragraphs and documents.
   Input page: { n, w, h, items: [{ s, x, y, w, h, a }] } in points, origin top left, y at the baseline, a = angle.
   Pure functions with no PDF library, so they can be tested on saved text. */
const Parse = (() => {
  const SHEET = /^([A-Z]{1,3})[- ]?(\d{1,3}(?:\.\d{1,2})?[A-Z]?)$/;
  const SCALE = /^(?:SCALE\s*[:=]?\s*)?(?:[\d\s\/-]+"\s*=\s*\d+\s*'.*|1\s*:\s*\d+|N\.?\s?T\.?\s?S\.?|NOT TO SCALE|NO SCALE|AS NOTED|\d+"\s*=\s*\d+".*)$/i;
  const MARK = /^(?:[A-Z]{0,2}\d{1,2}|\d{1,2}[A-Z]|[A-Z])$/;
  const clean = s => s.replace(/\s+/g, " ").trim();
  const isDrawing = p => Math.max(p.w, p.h) > 1100;

  function dedupe(items) {                                 // some CAD exports print bold text several times
    const seen = new Set();
    return items.map(i => ({ ...i, s: clean(i.s) })).filter(i => {
      if (!i.s) return false;
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (seen.has(`${i.s}|${i.a}|${Math.round(i.x) + dx}|${Math.round(i.y) + dy}`)) return false;
      seen.add(`${i.s}|${i.a}|${Math.round(i.x)}|${Math.round(i.y)}`); return true;
    });
  }

  // Items on a shared baseline become one line. Used for letter-size pages.
  function lines(p) {
    const its = p.items.filter(i => Math.abs(i.a) < 3 && i.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x), out = [];
    for (const i of its) {
      const l = out[out.length - 1];
      if (l && Math.abs(l.y - i.y) < Math.max(2.5, i.h * .35)) l.parts.push(i); else out.push({ y: i.y, h: i.h, parts: [i] });
    }
    return out.map(l => {
      l.parts.sort((a, b) => a.x - b.x); let s = "", end = null;
      for (const q of l.parts) { if (end !== null && q.x - end > q.h * .12 && !/\s$/.test(s)) s += " "; s += q.s; end = q.x + q.w; }
      return { n: p.n, y: l.y / p.h, x: l.parts[0].x, h: l.h, s: clean(s) };
    }).filter(l => l.s);
  }

  /* ---------- drawings ---------- */
  function sheetOf(p, items) {
    // The sheet number is the largest sheet-like text near the lower right corner.
    const c = items.filter(i => SHEET.test(i.s) && i.x > p.w * .72 && i.y > p.h * .6).sort((a, b) => b.h - a.h || (b.x + b.y) - (a.x + a.y))[0];
    if (!c) return null;
    const near = items.filter(i => i !== c && Math.abs(i.a) < 3 && i.h >= 8 && i.x > c.x - p.w * .05 && i.x + i.w / 2 > p.w * .8 && i.y > p.h * .55 && i.y < c.y + p.h * .05 && i.h < c.h * 1.05 && /[A-Za-z]{3}/.test(i.s));
    return { id: c.s.replace(" ", "-"), at: c, near };
  }
  const LABEL = /^(scale|date|drawn( by)?|checked( by)?|project( number| no\.?)?|sheet( title| number| no\.?)?:?|revisions?|job number|issue|description|copyright.*|no\.?|phase|author|checker|owner:?|issued? for.*)$/i;
  // Stacked lines of one size, close together, are one title.
  function blocks(items) {
    const out = [];
    for (const i of items.slice().sort((a, b) => a.y - b.y)) {
      const b = out.find(o => Math.abs(o.h - i.h) < .8 && i.y - o.y < i.h * 1.7 && i.y - o.y > i.h * .5 && Math.abs((o.x + o.w / 2) - (i.x + i.w / 2)) < Math.max(o.w, i.w));
      if (b) { b.s += " " + i.s; b.y = i.y; b.w = Math.max(b.w, i.w); } else out.push({ ...i });
    }
    return out;
  }

  function details(p, items, blockX) {
    const flat = items.filter(i => Math.abs(i.a) < 3), found = [];
    for (const sc of flat.filter(i => SCALE.test(i.s) && i.x < blockX)) {
      const t = flat.filter(i => i !== sc && sc.y - i.y > sc.h * .5 && sc.y - i.y < Math.max(i.h, sc.h) * 2.2 && Math.abs(i.x - sc.x) < Math.max(12, i.h) && /[A-Za-z]{3}/.test(i.s) && !SCALE.test(i.s)).sort((a, b) => b.y - a.y)[0];
      if (!t) continue;
      const m = flat.filter(i => MARK.test(i.s) && i.x < sc.x && sc.x - i.x < Math.max(80, i.h * 3) && i.x + i.w < t.x + 3 && i.y > t.y - i.h * .8 && i.y < sc.y + i.h * .8).sort((a, b) => b.x - a.x)[0];
      if (m && found.some(f => f.num === m.s)) continue;
      if (!m) continue;
      // The title may be split into several pieces on one baseline.
      let end = t.x + t.w, title = t.s;
      for (const q of flat.filter(i => i !== t && Math.abs(i.y - t.y) < 1.5 && i.x > t.x && Math.abs(i.h - t.h) < 1).sort((a, b) => a.x - b.x)) if (q.x - end < t.h * 1.2 && q.x > end - 2) { title += " " + q.s; end = q.x + q.w; }
      found.push({ num: m.s, title: clean(title), scale: sc.s, x: m.x - 12, y: t.y - t.h, bottom: sc.y + 10, end });
    }
    // Each title sits under its drawing, so its area runs up to the title above it, then across to the next
    // detail that occupies the same height. Staggered titles are common, so rows alone are not enough.
    const mx = p.w * .02, my = p.h * .02, tol = p.h * .04;
    found.forEach(d => { d.end = Math.max(d.end, d.x + p.w * .06);
      const up = found.filter(o => o.bottom < d.bottom - tol && o.x < d.end && o.end > d.x).sort((a, b) => b.bottom - a.bottom)[0]; d.top = up ? up.bottom + 4 : my; });
    const beside = (a, b) => a.top < b.bottom - tol && b.top < a.bottom - tol;
    // Where a title sits above and to the right, either stop short of it or start below it, whichever leaves more room.
    found.slice().sort((a, b) => b.bottom - a.bottom).forEach(d => {
      const width = top => Math.min(blockX, ...found.filter(o => o.x > d.x + 20 && beside(o, { top, bottom: d.bottom })).map(o => o.x)) - d.x;
      const tops = [d.top, ...found.filter(o => o.x > d.x + 20 && o.bottom < d.bottom - p.h * .12 && o.bottom + 4 > d.top).map(o => o.bottom + 4)];
      d.top = tops.map(t => [width(t) * (d.bottom - t), t]).sort((a, b) => b[0] - a[0])[0][1];
    });
    found.forEach(d => {
      const right = Math.min(blockX, ...found.filter(o => o.x > d.x + 20 && beside(o, d)).map(o => o.x));
      const x = found.some(o => o.x < d.x - 20 && beside(o, d)) ? d.x : mx;
      d.box = [x, d.top, right - x, d.bottom - d.top].map(Math.round);
    });
    return found;
  }

  function rooms(p, items) {
    const flat = items.filter(i => Math.abs(i.a) < 3), out = [];
    for (const n of flat.filter(i => /^\d{3,4}[A-Z]?$/.test(i.s) && i.x < p.w * .86)) {
      const mid = i => i.x + i.w / 2, up = [];
      let y = n.y;
      for (;;) {                                           // names can take two or three lines above the number
        const q = flat.find(i => !up.includes(i) && y - i.y > n.h * .6 && y - i.y < n.h * 2.4 && Math.abs(mid(i) - mid(n)) < Math.max(10, n.h * 1.6) && /^[A-Z][A-Z .&'\/-]{2,}(\d{0,2})$/i.test(i.s) && Math.abs(i.h - n.h) < n.h * .5);
        if (!q || up.length > 2) break; up.unshift(q); y = q.y;
      }
      if (!up.length) continue;
      const all = [...up, n], x0 = Math.min(...all.map(i => i.x)), x1 = Math.max(...all.map(i => i.x + i.w)), y0 = up[0].y - up[0].h;
      out.push({ id: "Room " + n.s, title: clean(up.map(i => i.s).join(" ")), box: [x0 - 14, y0 - 10, x1 - x0 + 28, n.y - y0 + 20].map(Math.round) });
    }
    return out;
  }

  // "5" printed directly over "A-501" is a detail callout.
  function callouts(items) {
    const flat = items.filter(i => Math.abs(i.a) < 3), out = [];
    for (const s of flat) {
      if (!SHEET.test(s.s)) continue; const sheet = s.s;
      const mid = s.x + s.w / 2;
      const n = flat.filter(i => i !== s && MARK.test(i.s) && s.y - i.y > s.h * .5 && s.y - i.y < Math.max(s.h, i.h) * 2.8 && Math.abs(i.x + i.w / 2 - mid) < Math.max(s.w, i.w) * .7 + 3).sort((a, b) => b.y - a.y)[0];
      if (n) out.push({ num: n.s, sheet, x: Math.round(mid), y: Math.round((n.y - n.h + s.y) / 2), r: Math.round(Math.max(s.w, s.y - n.y + n.h) * .75) });
    }
    return out;
  }
  const norm = s => s.toUpperCase().replace(/[-\s]/g, "");

  function drawings(pages) {
    const got = [], problems = [];
    for (const p of pages) {
      const items = dedupe(p.items), s = items.length ? sheetOf(p, items) : null;
      if (!items.length) { problems.push({ page: p.n, why: "No readable text. This page is a scan, or its text was saved as line work." }); got.push({ p, items, id: "Page " + p.n, near: [], unknown: true }); continue; }
      if (!s) problems.push({ page: p.n, why: "No sheet number found in the lower right corner." });
      got.push({ p, items, id: s ? s.id : "Page " + p.n, near: s ? s.near : [], at: s && s.at, unknown: !s });
    }
    // Title block text found on most sheets is the project or firm name, not the sheet title.
    const freq = {}, real = got.filter(g => !g.unknown);
    real.forEach(g => new Set(g.near.map(b => b.s)).forEach(t => freq[t] = (freq[t] || 0) + 1));
    const common = t => freq[t] > Math.max(3, real.length * .2);
    const used = new Set();
    got.forEach(g => { let id = g.id, k = 2; while (used.has(id)) id = `${g.id} (${k++})`; if (id !== g.id) problems.push({ page: g.p.n, why: `Sheet number ${g.id} appears more than once.` }); used.add(id); g.id = id; });
    const sheets = got.map(g => {
      const c = blocks(g.near.filter(b => !common(b.s) && !LABEL.test(b.s) && !SCALE.test(b.s) && !/\d{4}|@|www\.|\.com|\d\/\d|:$/.test(b.s))).filter(b => b.s.length > 3).sort((a, b) => b.h - a.h || b.y - a.y);
      // Some firms print the title under the number, most print it above.
      const label = g.near.find(b => /^sheet (title|name|description):?$/i.test(b.s)), titled = label && c.find(b => b.y > label.y && b.y < label.y + g.p.h * .12 && b.y < g.at.y);
      const t = titled || (label ? null : g.at && c.find(b => b.y > g.at.y && b.h > g.at.h * .3) || c[0]);
      const blockX = g.at ? Math.min(g.p.w * .87, g.at.x - 8) : g.p.w * .87, title = t ? t.s : g.unknown ? "Not read" : "Untitled";
      return { id: g.id, title, page: g.p.n, w: Math.round(g.p.w), h: Math.round(g.p.h), unknown: g.unknown,
        details: details(g.p, g.items, blockX), rooms: /plan/i.test(title) && !/ceiling|site|framing|foundation|roof|electr|light|plumb|sanitary|water|mech|hvac|power|section|detail|elevation|enlarged|demo/i.test(title) ? rooms(g.p, g.items) : [],
        callouts: callouts(g.items.filter(i => i.x < blockX)),
        texts: g.items.filter(i => i.x < blockX && /[A-Za-z]{3}/.test(i.s)).sort((a, b) => a.y - b.y || a.x - b.x).map(i => [Math.round(i.x + i.w / 2), Math.round(i.y), i.s]) };
    });
    return { sheets, problems };
  }

  /* ---------- specifications ---------- */
  const HEAD = /^(?:SECTION|DOCUMENT):?\s+(\d{2})\s?(\d{2})\s?(\d{2})(?:[.\s]?(\d{2,4})(?=\s|$|-))?\s*[-–—:]*\s*(.*)$/;
  const next = l => l === "" ? "A" : l === "Z" ? "AA" : l.length === 2 ? "A" + String.fromCharCode(l.charCodeAt(1) + 1) : String.fromCharCode(l.charCodeAt(0) + 1);
  function specs(pages) {
    const sections = [], usedPages = new Set(), per = pages.map(lines);
    // Running headers and footers: text in the page margin whose digits-removed form keeps coming back.
    const edge = {}, form = l => l.s.replace(/\d+/g, "#");
    per.forEach(ls => new Set(ls.filter(l => l.y < .12 || l.y > .9).map(form)).forEach(f => edge[f] = (edge[f] || 0) + 1));
    const FOOT = /\b\d{2}\s?\d{2}\s?\d{2}(\.\d+)?\s*[-–—\/]\s*(page\s*)?\d+|^page \d+|\bpage \d+ of \d+/i;
    const all = per.flatMap(ls => ls.filter(l => {
      if ((HEAD.test(l.s) && l.y < .88) || /^PART\s+[123]\b/.test(l.s)) return true;
      return !((l.y < .12 || l.y > .9) && (edge[form(l)] > 2 || FOOT.test(l.s))) && !(l.y > .9 && ls.some(o => Math.abs(o.y - l.y) < .02 && FOOT.test(o.s)));
    }));
    // Footers such as "07 92 00 - 3" say which section a page belongs to, even when its heading can't be read.
    const FID = /^(.*?)\b(\d{2})\s?(\d{2})\s?(\d{2})(?:\.(\d+))?\s*[-–—]\s*1\b/, foot = {};
    pages.forEach((p, i) => { const l = per[i].filter(l => l.y > .88 || l.y < .12).map(l => FID.exec(l.s)).find(Boolean); if (l) foot[p.n] = { id: `${l[2]} ${l[3]} ${l[4]}` + (l[5] ? "." + l[5] : ""), title: clean(l[1]) }; });
    let sec = null, part = "", art = null, par = null, letter = "";
    const close = () => { par = null; }, cased = t => /[a-z]/.test(t) ? t : t.charAt(0) + t.slice(1).toLowerCase();
    const start = (id, title, n) => { sec = { id, title: cased(title), page: n, last: n, paras: [], skipped: 0, arts: new Set(), repeats: [] }; sections.push(sec); part = ""; art = null; close(); usedPages.add(n); };
    all.forEach((l, i) => {
      const h = l.y < .88 && HEAD.exec(l.s);
      const hid = h && `${h[1]} ${h[2]} ${h[3]}` + (h[4] ? "." + h[4] : "");
      if (h && sec && sec.id === hid) return;              // heading repeated on each page
      const f = foot[l.n];
      if (/^PART\s+1\b/i.test(l.s) && f && !(sec && (sec.id === f.id || !part))) start(f.id, f.title || "Untitled", l.n);
      if (h && all.slice(i + 1, i + 14).some(q => /^PART\s+(1|ONE|I)\b/i.test(q.s))) {
        const id = hid; let title = h[5];
        if (!title) title = (all[i + 1] || {}).s || "";
        title = clean(title.replace(/^[-–—\s]+/, "").replace(/\s*\bPART 1.*$/i, ""));
        return start(id, title, l.n);
      }
      if (!sec) return;
      if (/^END OF (SECTION|DOCUMENT)\b/i.test(l.s)) { usedPages.add(l.n); sec.last = l.n; sec = null; return; }
      usedPages.add(l.n); sec.last = l.n;
      const pt = /^PART\s+([123])\b/i.exec(l.s); if (pt) { part = pt[1]; art = null; close(); return; }
      if (!part) return;
      const ar = /^(\d)\.(\d{1,2})\.?\s+(\S.*)$/.exec(l.s);
      // Real specs skip and repeat article numbers, so position on the page decides, not a strict count.
      if (ar && (ar[1] === part || +ar[1] === +part + 1 && +ar[2] === 1 && /^[A-Z]/.test(ar[3])) && /^[A-Z"(]/.test(ar[3]) && (!art || art.plain || Math.abs(l.x - art.x) < 45) && !/^\d+(\.\d+)?\s*(inch|mm|feet|percent)/i.test(ar[3])) {
        part = ar[1]; let num = `${ar[1]}.${ar[2]}`, k = 2;
        if (sec.arts.has(num)) { sec.repeats.push(num); while (sec.arts.has(`${num} (${k})`)) k++; num = `${num} (${k})`; }
        sec.arts.add(num); art = { num, title: ar[3], x: l.x }; letter = "";
        par = { num: art.num, art: art.title, page: l.n, text: "" }; sec.paras.push(par); return;
      }
      // Front-end documents often leave articles unnumbered.
      if ((!art || art.plain) && /^[A-Z][A-Z\s\/&,'’()-]{5,80}:?$/.test(l.s)) {
        const t = l.s.replace(/:$/, ""); art = { num: `Part ${part}, ${cased(t)}`, title: t, plain: true }; letter = "";
        par = { num: art.num, art: t, page: l.n, text: "" }; sec.paras.push(par); return;
      }
      const pa = /^([A-Z]{1,2})\.\s*(\S.*)?$/.exec(l.s);
      if (!art && pa && pa[1] === "A") { art = { num: `Part ${part}`, title: "", plain: true }; letter = ""; }
      if (!art) return;
      if (pa && pa[1] === next(letter)) {
        letter = pa[1]; if (par && !par.text && par.num === art.num && sec.paras[sec.paras.length - 1] === par) sec.paras.pop();
        par = { num: `${art.num}${art.plain ? ", " : "."}${letter}`, art: art.title, page: l.n, text: pa[2] || "" }; sec.paras.push(par); return;
      }
      if (pa && pa[1].length === 1 && pa[2]) sec.skipped++;
      if (par) {
        if (/^(\d{1,2}|[a-z])[.)]\s/.test(l.s)) par.text += "\n" + l.s;
        else if (par.text || /[a-z]/.test(l.s) || !/^[A-Z\s\/&,-]+$/.test(l.s)) par.text += (par.text ? " " : "") + l.s;
        else { par.art = art.title += " " + l.s; }
      }
    });
    sections.forEach(s => { s.paras = s.paras.filter(p => p.text); delete s.arts; });
    const problems = sections.filter(s => !s.paras.length).map(s => ({ page: s.page, why: `Section ${s.id} was found but none of its paragraphs were.` }));
    sections.forEach(s => {
      if (s.repeats.length) problems.push({ page: s.page, why: `Section ${s.id} uses article number ${[...new Set(s.repeats)].join(", ")} more than once. Repeats are marked (2).` });
      const f = foot[s.page]; if (f && f.id !== s.id) problems.push({ page: s.page, why: `This section is headed ${s.id}, but its footer says ${f.id}.` });
    });
    return { sections, usedPages, problems };
  }

  /* ---------- RFIs, ASIs, submittals and other short documents ---------- */
  function document(pages, name = "") {
    const ls = pages.flatMap(lines), text = ls.map(l => l.s).join("\n"), top = name.replace(/[_]+/g, " ") + "\n" + text.slice(0, 1500);
    const num = re => { const m = re.exec(top); return m ? String(+m[1]) : ""; };
    const N = "(?:\\s*(?:No\\.?|Number|Num\\.?|#))?\\s*[:#.\\-\\s]\\s*0*(\\d{1,4})\\b";
    const kinds = [["ASI", "(?:\\bASI|Supplemental Instructions?)"], ["RFI", "(?:\\bRFI|Requests? for Information)"], ["CO", "(?:\\bChange Order|\\bCO)"], ["Addendum", "\\bAddendum"]];
    let type = "Other", n = "", at = 1e9;
    for (const [k, w] of kinds) { const m = new RegExp(w + N, "i").exec(top); if (m && m.index < at) { at = m.index; type = k; n = String(+m[1]); } }
    const sub = /submittal\D{0,20}(\d{2}\s?\d{2}\s?\d{2}\s*-\s*\d+)/i.exec(top); if (type === "Other" && sub) { type = "Submittal"; n = sub[1].replace(/^(\d\d)\s?(\d\d)\s?(\d\d)\s*-\s*/, "$1 $2 $3-"); }
    const field = re => { const m = re.exec(text); return m ? clean(m[1]) : ""; };
    const title = field(/^\s*(?:Subject|Re|Title|RFI Title)\s*:\s*(.{3,120})$/im);
    const q = /^\s*(?:Question|Request|Information Requested|Description)\s*:?\s*$|^\s*(?:Question|Information Requested)\s*:\s*/im.exec(text), a = /^\s*(?:Architect'?s? Response|Response|Answer|Reply)\s*:?\s*/im.exec(text);
    let body = text, answer = "";
    if (type === "RFI" && a) { body = text.slice(0, a.index); answer = clean(text.slice(a.index + a[0].length)).slice(0, 4000); }
    if (type === "RFI" && q && q.index + q[0].length < body.length - 10) body = body.slice(q.index + q[0].length);
    return { type, num: n, title: title || name.replace(/\.pdf$/i, "").replace(/[_]+/g, " "), text: body.trim().slice(0, 20000), answer };
  }

  // Sort one PDF's pages into drawings, spec sections and everything else.
  function file(pages, name) {
    const dp = pages.filter(isDrawing), small = pages.filter(p => !isDrawing(p));
    const d = drawings(dp), s = specs(small), rest = small.filter(p => !s.usedPages.has(p.n));
    const blankPages = rest.filter(p => p.items.reduce((t, i) => t + i.s.trim().length, 0) < 20).map(p => p.n);
    const readable = rest.filter(p => !blankPages.includes(p.n));
    // Front matter around a project manual is not a document of its own.
    const doc = readable.length && (!s.sections.length || document(readable.slice(0, 2), name).type !== "Other") ? { ...document(s.sections.length || dp.length ? readable.slice(0, 12) : readable, name), page: readable[0].n } : null;
    return { name, pages: pages.length, sheets: d.sheets, sections: s.sections, doc, other: readable.length,
      problems: [...d.problems, ...s.problems, ...(blankPages.length ? [{ page: blankPages[0], count: blankPages.length, pages: blankPages, why: "No readable text. These pages may be scans or blank." }] : [])] };
  }
  return { file, drawings, specs, document, lines, norm, SHEET };
})();
if (typeof module !== "undefined") module.exports = Parse;
