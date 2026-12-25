{
const $ = s => document.querySelector(s), esc = Sheets.esc, KEY = "project-brain-v1";
const slug = id => id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };
const nice = d => d ? new Date(d + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
const blank = () => ({ id: null, text: "", room: "", pin: null, photo: "", refs: [], action: false });

let state = { docs: [], notes: [], links: {}, resolved: {}, draft: blank(), doc: { type: "RFI", num: "", title: "", text: "" } };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
let brain, sel = null, zoom = 1, expanded = new Set();
const rebuild = () => { brain = Engine.build(DATA, state); brain.nodes.forEach(n => { if (state.resolved[n.id]) n.status = state.resolved[n.id]; }); };
rebuild();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch (e) { toast("This browser is out of storage, so the last change was not saved. Try removing a photo."); return false; }
}
function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4500); }
const N = id => brain.nodes.get(id);
const name = n => n.kind === "spec" ? n.id : n.id + (n.title ? "  " + n.title : "");
const href = id => "#" + slug(id);
const link = (id, t) => `<a href="${href(id)}">${esc(t || id)}</a>`;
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
const revBox = id => revs(id).map(r => `<div class="chgbox"><b>${link(r.by)} changed this</b> <span class="small dim">${nice(r.date)}</span>` +
  (r.now ? `<p><del>${esc(r.was)}</del></p><p>${esc(r.now)}</p>` : `<p>Check this document for the change.</p>`) + `</div>`).join("");

/* ---------- related panel ---------- */
const WHY = { cited: () => "Named in the text", yours: () => "Confirmed by you", suggested: l => "Suggested: both mention " + l.why.join(", ") };
function card(l, opt = {}) {
  const n = N(l.id), body = n.kind === "drawing" && !n.sheet ? Sheets.crop(n) : n.kind === "area" || n.kind === "section" || n.kind === "sheet" ? "" :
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
    (n.kind === "area" || n.kind === "drawing" ? `<button data-noteat="${esc(sel)}">Add a field note here</button>` : "") +
    (links.length ? grouped(links) : `<p>Nothing is linked yet. Search below to add a link.</p>`) +
    `<h3><label for="linkq" style="margin:0">Link something else</label></h3><input id="linkq" type="search" placeholder="Search by number or words" autocomplete="off"><div id="linkr"></div>` +
    (hidden.length ? `<h3>Marked not related <span class="dim">${hidden.length}</span></h3>` + hidden.map(l => `<div class="row small">${link(l.id)}<button class="link" data-undo="${esc(l.id)}" data-from="${esc(l.from)}">Restore</button></div>`).join("") : "");
}

/* ---------- views ---------- */
const head = (n, extra = "") => `<h1>${esc(name(n))}</h1><div class="row">${n.date ? `<span class="small dim">${nice(n.date)}</span>` : ""}${statusChip(n)}${revChip(n.id)}${extra}</div>`;

function sheetView(sheet) {
  const kids = sheet.children.map(N), pins = sheet.id === "A-101" ? [...brain.nodes.values()].filter(n => n.kind === "note" && n.pin) : [];
  const over = kids.map(r => {
    const [x, y, w, h] = r.kind === "area" ? r.box : Sheets.box(r), c = brain.related(r.id).links.filter(l => N(l.id).kind !== "area").length;
    const by = [...new Set(revs(r.id).map(v => v.by))].join(", "), bx = x + w - 34, bw = by.length * 8 + 16;
    return `<g class="rg ${r.id === sel ? "on" : ""}" data-go="${esc(r.id)}" tabindex="0" role="button" aria-label="${esc(name(r))}, ${c} related items"><rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/>` +
      `<rect x="${bx}" y="${y + 5}" width="29" height="22" rx="4" fill="#0b57c2"/><text x="${bx + 14.5}" y="${y + 21}" font-size="14" font-weight="700" text-anchor="middle" fill="#fff">${c}</text>` +
      (by ? `<rect x="${bx - bw - 5}" y="${y + 5}" width="${bw}" height="22" rx="4" fill="#b3261e"/><text x="${bx - bw / 2 - 5}" y="${y + 21}" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">${esc(by)}</text>` : "") + `</g>`;
  }).join("") + pins.map(pinMark).join("");
  return `<h1>${esc(name(sheet))}</h1><div class="row"><span class="small dim">Select an outlined area to see what is related. Numbers count linked items.</span></div>
    <div class="row" style="margin-top:8px"><button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="0">Fit</button></div>
    <div class="sheetwrap" tabindex="0" aria-label="Drawing sheet"><div id="paper">${Sheets.view(sheet.id, over)}</div></div>`;
}
const pinMark = n => `<g data-go="${esc(n.id)}" class="bubble"><circle cx="${n.pin[0]}" cy="${n.pin[1]}" r="13" fill="${n.status === "Resolved" ? "#5a6066" : "#b3261e"}" stroke="#fff" stroke-width="2"/><text x="${n.pin[0]}" y="${n.pin[1] + 5}" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">${+n.id.slice(3)}</text><title>${esc(n.id + " " + n.title)}</title></g>`;

const sectionView = s => `<h1>${esc(s.id)}  ${esc(s.title)}</h1><p class="small dim">Select a paragraph to see the drawings and RFIs that go with it.</p>` +
  [["1", "Part 1  General"], ["2", "Part 2  Products"], ["3", "Part 3  Execution"]].map(([p, t]) => {
    const ps = s.children.map(N).filter(c => c.num[0] === p);
    return ps.length ? `<h2>${t}</h2>` + ps.map(c => `<div class="para ${c.id === sel ? "on" : ""}" data-go="${esc(c.id)}" tabindex="0" role="button"><span class="num">${c.num}</span><span>${rich(c.text)}</span>${revBox(c.id)}</div>`).join("") : "";
  }).join("");

function docView(n) {
  const mine = state.docs.some(d => d.id === n.id) || state.notes.some(d => d.id === n.id);
  let h = head(n, n.room ? `<span class="small">${link(n.room, n.room + " " + N(n.room).title)}</span>` : "");
  if (n.kind === "note") h += n.photo ? `<img class="photo" src="${esc(n.photo)}" alt="Photo for ${esc(n.id)}">` : "";
  h += `<h2>${n.kind === "rfi" ? "Question" : n.kind === "note" ? "Observation" : "Contents"}</h2><p style="white-space:pre-wrap">${rich(n.text)}</p>`;
  if (n.answer) h += `<h2>Answer</h2><p>${rich(n.answer)}</p>`;
  if (n.changes) h += `<h2>What it changes</h2>` + n.changes.map(c => `<div class="chgbox"><b>${link(c[0])}</b><p><del>${esc(c[1])}</del></p><p>${esc(c[2])}</p></div>`).join("");
  if (n.kind === "rfi" && !n.answer) {
    const ls = brain.related(n.id).links, spot = k => ls.find(l => N(l.id).kind === k), pick = [spot("drawing"), spot("spec")].filter(Boolean);
    if (pick.length) h += `<h2>Start looking here</h2><div class="grid">${pick.map(l => card(l)).join("")}</div>`;
  }
  if (n.kind === "note") {
    if (n.pin) h += `<h2>Location</h2><div class="sheetwrap" style="max-width:640px">${Sheets.view("A-101", pinMark(n))}</div>`;
    h += `<div class="row"><button data-toggle="${esc(n.id)}">${n.status === "Resolved" ? "Reopen" : "Mark resolved"}</button>${mine ? `<button data-edit="${esc(n.id)}">Edit</button>` : ""}</div>`;
  }
  if (mine) h += `<p style="margin-top:16px"><button data-del="${esc(n.id)}">Delete ${esc(n.id)}</button></p>`;
  return h;
}

function overview() {
  const all = [...brain.nodes.values()], openRfi = all.filter(n => n.kind === "rfi" && n.status === "Open"), notes = all.filter(n => n.kind === "note" && n.status !== "Resolved"), ch = all.filter(n => n.kind === "change").sort((a, b) => a.date < b.date ? 1 : -1);
  const li = n => { const c = brain.related(n.id).links.length; return `<div class="card"><a href="${href(n.id)}">${esc(name(n))}</a><p>${esc(n.text.slice(0, 150))}${n.text.length > 150 ? "…" : ""}</p><span class="small dim">${nice(n.date)}, ${c} related items</span></div>`; };
  return `<h1>${esc(DATA.project)}</h1><p class="dim">Made-up documents for testing how drawings, specs, RFIs, changes, and field notes link together.</p>
    <div class="row"><a class="btn" href="#a-501">Open the detail sheet</a><a class="btn" href="#rfi-019">Open the sealant RFI</a><a class="btn" href="#add-document">Add a document</a><a class="btn" href="#field-report">Field report</a></div>
    <h2>RFIs waiting for an answer</h2><div class="grid">${openRfi.map(li).join("") || "<p>None open.</p>"}</div>
    <h2>Open field notes</h2><div class="grid">${notes.map(li).join("") || "<p>None open.</p>"}</div>
    <h2>Changes since the original set</h2><div class="grid">${ch.map(li).join("")}</div>
    <p style="margin-top:32px"><button data-reset>Reset the prototype</button></p>`;
}

/* ---------- field note ---------- */
function fieldView() {
  const d = state.draft;
  return `<div class="field"><h1>${d.id ? "Edit " + esc(d.id) : "New field note"}</h1>
    <label for="photo">Photo</label><input id="photo" type="file" accept="image/*"><div id="photobox">${photoBox()}</div>
    <label for="room">Area</label><select id="room"><option value="">Choose an area, or tap the plan</option>${DATA.rooms.map(r => `<option value="${r[0]}" ${d.room === r[0] ? "selected" : ""}>${r[0]} ${esc(r[1])}</option>`).join("")}</select>
    <details ${d.pin ? "open" : ""} style="margin-top:8px"><summary style="min-height:44px;padding:10px 0;cursor:pointer">Place on the plan</summary><div class="sheetwrap" id="planpick">${planPick()}</div></details>
    <label for="ntext">What do you see?</label><textarea id="ntext" placeholder="Start typing. Related specs, details, and RFIs appear below.">${esc(d.text)}</textarea>
    <label class="check"><input type="checkbox" id="action" ${d.action ? "checked" : ""}>Needs action from the contractor</label>
    <div class="row"><button class="primary" data-savenote>Save field note</button><button data-clearnote>${d.id ? "Cancel" : "Clear"}</button></div>
    <div id="live"></div></div>`;
}
const photoBox = () => state.draft.photo ? `<img class="photo" src="${esc(state.draft.photo)}" alt="Photo for this note"><button data-rmphoto>Remove photo</button>` : "";
const planPick = () => { const d = state.draft; return Sheets.view("A-101", d.pin ? `<circle cx="${d.pin[0]}" cy="${d.pin[1]}" r="16" fill="#b3261e" stroke="#fff" stroke-width="3"/>` : ""); };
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
  const note = { id: d.id || nextId(), type: "Field note", title, date: old ? old.date : today(), status: old ? old.status : d.action ? "Open" : "Recorded", action: d.action, room: d.room, pin: d.pin, photo: d.photo, text: d.text.trim(), refs: d.refs };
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
const reportText = date => `FIELD REPORT\n${DATA.project}\n${nice(date)}\n\n` + reportNotes().filter(n => n.date === date).reverse().map((n, i) =>
  `${i + 1}. ${n.room ? n.room + " " + N(n.room).title : "Location not given"} (${n.id}, ${n.status})\n${n.text}` + (n.refs && n.refs.length ? `\nReferences: ${n.refs.join("; ")}` : "")).join("\n\n");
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
  $("#nav").innerHTML = sec("Drawings", by("sheet"), 1) + sec("Specifications", by("section")) + sec("RFIs", by("rfi").reverse(), 1) + sec("Contract changes", by("change").sort((a, b) => a.date < b.date ? 1 : -1)) + sec("Submittals", by("submittal")) + sec("Field notes", by("note").reverse()) + sec("Areas", by("area")) + (by("doc").length ? sec("Other documents", by("doc")) : "") + `<a href="#field-report">Field reports</a><a href="#add-document">Add a document</a>`;
}
let shown = null;
function render() {
  const h = location.hash.slice(1), n = [...brain.nodes.values()].find(x => slug(x.id) === h), host = n && n.parent ? N(n.parent) : n, main = $("#main");
  const page = host ? host.id : h, keep = page === shown, old = $(".sheetwrap"), pos = keep && old ? [old.scrollLeft, old.scrollTop] : null, y = main.scrollTop, sy = $("#shell").scrollTop;
  sel = n ? n.id : null; if (!keep) { zoom = 1; expanded.clear(); }
  main.innerHTML = !n ? (h === "new-field-note" ? fieldView() : h === "add-document" ? addView() : h === "field-report" ? reportView() : overview()) :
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
      else state = { docs: [], notes: [], links: {}, resolved: {}, draft: blank(), doc: { type: "RFI", num: "", title: "", text: "" } };
      save(); rebuild(); location.hash = "#overview"; return render();
    }
    if (d.copy) { navigator.clipboard.writeText(reportText(d.copy)).then(() => toast("Report text copied."), () => toast("Copying was blocked by the browser.")); return; }
  }
  if (t.closest("a")) return;
  const plan = t.closest("#planpick svg");
  if (plan) {
    const r = plan.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 1200), y = Math.round((e.clientY - r.top) / r.height * 800);
    const room = DATA.rooms.find(([, , a, c, w, h]) => x >= a && x <= a + w && y >= c && y <= c + h);
    state.draft.pin = [x, y]; $("#planpick").innerHTML = planPick(); if (room) $("#room").value = room[0]; return setRoom(room ? room[0] : state.draft.room);
  }
  // Callout bubbles sit under the region outlines, so look through the stack for them first.
  const hits = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest("[data-go]")).filter(Boolean), g = hits.find(x => !x.classList.contains("rg")) || hits[0];
  if (g && t.closest("#main")) go(g.dataset.go);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { $("#results").hidden = true; $("#nav").classList.remove("show"); $("#pop").hidden = true; }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-go][tabindex]")) { e.preventDefault(); go(e.target.dataset.go); }
  if (e.key === "Enter" && e.target.id === "search") { const a = $("#results a"); if (a) a.click(); }
});
let timer; const later = f => { clearTimeout(timer); timer = setTimeout(f, 180); };
const found = (q, f) => brain.search(q).map(f).join("") || `<p class="dim small">No match.</p>`;
document.addEventListener("input", e => {
  const t = e.target, map = { dnum: "num", dtitle: "title", dtext: "text" };
  if (t.id === "search") { $("#results").hidden = !t.value.trim(); $("#results").innerHTML = found(t.value, n => `<a href="${href(n.id)}"><b>${esc(name(n))}</b><br><span class="small dim">${esc(n.text.slice(0, 90))}</span></a>`); }
  if (t.id === "linkq") $("#linkr").innerHTML = t.value.trim() ? found(t.value, n => n.id === sel ? "" : `<div class="card"><b>${esc(name(n))}</b><p>${esc(n.text.slice(0, 90))}</p><button data-link="${esc(n.id)}">Link</button></div>`) : "";
  if (t.id === "ntext") { state.draft.text = t.value; later(() => { save(); live(); }); }
  if (map[t.id]) { state.doc[map[t.id]] = t.value; later(() => { save(); dlive(); }); }
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.id === "room") { state.draft.pin = null; $("#planpick").innerHTML = planPick(); setRoom(t.value); }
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
render();
}
