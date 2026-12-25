/* Opens PDFs in the browser with pdf.js, keeps them in this browser's IndexedDB, and draws pages as images.
   Nothing here sends a file anywhere. */
const Files = (() => {
  let lib, dbp;
  const base = new URL("vendor/pdfjs/", document.baseURI).href;
  const pdfjs = () => lib = lib || import(base + "pdf.min.mjs").then(m => { m.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs"; return m; }).catch(e => { lib = null; throw new Error(location.protocol === "file:" ? "PDFs can't be opened when the page runs straight from a folder. Start it with a local web server, as the README describes." : "The PDF reader could not load. Check the connection and try again."); });
  const open = async data => { const m = await pdfjs(); return m.getDocument({ data, verbosity: 0, wasmUrl: base + "wasm/", standardFontDataUrl: base + "standard_fonts/", isEvalSupported: false }).promise; };

  const db = () => dbp = dbp || new Promise((ok, no) => { const r = indexedDB.open("project-brain", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("files", { keyPath: "key" }); r.result.createObjectStore("blobs"); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; });
  const tx = async (stores, mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(stores, mode); let out; const r = f(t); if (r) r.onsuccess = () => out = r.result; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error); }); };
  const all = () => tx(["files"], "readonly", t => t.objectStore("files").getAll());
  const put = rec => tx(["files"], "readwrite", t => { t.objectStore("files").put(rec); });
  const add = (rec, blob) => tx(["files", "blobs"], "readwrite", t => { t.objectStore("files").put(rec); t.objectStore("blobs").put(blob, rec.key); });
  const remove = key => { drop(key); return tx(["files", "blobs"], "readwrite", t => { t.objectStore("files").delete(key); t.objectStore("blobs").delete(key); }); };

  async function read(file, progress) {
    const m = await pdfjs(); let doc;
    try { doc = await open(new Uint8Array(await file.arrayBuffer())); }
    catch (e) { throw new Error(e.name === "PasswordException" ? "This PDF needs a password. Save a copy without one and add that." : e.name === "InvalidPDFException" ? "This file is not a readable PDF." : e.message); }
    try {
      const pages = [];
      for (let i = 1; i <= doc.numPages; i++) {
        progress(i, doc.numPages);
        const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), c = await p.getTextContent();
        pages.push({ n: i, w: v.width, h: v.height, items: c.items.filter(x => x.str && x.str.trim()).map(x => { const t = m.Util.transform(v.transform, x.transform);
          return { s: x.str, x: t[4], y: t[5], w: x.width, h: Math.hypot(t[2], t[3]), a: Math.round(Math.atan2(t[1], t[0]) * 180 / Math.PI) }; }) });
        p.cleanup();
      }
      return Parse.file(pages, file.name);
    } finally { doc.loadingTask.destroy(); }
  }

  // Page images, drawn one at a time and kept for a while.
  const docs = new Map(), shots = new Map(); let queue = Promise.resolve();
  function drop(key) { if (docs.has(key)) { docs.get(key).then(d => d.loadingTask.destroy(), () => {}); docs.delete(key); } [...shots].forEach(([k, v]) => { if (k.startsWith(key + "|")) { v.then(u => URL.revokeObjectURL(u), () => {}); shots.delete(k); } }); }
  function doc(key) {
    if (!docs.has(key)) docs.set(key, tx(["blobs"], "readonly", t => t.objectStore("blobs").get(key)).then(async b => { if (!b) throw new Error("The PDF is no longer stored in this browser."); return open(new Uint8Array(await b.arrayBuffer())); }).catch(e => { docs.delete(key); throw e; }));
    return docs.get(key);
  }
  function image(key, page, width) {
    const k = `${key}|${page}|${width}`;
    if (!shots.has(k)) {
      const job = queue.then(async () => {
        const p = await (await doc(key)).getPage(page), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: width / v1.width }), c = document.createElement("canvas");
        c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvas: c, viewport: v }).promise; p.cleanup();
        const b = await new Promise(r => c.toBlob(r, "image/png")); c.width = c.height = 0; if (!b) throw new Error("This page is too large to draw here."); return URL.createObjectURL(b);
      });
      queue = job.catch(() => {}); job.catch(() => shots.delete(k)); shots.set(k, job);
      if (shots.size > 30) { const [old, v] = shots.entries().next().value; shots.delete(old); v.then(u => setTimeout(() => URL.revokeObjectURL(u), 60000), () => {}); }
    }
    return shots.get(k);
  }
  return { all, put, add, remove, read, image };
})();
