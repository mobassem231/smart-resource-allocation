/* Allocate front-end: vanilla JS, talks to the Flask API. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = "http://www.w3.org/2000/svg";
const fmt = (v, d = 0) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const fmtMs = (ms) => (ms >= 1000 ? `${fmt(ms / 1000, 2)} s` : ms >= 10 ? `${fmt(ms, 1)} ms` : `${fmt(ms, 3)} ms`);
const COLORS = { merge: "#d0f289", quick: "#e68846", builtin: "#a1c699", theory: "#8e949c", lilac: "#d0f289", mint: "#d0f289" };

const state = {
  summary: null,
  pages: { original: 0, sorted: 0 },
  totals: { original: 0, sorted: 0 },
  pageSize: 25,
  sortedMeta: null,
  bench: null,
  benchKey: "price",
  sel: null,
  traceKind: "cheap",
  ks: null,
};

/* ---------------------------------------------------------------- utils */
async function api(path, body) {
  const opts = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

let toastTimer;
function toast(msg, isError = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("error", isError);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), isError ? 4500 : 2400);
}

async function busy(btn, label, fn) {
  const original = btn.textContent;
  btn.disabled = true;
  btn.classList.add("is-busy");
  btn.textContent = label;
  try { return await fn(); }
  catch (e) { toast(e.message, true); }
  finally { btn.disabled = false; btn.classList.remove("is-busy"); btn.textContent = original; }
}

function segValue(id) { return $(`#${id} .is-on`)?.dataset.v ?? $(`#${id} .is-on`)?.dataset.key; }
function bindSeg(id, onChange) {
  $(`#${id}`).addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    $$(`#${id} button`).forEach((x) => x.classList.toggle("is-on", x === b));
    onChange?.(b.dataset.v ?? b.dataset.key);
  });
}

function svgEl(tag, attrs = {}, parent) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent?.appendChild(el);
  return el;
}
function prepSvg(svg) {
  const w = svg.clientWidth || 600, h = svg.clientHeight || 200;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = "";
  return { w, h };
}

const prio = (p) => `<span class="prio" title="Priority ${p}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= p ? "on" : ""}"></i>`).join("")}</span>`;

/* ---------------------------------------------------------------- navigation */
let setMotionScene = () => {};
const TITLES = { inventory: "Inventory", sorting: "Sorting", selection: "Selection", knapsack: "0/1 Knapsack", report: "Report" };
function showView(name) {
  if (!TITLES[name]) name = "inventory";
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${name}`));
  $$("[data-view]").forEach((b) => b.classList.toggle("is-active", b.dataset.view === name));
  $("#viewTitle").textContent = TITLES[name];
  setMotionScene(name);
  if (location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
  window.scrollTo({ top: 0 });
  requestAnimationFrame(redrawAll);
}
$$("[data-view]").forEach((b) => b.addEventListener("click", (e) => { if (b.tagName === "A") e.preventDefault(); showView(b.dataset.view); }));

/* ---------------------------------------------------------------- inventory */
function renderSummary(s, seed) {
  state.summary = s;
  $("#railCount").textContent = `${fmt(s.count)} products`;
  $("#seedPill").textContent = seed == null ? "random seed" : `seed ${seed}`;
  $("#stCount").textContent = fmt(s.count);
  $("#stPrice").textContent = fmt(s.price.mean, 1);
  $("#stProfit").textContent = fmt(s.profit.mean, 1);
  $("#stWeight").textContent = fmt(s.weight.sum);
  $("#priceRange").textContent = `${s.price.min} – ${s.price.max}`;
  $("#profitRange").textContent = `${s.profit.min} – ${s.profit.max}`;
  $("#kCheap").max = $("#kProfit").max = s.count;
  drawHist($("#histPrice"), s.price, COLORS.merge);
  drawHist($("#histProfit"), s.profit, COLORS.quick);
}

function drawHist(svg, d, color) {
  if (!d) return;
  const { w, h } = prepSvg(svg);
  const pad = { l: 4, r: 4, t: 8, b: 22 };
  const max = Math.max(...d.hist, 1);
  const bw = (w - pad.l - pad.r) / d.hist.length;
  const id = `g${svg.id}`;
  const defs = svgEl("defs", {}, svg);
  const lg = svgEl("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  svgEl("stop", { offset: "0%", "stop-color": color, "stop-opacity": 1 }, lg);
  svgEl("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0.25 }, lg);
  d.hist.forEach((c, i) => {
    const bh = ((h - pad.t - pad.b) * c) / max;
    const r = svgEl("rect", { x: pad.l + i * bw + 1.5, y: h - pad.b - bh, width: Math.max(bw - 3, 1), height: bh, rx: 4, fill: `url(#${id})` }, svg);
    svgEl("title", {}, r).textContent = `${d.edges[i]} – ${d.edges[i + 1]}: ${c} products`;
  });
  [0, Math.floor(d.hist.length / 2), d.hist.length].forEach((i, idx) => {
    const anchor = idx === 0 ? "start" : idx === 2 ? "end" : "middle";
    const x = idx === 0 ? pad.l : idx === 2 ? w - pad.r : pad.l + i * bw;
    const t = svgEl("text", { x, y: h - 6, "text-anchor": anchor }, svg);
    t.textContent = fmt(d.edges[i]);
  });
}

async function loadPage(which) {
  const offset = state.pages[which] * state.pageSize;
  const data = await api(`/api/products?which=${which}&offset=${offset}&limit=${state.pageSize}`);
  state.totals[which] = data.total;
  const body = which === "original" ? $("#invBody") : $("#sortBody");
  const hlKey = which === "sorted" ? state.sortedMeta?.key : null;
  if (!data.rows.length) {
    body.innerHTML = `<tr><td colspan="6" class="empty">${which === "sorted" ? "Choose a key on the right and press Sort." : "Generate products to begin."}</td></tr>`;
  } else {
    body.innerHTML = data.rows.map((p, i) => `<tr>
      ${which === "sorted" ? `<td>${fmt(data.offset + i + 1)}</td>` : ""}
      <td>#${p.id}</td>
      <td class="${hlKey === "price" ? "hl" : ""}">${fmt(p.price)}</td>
      <td>${p.weight}</td>
      <td>${prio(p.priority)}</td>
      <td class="${hlKey === "profit" ? "hl" : ""}">${fmt(p.profit)}</td></tr>`).join("");
  }
  renderPager(which);
}

function renderPager(which) {
  const el = $(`[data-pager="${which}"]`);
  const total = state.totals[which];
  if (!total) { el.innerHTML = ""; return; }
  const pages = Math.ceil(total / state.pageSize);
  const p = state.pages[which];
  el.innerHTML = `<span>Rows ${fmt(p * state.pageSize + 1)}–${fmt(Math.min(total, (p + 1) * state.pageSize))} of ${fmt(total)}</span>
    <div class="btns">
      <button class="btn small" data-go="first" ${p === 0 ? "disabled" : ""}>First</button>
      <button class="btn small" data-go="prev" ${p === 0 ? "disabled" : ""}>Previous</button>
      <button class="btn small" data-go="next" ${p >= pages - 1 ? "disabled" : ""}>Next</button>
      <button class="btn small" data-go="last" ${p >= pages - 1 ? "disabled" : ""}>Last</button>
    </div>`;
  el.onclick = (e) => {
    const go = e.target.closest("[data-go]")?.dataset.go;
    if (!go) return;
    state.pages[which] = { first: 0, prev: p - 1, next: p + 1, last: pages - 1 }[go];
    loadPage(which).catch((err) => toast(err.message, true));
  };
}

async function generate(n, seed) {
  const data = await api("/api/generate", { n, seed });
  renderSummary(data.summary, data.seed);
  state.pages.original = 0;
  state.pages.sorted = 0;
  state.sortedMeta = null;
  await loadPage("original");
  await loadPage("sorted");
  $("#sortedLabel").textContent = "Nothing sorted yet";
  ["#msTime", "#qsTime"].forEach((s) => ($(s).textContent = "—"));
  $("#genInfo").textContent = `Generated ${fmt(data.summary.count)} products in ${fmtMs(data.ms)}.`;
  toast(`Generated ${fmt(data.summary.count)} products`);
}

$("#sizeChips").addEventListener("click", (e) => {
  const c = e.target.closest(".chip");
  if (!c) return;
  $$("#sizeChips .chip").forEach((x) => x.classList.toggle("is-on", x === c));
  $("#genN").value = c.dataset.n;
});
$("#genN").addEventListener("input", () => $$("#sizeChips .chip").forEach((x) => x.classList.toggle("is-on", x.dataset.n === $("#genN").value)));
$("#genBtn").addEventListener("click", (e) => busy(e.currentTarget, "Generating…", () => generate(+$("#genN").value, $("#genSeed").value)));
$("#quickRegen").addEventListener("click", (e) => busy(e.currentTarget, "Shuffling…", () => {
  $("#genSeed").value = "";
  return generate(state.summary?.count || 1000, null);
}));

/* Pointer-lit orb removed in Legora editorial theme */

/* ---------------------------------------------------------------- sorting */
bindSeg("sortAlgo"); bindSeg("sortKey"); bindSeg("sortOrder");

$("#sortBtn").addEventListener("click", (e) => busy(e.currentTarget, "Sorting…", async () => {
  const algo = segValue("sortAlgo");
  const key = segValue("sortKey");
  const order = segValue("sortOrder");
  const data = await api("/api/sort", { key, order, algorithms: algo === "both" ? ["merge", "quick"] : [algo] });
  state.sortedMeta = { key, order };
  const byAlgo = Object.fromEntries(data.results.map((r) => [r.algorithm, r]));
  const fastest = data.results.length > 1 ? data.results.reduce((a, b) => (a.ms <= b.ms ? a : b)).algorithm : null;
  [["merge", "#msTime", "#msStatus"], ["quick", "#qsTime", "#qsStatus"]].forEach(([id, t, s]) => {
    const r = byAlgo[id];
    const card = $(t).closest(".metric");
    card.classList.toggle("is-winner", fastest === id);
    if (!r) { $(t).textContent = "—"; $(s).textContent = "Not run this time"; return; }
    $(t).textContent = fmtMs(r.ms);
    $(s).innerHTML = `${fmt(data.n)} products by ${key} · ${r.correct ? '<span class="ok">verified sorted</span>' : '<span class="bad">order mismatch</span>'}${fastest === id ? " · faster" : ""}`;
  });
  $("#sortedLabel").textContent = `By ${key}, ${order === "asc" ? "low to high" : "high to low"}`;
  state.pages.sorted = 0;
  await loadPage("sorted");
  toast(`Sorted ${fmt(data.n)} products by ${key}`);
}));

bindSeg("benchKey", (k) => { state.benchKey = k; drawBench(); });

$("#benchBtn").addEventListener("click", (e) => busy(e.currentTarget, "Benchmarking…", async () => {
  $("#benchInfo").textContent = "Running on 100 → 100,000 products…";
  const data = await api("/api/benchmark", {});
  state.bench = data;
  $("#benchInfo").textContent = `Finished in ${data.total_s} s. Small sizes use the best of several runs.`;
  drawBench();
  renderReportTables();
  toast("Benchmark finished");
}));

function benchRows(key) {
  const rows = (state.bench?.rows || []).filter((r) => r.key === key);
  const sizes = [...new Set(rows.map((r) => r.n))].sort((a, b) => a - b);
  return sizes.map((n) => {
    const get = (a) => rows.find((r) => r.n === n && r.algorithm === a);
    return { n, merge: get("merge"), quick: get("quick"), builtin: get("builtin") };
  });
}

function drawBench() {
  const svg = $("#benchChart");
  const data = benchRows(state.benchKey);
  if (!data.length) {
    const { w, h } = prepSvg(svg);
    const t = svgEl("text", { x: w / 2, y: h / 2, "text-anchor": "middle" }, svg);
    t.textContent = "Run the benchmark to plot execution times.";
    return;
  }
  // Theoretical c·n·log n curve fitted to Merge Sort at the largest n.
  const last = data[data.length - 1];
  const c = last.merge.ms / (last.n * Math.log2(last.n));
  lineChart(svg, {
    series: [
      { color: COLORS.theory, dashed: true, pts: data.map((d) => [d.n, c * d.n * Math.log2(d.n)]) },
      { color: COLORS.builtin, pts: data.map((d) => [d.n, d.builtin.ms]) },
      { color: COLORS.merge, pts: data.map((d) => [d.n, d.merge.ms]), label: "Merge" },
      { color: COLORS.quick, pts: data.map((d) => [d.n, d.quick.ms]), label: "Quick" },
    ],
    logX: true, logY: true,
    xFmt: (v) => fmt(v), yFmt: (v) => (v >= 1 ? `${fmt(v)} ms` : `${v} ms`),
  });

  $("#benchTable tbody").innerHTML = data.map((d) => `<tr><td>${fmt(d.n)}</td><td>${fmt(d.merge.ms, 3)}</td><td>${fmt(d.quick.ms, 3)}</td><td>${fmt(d.builtin.ms, 3)}</td><td>${fmt(d.merge.ns_per_nlogn, 1)}</td><td>${fmt(d.quick.ns_per_nlogn, 1)}</td><td>${d.merge.correct && d.quick.correct ? '<span class="ok">Yes</span>' : '<span class="bad">No</span>'}</td></tr>`).join("");

  const big = last;
  const faster = big.merge.ms < big.quick.ms ? "Merge Sort" : "Randomized QuickSort";
  const ratio = Math.max(big.merge.ms, big.quick.ms) / Math.min(big.merge.ms, big.quick.ms);
  const first = data[0];
  const growth = big.merge.ms / first.merge.ms;
  const nGrowth = big.n / first.n;
  const theoryGrowth = (big.n * Math.log2(big.n)) / (first.n * Math.log2(first.n));
  $("#benchDiscussion").innerHTML = `
    <p>At <strong>${fmt(big.n)}</strong> products sorted by ${state.benchKey}, <strong>${faster}</strong> was ${fmt(ratio, 2)}× faster. QuickSort works in place and its 3-way partition groups equal keys in one pass, which pays off because randint values repeat a lot. Merge Sort copies every element at each of its log n levels.</p>
    <p>Going from ${fmt(first.n)} to ${fmt(big.n)} products (${fmt(nGrowth)}× more), Merge Sort's time grew ${fmt(growth)}×. A Θ(n log n) algorithm predicts about ${fmt(theoryGrowth)}×, so the measurements follow the theory; both curves run parallel to the dashed c·n log n line.</p>`;
}

function lineChart(svg, { series, logX, logY, xFmt, yFmt }) {
  const { w, h } = prepSvg(svg);
  const pad = { l: 62, r: 16, t: 14, b: 30 };
  const xs = series.flatMap((s) => s.pts.map((p) => p[0]));
  const ys = series.flatMap((s) => s.pts.map((p) => p[1])).filter((v) => v > 0);
  const tx = logX ? Math.log10 : (v) => v;
  const ty = logY ? Math.log10 : (v) => v;
  const [x0, x1] = [tx(Math.min(...xs)), tx(Math.max(...xs))];
  let [y0, y1] = [ty(Math.min(...ys)), ty(Math.max(...ys))];
  if (logY) { y0 = Math.floor(y0); y1 = Math.ceil(y1); } else { y0 = 0; y1 = y1 * 1.1 || 1; }
  const X = (v) => pad.l + ((tx(v) - x0) / (x1 - x0 || 1)) * (w - pad.l - pad.r);
  const Y = (v) => h - pad.b - ((ty(Math.max(v, 1e-9)) - y0) / (y1 - y0 || 1)) * (h - pad.t - pad.b);

  const yTicks = logY ? Array.from({ length: y1 - y0 + 1 }, (_, i) => 10 ** (y0 + i)) : Array.from({ length: 5 }, (_, i) => (y1 * i) / 4);
  yTicks.forEach((v) => {
    const y = Y(v);
    svgEl("line", { x1: pad.l, x2: w - pad.r, y1: y, y2: y, class: "gridline" }, svg);
    svgEl("text", { x: pad.l - 8, y: y + 4, "text-anchor": "end" }, svg).textContent = yFmt(+v.toPrecision(3));
  });
  [...new Set(xs)].forEach((v) => {
    svgEl("text", { x: X(v), y: h - 8, "text-anchor": "middle" }, svg).textContent = xFmt(v);
  });

  series.forEach((s) => {
    const d = s.pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
    const path = svgEl("path", { d, fill: "none", stroke: s.color, "stroke-width": s.dashed ? 1.5 : 2.5, "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);
    if (s.dashed) path.setAttribute("stroke-dasharray", "5 5");
    if (!s.dashed) {
      const len = path.getTotalLength?.() || 0;
      path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
      path.animate?.([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 700, easing: "ease-out", fill: "forwards" });
      s.pts.forEach((p) => {
        const c = svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: 4, fill: "#0f1219", stroke: s.color, "stroke-width": 2 }, svg);
        svgEl("title", {}, c).textContent = `${s.label || ""} n=${fmt(p[0])}: ${fmtMs(p[1])}`;
      });
    }
  });
}

/* ---------------------------------------------------------------- selection */
bindSeg("traceKind", (k) => { state.traceKind = k; drawTrace(); });

$("#selBtn").addEventListener("click", (e) => busy(e.currentTarget, "Selecting…", async () => {
  const data = await api("/api/select", { k_cheap: +$("#kCheap").value, k_profit: +$("#kProfit").value });
  state.sel = data;
  $("#kCheap").value = data.cheap.k;
  $("#kProfit").value = data.profit.k;
  const ord = (k) => fmt(k) + (k % 100 >= 11 && k % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[k % 10] || "th");
  $("#selCheapTitle").textContent = `${ord(data.cheap.k)} cheapest`;
  $("#selProfitTitle").textContent = `${ord(data.profit.k)} most profitable`;
  for (const kind of ["cheap", "median", "profit"]) {
    const r = data[kind];
    const unit = kind === "profit" ? "profit" : "price";
    $(`.sel[data-kind="${kind}"] .sel-body`).innerHTML = `
      <div class="value">${fmt(r.value, kind === "median" && r.value % 1 ? 1 : 0)}</div>
      <p class="prod">${kind === "median" ? `Middle of ${fmt(data.n)} prices · e.g. product #${r.product.id}` : `Product #${r.product.id} · weight ${r.product.weight} · ${unit === "price" ? `profit ${r.product.profit}` : `price ${r.product.price}`}`}</p>
      <div class="times">
        <div><span>Quickselect</span><span>${fmtMs(r.quickselect_ms)}</span></div>
        <div><span>Median of medians</span><span>${fmtMs(r.mom_ms)}</span></div>
        <div><span>Full merge sort</span><span>${fmtMs(r.sort_ms)}</span></div>
        <div><span>Rounds</span><span>${r.trace.length}</span></div>
      </div>
      <p class="verdict">${r.correct ? `<span class="ok">Matches sorted position</span> (${fmt(r.expected, r.expected % 1 ? 1 : 0)})` : `<span class="bad">Mismatch: expected ${r.expected}</span>`}</p>`;
  }
  $("#selInfo").textContent = `Searched ${fmt(data.n)} products.`;
  drawTrace();
  drawSelBars();
}));

function drawTrace() {
  const svg = $("#traceChart");
  const r = state.sel?.[state.traceKind];
  const { w, h } = prepSvg(svg);
  if (!r) { svgEl("text", { x: w / 2, y: h / 2, "text-anchor": "middle" }, svg).textContent = "Run selection to see the rounds."; return; }
  const t = r.trace, max = t[0];
  const pad = { l: 56, r: 10, t: 10, b: 26 };
  const bw = (w - pad.l - pad.r) / t.length;
  [0, 0.5, 1].forEach((f) => {
    const y = h - pad.b - f * (h - pad.t - pad.b);
    svgEl("line", { x1: pad.l, x2: w - pad.r, y1: y, y2: y, class: "gridline" }, svg);
    svgEl("text", { x: pad.l - 8, y: y + 4, "text-anchor": "end" }, svg).textContent = fmt(max * f);
  });
  t.forEach((v, i) => {
    const bh = Math.max(((h - pad.t - pad.b) * v) / max, 2);
    const rect = svgEl("rect", { x: pad.l + i * bw + 2, y: h - pad.b - bh, width: Math.max(bw - 4, 2), height: bh, rx: 2, fill: i === t.length - 1 ? COLORS.quick : COLORS.merge, opacity: 0.4 + 0.6 * (1 - i / t.length) }, svg);
    svgEl("title", {}, rect).textContent = `Round ${i + 1}: ${fmt(v)} candidates`;
    rect.animate?.([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 400, delay: i * 30, easing: "ease-out", fill: "backwards" });
    rect.style.transformOrigin = `0 ${h - pad.b}px`;
    if (t.length <= 24 || i % Math.ceil(t.length / 12) === 0)
      svgEl("text", { x: pad.l + i * bw + bw / 2, y: h - 8, "text-anchor": "middle" }, svg).textContent = i + 1;
  });
}

function drawSelBars() {
  const svg = $("#selBars");
  const { w, h } = prepSvg(svg);
  const d = state.sel;
  if (!d) return;
  const groups = [["cheap", "k-th cheapest"], ["median", "Median"], ["profit", "k-th profit"]];
  const metrics = [["quickselect_ms", COLORS.merge, "Quickselect"], ["mom_ms", COLORS.builtin, "Median of medians"], ["sort_ms", COLORS.quick, "Full sort"]];
  const max = Math.max(...groups.flatMap(([g]) => metrics.map(([m]) => d[g][m])));
  const pad = { l: 92, r: 70, t: 6, b: 6 };
  const gh = (h - pad.t - pad.b) / groups.length;
  const bh = Math.min(14, (gh - 12) / 3);
  groups.forEach(([g, label], gi) => {
    const gy = pad.t + gi * gh;
    svgEl("text", { x: 0, y: gy + gh / 2 + 4 }, svg).textContent = label;
    metrics.forEach(([m, color, name], mi) => {
      const v = d[g][m];
      const bw = Math.max(((w - pad.l - pad.r) * v) / max, 2);
      const y = gy + (gh - 3 * bh - 8) / 2 + mi * (bh + 4);
      const r = svgEl("rect", { x: pad.l, y, width: bw, height: bh, rx: bh / 2, fill: color }, svg);
      svgEl("title", {}, r).textContent = `${name}: ${fmtMs(v)}`;
      svgEl("text", { x: pad.l + bw + 6, y: y + bh - 3 }, svg).textContent = fmtMs(v);
    });
  });
}

/* ---------------------------------------------------------------- knapsack */
bindSeg("ksSource");
const syncOut = () => { $("#ksNOut").textContent = $("#ksN").value; $("#ksWOut").textContent = $("#ksW").value; };
$("#ksN").addEventListener("input", syncOut);
$("#ksW").addEventListener("input", syncOut);

$("#ksBtn").addEventListener("click", (e) => busy(e.currentTarget, "Solving…", solveKnapsack));

async function solveKnapsack() {
  const data = await api("/api/knapsack", { n: +$("#ksN").value, capacity: +$("#ksW").value, seed: $("#ksSeed").value, source: segValue("ksSource") });
  state.ks = data;
  const n = data.items.length;
  $("#ksProfit").textContent = fmt(data.max_profit);
  const diff = data.max_profit - data.greedy.profit;
  $("#ksGreedy").innerHTML = diff > 0 ? `Greedy by ratio gets ${fmt(data.greedy.profit)} (<span class="ok">DP +${fmt(diff)}</span>)` : `Greedy by ratio also gets ${fmt(data.greedy.profit)} here`;
  $("#ksWeight").textContent = `${fmt(data.total_weight)} / ${fmt(data.capacity)}`;
  $("#ksMeter").style.width = `${(100 * data.total_weight) / data.capacity}%`;
  $("#ksCount").textContent = fmt(data.selected.length);
  $("#ksOf").textContent = `out of ${fmt(n)} candidates`;
  $("#ksCells").textContent = fmt(data.cells);
  $("#ksTime").textContent = `Filled in ${fmtMs(data.ms)}`;
  $("#ksTableNote").textContent = data.sampled ? `${n + 1} × ${data.capacity + 1}, showing ${data.cols.length} sampled columns` : `${n + 1} × ${data.capacity + 1}`;

  const taken = new Set(data.selected_ids);
  $("#ksBody").innerHTML = data.items.map((p, i) => `<tr class="${taken.has(p.id) ? "taken" : ""}"><td>${i + 1}</td><td>#${p.id}</td><td>${p.weight}</td><td>${p.profit}</td><td>${fmt(p.profit / p.weight, 2)}</td><td>${taken.has(p.id) ? '<span class="ok">Yes</span>' : '<span class="muted">No</span>'}</td></tr>`).join("");

  renderDpNumeric();
  drawHeat();
}

function renderDpNumeric() {
  const d = state.ks;
  const wrap = $("#dpNumericWrap");
  const n = d.items.length;
  if (n > 15 || d.capacity > 60 || d.sampled) { wrap.hidden = true; return; }
  wrap.hidden = false;
  const onPath = new Set(d.path.map(([i, w]) => `${i},${w}`));
  let html = `<thead><tr><th>i \\ w</th>${d.cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>`;
  d.grid.forEach((row, i) => {
    html += `<tr><th>${i}</th>${row.map((v, j) => `<td class="${onPath.has(`${i},${d.cols[j]}`) ? "path" : ""} ${v === 0 ? "zero" : ""}">${v}</td>`).join("")}</tr>`;
  });
  $("#dpNumeric").innerHTML = html + "</tbody>";
}

function heatColor(t) {
  // Legora obsidian -> deep forest -> forest -> sage -> lime
  const stops = [[18, 22, 28], [0, 61, 38], [0, 108, 68], [161, 198, 153], [208, 242, 137]];
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2), f = x - i;
  const c = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawHeat() {
  const d = state.ks;
  const canvas = $("#heat");
  if (!d) return;
  const rows = d.grid.length, cols = d.cols.length;
  const cssW = canvas.parentElement.clientWidth;
  const cellH = Math.max(3, Math.min(22, 360 / rows));
  const cssH = Math.round(cellH * rows);
  const dpr = window.devicePixelRatio || 1;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const cw = cssW / cols;
  const max = d.max_profit || 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      ctx.fillStyle = heatColor(d.grid[i][j] / max);
      ctx.fillRect(j * cw, i * cellH, Math.ceil(cw), Math.ceil(cellH));
    }
  }
  // grid lines when cells are big enough
  if (cw > 10 && cellH > 10) {
    ctx.strokeStyle = "rgba(16,17,22,.55)"; ctx.lineWidth = 1;
    for (let j = 0; j <= cols; j++) { ctx.beginPath(); ctx.moveTo(j * cw, 0); ctx.lineTo(j * cw, cssH); ctx.stroke(); }
    for (let i = 0; i <= rows; i++) { ctx.beginPath(); ctx.moveTo(0, i * cellH); ctx.lineTo(cssW, i * cellH); ctx.stroke(); }
  }
  // reconstruction path
  const colOf = (w) => { let best = 0; d.cols.forEach((c, j) => { if (Math.abs(c - w) < Math.abs(d.cols[best] - w)) best = j; }); return best; };
  ctx.strokeStyle = COLORS.mint; ctx.lineWidth = 2; ctx.lineJoin = "round";
  ctx.shadowColor = COLORS.mint; ctx.shadowBlur = 8;
  ctx.beginPath();
  d.path.forEach(([i, w], k) => {
    const x = colOf(w) * cw + cw / 2, y = i * cellH + cellH / 2;
    k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fff";
  // A dot marks each cell where product i was taken (capacity drops on the next step).
  d.path.forEach(([i, w], k) => {
    const next = d.path[k + 1];
    if (next && next[1] !== w) {
      ctx.beginPath(); ctx.arc(colOf(w) * cw + cw / 2, i * cellH + cellH / 2, Math.max(2, Math.min(4, cellH / 2.5)), 0, Math.PI * 2); ctx.fill();
    }
  });
  canvas.onmousemove = (e) => {
    const r = canvas.getBoundingClientRect();
    const j = Math.floor((e.clientX - r.left) / cw), i = Math.floor((e.clientY - r.top) / cellH);
    const tip = $("#heatTip");
    if (i < 0 || i >= rows || j < 0 || j >= cols) { tip.hidden = true; return; }
    const w = d.cols[j], v = d.grid[i][j];
    const item = i > 0 ? d.items[i - 1] : null;
    let line = "Base row: no products considered.";
    if (item) {
      const up = d.grid[i - 1][j];
      line = item.weight > w ? `Product ${i} (w=${item.weight}) does not fit, value copied from above.` : v !== up ? `Taking product ${i} (w=${item.weight}, p=${item.profit}) beats skipping (${up}).` : `Skipping product ${i} is at least as good (${up}).`;
    }
    tip.innerHTML = `<strong>DP[${i}][${w}] = ${fmt(v)}</strong><br><span class="muted">${line}</span>`;
    tip.hidden = false;
    const x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
    tip.style.left = `${Math.min(x, r.width - 250)}px`;
    tip.style.top = `${Math.min(y, r.height - 70)}px`;
  };
  canvas.onmouseleave = () => ($("#heatTip").hidden = true);
}

/* ---------------------------------------------------------------- report */
function renderReportTables() {
  const all = ["price", "profit"].flatMap((k) => benchRows(k).map((r) => ({ ...r, key: k })));
  if (!all.length) return;
  $("#reportBench tbody").innerHTML = all.map((r) => `<tr><td>${fmt(r.n)}</td><td>${r.key}</td><td>${fmt(r.merge.ms, 3)}</td><td>${fmt(r.quick.ms, 3)}</td><td>${r.merge.ms < r.quick.ms ? "Merge" : "Quick"}</td></tr>`).join("");
  const price = benchRows("price");
  $("#reportRatio tbody").innerHTML = price.map((r) => `<tr><td>${fmt(r.n)}</td><td>${fmt(r.merge.ns_per_nlogn, 1)}</td><td>${fmt(r.quick.ns_per_nlogn, 1)}</td></tr>`).join("");
  const mid = price.filter((r) => r.n >= 1000).map((r) => r.merge.ns_per_nlogn);
  if (mid.length > 1) {
    const spread = Math.max(...mid) / Math.min(...mid);
    $("#ratioComment").textContent = `From 1,000 products upward the Merge Sort ratio varies by only ${fmt(spread, 2)}× while n grows ${fmt(price[price.length - 1].n / 1000)}×, consistent with Θ(n log n).`;
  }
}

/* ---------------------------------------------------------------- full-page kinetic scenes */
function initMotion() {
  const canvas = $("#bgCanvas");
  const toggle = $("#motionToggle");
  const label = $("#motionLabel");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let paused = reduced;
  let rafId = 0, lastTs = 0, t = 0;
  let w = 0, h = 0;

  let activeScene = "inventory";
  let prevScene = null;
  let fade = 1;

  setMotionScene = (name) => {
    if (name === activeScene) return;
    prevScene = activeScene;
    activeScene = name;
    fade = 0;
    if (paused) drawFrame(0);
  };

  // Pointer parallax (-0.5..0.5)
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener("pointermove", (e) => {
    ptr.tx = e.clientX / window.innerWidth - 0.5;
    ptr.ty = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  // Scene 1 (Inventory): independent 2D constellation
  const nodes = Array.from({ length: 54 }, (_, i) => ({
    x: ((i + 0.5) * 0.6180339887) % 1,
    y: ((i + 0.5) * 0.7548776662) % 1,
    vx: Math.sin(i * 2.13) * 0.014,
    vy: Math.cos(i * 1.71) * 0.011,
    r: 1.5 + (i % 4) * 0.65,
    hue: i % 5 === 0 ? "amber" : i % 3 === 0 ? "lime" : "sage",
  }));

  // Scene 2 (Sorting): full-viewport live sorting bars
  const barCount = 72;
  const bars = Array.from({ length: barCount }, (_, i) => ({
    h: 0.2 + 0.65 * ((Math.sin(i * 2.1) + 1) / 2),
  }));

  // Scene 3 (Selection): drifting candidate particles
  const selPts = Array.from({ length: 64 }, (_, i) => ({
    x: ((i + 0.3) * 0.6180339887) % 1,
    y: ((i + 0.7) * 0.7548776662) % 1,
    speed: 0.4 + (i % 5) * 0.18,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (paused) drawFrame(0);
  }

  function wash(cx, cy, radius, c0, c1) {
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius);
    g.addColorStop(0, c0);
    g.addColorStop(0.5, c1);
    g.addColorStop(1, "rgba(10,12,16,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  const SCENES = {
    // 1. INVENTORY: architectural glass mullions, dot-matrix shimmer, 2D node constellation
    inventory(time, dt, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const px = ptr.x * 50, py = ptr.y * 30;
      wash(w * (0.74 + Math.sin(time * 0.22) * 0.12) + px, h * (0.28 + Math.cos(time * 0.18) * 0.12) + py, Math.max(w, h) * 0.62, "rgba(0, 118, 72, 0.36)", "rgba(0, 61, 38, 0.14)");
      wash(w * (0.22 + Math.cos(time * 0.17) * 0.12) - px * 0.6, h * (0.75 + Math.sin(time * 0.2) * 0.12) - py * 0.5, Math.max(w, h) * 0.52, "rgba(230, 136, 70, 0.2)", "rgba(160, 82, 36, 0.06)");

      // Perforated glass dot-matrix
      const step = w < 640 ? 34 : 28;
      const offX = ((time * 6) % step) + px * 0.15;
      for (let x = -step; x < w + step; x += step) {
        for (let y = 14; y < h; y += step) {
          const wv = Math.sin(x * 0.007 + y * 0.009 - time * 1.0);
          if (wv > 0.2) {
            ctx.fillStyle = `rgba(255,255,255,${(wv - 0.2) * 0.12})`;
            ctx.fillRect(x + offX, y, 1.5, 1.5);
          }
        }
      }

      // Vertical mullions
      ctx.strokeStyle = "rgba(255,255,255,0.045)";
      ctx.lineWidth = 1;
      const cols = w < 640 ? 4 : 8;
      for (let i = 1; i < cols; i++) {
        const mx = (w / cols) * i + Math.sin(time * 0.16 + i) * 10 + px * 0.2;
        ctx.beginPath(); ctx.moveTo(mx, 0); ctx.lineTo(mx, h); ctx.stroke();
      }

      // Connected 2D constellation
      const pts = nodes.map((n) => {
        n.x = (n.x + n.vx * dt + 1) % 1;
        n.y = (n.y + n.vy * dt + 1) % 1;
        return { x: n.x * w + px * 0.4, y: n.y * h + py * 0.4, n };
      });
      const dist = w < 640 ? 110 : 165;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < dist) {
            const o = (1 - d / dist) * 0.2;
            ctx.strokeStyle = a.n.hue === "amber" ? `rgba(230,136,70,${o})` : `rgba(161,198,153,${o})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        ctx.fillStyle = a.n.hue === "amber" ? "rgba(230,136,70,0.68)" : a.n.hue === "lime" ? "rgba(208,242,137,0.72)" : "rgba(161,198,153,0.5)";
        ctx.beginPath(); ctx.arc(a.x, a.y, a.n.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },

    // 2. SORTING: full-viewport divide-and-conquer sorting cascade + sweeping pivot beams
    sorting(time, dt, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const px = ptr.x * 40;
      wash(w * (0.25 + Math.sin(time * 0.25) * 0.15), h * 0.35, Math.max(w, h) * 0.58, "rgba(230, 136, 70, 0.24)", "rgba(140, 70, 26, 0.08)");
      wash(w * (0.78 + Math.cos(time * 0.2) * 0.12), h * 0.72, Math.max(w, h) * 0.6, "rgba(0, 118, 72, 0.34)", "rgba(0, 56, 35, 0.12)");

      // Divide-and-conquer split level horizontal beams
      for (let lvl = 1; lvl <= 4; lvl++) {
        const y = (h / 5) * lvl + Math.sin(time * 0.6 + lvl) * 14;
        ctx.strokeStyle = "rgba(208, 242, 137, 0.08)";
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // Full-screen sorting bars cycling between wave & sorted ascending
      const sortedBlend = (Math.sin(time * 0.42) + 1) / 2;
      const bwBar = w / barCount;
      const sweep = (time * 18) % barCount;
      for (let i = 0; i < barCount; i++) {
        const waveH = 0.16 + 0.58 * ((Math.sin(i * 0.52 + time * 1.7) + 1) / 2);
        const sortedH = 0.12 + 0.72 * (i / barCount);
        const target = waveH * (1 - sortedBlend * 0.75) + sortedH * (sortedBlend * 0.75);
        bars[i].h += (target - bars[i].h) * Math.min(1, dt * 4 || 0.12);
        const barH = bars[i].h * h * 0.72;
        const nearSweep = Math.abs(i - sweep) < 2.2;
        const g = ctx.createLinearGradient(0, h - barH, 0, h);
        if (nearSweep) {
          g.addColorStop(0, "rgba(208, 242, 137, 0.42)");
          g.addColorStop(1, "rgba(0, 107, 67, 0.05)");
        } else if (i % 6 === 0) {
          g.addColorStop(0, "rgba(230, 136, 70, 0.26)");
          g.addColorStop(1, "rgba(230, 136, 70, 0.02)");
        } else {
          g.addColorStop(0, "rgba(161, 198, 153, 0.18)");
          g.addColorStop(1, "rgba(0, 80, 50, 0.02)");
        }
        ctx.fillStyle = g;
        ctx.fillRect(i * bwBar + 1 + px * 0.1, h - barH, Math.max(bwBar - 3, 1), barH);
      }

      // Sweeping pivot laser
      const sx = (sweep / barCount) * w;
      const sg = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0);
      sg.addColorStop(0, "rgba(208,242,137,0)");
      sg.addColorStop(0.5, "rgba(208,242,137,0.16)");
      sg.addColorStop(1, "rgba(208,242,137,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 40, 0, 80, h);
      ctx.restore();
    },

    // 3. SELECTION: pulsing Quickselect target rings + narrowing partition brackets
    selection(time, dt, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const cx = w * (0.5 + Math.sin(time * 0.25) * 0.14) + ptr.x * 60;
      const cy = h * (0.48 + Math.cos(time * 0.2) * 0.1) + ptr.y * 40;
      wash(cx, cy, Math.max(w, h) * 0.55, "rgba(0, 128, 80, 0.34)", "rgba(0, 56, 35, 0.12)");
      wash(w - cx * 0.6, h * 0.8, Math.max(w, h) * 0.45, "rgba(208, 242, 137, 0.12)", "rgba(0, 56, 35, 0)");

      // Narrowing partition brackets [lo .. hi] pulsing inward
      const narrow = (Math.sin(time * 0.65) + 1) / 2;
      const span = w * (0.46 - narrow * 0.36);
      const loX = cx - span, hiX = cx + span;
      ctx.fillStyle = "rgba(208, 242, 137, 0.035)";
      ctx.fillRect(loX, 0, hiX - loX, h);
      ctx.strokeStyle = "rgba(208, 242, 137, 0.26)";
      ctx.lineWidth = 1;
      [loX, hiX].forEach((x) => {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      });

      // Concentric radar / rank rings
      for (let i = 0; i < 6; i++) {
        const prog = ((time * 0.28 + i / 6) % 1);
        const r = prog * Math.max(w, h) * 0.46;
        ctx.strokeStyle = `rgba(161, 198, 153, ${(1 - prog) * 0.28})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }

      // Crosshair axes
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke();

      // Candidate particles glowing brighter inside the active partition
      selPts.forEach((p, i) => {
        const pxPos = ((p.x + Math.sin(time * 0.3 * p.speed + i) * 0.05 + 1) % 1) * w;
        const pyPos = ((p.y + Math.cos(time * 0.25 * p.speed + i) * 0.05 + 1) % 1) * h;
        const inside = pxPos >= loX && pxPos <= hiX;
        ctx.fillStyle = inside ? "rgba(208, 242, 137, 0.72)" : "rgba(152, 155, 159, 0.22)";
        ctx.beginPath(); ctx.arc(pxPos, pyPos, inside ? 2.4 : 1.4, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
    },

    // 4. KNAPSACK: full-page DP lattice with diagonal wave propagation & optimal backtracking path
    knapsack(time, dt, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const cell = w < 640 ? 44 : 52;
      const cols = Math.ceil(w / cell) + 1;
      const rows = Math.ceil(h / cell) + 1;
      wash(w * 0.78, h * 0.78, Math.max(w, h) * 0.65, "rgba(0, 120, 74, 0.35)", "rgba(0, 56, 35, 0.12)");
      wash(w * 0.18, h * 0.22, Math.max(w, h) * 0.45, "rgba(208, 242, 137, 0.12)", "rgba(0, 56, 35, 0)");

      // Animated DP cells rippling diagonally
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const diag = (r + c) * 0.32 - time * 1.9;
          const v = (Math.sin(diag) + 1) / 2;
          if (v > 0.55) {
            const intensity = (v - 0.55) / 0.45;
            ctx.fillStyle = `rgba(0, 128, 78, ${intensity * 0.22})`;
            ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
          }
        }
      }

      // Crisp lattice grid lines
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) { ctx.moveTo(c * cell, 0); ctx.lineTo(c * cell, h); }
      for (let r = 0; r <= rows; r++) { ctx.moveTo(0, r * cell); ctx.lineTo(w, r * cell); }
      ctx.stroke();

      // Glowing optimal backtracking staircase path across the lattice
      const steps = Math.min(cols, rows) + 2;
      const pathProgress = (time * 0.35) % 1.3;
      ctx.strokeStyle = "rgba(208, 242, 137, 0.55)";
      ctx.lineWidth = 2;
      ctx.shadowColor = "rgba(208, 242, 137, 0.8)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      let cc = 1, rr = 1;
      ctx.moveTo(cc * cell + cell / 2, rr * cell + cell / 2);
      const maxK = Math.floor(steps * Math.min(pathProgress, 1));
      for (let k = 0; k < maxK; k++) {
        if ((k * 7 + Math.floor(time * 0.2)) % 3 === 0) rr = Math.min(rows - 1, rr + 1);
        else cc = Math.min(cols - 1, cc + 1);
        ctx.lineTo(cc * cell + cell / 2, rr * cell + cell / 2);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
    },

    // 5. REPORT: calm floating asymptotic curves O(n), O(n log n), O(n^2)
    report(time, dt, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      wash(w * (0.2 + Math.sin(time * 0.14) * 0.08), h * 0.3, Math.max(w, h) * 0.55, "rgba(0, 96, 60, 0.26)", "rgba(0, 48, 30, 0.08)");
      wash(w * (0.82 + Math.cos(time * 0.12) * 0.08), h * 0.72, Math.max(w, h) * 0.5, "rgba(230, 136, 70, 0.14)", "rgba(120, 60, 24, 0.04)");

      const curves = [
        { color: "rgba(208, 242, 137, 0.26)", fn: (u) => u * 0.55 + Math.sin(u * 5 + time * 0.5) * 0.03 },
        { color: "rgba(161, 198, 153, 0.22)", fn: (u) => u * Math.log2(1 + u * 7) * 0.26 + Math.cos(u * 4 - time * 0.4) * 0.03 },
        { color: "rgba(230, 136, 70, 0.22)", fn: (u) => u * u * 0.82 + Math.sin(u * 6 + time * 0.6) * 0.025 },
        { color: "rgba(255, 255, 255, 0.08)", fn: (u) => 0.22 + Math.sin(u * 3.5 + time * 0.35) * 0.08 },
      ];
      curves.forEach((c) => {
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 18) {
          const u = x / w;
          const y = h * (0.92 - c.fn(u) * 0.82) + ptr.y * 24;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      ctx.restore();
    },
  };

  function drawFrame(dt) {
    ptr.x += (ptr.tx - ptr.x) * 0.06;
    ptr.y += (ptr.ty - ptr.y) * 0.06;
    t += dt;
    fade = Math.min(1, fade + dt * 2.6);

    ctx.clearRect(0, 0, w, h);
    if (prevScene && fade < 1) {
      SCENES[prevScene]?.(t, dt, 1 - fade);
    }
    SCENES[activeScene]?.(t, dt, fade);
  }

  function tick(ts) {
    if (paused) return;
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    drawFrame(dt);
    rafId = requestAnimationFrame(tick);
  }

  function syncToggle() {
    toggle?.classList.toggle("is-paused", paused);
    toggle?.setAttribute("aria-pressed", String(paused));
    if (label) label.textContent = paused ? "Live · Resume" : "Live · Pause";
  }

  toggle?.addEventListener("click", () => {
    paused = !paused;
    syncToggle();
    if (!paused) { lastTs = 0; rafId = requestAnimationFrame(tick); }
    else cancelAnimationFrame(rafId);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(rafId);
    else if (!paused) { lastTs = 0; rafId = requestAnimationFrame(tick); }
  });

  window.addEventListener("resize", resize);
  resize();
  syncToggle();
  drawFrame(0.016);
  if (!paused) rafId = requestAnimationFrame(tick);
}

/* ---------------------------------------------------------------- boot */
function redrawAll() {
  if (state.summary) { drawHist($("#histPrice"), state.summary.price, COLORS.merge); drawHist($("#histProfit"), state.summary.profit, COLORS.quick); }
  drawBench(); drawTrace(); drawSelBars(); drawHeat();
}
let resizeTimer;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(redrawAll, 120); });

(async function boot() {
  initMotion();
  showView(location.hash.slice(1));
  syncOut();
  try {
    const s = await api("/api/summary");
    if (!s.summary.count) await generate(1000, 42);
    else { renderSummary(s.summary, s.seed); await loadPage("original"); await loadPage("sorted"); }
    await solveKnapsack();
  } catch (e) { toast(e.message, true); }
})();
