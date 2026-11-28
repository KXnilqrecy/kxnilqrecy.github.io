/* 析出世界 ── 計器盤(_includes/crystal-panel.html)
 *   外圧計 : 赤針 = 外から来ている外圧、黒針 = 状態計に吸われずに世界に届いた外圧
 *   内圧計 : 一本針。平年(70)に赤い印(文字はなし)
 *   フライトコンピュータ : 銀華から見た「外から来るもの」の向き(方位・仰角)と距離。
 *     天頂付近の星図(仰角 60〜90°)が方位環と一緒に回り、今の話の向きが真上(指標の下)に来る。
 *     前の話の位置からの矢印が、この話の「世界の操作」。外周の計算尺の目盛りが距離の仮数を指す。
 * 値は各話の前付けから。outer が -1 のときは「指す数字なし」で、赤針が大きく揺れて読めない。
 */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rad = d => d * Math.PI / 180;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, cls, extra) {
    const t = el('text', Object.assign({ x, y, class: cls, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, extra || {}), parent);
    t.textContent = s;
    return t;
  }
  // 12時を 0° として時計回りの角度 → 座標
  function polar(cx, cy, r, deg) {
    return [cx + r * Math.sin(rad(deg)), cy - r * Math.cos(rad(deg))];
  }
  let uid = 0;

  /* ───────── 圧力計 ───────── */
  const A0 = -135, A1 = 135, VMAX = 100, STOP = -3;   // 目盛りの範囲と止めピンの位置(値の単位)
  const ang = v => A0 + (A1 - A0) * v / VMAX;

  function gauge(svg, kind) {
    const id = 'g' + (uid++);
    const C = 110;
    const defs = el('defs', {}, svg);
    const face = el('radialGradient', { id: id + 'f', cx: '45%', cy: '38%', r: '70%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#f6f0e0' }, face);
    el('stop', { offset: '100%', 'stop-color': '#d6cbb0' }, face);
    const brass = el('linearGradient', { id: id + 'b', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    el('stop', { offset: '0%', 'stop-color': '#d9b26a' }, brass);
    el('stop', { offset: '50%', 'stop-color': '#8a6527' }, brass);
    el('stop', { offset: '100%', 'stop-color': '#c79a4b' }, brass);

    el('circle', { cx: C, cy: C, r: 104, fill: `url(#${id}b)` }, svg);
    el('circle', { cx: C, cy: C, r: 96, fill: '#3a2a12' }, svg);
    el('circle', { cx: C, cy: C, r: 94, fill: `url(#${id}f)` }, svg);

    // 目盛り
    for (let v = 0; v <= VMAX; v += 2) {
      const major = v % 10 === 0;
      const [x1, y1] = polar(C, C, 88, ang(v));
      const [x2, y2] = polar(C, C, major ? 76 : 82, ang(v));
      el('line', { x1, y1, x2, y2, class: major ? 'cr-tick-major' : 'cr-tick' }, svg);
      if (v % 20 === 0) {
        const [tx, ty] = polar(C, C, 64, ang(v));
        text(svg, tx, ty, String(v), 'cr-num');
      }
    }
    el('path', { d: arc(C, 90, ang(0), ang(VMAX)), class: 'cr-arc' }, svg);
    // 止めピン
    const [px, py] = polar(C, C, 70, ang(STOP - 3));
    el('circle', { cx: px, cy: py, r: 2.4, class: 'cr-pin' }, svg);

    if (kind === 'inner') {
      // 平年の印
      const [mx, my] = polar(C, C, 92, ang(70));
      const [lx, ly] = polar(C, C, 99.5, ang(70) - 5);
      const [rx, ry] = polar(C, C, 99.5, ang(70) + 5);
      el('path', { d: `M${mx},${my} L${lx},${ly} L${rx},${ry} Z`, class: 'cr-mark' }, svg);
    }
    text(svg, C, 146, kind === 'outer' ? '外圧' : '内圧', 'cr-face-ja');
    text(svg, C, 163, kind === 'outer' ? 'OUTER' : 'INNER', 'cr-face-en');

    const needles = {};
    const mk = cls => {
      const g = el('g', { class: 'cr-needle ' + cls }, svg);
      el('path', { d: `M${C - 3.2},${C + 16} L${C - 1.1},${C - 84} L${C + 1.1},${C - 84} L${C + 3.2},${C + 16} Z` }, g);
      return g;
    };
    if (kind === 'outer') needles.red = mk('cr-needle-red');
    needles.black = mk('cr-needle-black');
    el('circle', { cx: C, cy: C, r: 8, fill: `url(#${id}b)` }, svg);
    el('circle', { cx: C, cy: C, r: 2.6, fill: '#3a2a12' }, svg);
    el('ellipse', { cx: C - 26, cy: C - 40, rx: 52, ry: 30, class: 'cr-glare', transform: `rotate(-28 ${C - 26} ${C - 40})` }, svg);
    return needles;
  }
  function arc(C, r, a0, a1) {
    const [x0, y0] = polar(C, C, r, a0), [x1, y1] = polar(C, C, r, a1);
    return `M${x0},${y0} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1},${y1}`;
  }

  // 針の動き：目標値のまわりを揺れる値に、ばねで追いつく
  function Needle(g, value, sway) {
    const wild = value === -1;
    const rest = !wild && value <= 0;
    const ph = [0, 0, 0].map(() => Math.random() * 6.28);
    const target = t => {
      if (wild) return 50 + 46 * (0.5 * Math.sin(t * 1.3 + ph[0]) + 0.3 * Math.sin(t * 3.4 + ph[1]) + 0.2 * Math.sin(t * 8.1 + ph[2]));
      if (rest) return STOP;
      return value + sway * (0.6 * Math.sin(t * 0.8 + ph[0]) + 0.3 * Math.sin(t * 2.1 + ph[1]) + 0.1 * Math.sin(t * 5.3 + ph[2]));
    };
    const k = wild ? 30 : 9, c = wild ? 4 : 3.2;
    let pos = STOP, vel = 0;
    const set = v => g.setAttribute('transform', `rotate(${ang(v)} 110 110)`);
    if (reduce) {
      if (wild) g.style.display = 'none';
      set(rest ? STOP : value);
      return { step() {} };
    }
    set(pos);
    return {
      step(t, dt) {
        const a = k * (target(t) - pos) - c * vel;
        vel += a * dt; pos += vel * dt;
        if (pos < STOP) { pos = STOP; vel = -vel * 0.3; }
        if (pos > VMAX + 4) { pos = VMAX + 4; vel = -vel * 0.3; }
        set(pos);
      }
    };
  }

  /* ───────── フライトコンピュータ ───────── */
  const C2 = 120, R_SKY = 70;
  const skyR = elv => Math.max(0, Math.min(1, (90 - elv) / 30)) * R_SKY;   // 仰角 60〜90° を星図にする
  const mant = d => { const v = Number(d); if (!(v > 0)) return 1; return v / Math.pow(10, Math.floor(Math.log10(v))); };

  function flightComputer(svg, data) {
    const cur = data.fc;
    const trail = (data.trail || []).filter(p => p.ep <= data.episode);
    if (!trail.some(p => p.ep === data.episode)) trail.push({ ep: data.episode, az: cur.az, el: cur.el, dist: cur.dist });
    trail.sort((a, b) => a.ep - b.ep);
    const prev = trail.length > 1 ? trail[trail.length - 2] : null;

    // 外周：計算尺の対数目盛り(距離の仮数)。固定
    el('circle', { cx: C2, cy: C2, r: 116, class: 'cr-fc-bezel' }, svg);
    const ticks = [];
    for (let m = 1; m < 10 - 1e-9; m += m < 2 ? 0.1 : m < 5 ? 0.2 : 0.5) ticks.push(+m.toFixed(1));
    ticks.forEach(m => {
      const a = Math.log10(m) * 360;
      const major = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9].includes(m);
      const [x1, y1] = polar(C2, C2, 114, a), [x2, y2] = polar(C2, C2, major ? 106 : 110, a);
      el('line', { x1, y1, x2, y2, class: 'cr-fc-tick' }, svg);
      if (major) { const [tx, ty] = polar(C2, C2, 100, a); text(svg, tx, ty, String(m), 'cr-fc-num'); }
    });
    // 距離の指標(回る)
    const distG = el('g', {}, svg);
    el('path', { d: `M${C2},${C2 - 115} L${C2 - 4},${C2 - 106} L${C2 + 4},${C2 - 106} Z`, class: 'cr-fc-dist' }, distG);

    // 方位環＋星図(回る)
    const rose = el('g', {}, svg);
    el('circle', { cx: C2, cy: C2, r: 94, class: 'cr-fc-rose' }, rose);
    for (let a = 0; a < 360; a += 5) {
      const len = a % 30 === 0 ? 9 : a % 10 === 0 ? 6 : 3;
      const [x1, y1] = polar(C2, C2, 93, a), [x2, y2] = polar(C2, C2, 93 - len, a);
      el('line', { x1, y1, x2, y2, class: 'cr-fc-tick' }, rose);
      if (a % 30 === 0) {
        const [tx, ty] = polar(C2, C2, 76, a);
        const lab = { 0: '北', 90: '東', 180: '南', 270: '西' }[a] || String(a / 10);
        text(rose, tx, ty, lab, a % 90 === 0 ? 'cr-fc-card' : 'cr-fc-num', { transform: `rotate(${a} ${tx} ${ty})` });
      }
    }
    el('circle', { cx: C2, cy: C2, r: R_SKY, class: 'cr-fc-sky' }, rose);
    [80, 70].forEach(e => el('circle', { cx: C2, cy: C2, r: skyR(e), class: 'cr-fc-ring' }, rose));
    for (let a = 0; a < 360; a += 45) {
      const [x, y] = polar(C2, C2, R_SKY, a);
      el('line', { x1: C2, y1: C2, x2: x, y2: y, class: 'cr-fc-ring' }, rose);
    }
    const pt = p => polar(C2, C2, skyR(p.el), p.az);
    if (trail.length > 1) {
      el('polyline', { points: trail.map(p => pt(p).join(',')).join(' '), class: 'cr-fc-trail' }, rose);
    }
    trail.slice(0, -1).forEach(p => { const [x, y] = pt(p); el('circle', { cx: x, cy: y, r: 1.6, class: 'cr-fc-past' }, rose); });
    let opArrow = null;
    const [cx, cy] = pt(cur);
    if (prev) {
      const [px, py] = pt(prev);
      el('circle', { cx: px, cy: py, r: 3, class: 'cr-fc-prev' }, rose);
      if (Math.hypot(cx - px, cy - py) > 0.8) {
        opArrow = el('line', { x1: px, y1: py, x2: cx, y2: cy, class: 'cr-fc-op' }, rose);
      }
    }
    el('circle', { cx, cy, r: 6, class: 'cr-fc-glow' }, rose);
    el('circle', { cx, cy, r: 3.2, class: 'cr-fc-cur' }, rose);
    // 固定の指標(真上)と天頂
    el('path', { d: `M${C2},${C2 - 85} L${C2 - 5},${C2 - 95} L${C2 + 5},${C2 - 95} Z`, class: 'cr-fc-lubber' }, svg);
    el('path', { d: `M${C2 - 4},${C2} H${C2 + 4} M${C2},${C2 - 4} V${C2 + 4}`, class: 'cr-fc-zenith' }, svg);

    const rot = az => rose.setAttribute('transform', `rotate(${-az} ${C2} ${C2})`);
    const drot = d => distG.setAttribute('transform', `rotate(${Math.log10(mant(d)) * 360} ${C2} ${C2})`);
    const a0 = prev ? prev.az : cur.az, a1 = cur.az;
    let dAz = ((a1 - a0 + 540) % 360) - 180;
    const m0 = Math.log10(mant(prev ? prev.dist : cur.dist)) * 360, m1 = Math.log10(mant(cur.dist)) * 360;
    if (reduce) { rot(a1); drot(cur.dist); return { step() {} }; }
    rot(a0); distG.setAttribute('transform', `rotate(${m0} ${C2} ${C2})`);
    if (opArrow) { const L = Math.hypot(cx - opArrow.x1.baseVal.value, cy - opArrow.y1.baseVal.value); opArrow.style.strokeDasharray = L; opArrow.style.strokeDashoffset = L; }
    const T0 = 0.8, T1 = 3.2;                      // 回り始めと回り終わり(秒)
    const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    return {
      step(t) {
        const x = ease(Math.max(0, Math.min(1, (t - T0) / (T1 - T0))));
        rot(a0 + dAz * x);
        distG.setAttribute('transform', `rotate(${m0 + (m1 - m0) * x} ${C2} ${C2})`);
        if (opArrow) opArrow.style.strokeDashoffset = (1 - x) * parseFloat(opArrow.style.strokeDasharray);
      }
    };
  }

  function start() {
    document.querySelectorAll('.cr-panel').forEach(panel => {
      const src = panel.querySelector('.cr-data');
      if (!src) return;
      const data = JSON.parse(src.textContent);
      const g = data.gauge || {};
      const sway = g.sway != null ? +g.sway : 1.2;
      const movers = [];
      panel.querySelectorAll('svg.cr-gauge').forEach(svg => {
        const n = gauge(svg, svg.dataset.kind);
        if (svg.dataset.kind === 'outer') {
          movers.push(Needle(n.red, +g.outer, sway));
          movers.push(Needle(n.black, +g.outer_felt, sway));
        } else {
          movers.push(Needle(n.black, +g.inner, sway));
        }
      });
      const fcSvg = panel.querySelector('svg.cr-fc');
      if (fcSvg && data.fc) movers.push(flightComputer(fcSvg, data));
      if (reduce) return;
      let visible = true, last = null, t = 0;
      new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(panel);
      (function loop(now) {
        const dt = last == null ? 0 : Math.min(0.05, (now - last) / 1000);
        last = now;
        if (visible) { t += dt; movers.forEach(m => m.step(t, dt)); }
        requestAnimationFrame(loop);
      })(performance.now());
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
