{
const $ = s => document.querySelector(s), esc = Sheets.esc;
const slug = id => id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };
const nice = d => d ? new Date(d + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
const blank = () => ({ id: null, text: "", room: "", pin: null, photo: "", refs: [], action: false });

const empty = () => ({ docs: [], notes: [], links: {}, resolved: {}, draft: blank(), doc: { type: "RFI", num: "", title: "", text: "" } });
let state, KEY, proj = DATA, files = [], brain, slugs, sel = null, zoom = 1, expanded = new Set(), adding = null, earlier = false, busy = "";
const mine = () => !!proj.mine;
function choose(which) {                                   // "sample" or "mine"; each keeps its own notes and links
  try { localStorage.setItem("project-brain-which", which); } catch (e) {}
  proj = which === "mine" ? Project.assemble(files) : DATA; KEY = which === "mine" ? "project-brain-mine" : "project-brain-v1"; state = empty();
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  rebuild();
}
const rebuild = () => { brain = Engine.build(proj, state); slugs = new Map(); brain.nodes.forEach(n => { const k = slug(n.id); if (!slugs.has(k)) slugs.set(k, n); }); brain.nodes.forEach(n => { if (state.resolved[n.id]) n.status = state.resolved[n.id]; }); };

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch (e) { toast("This browser is out of storage, so the last change was not saved. Try removing a photo."); return false; }
}
function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4500); }
const N = id => brain.nodes.get(id);
const name = n => n.kind === "spec" ? n.id : n.id + (n.title ? "  " + n.title : "");
const href = id => "#" + slug(id);
const link = (id, t) => `<a href="${href(id)}">${esc(t || id)}</a>`;
// A sheet drawn from its PDF page, or the built-in sample drawing.
function paper(id, over = "", vb, cls = "sheet") {
  const n = N(id); if (!n || !n.file) return Sheets.view(id, over, vb, cls);
  const src = earlier && n.prev && cls === "sheet" ? n.prev : n, h = src.h;
  return `<svg class="${cls}" viewBox="${(vb || [0, 0, 1200, h]).join(" ")}" role="img" aria-label="Sheet ${esc(id)}"><rect width="1200" height="${h}" fill="#fff"/><text class="wait" x="${vb ? vb[0] + 10 : 30}" y="${vb ? vb[1] + 24 : 50}" font-size="${vb ? 14 : 20}" fill="#555">Drawing the page…</text><image data-file="${esc(src.file)}" data-page="${src.page}" data-width="${cls === "crop" ? 1800 : 4000}" width="1200" height="${h}"/>${over}</svg>`;
}
const boxOf = r => r.box || Sheets.box(r);
function crop(n) {
  if (!N(n.parent).file) return Sheets.crop(n);
  const [x, y, w, h] = n.box; return paper(n.parent, "", n.box, "crop").replace("<svg ", `<svg style="aspect-ratio:${w}/${h};width:min(100%,${Math.round(240 * w / h)}px)" `);
}
const hydrate = () => document.querySelectorAll("image[data-file]:not([data-on]),img[data-file]:not([data-on])").forEach(i => {
  i.dataset.on = 1; const wait = i.parentNode.querySelector(".wait");
  Files.image(i.dataset.file, +i.dataset.page, +i.dataset.width).then(u => { i.setAttribute(i.tagName === "IMG" ? "src" : "href", u); if (wait) wait.remove(); }, e => { if (wait) wait.textContent = e.message || "This page could not be drawn."; });
});
new MutationObserver(hydrate).observe(document.body, { childList: true, subtree: true });
const source = (n, t) => n && n.file ? `<button class="link" data-open="${esc(n.file)}" data-page="${n.page}">${t || "PDF page " + n.page}</button>` : "";
const plans = () => proj.plans || ["A-101"];
const planOf = d => d.plan || (d.room && N(d.room) ? N(d.room).parent : plans()[0]);

const GROUPS = [["change", "Changes to the contract"], ["rfi", "RFIs"], ["spec", "Spec paragraphs"], ["section", "Spec sections"], ["drawing", "Drawings and details"], ["submittal", "Submittals"], ["note", "Field notes"], ["doc", "Other documents"], ["area", "Areas"], ["sheet", "Sheets"]];

// Text with every citation turned into a link.
function rich(t) {
  let out = "", at = 0;
  for (const c of brain.cite(t || "")) { out += esc(t.slice(at, c.start)) + link(c.id, t.slice(c.start, c.end)); at = c.end; }
  return out + esc((t || "").slice(at));
}
const statusChip = n => n.status ? `<span class="chip ${/open|review/i.test(n.status) ? "open" : ""}">${esc(n.status)}</span>` : "";
const revs = id => brain.revisions(id);
const revChip = id => [...new Set(revs(id).map(r => r.by))].map(b => `<span class="chip chg">Changed by ${esc(b)}</span>`).join(" ");
const revBox = (id, own) => revs(id).filter(r => !own || r.target === id).slice(0, 12).map(r => `<div class="chgbox"><b>${link(r.by)} changed this</b> <span class="small dim">${nice(r.date)}</span>` +
  (r.now ? (r.was ? `<p><del>${esc(r.was)}</del></p>` : "") + `<p>${esc(r.now)}</p>` : `<p>Check this document for the change.</p>`) + `</div>`).join("");

/* ---------- related panel ---------- */
const WHY = { cited: () => "Named in the text", yours: () => "Confirmed by you", suggested: l => "Suggested: both mention " + l.why.join(", ") };
function card(l, opt = {}) {
  const n = N(l.id), body = n.kind === "drawing" && !n.sheet ? crop(n) : n.kind === "area" || n.kind === "section" || n.kind === "sheet" ? "" :
    `<p>${esc(n.text.length > 190 && !opt.full ? n.text.slice(0, 185) + "…" : n.text)}</p>`;
  const answer = n.answer ? `<p><b>Answer:</b> ${esc(n.answer)}</p>` : "";
  const acts = opt.attach ? `<button data-attach="${esc(l.id)}">${opt.attached ? "Remove from note" : "Attach to note"}</button>` :
    l.how === "suggested" ? `<span><button class="link" data-yes="${esc(l.id)}" data-from="${esc(l.from)}">Confirm</button><button class="link" data-no="${esc(l.id)}" data-from="${esc(l.from)}">Not related</button></span>` :
    l.how === "yours" ? `<button class="link" data-undo="${esc(l.id)}" data-from="${esc(l.from)}">Undo</button>` : "";
  return `<div class="card">${opt.attach ? `<b>${esc(name(n))}</b>` : `<a href="${href(l.id)}">${esc(name(n))}</a>`}${n.kind === "spec" ? `<div class="small dim">${esc(n.title)}</div>` : ""}
    <div class="row">${statusChip(n)}${revChip(l.id)}</div>${body}${answer}${opt.attach ? revBox(l.id) : ""}
    <div class="acts"><span class="small dim">${esc((WHY[l.how] || (() => ""))(l))}${sel && l.from && l.from !== sel && !opt.attach ? " (via " + esc(l.from) + ")" : ""}</span>${acts}</div></div>`;
}
function grouped(links, opt = {}) {
  const cap = opt.cap || 4;
  return GROUPS.map(([k, title]) => {
    const all = links.filter(l => N(l.id).kind === k); if (!all.length) return "";
    const open = expanded.has(k), show = open ? all : all.slice(0, cap);
    return `<h3>${title} <span class="dim">${all.length}</span></h3>` + show.map(l => card(l, { ...opt, attached: (opt.refs || []).includes(l.id) })).join("") +
      (all.length > cap ? `<button class="link" data-more="${k}">${open ? "Show fewer" : `Show ${all.length - cap} more`}</button>` : "");
  }).join("");
}
function side() {
  const el = $("#side"), n = sel && N(sel), btn = $("#sidebtn");
  $("#shell").classList.toggle("noside", !n); btn.hidden = !n; if (!n) return;
  const { links, hidden } = brain.related(sel);
  btn.textContent = `Related (${links.length})`;
  el.innerHTML = `<h2>Related to ${esc(n.id)}</h2><p class="small dim">${esc(n.title)}</p>` + (["drawing", "area"].includes(n.kind) ? revBox(sel) : "") +
    (n.kind === "area" || n.kind === "drawing" ? `<div class="row"><button data-noteat="${esc(sel)}">Add a field note here</button>${n.on && mine() ? `<button class="link" data-outline="${esc(sel)}">Change outline</button><button class="link" data-cutdetail="${esc(sel)}">Remove detail</button>` : ""}</div>` : "") +
    (links.length ? grouped(links) : `<p>Nothing is linked yet. Search below to add a link.</p>`) +
    `<h3><label for="linkq" style="margin:0">Link something else</label></h3><input id="linkq" type="search" placeholder="Search by number or words" autocomplete="off"><div id="linkr"></div>` +
    (hidden.length ? `<h3>Marked not related <span class="dim">${hidden.length}</span></h3>` + hidden.map(l => `<div class="row small">${link(l.id)}<button class="link" data-undo="${esc(l.id)}" data-from="${esc(l.from)}">Restore</button></div>`).join("") : "");
}

/* ---------- views ---------- */
const head = (n, extra = "") => `<h1>${esc(name(n))}</h1><div class="row">${n.date ? `<span class="small dim">${nice(n.date)}</span>` : ""}${statusChip(n)}${revChip(n.id)}${extra}</div>`;

function sheetView(sheet) {
  const kids = sheet.children.map(N), pins = [...brain.nodes.values()].filter(n => n.kind === "note" && n.pin && (n.plan || "A-101") === sheet.id);
  const calls = (sheet.callouts || []).map(c => { const id = brain.find(`${c.num}/${c.sheet}`) || brain.find(c.sheet); return id && id !== sheet.id ? `<g class="bubble" data-go="${esc(id)}"><circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="#0b57c2" fill-opacity=".12" stroke="#0b57c2" stroke-width="1.5"/><title>Go to ${esc(id)}</title></g>` : ""; }).join("");
  const over = kids.map(r => {
    const [x, y, w, h] = boxOf(r), c = brain.related(r.id).links.filter(l => N(l.id).kind !== "area").length;
    const by = [...new Set(revs(r.id).map(v => v.by))].join(", "), bx = x + w - 34, bw = by.length * 8 + 16;
    return `<g class="rg ${r.id === sel ? "on" : ""}" data-go="${esc(r.id)}" tabindex="0" role="button" aria-label="${esc(name(r))}, ${c} related items"><rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/>` +
      (c ? `<rect x="${bx}" y="${y + 5}" width="29" height="22" rx="4" fill="#0b57c2"/><text x="${bx + 14.5}" y="${y + 21}" font-size="14" font-weight="700" text-anchor="middle" fill="#fff">${c}</text>` : "") +
      (by ? `<rect x="${bx - bw - 5}" y="${y + 5}" width="${bw}" height="22" rx="4" fill="#b3261e"/><text x="${bx - bw / 2 - 5}" y="${y + 21}" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">${esc(by)}</text>` : "") + `</g>`;
  }).join("") + (earlier ? "" : calls) + pins.map(pinMark).join("");
  return `<h1>${esc(name(sheet))}</h1><div class="row"><span class="small dim">Select an outlined area to see what is related. Numbers count linked items.</span> ${source(sheet)}</div>${sheet.file ? revBox(sheet.id, 1) : ""}${detailTools(sheet)}
    <div class="row" style="margin-top:8px"><button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="0">Fit</button>${sheet.prev ? `<button data-earlier>${earlier ? "Show the current sheet" : "Show the earlier sheet"}</button>` : ""}${sheet.file && !adding ? `<button data-adddetail>Outline a detail</button>` : ""}</div>
    <div class="sheetwrap" tabindex="0" aria-label="Drawing sheet"><div id="paper" class="${adding ? "drawing" : ""}">${paper(sheet.id, earlier || adding ? (adding && adding.box ? `<rect id="newbox" x="${adding.box[0]}" y="${adding.box[1]}" width="${adding.box[2]}" height="${adding.box[3]}"/>` : `<rect id="newbox"/>`) : over)}</div></div>`;
}
function detailTools(sheet) {
  if (adding) return `<div class="chgbox plainbox"><b>Drag a box around the detail on the sheet, then name it.</b><div class="row" style="margin-top:8px"><label for="dn" class="inline">Number <input id="dn" value="${esc(adding.num)}" size="4"></label><label for="dt" class="inline">Title <input id="dt" value="${esc(adding.title)}"></label><button class="primary" data-savedetail>Save detail</button><button data-canceldetail>Cancel</button></div></div>`;
  return sheet.missing ? `<div class="chgbox plainbox"><b>Called out elsewhere but not found on this sheet:</b> <span class="row" style="display:inline-flex">${[...new Set(sheet.missing)].map(m => `<button data-adddetail="${esc(m)}">Outline detail ${esc(m)}</button>`).join("")}</span></div>` : "";
}
const pinMark = n => `<g data-go="${esc(n.id)}" class="bubble"><circle cx="${n.pin[0]}" cy="${n.pin[1]}" r="13" fill="${n.status === "Resolved" ? "#5a6066" : "#b3261e"}" stroke="#fff" stroke-width="2"/><text x="${n.pin[0]}" y="${n.pin[1] + 5}" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">${+n.id.slice(3)}</text><title>${esc(n.id + " " + n.title)}</title></g>`;

function sectionView(s) {
  let part = "", art = "", h = `<h1>${esc(s.id)}  ${esc(s.title)}</h1><p class="small dim">Select a paragraph to see the drawings and RFIs that go with it. ${source(s)}</p>${s.file ? revBox(s.id, 1) : ""}`;
  const names = { 1: "Part 1  General", 2: "Part 2  Products", 3: "Part 3  Execution" };
  s.children.map(N).forEach(c => {
    const p = (/\d/.exec(c.num) || [""])[0], tail = c.num.split(/, /).pop();
    if (p !== part) { h += `<h2>${names[p] || "Part " + p}</h2>`; part = p; art = ""; }
    if (c.art && c.art !== art) { h += `<h3 class="art">${esc((/^\d\.\d+( \(\d\))?/.exec(c.num) || [""])[0])} ${esc(c.art)}</h3>`; art = c.art; }
    h += `<div class="para ${c.id === sel ? "on" : ""}" data-go="${esc(c.id)}" tabindex="0" role="button"><span class="num">${esc(tail)}</span><span class="pre">${rich(c.text)}</span>${c.id === sel && c.page ? `<span>${source({ file: s.file, page: c.page })}</span>` : ""}${revBox(c.id)}</div>`;
  });
  return h + (s.children.length ? "" : `<p>No paragraphs could be read from this section. ${source(s, "Open the PDF page")}</p>`);
}

function docView(n) {
  const mine = state.docs.some(d => d.id === n.id) || state.notes.some(d => d.id === n.id);
  let h = head(n, n.room ? `<span class="small">${link(n.room, n.room + " " + N(n.room).title)}</span>` : "");
  if (n.kind === "note") h += n.photo ? `<img class="photo" src="${esc(n.photo)}" alt="Photo for ${esc(n.id)}">` : "";
  if (n.file) h += `<p>${source(n, "Open the PDF")}</p>`;
  if (n.text || n.kind !== "change") h += `<h2>${n.kind === "rfi" ? "Question" : n.kind === "note" ? "Observation" : "Contents"}</h2><p style="white-space:pre-wrap">${rich(n.text)}</p>`;
  if (n.answer) h += `<h2>Answer</h2><p>${rich(n.answer)}</p>`;
  if (n.changes) h += `<h2>What it changes</h2>` + `<p class="dim small">${n.changes.length} ${n.changes.length === 1 ? "item" : "items"}</p>` + n.changes.slice(0, 80).map(c => `<div class="chgbox"><b>${link(c[0])}</b>${c[1] ? `<p><del>${esc(c[1])}</del></p>` : ""}<p>${esc(c[2])}</p></div>`).join("") + (n.changes.length > 80 ? `<p>The first 80 are shown here. The rest appear on the sheets and sections they change.</p>` : "");
  if (n.kind === "rfi" && !n.answer) {
    const ls = brain.related(n.id).links, spot = k => ls.find(l => N(l.id).kind === k), pick = [spot("drawing"), spot("spec")].filter(Boolean);
    if (pick.length) h += `<h2>Start looking here</h2><div class="grid">${pick.map(l => card(l)).join("")}</div>`;
  }
  if (n.kind === "note") {
    if (n.pin) h += `<h2>Location</h2><div class="sheetwrap" style="max-width:640px">${N(planOf(n)) ? paper(planOf(n), pinMark(n), null, "sheet small") : ""}</div>`;
    h += `<div class="row"><button data-toggle="${esc(n.id)}">${n.status === "Resolved" ? "Reopen" : "Mark resolved"}</button>${mine ? `<button data-edit="${esc(n.id)}">Edit</button>` : ""}</div>`;
  }
  if (mine) h += `<p style="margin-top:16px"><button data-del="${esc(n.id)}">Delete ${esc(n.id)}</button></p>`;
  return h;
}

/* ---------- files ---------- */
const TYPES = { Other: "Document", RFI: "RFI", ASI: "ASI", CO: "Change order", Addendum: "Addendum", Submittal: "Submittal" };
const plural = (n, w) => n ? `${n} ${w}${n === 1 ? "" : "s"}` : "";
function filesView() {
  return `<h1>Project files</h1><p class="dim">Add drawings, specifications, RFIs, ASIs, and addenda as PDFs. They are read and kept in this browser and are not sent anywhere.</p>
    <label class="drop" for="pdfs" id="drop"><b>Choose PDFs</b><span class="dim small">or drop them here</span><input id="pdfs" type="file" accept="application/pdf,.pdf" multiple></label>
    <div id="busy" role="status">${esc(busy)}</div>${files.length ? `<p><a class="btn" href="#overview">Open the project</a></p>` : ""}${files.map(fileCard).join("")}`;
}
function fileCard(f) {
  const p = f.parsed, found = [plural(p.sheets.length, "sheet"), plural(p.sheets.reduce((a, s) => a + s.details.length, 0), "detail"), plural(p.sections.length, "spec section"), plural(p.sections.reduce((a, s) => a + s.paras.length, 0), "paragraph")].filter(Boolean).join(", ");
  const k = esc(f.key), later = f.role === "later", asDoc = later || p.doc, ed = (f.edits || {}).sheets || {}, unread = p.sheets.filter(s => s.unknown), probs = proj.mine ? proj.problems.filter(x => x.file === f.key && !unread.some(u => u.page === x.page)) : [];
  return `<section class="card file"><h2>${esc(f.name)}</h2><p>${plural(p.pages, "page")}. Found: ${found || "no sheets or spec sections"}.</p>
    <div class="row"><label class="inline">Treat as <select data-f="${k}" data-set="role"><option value="base" ${later ? "" : "selected"}>${p.doc && !p.sheets.length && !p.sections.length ? "A document" : "Original contract documents"}</option><option value="later" ${later ? "selected" : ""}>Issued later, replaces what it contains</option></select></label>
    ${asDoc ? `<label class="inline">Type <select data-f="${k}" data-set="type">${Object.entries(TYPES).map(([t, l]) => `<option value="${t}" ${f.doc.type === t ? "selected" : ""}>${l}</option>`).join("")}</select></label><label class="inline">Number <input data-f="${k}" data-set="num" value="${esc(f.doc.num)}" size="6"></label><label class="inline">Title <input data-f="${k}" data-set="title" value="${esc(f.doc.title)}"></label><label class="inline">Date <input type="date" data-f="${k}" data-set="date" value="${esc(f.date)}"></label>` : ""}</div>
    ${unread.length ? `<details ${unread.some(s => !(ed[s.page] || {}).id) ? "open" : ""}><summary>${plural(unread.length, "sheet")} without a readable number</summary><p class="small dim">Type the number and title shown in the corner of each page.</p><div class="grid">${unread.slice(0, 40).map(s => { const h = Math.round(1200 * s.h / s.w), e = ed[s.page] || {};
      return `<div class="card"><svg class="crop" style="width:100%;aspect-ratio:360/${Math.round(h * .3)}" viewBox="840 ${Math.round(h * .7)} 360 ${Math.round(h * .3)}"><rect x="0" width="1200" height="${h}" fill="#fff"/><text class="wait" x="860" y="${Math.round(h * .75)}" font-size="14" fill="#555">Drawing the page…</text><image data-file="${k}" data-page="${s.page}" data-width="1800" width="1200" height="${h}"/></svg>${source({ file: f.key, page: s.page })}
        <div class="row"><label class="inline">Number <input data-f="${k}" data-page="${s.page}" data-set="sheet-id" value="${esc(e.id || "")}" size="7"></label><label class="inline">Title <input data-f="${k}" data-page="${s.page}" data-set="sheet-title" value="${esc(e.title || "")}"></label></div></div>`; }).join("")}</div></details>` : ""}
    ${probs.length ? `<details><summary>${plural(probs.length, "thing")} to check</summary><ul>${probs.slice(0, 60).map(x => `<li>${esc(x.why)} ${x.sheet ? link(x.sheet, "Open " + x.sheet) : source({ file: f.key, page: x.page })}</li>`).join("")}</ul></details>` : ""}
    <p><button data-rmfile="${k}">Remove file</button></p></section>`;
}
async function addPdfs(list) {
  const pdfs = [...list].filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf"); if (!pdfs.length) return toast("Choose PDF files.");
  if (busy) return toast("Wait for the current files to finish.");
  const say = t => { busy = t; if ($("#busy")) $("#busy").textContent = t; }, failed = [];
  for (const f of pdfs) {
    try {
      say(`Opening ${f.name}…`); let last = 0;
      const parsed = await Files.read(f, (i, n) => { if (performance.now() - last > 150 || i === n) { last = performance.now(); say(`Reading ${f.name}: page ${i} of ${n}`); } });
      const key = f.name + "-" + f.size, old = files.find(x => x.key === key), rec = { key, name: f.name, parsed, date: today(), order: old ? old.order : 1 + Math.max(0, ...files.map(x => x.order)), edits: {}, ...Project.guess(parsed), ...(old ? { role: old.role, doc: old.doc, date: old.date, edits: old.edits } : {}) };
      await Files.add(rec, f); files = [...files.filter(x => x.key !== key), rec];
    } catch (e) { failed.push(`${f.name}: ${e && e.name === "QuotaExceededError" ? "this browser is out of storage space." : e.message || "could not be read."}`); }
  }
  say(failed.join(" ")); busy = ""; if (files.length) choose("mine"); if (location.hash === "#project-files") { render(); $("#busy").textContent = failed.join(" "); }
  if (failed.length < pdfs.length) toast(`${plural(pdfs.length - failed.length, "file")} added.`);
}
async function editFile(f) { try { await Files.put(f); } catch (e) { toast("The change could not be saved in this browser."); } choose("mine"); }

function overview() {
  if (mine() && !files.length) return `<h1>My project</h1><p>Add your drawings and specifications to start.</p><p><a class="btn primary" href="#project-files">Add PDFs</a></p>`;
  const all = [...brain.nodes.values()], openRfi = all.filter(n => n.kind === "rfi" && n.status === "Open"), notes = all.filter(n => n.kind === "note" && n.status !== "Resolved"), ch = all.filter(n => n.kind === "change").sort((a, b) => a.date < b.date ? 1 : -1);
  const li = n => { const c = brain.related(n.id).links.length; return `<div class="card"><a href="${href(n.id)}">${esc(name(n))}</a><p>${esc(n.text.slice(0, 150))}${n.text.length > 150 ? "…" : ""}</p><span class="small dim">${nice(n.date)}, ${c} related items</span></div>`; };
  return `<h1>${esc(proj.project)}</h1><p class="dim">${mine() ? `${plural(files.length, "file")}, ${plural(proj.sheets.length, "sheet")}, ${plural(proj.specs.length, "spec section")}${proj.problems.length ? `, <a href="#project-files">${plural(proj.problems.length, "thing")} to check</a>` : ""}.` : "Made-up documents for testing how drawings, specs, RFIs, changes, and field notes link together."}</p>
    <div class="row">${mine() ? `<a class="btn" href="#project-files">Project files</a>` : `<a class="btn" href="#a-501">Open the detail sheet</a><a class="btn" href="#rfi-019">Open the sealant RFI</a>`}<a class="btn" href="#add-document">Add a document</a><a class="btn" href="#field-report">Field report</a></div>
    <h2>RFIs waiting for an answer</h2><div class="grid">${openRfi.map(li).join("") || "<p>None open.</p>"}</div>
    <h2>Open field notes</h2><div class="grid">${notes.map(li).join("") || "<p>None open.</p>"}</div>
    <h2>Changes since the original set</h2><div class="grid">${ch.map(li).join("")}</div>
    <p style="margin-top:32px"><button data-reset>${mine() ? "Erase my notes and links" : "Reset the prototype"}</button></p>`;
}

/* ---------- field note ---------- */
function fieldView() {
  const d = state.draft;
  return `<div class="field"><h1>${d.id ? "Edit " + esc(d.id) : "New field note"}</h1>
    <label for="photo">Photo</label><input id="photo" type="file" accept="image/*"><div id="photobox">${photoBox()}</div>
    <label for="room">Area</label><select id="room"><option value="">Choose an area, or tap the plan</option>${proj.rooms.map(r => `<option value="${r[0]}" ${d.room === r[0] ? "selected" : ""}>${r[0]} ${esc(r[1])}</option>`).join("")}</select>
    <details ${d.pin ? "open" : ""} style="margin-top:8px"><summary style="min-height:44px;padding:10px 0;cursor:pointer">Place on the plan</summary>${plans().length > 1 ? `<label for="plan">Plan</label><select id="plan">${plans().map(p => `<option ${planOf(d) === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select>` : ""}<div class="sheetwrap" id="planpick">${planPick()}</div></details>
    <label for="ntext">What do you see?</label><textarea id="ntext" placeholder="Start typing. Related specs, details, and RFIs appear below.">${esc(d.text)}</textarea>
    <label class="check"><input type="checkbox" id="action" ${d.action ? "checked" : ""}>Needs action from the contractor</label>
    <div class="row"><button class="primary" data-savenote>Save field note</button><button data-clearnote>${d.id ? "Cancel" : "Clear"}</button></div>
    <div id="live"></div></div>`;
}
const photoBox = () => state.draft.photo ? `<img class="photo" src="${esc(state.draft.photo)}" alt="Photo for this note"><button data-rmphoto>Remove photo</button>` : "";
const planPick = () => { const d = state.draft; return !N(planOf(d)) ? "<p>No floor plan was found. Choose an area instead.</p>" : paper(planOf(d), d.pin ? `<circle cx="${d.pin[0]}" cy="${d.pin[1]}" r="16" fill="#b3261e" stroke="#fff" stroke-width="3"/>` : ""); };
function live() {
  const d = state.draft, el = $("#live"); if (!el) return;
  if (!d.text.trim() && !d.room) { el.innerHTML = `<h2>Related project information</h2><p class="dim">Choose an area or start typing.</p>`; return; }
  const q = { id: d.id, kind: "note", title: "", text: d.text, room: d.room };
  const links = brain.related(q).links.filter(l => !["area", "section", "sheet"].includes(N(l.id).kind) && !d.refs.includes(l.id));
  // The room alone brings up what is known about that area. Once there are words, matches to them lead.
  const byRoom = d.room ? brain.related(d.room).links.filter(l => !d.refs.includes(l.id) && l.id !== d.id && !links.some(x => x.id === l.id) && !["area", "section", "sheet"].includes(N(l.id).kind)) : [];
  const att = d.refs.filter(N).map(id => ({ id, how: "", from: "" }));
  el.innerHTML = (att.length ? `<h2>Attached to this note</h2>` + att.map(l => card(l, { attach: 1, attached: 1 })).join("") : "") +
    (links.length ? `<h2>Matches what you wrote</h2>` + grouped(links, { attach: 1, cap: 2 }) : d.text.trim() ? `<h2>Matches what you wrote</h2><p class="dim">No match yet. Name the material or part, such as sealant or coping.</p>` : "") +
    (byRoom.length ? `<details ${links.length ? "" : "open"}><summary style="font-weight:600;min-height:44px;padding:10px 0;cursor:pointer">Also known about ${esc(d.room)} (${byRoom.length})</summary>${byRoom.map(l => card(l, { attach: 1 })).join("")}</details>` : "");
}
function setRoom(r) { state.draft.room = r; save(); live(); }
function shrink(file) {
  return new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => { const k = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k;
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .65)); };
    i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; });
}
const nextId = () => "FN-" + String(1 + Math.max(...[...brain.nodes.values()].filter(n => n.kind === "note").map(n => +n.id.slice(3)), 0)).padStart(3, "0");
function saveNote() {
  const d = state.draft; if (!d.text.trim()) { toast("Describe what you see before saving."); $("#ntext").focus(); return; }
  const first = d.text.trim().split(/(?<=[.!?])\s|\n/)[0], title = first.length > 60 ? first.slice(0, 57).trim() + "…" : first.replace(/\.$/, "");
  const old = state.notes.find(n => n.id === d.id), before = JSON.stringify(state);
  const note = { id: d.id || nextId(), type: "Field note", title, date: old ? old.date : today(), status: old ? old.status : d.action ? "Open" : "Recorded", action: d.action, room: d.room, pin: d.pin, plan: d.pin ? planOf(d) : null, photo: d.photo, text: d.text.trim(), refs: d.refs };
  if (old && old.action !== d.action) note.status = d.action ? "Open" : "Recorded";
  if (!old) delete state.resolved[note.id];
  state.notes = old ? state.notes.map(n => n === old ? note : n) : [...state.notes, note]; state.draft = blank();
  if (!save()) { state = JSON.parse(before); return; }
  rebuild(); location.hash = href(note.id); toast(`${note.id} saved and linked to the project.`);
}

/* ---------- add document ---------- */
const DOCT = { RFI: ["RFI", "RFI"], ASI: ["Change", "ASI"], CO: ["Change", "Change order"], Addendum: ["Change", "Addendum"], Other: ["Other", "Other document"] };
function addView() {
  const d = state.doc;
  return `<div class="field"><h1>Add a document</h1><p class="dim">Paste the text of an email, RFI, or ASI. Links appear before you save. In the full tool these would arrive from email or a PDF.</p>
    <label for="dtype">Type</label><select id="dtype">${Object.entries(DOCT).map(([k, v]) => `<option value="${k}" ${d.type === k ? "selected" : ""}>${v[1]}</option>`).join("")}</select>
    <label for="dnum">Number</label><input id="dnum" value="${esc(d.num)}" placeholder="For example, 22" autocomplete="off">
    <label for="dtitle">Title</label><input id="dtitle" value="${esc(d.title)}" autocomplete="off">
    <label for="dtext">Text</label><textarea id="dtext" placeholder="Paste the text here">${esc(d.text)}</textarea>
    <p><button class="primary" data-savedoc>Add to project</button></p><div id="dlive"></div></div>`;
}
function dlive() {
  const d = state.doc, el = $("#dlive"); if (!el) return; const t = d.title + " " + d.text;
  if (!t.trim()) { el.innerHTML = ""; return; }
  const links = brain.related({ kind: "doc", title: d.title, text: d.text }).links;
  el.innerHTML = `<h2>Where this would link</h2>` + (links.length ? grouped(links.map(l => ({ ...l, from: "", how: l.how === "suggested" ? "suggested" : "cited" })), { preview: 1 }).replace(/<button class="link" data-(yes|no)=.*?<\/button>/g, "") : `<p class="dim">No links found yet.</p>`);
}
function saveDoc() {
  const d = state.doc, num = d.num.replace(/\D/g, "");
  if (!num || !d.text.trim()) return toast(!num ? "Enter a document number." : "Paste the document text.");
  const id = d.type === "Addendum" ? "Addendum " + +num : d.type === "Other" ? "Document " + +num : `${d.type}-${String(+num).padStart(d.type === "RFI" ? 3 : 2, "0")}`;
  if (N(id)) return toast(`${id} already exists. Use another number.`);
  state.docs.push({ id, type: DOCT[d.type][0], title: d.title.trim() || "Untitled", date: today(), status: d.type === "RFI" ? "Open" : "Issued", text: d.text.trim() });
  state.doc = { type: "RFI", num: "", title: "", text: "" };
  if (!save()) { state.docs.pop(); return; }
  rebuild(); location.hash = href(id); toast(`${id} added and linked.`);
}

/* ---------- field report ---------- */
const reportNotes = () => [...brain.nodes.values()].filter(n => n.kind === "note").sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
const reportText = date => `FIELD REPORT\n${proj.project}\n${nice(date)}\n\n` + reportNotes().filter(n => n.date === date).reverse().map((n, i) =>
  `${i + 1}. ${n.room ? n.room + " " + N(n.room).title : n.pin ? "Marked on " + planOf(n) : "Location not given"} (${n.id}, ${n.status})\n${n.text}` + (n.refs && n.refs.length ? `\nReferences: ${n.refs.join("; ")}` : "")).join("\n\n");
function reportView() {
  const days = [...new Set(reportNotes().map(n => n.date))];
  return `<h1>Field reports</h1><p class="dim">Notes from the same day make one report.</p>` + days.map(d => `<h2>${nice(d)}</h2>` + reportNotes().filter(n => n.date === d).reverse().map(n =>
    `<div class="card"><a href="${href(n.id)}">${esc(name(n))}</a><div class="row">${statusChip(n)}${n.room ? `<span class="small dim">${esc(n.room + " " + N(n.room).title)}</span>` : ""}</div>${n.photo ? `<img class="photo" style="max-height:180px" src="${esc(n.photo)}" alt="Photo for ${esc(n.id)}">` : ""}<p>${rich(n.text)}</p>${n.refs && n.refs.length ? `<p class="dim">References: ${n.refs.filter(N).map(r => link(r)).join("; ")}</p>` : ""}</div>`).join("") +
    `<button data-copy="${d}">Copy report text</button>`).join("");
}

/* ---------- navigation ---------- */
function nav(cur) {
  const all = [...brain.nodes.values()], by = k => all.filter(n => n.kind === k);
  const sec = (t, ns, open) => `<details ${open || ns.some(n => n.id === cur) ? "open" : ""}><summary>${t} <span class="dim">${ns.length}</span></summary>${ns.map(n => `<a href="${href(n.id)}" class="${n.id === cur ? "on" : ""}"><b>${esc(n.id)}</b>${esc(n.title)}</a>`).join("")}</details>`;
  $("#nav").innerHTML = `<div class="pick"><label for="which">Project</label><select id="which"><option value="sample">Sample library</option><option value="mine" ${mine() ? "selected" : ""}>My project</option></select></div><a href="#project-files" class="${cur === "project-files" ? "on" : ""}">Project files</a>` + sec("Drawings", by("sheet"), 1) + (by("section").length > 25 ? `<details ${N(cur) && N(cur).kind === "section" ? "open" : ""}><summary>Specifications <span class="dim">${by("section").length}</span></summary>${[...new Set(by("section").map(n => n.id.slice(0, 2)))].map(d => sec("Division " + d, by("section").filter(n => n.id.startsWith(d)))).join("")}</details>` : sec("Specifications", by("section"))) + sec("RFIs", by("rfi").reverse(), 1) + sec("Contract changes", by("change").sort((a, b) => a.date < b.date ? 1 : -1)) + sec("Submittals", by("submittal")) + sec("Field notes", by("note").reverse()) + sec("Areas", by("area")) + (by("doc").length ? sec("Other documents", by("doc")) : "") + `<a href="#field-report">Field reports</a><a href="#add-document">Add a document</a>`;
}
let shown = null;
function render() {
  const h = location.hash.slice(1), n = slugs.get(h), host = n && n.parent ? N(n.parent) : n, main = $("#main");
  const page = host ? host.id : h, keep = page === shown, old = $(".sheetwrap"), pos = keep && old ? [old.scrollLeft, old.scrollTop] : null, y = main.scrollTop, sy = $("#shell").scrollTop;
  sel = n ? n.id : null; if (!keep) { zoom = 1; expanded.clear(); earlier = false; if (!adding || !host || host.id !== adding.sheet) adding = null; }
  main.innerHTML = !n ? (h === "new-field-note" ? fieldView() : h === "add-document" ? addView() : h === "field-report" ? reportView() : h === "project-files" ? filesView() : overview()) :
    host.kind === "sheet" ? sheetView(host) : host.kind === "section" ? sectionView(host) : docView(n);
  if (h === "new-field-note") live(); if (h === "add-document") dlive();
  side(); nav(page); shown = page; $("#nav").classList.remove("show"); $("#menu").setAttribute("aria-expanded", false); $("#pop").hidden = true;
  applyZoom(); const w = $(".sheetwrap");
  if (pos && w) { w.scrollLeft = pos[0]; w.scrollTop = pos[1]; }
  if (keep) { main.scrollTop = y; $("#shell").scrollTop = sy; } else { main.scrollTop = 0; $("#shell").scrollTop = 0; }
  $("#side").scrollTop = 0;
  if (!keep && n && n !== host) { const t = $("main .on"); if (t) t.scrollIntoView({ block: "nearest", inline: "nearest" }); }
}
function applyZoom() { const p = $("#paper"); if (p) p.style.width = (innerWidth < 700 ? 200 : 100) * zoom + "%"; }
const go = id => { const h = href(id); if (location.hash === h) render(); else location.hash = h; };
const refresh = () => { save(); rebuild(); render(); };

addEventListener("hashchange", render);
document.addEventListener("click", e => {
  const t = e.target, b = t.closest("button"), d = b ? b.dataset : {};
  if (!t.closest("#searchbox")) $("#results").hidden = true;
  if (t.closest("#results a")) { $("#results").hidden = true; $("#search").value = ""; return; }
  if (b) {
    if (b.id === "menu") { const on = $("#nav").classList.toggle("show"); b.setAttribute("aria-expanded", on); return; }
    if (b.id === "sidebtn") return $("#side").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (d.open) return openPage(d.open, +d.page);
    if ("closepage" in d) return $("#page").close();
    if (d.step) return openPage(viewing[0], viewing[1] + +d.step);
    if ("earlier" in d) { earlier = !earlier; return render(); }
    if ("adddetail" in d) { adding = { sheet: sel && N(sel).parent || sel, num: d.adddetail || "", title: "", box: null }; return render(); }
    if (d.outline) { const n = N(d.outline); adding = { sheet: n.on, num: n.id.split("/")[0], title: n.title, box: null }; return render(); }
    if ("canceldetail" in d) { adding = null; return render(); }
    if ("savedetail" in d) return saveDetail();
    if (d.cutdetail) { const n = N(d.cutdetail), s = N(n.on), f = files.find(x => x.key === s.file), num = n.id.split("/")[0]; f.edits = { ...f.edits, removed: [...((f.edits || {}).removed || []), s.page + "/" + num], added: ((f.edits || {}).added || []).filter(a => !(a.page === s.page && a.num === num)) }; editFile(f); location.hash = href(s.id); return; }
    if (d.rmfile) { if (!d.sure) { b.dataset.sure = 1; b.textContent = "Select again to remove"; return; } const f = files.find(x => x.key === d.rmfile); Files.remove(f.key).then(() => { files = files.filter(x => x !== f); choose("mine"); render(); }, () => toast("The file could not be removed.")); return; }
    if (d.yes) { state.links[brain.key(d.from, d.yes)] = "yes"; return refresh(); }
    if (d.no) { state.links[brain.key(d.from, d.no)] = "no"; return refresh(); }
    if (d.undo) { delete state.links[brain.key(d.from, d.undo)]; return refresh(); }
    if (d.link) { state.links[brain.key(sel, d.link)] = "yes"; return refresh(); }
    if (d.more) { expanded.has(d.more) ? expanded.delete(d.more) : expanded.add(d.more); if (sel) side(); live(); dlive(); return; }
    if (d.zoom) { zoom = d.zoom === "0" ? 1 : Math.min(4, Math.max(.5, zoom * (d.zoom === "1" ? 1.4 : 1 / 1.4))); return applyZoom(); }
    if (d.attach) { const r = state.draft.refs; state.draft.refs = r.includes(d.attach) ? r.filter(x => x !== d.attach) : [...r, d.attach]; save(); return live(); }
    if (d.noteat) { const n = N(d.noteat); if (state.draft.id) state.draft = blank();
      if (n.kind === "area") { if (state.draft.room !== n.id) state.draft.pin = null; state.draft.room = n.id; } else if (!state.draft.refs.includes(n.id)) state.draft.refs.push(n.id);
      save(); location.hash = "#new-field-note"; return; }
    if ("savenote" in d) return saveNote();
    if ("clearnote" in d) { const id = state.draft.id; state.draft = blank(); save(); return id ? go(id) : render(); }
    if ("rmphoto" in d) { state.draft.photo = ""; save(); $("#photobox").innerHTML = ""; $("#photo").value = ""; return; }
    if ("savedoc" in d) return saveDoc();
    if (d.toggle) { state.resolved[d.toggle] = N(d.toggle).status === "Resolved" ? "Open" : "Resolved"; return refresh(); }
    if (d.edit) { const n = state.notes.find(x => x.id === d.edit); state.draft = { ...blank(), ...n, refs: [...n.refs] }; save(); location.hash = "#new-field-note"; return; }
    if (d.del || "reset" in d) {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = d.del ? "Select again to delete" : "Select again to erase everything you added"; return; }
      if (d.del) { state.docs = state.docs.filter(x => x.id !== d.del); state.notes = state.notes.filter(x => x.id !== d.del); delete state.resolved[d.del]; Object.keys(state.links).forEach(k => k.split("|").includes(d.del) && delete state.links[k]); if (state.draft.id === d.del) state.draft = blank(); }
      else state = empty();
      save(); rebuild(); location.hash = "#overview"; return render();
    }
    if (d.copy) { navigator.clipboard.writeText(reportText(d.copy)).then(() => toast("Report text copied."), () => toast("Copying was blocked by the browser.")); return; }
  }
  if (t.closest("a")) return;
  const plan = t.closest("#planpick svg");
  if (plan) {
    const [x, y] = at(plan, e), id = planOf(state.draft); state.draft.plan = id;
    // Sample rooms have outlines. On a real plan only the room tag is known, so take the nearest one.
    const near = r => Math.hypot(r[2] + r[4] / 2 - x, r[3] + r[5] / 2 - y);
    const room = mine() ? proj.tags.filter(r => r[6] === id && near(r) < 120).sort((a, b) => near(a) - near(b))[0] : proj.rooms.find(([, , a, c, w, h]) => x >= a && x <= a + w && y >= c && y <= c + h);
    state.draft.pin = [x, y]; $("#planpick").innerHTML = planPick(); if (room) $("#room").value = room[0]; return setRoom(room ? room[0] : state.draft.room);
  }
  // Callout bubbles sit under the region outlines, so look through the stack for them first.
  const hits = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest("[data-go]")).filter(Boolean), g = hits.find(x => !x.classList.contains("rg")) || hits[0];
  if (g && t.closest("#main") && !adding) go(g.dataset.go);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { $("#results").hidden = true; $("#nav").classList.remove("show"); $("#pop").hidden = true; }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-go][tabindex]")) { e.preventDefault(); go(e.target.dataset.go); }
  if (e.key === "Enter" && e.target.id === "search") { const a = $("#results a"); if (a) a.click(); }
});
const at = (svg, e) => { const r = svg.getBoundingClientRect(), v = svg.viewBox.baseVal; return [Math.round((e.clientX - r.left) / r.width * v.width), Math.round((e.clientY - r.top) / r.height * v.height)]; };
let viewing = null, drag = null;
function openPage(key, page) {
  const f = files.find(x => x.key === key); if (!f) return; page = Math.max(1, Math.min(f.parsed.pages, page)); viewing = [key, page];
  const dlg = $("#page"); dlg.innerHTML = `<div class="row bar"><b>${esc(f.name)}, page ${page} of ${f.parsed.pages}</b><span class="row"><button data-step="-1" ${page < 2 ? "disabled" : ""}>Previous</button><button data-step="1" ${page >= f.parsed.pages ? "disabled" : ""}>Next</button><button data-closepage>Close</button></span></div><div class="pagebox"><p class="wait">Drawing the page…</p><img data-file="${esc(key)}" data-page="${page}" data-width="1800" alt="Page ${page} of ${esc(f.name)}"></div>`;
  if (!dlg.open) dlg.showModal();
}
function saveDetail() {
  const s = N(adding.sheet), f = files.find(x => x.key === s.file), num = $("#dn").value.trim().toUpperCase(), title = $("#dt").value.trim();
  if (!adding.box || adding.box[2] < 15 || adding.box[3] < 15) return toast("Drag a box around the detail first."); if (!num) { toast("Enter the detail number."); return $("#dn").focus(); }
  f.edits = { ...f.edits, added: [...((f.edits || {}).added || []).filter(a => !(a.page === s.page && a.num === num)), { page: s.page, num, title: title || "Detail " + num, box: adding.box }] };
  adding = null; editFile(f); const id = `${num}/${s.id}`; go(id); toast(`${id} saved and linked.`);
}
document.addEventListener("pointerdown", e => { const svg = adding && e.target.closest("#paper svg"); if (!svg) return; e.preventDefault(); drag = { svg, from: at(svg, e) }; svg.setPointerCapture(e.pointerId); });
document.addEventListener("pointermove", e => { if (!drag) return; const [x, y] = at(drag.svg, e), [a, b] = drag.from, box = [Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)]; adding.box = box; ["x", "y", "width", "height"].forEach((k, i) => $("#newbox").setAttribute(k, box[i])); });
document.addEventListener("pointerup", () => drag = null); document.addEventListener("pointercancel", () => drag = null);
["dragover", "drop"].forEach(t => document.addEventListener(t, e => { if (location.hash !== "#project-files") return; e.preventDefault(); if (t === "drop") addPdfs(e.dataTransfer.files); }));
let timer; const later = f => { clearTimeout(timer); timer = setTimeout(f, 180); };
const found = (q, f) => brain.search(q).map(f).join("") || `<p class="dim small">No match.</p>`;
document.addEventListener("input", e => {
  const t = e.target, map = { dnum: "num", dtitle: "title", dtext: "text" };
  if (t.id === "search") { $("#results").hidden = !t.value.trim(); $("#results").innerHTML = found(t.value, n => `<a href="${href(n.id)}"><b>${esc(name(n))}</b><br><span class="small dim">${esc(n.text.slice(0, 90))}</span></a>`); }
  if (t.id === "linkq") $("#linkr").innerHTML = t.value.trim() ? found(t.value, n => n.id === sel ? "" : `<div class="card"><b>${esc(name(n))}</b><p>${esc(n.text.slice(0, 90))}</p><button data-link="${esc(n.id)}">Link</button></div>`) : "";
  if (t.id === "ntext") { state.draft.text = t.value; later(() => { save(); live(); }); }
  if (t.id === "dn" && adding) adding.num = t.value; if (t.id === "dt" && adding) adding.title = t.value;
  if (map[t.id]) { state.doc[map[t.id]] = t.value; later(() => { save(); dlive(); }); }
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.id === "pdfs") { addPdfs(t.files); t.value = ""; }
  if (t.id === "which") { choose(t.value); shown = null; if (location.hash === "#overview") render(); else location.hash = "#overview"; }
  if (t.id === "plan") { state.draft.plan = t.value; state.draft.pin = null; save(); $("#planpick").innerHTML = planPick(); }
  if (t.dataset.set) {
    const f = files.find(x => x.key === t.dataset.f), k = t.dataset.set, v = t.value.trim();
    if (k === "role") f.role = v; else if (k === "date") f.date = v; else if (k.startsWith("sheet-")) { const p = t.dataset.page, all = (f.edits || {}).sheets || {}; f.edits = { ...f.edits, sheets: { ...all, [p]: { ...all[p], [k.slice(6)]: k === "sheet-id" ? v.toUpperCase() : v } } }; } else f.doc = { ...f.doc, [k]: v };
    editFile(f); if (k === "role") render(); else nav("project-files");
  }
  if (t.id === "room") { state.draft.pin = null; state.draft.plan = null; if ($("#plan")) $("#plan").value = planOf({ room: t.value }); $("#planpick").innerHTML = planPick(); setRoom(t.value); }
  if (t.id === "action") { state.draft.action = t.checked; save(); }
  if (t.id === "dtype") { state.doc.type = t.value; save(); }
  if (t.id === "photo" && t.files[0]) { const d = state.draft; try { const p = await shrink(t.files[0]); if (d !== state.draft) return; d.photo = p; if (!save()) d.photo = ""; if ($("#photobox")) $("#photobox").innerHTML = photoBox(); } catch (x) { toast("That file could not be read as a photo. Try a JPEG or PNG."); } }
});
// Floating summary when the pointer rests on part of a drawing.
if (matchMedia("(hover: hover)").matches) document.addEventListener("mousemove", e => {
  const pop = $("#pop"), g = e.target.closest && e.target.closest("#paper .rg"); if (!g) { pop.hidden = true; pop.dataset.id = ""; return; }
  if (pop.dataset.id !== g.dataset.go) {
    pop.dataset.id = g.dataset.go; const n = N(g.dataset.go), ls = brain.related(n.id).links, ch = [...new Set(revs(n.id).map(r => r.by))];
    pop.innerHTML = `<b>${esc(name(n))}</b>` + (ch.length ? `<div style="color:var(--chg)">Changed by ${esc(ch.join(", "))}</div>` : "") + `<ul>${ls.filter(l => !["area", "sheet"].includes(N(l.id).kind)).slice(0, 5).map(l => `<li>${esc(l.id)}${N(l.id).title ? ", " + esc(N(l.id).title) : ""}</li>`).join("")}</ul>`;
  }
  pop.hidden = false; pop.style.left = Math.min(e.clientX + 16, innerWidth - 300) + "px"; pop.style.top = Math.min(e.clientY + 16, innerHeight - pop.offsetHeight - 8) + "px";
});
(async () => {
  let which = "sample"; try { which = localStorage.getItem("project-brain-which") || which; } catch (e) {}
  try { files = await Files.all(); } catch (e) {}
  choose(which); render();
})();
}
