/* Draws the sample sheets as SVG. In the real tool these become images of the uploaded PDF pages;
   the regions (boxes with ids) stay the same. */
const Sheets = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const L = (a, b, c, d, w = 1.5, x = "") => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#222" stroke-width="${w}" ${x}/>`;
  const R = (x, y, w, h, f = "none", s = 1.5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="#222" stroke-width="${s}"/>`;
  const T = (x, y, t, s = 12, a = "start", b = 400) => `<text x="${x}" y="${y}" font-size="${s}" text-anchor="${a}" font-weight="${b}" fill="#222">${esc(t)}</text>`;
  const P = (d, f = "none", w = 1.5) => `<path d="${d}" fill="${f}" stroke="#222" stroke-width="${w}"/>`;
  const DASH = 'stroke-dasharray="7 5"';
  const bubble = (x, y, id) => { const [n, s] = id.split("/");
    return `<g data-go="${id}" class="bubble"><circle cx="${x}" cy="${y}" r="19" fill="#fff" stroke="#222" stroke-width="1.5"/>${L(x - 19, y, x + 19, y)}${T(x, y - 5, n, 12, "middle", 700)}${T(x, y + 12, s, 9, "middle")}</g>`; };
  const frame = (id, title) => R(8, 8, 1184, 784, "none", 2) + L(8, 748, 1192, 748, 2) + T(24, 777, DATA.project, 14) + T(960, 777, title, 14, "end") + T(1176, 779, id, 22, "end", 700);
  const wrap = (t, n) => t.split(" ").reduce((a, w) => { const l = a[a.length - 1]; if ((l + " " + w).trim().length <= n) a[a.length - 1] = (l + " " + w).trim(); else a.push(w); return a; }, [""]);

  // Line work for each detail, drawn in a 380 x 355 box.
  const ART = {
    "1/A-501": R(20, 215, 130, 105, "#ddd") + R(28, 208, 114, 7, "#fff") + P("M30 208V200M30 208H140V186", "none", 3) + R(64, 160, 62, 40, "#fff", 2) + R(70, 166, 22, 28) + R(98, 166, 22, 28) + R(88, 30, 5, 130, "#e8f1f6") + R(98, 30, 5, 130, "#e8f1f6") + P("M40 216V318", "none", 4) + `<circle cx="48" cy="204" r="5" fill="#999"/><circle cx="142" cy="204" r="5" fill="#999"/>`,
    "2/A-501": P("M40 30V122H30", "none", 3) + P("M52 36H140V44H100V100H140V108H52V100H92V44H52Z", "#bbb") + P("M36 126H120V134", "none", 3) + `<circle cx="62" cy="142" r="6" fill="#999"/>` + R(64, 150, 62, 40, "#fff", 2) + R(88, 190, 5, 135, "#e8f1f6") + R(98, 190, 5, 135, "#e8f1f6"),
    "3/A-501": R(20, 70, 60, 200, "#ddd") + R(80, 90, 12, 160, "#e6d3b1") + P("M20 66H94V254", "none", 4) + `<circle cx="104" cy="120" r="7" fill="#999"/><circle cx="104" cy="220" r="7" fill="#999"/>` + R(114, 110, 46, 120, "#fff", 2) + R(98, 160, 14, 16, "#e6d3b1") + L(60, 168, 126, 168, 3) + R(160, 160, 40, 6, "#e8f1f6") + R(160, 172, 40, 6, "#e8f1f6"),
    "4/A-501": P("M44 92V62L148 74V96", "none", 4) + P("M50 104V80", "none", 3) + R(56, 84, 82, 12, "#e6d3b1") + R(56, 96, 82, 14, "#e6d3b1") + R(56, 110, 82, 212, "#ddd") + P("M140 100V240H204", "none", 4) + P("M140 322V252L204 246V322Z", "#f7efd0"),
    "5/A-501": P("M16 236L78 230V320H16Z", "#eee") + R(78, 230, 126, 90, "#ddd") + P("M76 230L84 216H112L120 230Z", "#bbb") + R(86, 30, 22, 158, "#fff", 2) + L(90, 188, 90, 214, 3) + L(104, 188, 104, 214, 3) + R(136, 230, 66, 8, "#888"),
    "6/A-501": P("M16 176L52 196H82L104 190L204 170V240H16Z", "#f7efd0") + P("M16 174L52 194H82L104 188L204 168", "none", 4) + P("M50 192V166Q67 140 84 166V192Z", "#ccc") + R(58, 196, 18, 124, "#fff") + R(126, 134, 22, 186, "#fff") + P("M122 134Q137 112 152 134Z", "#ccc") + R(16, 240, 190, 14, "#ddd")
  };
  function detail(r) {
    const [x, y] = r.box; let ny = 50, s = `<g transform="translate(${x} ${y})">` + R(0, 0, 380, 355, "none", 1) + ART[r.id];
    r.notes.forEach(([t, tx, ty]) => { const ls = wrap(t, 25);
      s += L(212, ny - 4, tx, ty, .8) + `<circle cx="${tx}" cy="${ty}" r="2.5" fill="#222"/>` + ls.map((l, i) => T(217, ny + i * 14, l, 12)).join(""); ny += ls.length * 14 + 10; });
    const n = r.id.split("/")[0];
    return s + `<circle cx="22" cy="338" r="12" fill="#fff" stroke="#222"/>` + T(22, 342, n, 12, "middle", 700) + T(42, 342, r.title, 14, "start", 700) + "</g>";
  }

  const glass = (x, w, y = 632) => `<rect x="${x}" y="${y}" width="${w}" height="16" fill="#fff"/>` + L(x, y + 5, x + w, y + 5) + L(x, y + 11, x + w, y + 11);
  const ROWH = 64, ROWY = 150;
  const DRAW = {
    "A-101": () => {
      let s = R(150, 120, 900, 520, "none", 9);
      DATA.rooms.forEach(([id, t, x, y, w, h]) => s += R(x, y, w, h, "none", 4) + T(x + w / 2, y + h / 2 - 6, t, 16, "middle", 700) + T(x + w / 2, y + h / 2 + 14, id.slice(5), 14, "middle"));
      s += glass(190, 250) + glass(690, 320) + glass(500, 40) + glass(590, 40) + `<rect x="540" y="630" width="50" height="20" fill="#fff"/>` + P("M540 640V668A28 28 0 0 0 565 640A28 28 0 0 0 590 668V640", "none", 1.5) + `<text x="565" y="690" font-size="12" text-anchor="middle" data-go="Door 101A">101A</text>`;
      s += `<rect x="540" y="416" width="50" height="8" fill="#fff"/>` + T(565, 412, "101B", 11, "middle") + `<rect x="800" y="316" width="36" height="8" fill="#fff"/>` + T(818, 312, "104A", 11, "middle");
      s += L(240, 60, 240, 720, 1, 'stroke-dasharray="16 5 4 5"') + bubble(240, 60, "1/A-301") + bubble(350, 700, "1/A-501") + L(350, 681, 350, 648) + bubble(640, 700, "5/A-501") + L(624, 690, 592, 655) + bubble(850, 700, "1/A-201") + bubble(100, 200, "4/A-501") + L(119, 200, 146, 200) + bubble(700, 230, "6/A-501") + `<circle cx="750" cy="230" r="8" fill="none" stroke="#222"/>` + L(719, 230, 742, 230);
      return s;
    },
    "A-201": () => {
      let s = L(40, 600, 1160, 600, 4) + R(100, 220, 1000, 380, "#f3f3f3", 2) + R(92, 206, 1016, 16, "#ccc", 2);
      for (let y = 250; y < 600; y += 30) s += L(100, y, 1100, y, .3);
      const store = (x, w, n) => { let g = R(x, 330, w, 258, "#e8f1f6", 3); for (let i = 1; i < n; i++) g += L(x + w * i / n, 330, x + w * i / n, 588, 3); return g + L(x, 400, x + w, 400, 3); };
      s += store(145, 280, 4) + store(480, 170, 4) + store(700, 350, 5) + R(522, 400, 42, 200, "#fff", 3) + R(564, 400, 42, 200, "#fff", 3) + L(556, 490, 556, 520, 3) + L(572, 490, 572, 520, 3);
      s += bubble(300, 130, "4/A-501") + L(300, 149, 300, 206) + bubble(285, 665, "1/A-501") + L(285, 646, 285, 590) + bubble(670, 285, "2/A-501") + L(686, 296, 710, 328) + bubble(450, 285, "3/A-501") + L(442, 303, 427, 350) + bubble(565, 665, "5/A-501") + L(565, 646, 565, 602);
      return s + T(720, 150, "Prefinished metal coping", 14) + L(716, 146, 650, 208, 1) + T(800, 300, "Aluminum storefront, typical", 14) + T(40, 730, "1   South elevation", 16, "start", 700);
    },
    "A-301": () => bubble(200, 90, "4/A-501") + L(219, 90, 420, 90) + bubble(200, 330, "2/A-501") + L(219, 330, 420, 330) + bubble(200, 560, "1/A-501") + L(219, 560, 420, 560) + bubble(720, 110, "6/A-501") + L(720, 129, 720, 172) +
      R(440, 70, 46, 262, "#ddd", 2) + R(430, 58, 66, 14, "#ccc", 2) + P("M486 196L1000 170V206H486Z", "#f7efd0", 2) + P("M488 100V194L1000 168", "none", 5) + R(486, 206, 514, 14, "#ddd") + P("M486 226H1000V234H486Z M486 268H1000V276H486Z", "#bbb") + L(740, 234, 740, 268, 4) +
      R(440, 332, 40, 20, "#fff", 2) + R(455, 352, 6, 188, "#e8f1f6") + R(464, 352, 6, 188, "#e8f1f6") + R(440, 540, 40, 20, "#fff", 2) + R(436, 562, 50, 118, "#ddd", 2) + P("M486 600H1000V622H486Z", "#ddd", 2) + L(300, 612, 436, 604, 3) + L(500, 330, 1000, 330, 1, DASH) +
      T(760, 160, "TPO roof membrane over tapered insulation", 14) + T(720, 480, "Children's room 103", 18, "middle", 700) + T(720, 322, "Ceiling", 12) + T(40, 730, "1   Wall section at storefront", 16, "start", 700),
    "A-601": () => {
      const cols = [[40, "Door"], [170, "Location"], [420, "Description"]]; let s = T(40, 70, "Door schedule", 22, "start", 700) + cols.map(([x, t]) => T(x, 130, t, 14, "start", 700)).join("") + L(30, 146, 1170, 146, 2);
      DATA.regions.filter(r => r.sheet).forEach(r => { const y = ROWY + r.row * ROWH, d = r.text.replace(/^Room \d+\. /, "");
        s += T(40, y + 38, r.id.slice(5), 16, "start", 700) + T(170, y + 38, r.title, 14) + wrap(d, 100).map((l, i, a) => T(420, y + (a.length > 1 ? 28 : 38) + i * 18, l, 14)).join("") + L(30, y + ROWH, 1170, y + ROWH, .7); });
      return s;
    }
  };
  const inner = id => (DRAW[id] ? DRAW[id]() : DATA.regions.filter(r => r.id.endsWith("/" + id)).map(detail).join("")) + frame(id, DATA.sheets.find(s => s[0] === id)[1]);
  const box = r => r.sheet ? [30, ROWY + r.row * ROWH, 1140, ROWH] : r.box;
  const view = (id, over = "", vb = [0, 0, 1200, 800], cls = "sheet") =>
    `<svg class="${cls}" viewBox="${vb.join(" ")}" role="img" aria-label="Sheet ${id}" font-family="Arial, Helvetica, sans-serif"><rect width="1200" height="800" fill="#fff"/>${inner(id)}${over}</svg>`;
  const crop = r => { const [x, y, w, h] = box(r); return view(r.parent, "", [x, y, w, h], "crop").replace("<svg ", `<svg style="aspect-ratio:${w}/${h};width:min(100%,${Math.round(240 * w / h)}px)" `); };
  return { view, crop, box, esc };
})();
