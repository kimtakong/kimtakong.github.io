/*
 * 첫 화면의 이력 야드. 상자 하나가 이력 하나이고, 상자를 고르면 야드 크레인이
 * 그 베이로 가서 위에 쌓인 상자부터 들어 올립니다 (터미널에서 말하는 재취급).
 *
 * A figure in the Hairline style. The projection, the rounded solids and the
 * 700 ms lift curve are taken from @lucasmarkes/hairline (MIT, (c) 2026 Lucas
 * Marques, https://github.com/lucasmarkes/hairline). The yard itself, its data
 * and its keyboard handling are this site's own.
 *
 * window.recordYard(stage, records, onPick) -> { pick(id), next(step), current() }
 *   records: [{ id, sort: "YYYY-MM", planned }]
 */
(() => {
  "use strict";

  /* ---- Hairline helpers ---- */
  const VIEW = [400, 320];
  const NS = "http://www.w3.org/2000/svg";
  const rad = (d) => (d * Math.PI) / 180;
  const r2 = (n) => Math.round(n * 100) / 100;
  const pts = (a) => a.map((p) => r2(p[0]) + " " + r2(p[1])).join("L");
  const poly = (a) => "M" + pts(a) + "Z";
  const open = (a) => (a.length < 2 ? "" : "M" + pts(a));
  const seg = (a, b) => "M" + pts([a, b]);
  const camera = (S) => ({ az: rad(45), k: 0.5, S, ox: 0, oy: 0 });
  function project(C) {
    const c = Math.cos(C.az), s = Math.sin(C.az), zf = Math.sqrt(1 - C.k * C.k);
    return (x, y, z) => [C.ox + C.S * (x * c - y * s), C.oy + C.S * ((x * s + y * c) * C.k - z * zf)];
  }
  function rrect(u0, v0, u1, v1, r, n = 4) {
    const out = [];
    for (const [cu, cv, a0] of [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 90], [u0 + r, v0 + r, 180], [u1 - r, v0 + r, 270]])
      for (let k = 0; k <= n; k++) {
        const a = rad(a0 + (90 * k) / n);
        out.push({ u: cu + r * Math.cos(a), v: cv + r * Math.sin(a), nu: Math.cos(a), nv: Math.sin(a) });
      }
    return out;
  }
  const rings = (x0, y0, x1, y1, r, b) => [rrect(x0, y0, x1, y1, r), rrect(x0 + b, y0 + b, x1 - b, y1 - b, Math.max(0.3, r - b))];
  function hull(input) {
    const p = input.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    return half(p).concat(half(p.slice().reverse()));
  }
  const ringAt = (P, ring, z) => ring.map((q) => P(q.u, q.v, z));
  const front = (q) => q.nu + q.nv >= -1e-6;
  function run(ring) {
    const n = ring.length, s = ring.findIndex((q, i) => front(q) && !front(ring[(i + n - 1) % n])), out = [];
    for (let k = 0; k < n && front(ring[(s + k) % n]); k++) out.push(ring[(s + k) % n]);
    return out;
  }
  function bezier(x1, y1, x2, y2) {
    const f = (a, b) => (u) => (((1 - 3 * b + 3 * a) * u + (3 * b - 6 * a)) * u + 3 * a) * u;
    const X = f(x1, x2), Y = f(y1, y2);
    return (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      let lo = 0, hi = 1, u = t;
      for (let i = 0; i < 22; i++) { if (X(u) < t) lo = u; else hi = u; u = (lo + hi) / 2; }
      return Y(u);
    };
  }
  const LIFT = bezier(0.32, 0.72, 0, 1), DUR = 700;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const tween = (v) => ({ from: v, to: v, t0: -1e9 });
  const val = (w, now) => w.from + (w.to - w.from) * (still.matches ? 1 : LIFT((now - w.t0) / DUR));
  const aimAt = (w, to, now, delay = 0) => { if (w.to === to) return; w.from = val(w, now); w.to = to; w.t0 = now + delay; };
  const landed = (w, now) => still.matches || now >= w.t0 + DUR;
  function mk(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---- The yard ---- */
  // a twenty-foot container, the gap between bays, the lane between years; world units
  const L = 25, W = 10.4, H = 10.6, GAP = 1.8, LANE = 8, SLAB = 3, TIERS = 4;
  const XB = -7, XF = W + 9, LEG = 1.7, HALF = L / 2 + 0.2, UP = 8, STEP = 40;
  const YEAR = XF + 8, EDGE = XF + 14.5; // the year is painted outside the runway, so the crane never covers it

  /** Records into bays: one group of bays a year, at most four high, oldest at the bottom. The newest year is the far end. */
  function arrange(records) {
    const list = records.filter((r) => r.sort).sort((a, b) => (a.sort < b.sort ? -1 : 1));
    const years = new Map();
    let last = "";
    for (const r of list) {
      if (!r.planned || !last) last = r.sort.slice(0, 4); // a planned record waits on top of the newest year
      if (!years.has(last)) years.set(last, []);
      years.get(last).push(r);
    }
    const bays = [], boxes = [], labels = [];
    let y = 0;
    [...years.keys()].reverse().forEach((year) => {
      const rs = years.get(year), k = Math.ceil(rs.length / TIERS), base = Math.floor(rs.length / k), extra = rs.length % k;
      const y0 = y;
      let end = rs.length;
      for (let b = 0; b < k; b++) { // far bay first: it holds the latest records
        const n = base + (b < extra ? 1 : 0);
        rs.slice(end - n, end).forEach((r, t) => boxes.push({ r, bay: bays.length, t, y }));
        end -= n;
        bays.push({ y, n });
        y += L + GAP;
      }
      labels.push({ year, y: (y0 + y - GAP) / 2 });
      y += LANE - GAP;
    });
    return { bays, boxes, labels, end: y - LANE };
  }

  window.recordYard = function (stage, records, onPick) {
    const { bays, boxes, labels, end } = arrange(records);
    const most = Math.max(...bays.map((b) => b.n)), TOP = Math.max(most, 3) * H + UP + 3 * 1.6 + 6;

    // fit: the largest scale at which the slab and the crane's highest pose stay in the frame
    const extreme = [[XB - 4, end + 6, -SLAB], [EDGE, end + 6, -SLAB], [EDGE, -8, -SLAB], [XB - 2, 0, TOP + 5], [XF + 2, -HALF + L / 2, TOP + 5]];
    const box = (C) => { const q = extreme.map((p) => project(C)(...p)); const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
    const u = box(camera(1)), C = camera(Math.min((VIEW[0] - 12) / (u[1] - u[0]), (VIEW[1] - 10) / (u[3] - u[2])));
    const b0 = box(C);
    C.ox = VIEW[0] / 2 - (b0[0] + b0[1]) / 2;
    C.oy = VIEW[1] / 2 - (b0[2] + b0[3]) / 2;
    const P = project(C);

    const svg = mk("svg", { viewBox: `0 0 ${VIEW[0]} ${VIEW[1]}`, "aria-hidden": "true", focusable: "false" }, stage);
    const g = mk("g", {}, svg);
    const solid = (parent, cls = "") => { const n = mk("g", { class: cls }, parent); return { g: n, sil: mk("path", { class: "sil" }, n), cr: mk("path", { class: "lo" }, n) }; };
    const put = (el, ring, inner, z0, z1) => { el.sil.setAttribute("d", poly(hull(ringAt(P, ring, z1).concat(ringAt(P, ring, z0))))); el.cr.setAttribute("d", open(ringAt(P, run(inner), z1))); };
    const slab = (el, x0, y0, x1, y1, z0, z1, r = 0.5, b = 0.35) => put(el, ...rings(x0, y0, x1, y1, r, b), z0, z1);

    slab(solid(g, "ground"), XB - 4, -8, EDGE, end + 6, -SLAB, 0, 4, 1.6);
    mk("path", { class: "lo", d: seg(P(XB, -4, 0), P(XB, end + 2, 0)) + seg(P(XF, -4, 0), P(XF, end + 2, 0)) }, g); // the crane's runways
    const S = C.S * Math.SQRT1_2; // the year, painted on the lane
    for (const { year, y } of labels) {
      const [e, f] = P(YEAR, y, 0);
      mk("text", { class: "year", transform: `matrix(${r2(S)} ${r2(-S / 2)} ${r2(S)} ${r2(S / 2)} ${r2(e)} ${r2(f)})`, "text-anchor": "middle", y: "2.9", "font-size": "8.4" }, g).textContent = year;
    }

    const legsBack = mk("g", { class: "crane" }, g), wall = mk("g", {}, g);
    boxes.forEach((b) => {
      [b.ring, b.inner] = rings(0, b.y, W, b.y + L, 0.9, 0.9);
      b.el = solid(wall, "box" + (b.r.planned ? " planned" : ""));
      b.rib = mk("path", { class: "lo" }, b.el.g);
      b.up = tween(0);
      b.drawn = NaN;
      b.hit = hull(ringAt(P, b.ring, b.t * H).concat(ringAt(P, b.ring, (b.t + 1) * H))); // the rest pose, which never moves
    });
    const crane = mk("g", { class: "crane" }, g);
    const rope = mk("path", { class: "lo" }, crane), spreader = solid(crane);
    const frame = (parent) => [solid(parent), solid(parent), solid(parent)];
    const back = frame(legsBack), fore = frame(crane), beams = [solid(crane), solid(crane)], trolley = solid(crane);

    function drawBox(b, z) {
      if (z === b.drawn) return;
      b.drawn = z;
      const z0 = z + 1.8, z1 = z + H - 1.8, y1 = b.y + L;
      put(b.el, b.ring, b.inner, z, z + H);
      let d = "";
      for (let k = 1; k < 8; k++) d += seg(P(W, b.y + (L * k) / 8, z0), P(W, b.y + (L * k) / 8, z1)); // the ribbed side
      for (const q of [0.24, 0.42, 0.58, 0.76]) d += seg(P(W * q, y1, z0), P(W * q, y1, z1)); // the door bars
      b.rib.setAttribute("d", d);
    }
    function drawCrane(y, z) {
      const a = y - HALF - LEG, c = y + HALF, e = LEG / 2;
      for (const [legs, x] of [[back, XB], [fore, XF]]) {
        slab(legs[0], x - e, a, x + e, a + LEG, 0, TOP);
        slab(legs[1], x - e, a, x + e, c + LEG, TOP - 3, TOP);
        slab(legs[2], x - e, c, x + e, c + LEG, 0, TOP);
      }
      slab(beams[0], XB - 2, y - 5, XF + 2, y - 3, TOP, TOP + 3);
      slab(beams[1], XB - 2, y + 3, XF + 2, y + 5, TOP, TOP + 3);
      slab(trolley, W / 2 - 3, y - 6, W / 2 + 3, y + 6, TOP + 3, TOP + 5);
      slab(spreader, 1, y - L / 2 + 1, W - 1, y + L / 2 - 1, z, z + 1.4);
      rope.setAttribute("d", [[2, -4], [2, 4], [W - 2, -4], [W - 2, 4]].map(([p, q]) => seg(P(p, y + q, z + 1.4), P(p, y + q, TOP))).join(""));
    }

    // at rest the crane holds the newest record
    const home = boxes.reduce((m, b, i) => (b.r.sort > boxes[m].r.sort ? i : m), 0);
    const above = (i) => boxes.filter((b) => b.bay === boxes[i].bay && b.t > boxes[i].t).length;
    const at = tween(bays[boxes[home].bay].y + L / 2), hook = tween(0);
    let act = -1, raf = 0;

    function tick() {
      const now = performance.now();
      let moving = !landed(at, now) || !landed(hook, now);
      for (const b of boxes) { drawBox(b, b.t * H + val(b.up, now)); if (!landed(b.up, now)) moving = true; }
      drawCrane(val(at, now), val(hook, now));
      raf = moving ? requestAnimationFrame(tick) : 0;
    }
    function choose(i, by) {
      if (i < 0) i = home;
      if (i === act) return;
      act = i;
      const now = performance.now(), a = boxes[i], n = above(i);
      boxes.forEach((b, j) => {
        const over = b.bay === a.bay && b.t > a.t;
        aimAt(b.up, j === i ? (n ? 0 : UP * 0.7) : over ? UP + (b.t - a.t - 1) * 1.6 : 0, now, b.bay === a.bay ? STEP * Math.abs(b.t - a.t) : 0);
        b.el.g.classList.toggle("on", j === i);
      });
      aimAt(at, bays[a.bay].y + L / 2, now);
      aimAt(hook, bays[a.bay].n * H + (n ? UP + (n - 1) * 1.6 : UP * 0.7), now);
      if (!raf) raf = requestAnimationFrame(tick);
      onPick(a.r, n, by);
    }
    const inside = ([x, y], q) => q.every((a, k) => { const b = q[(k + 1) % q.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
    const hit = (e) => {
      const r = svg.getBoundingClientRect(), p = [((e.clientX - r.left) / r.width) * VIEW[0], ((e.clientY - r.top) / r.height) * VIEW[1]];
      for (let i = boxes.length - 1; i >= 0; i--) if (inside(p, boxes[i].hit)) return i;
      return -1;
    };

    // in reading order for the keyboard: oldest to newest
    const order = boxes.map((_, i) => i).sort((a, b) => (boxes[a].r.sort < boxes[b].r.sort ? -1 : 1));
    choose(home, "rest");
    tick();
    return {
      hit,
      choose,
      home,
      records: order.map((i) => boxes[i].r),
      pick: (id, by) => choose(boxes.findIndex((b) => b.r.id === id), by),
      step: (d, by) => choose(order[Math.max(0, Math.min(order.length - 1, order.indexOf(act) + d))], by),
      current: () => boxes[act].r,
    };
  };
})();
