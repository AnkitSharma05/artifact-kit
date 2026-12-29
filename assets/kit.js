/* artifact-kit runtime. Inline it once, last in <body>, then call Kit.init().
   Blocks are found by [data-kit="name"]; their data sits in a child <script type="application/json">.
   Data is always set as text (textContent / setAttribute), never as markup. */
{
const NS = 'http://www.w3.org/2000/svg';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const data = el => { const s = el.querySelector(':scope > script[type="application/json"]'); return s ? JSON.parse(s.textContent) : {}; };
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const TOK = ['bg', 'ink', 'mute', 'plane', 'line', 'accent', 'on-accent', 'ok', 'bad'];
const color = c => TOK.includes(c) ? `var(--${c})` : c;
const svgEl = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
const blocks = {};

/* Stack tables: give each td a data-l label from its column head (for phones). */
function stackLabels(root = document) {
  for (const c of $$('.stack td:not([data-l])', root)) {
    let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
    const head = c.closest('table').tHead?.rows[0] || c.closest('table').rows[0];
    c.dataset.l = head.cells[i]?.textContent || '';
  }
}

/* Embedded images are stored once; repeats carry data-img="key" and get the src here. */
function imageRefs() {
  const src = {};
  for (const i of $$('img[data-img][src]')) src[i.dataset.img] ||= i.getAttribute('src');
  for (const i of $$('img[data-img]:not([src])')) if (src[i.dataset.img]) i.src = src[i.dataset.img];
}

/* Theme: #theme=dark|light in the URL, or buttons with data-theme-set="light|dark|auto". */
function theme() {
  const set = t => { if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    $$('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeSet === (t || 'auto'))); };
  const m = location.hash.match(/theme=(light|dark)/); if (m) set(m[1]);
  $$('[data-theme-set]').forEach(b => b.addEventListener('click', () => set(b.dataset.themeSet)));
  if (!m) set(document.documentElement.dataset.theme || 'auto');
}

/* Timelapse: native scroll-snap track + Prev/Next + range + arrow keys. */
blocks.snap = el => {
  const track = $('.track', el), figs = [...track.children], rng = $('input[type=range]', el), pos = $('.pos', el);
  const prev = $('[data-step="-1"]', el), next = $('[data-step="1"]', el);
  let i = 0;
  const label = n => { const f = figs[n]; pos.textContent = `${n + 1} of ${figs.length}` + (f.dataset.label ? ` · ${f.dataset.label}` : ''); };
  const go = n => { i = Math.max(0, Math.min(figs.length - 1, n)); track.scrollTo({ left: figs[i].offsetLeft - track.offsetLeft, behavior: reduced() ? 'auto' : 'smooth' }); sync(i); };
  const sync = n => { i = n; if (rng) rng.value = n; label(n); prev.disabled = n === 0; next.disabled = n === figs.length - 1; };
  let t; track.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => sync(Math.round(track.scrollLeft / track.clientWidth)), 60); });
  prev.addEventListener('click', () => go(i - 1)); next.addEventListener('click', () => go(i + 1));
  rng?.addEventListener('input', () => go(+rng.value));
  el.addEventListener('keydown', e => {
    if (e.target.matches('input')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
  });
  sync(0);
};

/* Before/after compare: range input moves the split. */
blocks.compare = el => {
  const r = $('input[type=range]', el), set = () => el.style.setProperty('--pos', r.value + '%');
  r.addEventListener('input', set); set();
};

/* Gallery: click a photo to see it large in a <dialog>. */
blocks.gallery = el => {
  let dlg = $('dialog.lb');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'lb';
    dlg.innerHTML = '<form method="dialog"><button>Close</button></form><img alt=""><p></p>';
    document.body.append(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  }
  for (const b of $$('button', el)) b.addEventListener('click', () => {
    const img = $('img', b); $('img', dlg).src = img.currentSrc || img.src; $('img', dlg).alt = img.alt;
    $('p', dlg).textContent = b.closest('figure').querySelector('figcaption')?.textContent || '';
    dlg.showModal();
  });
};

/* Interactive drawing: version toggles + one action that moves the shapes marked "moves". */
blocks.drawing = el => {
  const d = data(el), svg = $('svg', el), btns = $$('[data-v]', el), act = $('[data-act]', el);
  const verdict = $('.verdict', el), note = $('.note', el), read = $('.read', el);
  let cur = d.default || d.versions[0].id, on = false;
  const SAFE = /^(?!on)[a-z][a-z0-9-]*$/i, SKIP = new Set(['el', 'text', 'moves', 'when', 'href', 'xlink:href', 'style']);
  const shape = s => {
    const a = {};
    for (const [k, v] of Object.entries(s)) if (!SKIP.has(k) && SAFE.test(k)) a[k] = ['fill', 'stroke'].includes(k) ? color(v) : v;
    return svgEl(s.el || 'rect', a, s.el === 'text' ? s.text : null);
  };
  function draw() {
    const v = d.versions.find(x => x.id === cur);
    svg.replaceChildren();
    const g = svgEl('g', { class: 'moves' });
    for (const s of [...(d.shapes || []), ...(v.shapes || [])]) {
      if (s.when && s.when !== (on ? 'on' : 'off')) continue;
      (s.moves ? g : svg).append(shape(s));
    }
    svg.append(g);
    const m = v.move || {};
    if (on) { g.getBoundingClientRect(); g.style.transform = `translate(${m.dx || 0}px,${m.dy || 0}px) rotate(${m.rotate || 0}deg)`; }
    if (read) {
      read.replaceChildren();
      for (const r of v.readouts || []) { const c = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
        b.textContent = r.value; s.textContent = r.label; c.append(b, s); read.append(c); }
    }
    if (verdict) { verdict.textContent = on || !act ? (v.verdict || '') : (d.action?.idle || ''); verdict.className = 'verdict' + ((on || !act) && v.status ? ' ' + v.status : ''); }
    if (note) note.textContent = v.note || '';
    if (act) act.textContent = on ? (d.action.labelOn || 'Reset') : d.action.label;
    btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === cur));
  }
  btns.forEach(b => b.addEventListener('click', () => { cur = b.dataset.v; on = false; draw(); }));
  act?.addEventListener('click', () => { on = !on; draw(); });
  draw();
};

/* Charts: plain SVG bar / line, redrawn at the container's width. */
const nice = max => { if (max <= 0) return 1; const p = 10 ** Math.floor(Math.log10(max)), n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
const SERIES = ['ink', 'ok', 'bad', 'mute'];
blocks.chart = el => {
  const d = data(el), box = $('.plot', el) || el, H = d.height || 260, unit = d.unit || '';
  const fmt = v => (Math.round(v * 100) / 100).toLocaleString() + (unit ? ' ' + unit : '');
  function render() {
    const W = box.clientWidth; if (!W) return;
    const L = 44, R = 12, T = 18, B = 30, iw = W - L - R, ih = H - T - B;
    const all = d.series.flatMap(s => s.values), stp = nice(Math.max(...all, 0) / 4), top = stp * Math.max(1, Math.ceil(Math.max(...all, 0) / stp)), y = v => T + ih - (v / top) * ih;
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': d.label || 'Chart' });
    for (let k = 0; k <= Math.round(top / stp); k++) { const v = stp * k;
      svg.append(svgEl('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': 1 }));
      svg.append(svgEl('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, (Math.round(v * 100) / 100).toLocaleString())); }
    const n = d.labels.length, step = iw / n, every = Math.ceil(n / Math.max(1, Math.floor(iw / 64)));
    d.labels.forEach((l, i) => { if (i % every === 0) svg.append(svgEl('text', { x: L + step * (i + .5), y: H - 8, 'text-anchor': 'middle' }, l)); });
    if (d.kind === 'line') {
      d.series.forEach((s, si) => {
        const c = color(s.color || SERIES[si % 4]), pts = s.values.map((v, i) => [L + step * (i + .5), y(v)]);
        svg.append(svgEl('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: c, 'stroke-width': 2.5, 'stroke-dasharray': s.dashed ? '6 4' : null }));
        pts.forEach((p, i) => { const dot = svgEl('circle', { cx: p[0], cy: p[1], r: i === d.highlight ? 6 : 3.5, fill: i === d.highlight ? 'var(--accent)' : c, stroke: i === d.highlight ? 'var(--ink)' : null, 'stroke-width': 1.5 });
          dot.append(svgEl('title', {}, `${s.name || ''} ${d.labels[i]}: ${fmt(s.values[i])}`.trim())); svg.append(dot); });
      });
    } else {
      const k = d.series.length, bw = Math.min(56, step * .7 / k);
      d.series.forEach((s, si) => s.values.forEach((v, i) => {
        const x = L + step * (i + .5) - (bw * k) / 2 + bw * si, hi = i === d.highlight && si === 0;
        const r = svgEl('rect', { x, y: y(v), width: Math.max(1, bw - 2), height: Math.max(0, T + ih - y(v)), fill: hi ? 'var(--accent)' : color(s.color || SERIES[si % 4]), stroke: hi ? 'var(--ink)' : null, 'stroke-width': 1.5 });
        r.append(svgEl('title', {}, `${s.name || ''} ${d.labels[i]}: ${fmt(v)}`.trim())); svg.append(r);
        if (k === 1 && bw >= 28) svg.append(svgEl('text', { x: x + bw / 2 - 1, y: y(v) - 6, 'text-anchor': 'middle', class: 'val' }, fmt(v)));
      }));
    }
    box.replaceChildren(svg);
  }
  new ResizeObserver(render).observe(box); render();
};

const Kit = window.Kit = {
  blocks, data, color, svgEl, reduced, stackLabels,
  register(name, fn) { blocks[name] = fn; },
  init(root = document) {
    stackLabels(root); imageRefs(); theme();
    for (const el of $$('[data-kit]', root)) {
      if (el.dataset.kitReady) continue;
      const fn = blocks[el.dataset.kit];
      if (fn) { el.dataset.kitReady = '1'; try { fn(el); } catch (err) { console.error('artifact-kit', el.dataset.kit, err); } }
    }
  }
};
}
