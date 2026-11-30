/* ニルクレシアンズ・マンション
 *   ヒーローの街と同じアイソメトリック・ワイヤーフレームで、
 *   積み増しと張り出しだらけの一棟を描き、構成員の部屋だけ壁を切り欠いて見せる。
 *     .mn-scene          … 全景（subcontents/staff.html）
 *     canvas[data-room]  … 一部屋を大きく（_layouts/author.html）
 *   部屋番号と灯りの色は _data/rooms.yml、建物の中の位置はこのファイルの ROOMS。
 *   構成員を増やすときは、rooms.yml と ROOMS の両方に足す。
 */
(function () {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 灯りの色はページの data-accent（もとは _data/rooms.yml）から受け取る
  const ACCENT = {};
  const accent = key => ACCENT[key] || '#9aa3ad';

  const LAMP = 'rgba(244,184,96,0.85)';
  const PALE = 'rgba(254,244,244,0.7)';

  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const B = (i0, i1, j0, j1, k0, k1) => ({ i0, i1, j0, j1, k0, k1 });

  /* ───────── 描画の道具 ─────────
     座標：i は右下、j は左下、k は上。見える面は 上・左（+j 側）・右（+i 側） */
  function Pen(ctx, u, ox, oy, dpr, wire) {
    const P = (i, j, k) => [ox + (i - j) * u, oy + (i + j) * u / 2 - k * u];

    function poly(pts, fill, stroke, lw) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let n = 1; n < pts.length; n++) ctx.lineTo(pts[n][0], pts[n][1]);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 0.8; ctx.stroke(); }
    }
    function line(a, b, stroke, lw) {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = stroke || wire; ctx.lineWidth = lw || 0.8; ctx.stroke();
    }

    // 面の上の点。s は面の左端からの距離、t は下端からの高さ
    //   L/R = 外の左面・右面、BL/BR = 部屋の奥の壁（左・右）
    function on(face, b, s, t) {
      if (face === 'L')  return P(b.i0 + s, b.j1, b.k0 + t);
      if (face === 'R')  return P(b.i1, b.j1 - s, b.k0 + t);
      if (face === 'BL') return P(b.i0 + s, b.j0, b.k0 + t);
      return P(b.i0, b.j1 - s, b.k0 + t);
    }
    const quad = (face, b, s0, s1, t0, t1, fill, stroke, lw) =>
      poly([on(face, b, s0, t0), on(face, b, s1, t0), on(face, b, s1, t1), on(face, b, s0, t1)], fill, stroke, lw);

    function box(b, o) {
      o = o || {};
      const s = o.stroke === undefined ? wire : o.stroke;
      poly([P(b.i0, b.j1, b.k0), P(b.i1, b.j1, b.k0), P(b.i1, b.j1, b.k1), P(b.i0, b.j1, b.k1)], o.left || '#0a0c12', s, o.lw);
      poly([P(b.i1, b.j1, b.k0), P(b.i1, b.j0, b.k0), P(b.i1, b.j0, b.k1), P(b.i1, b.j1, b.k1)], o.right || '#0d1018', s, o.lw);
      poly([P(b.i0, b.j0, b.k1), P(b.i1, b.j0, b.k1), P(b.i1, b.j1, b.k1), P(b.i0, b.j1, b.k1)], o.top || '#10131c', s, o.lw);
    }

    // 面に貼りつく座標系にして描く（x は面に沿って右へ、y は下へ。単位は 1/100 マス）
    function onFace(face, b, s, t, fn) {
      const p = on(face, b, s, t);
      const slope = (face === 'L' || face === 'BL') ? 0.5 : -0.5;
      ctx.save();
      ctx.setTransform(dpr * u / 100, dpr * u * slope / 100, 0, dpr * u / 100, dpr * p[0], dpr * p[1]);
      fn(ctx);
      ctx.restore();
    }

    // 立てて置く絵（アイコン）。足もと中央を (i,j,k) に合わせる
    //   tilt は足もとを軸に傾ける、spin は絵の中心を軸に回す（どちらもラジアン）
    function billboard(img, i, j, k, size, tilt, spin) {
      if (!img || !img._ok) return;
      const p = P(i, j, k), w = size * u;
      ctx.save();
      ctx.translate(p[0], p[1]);
      if (tilt) ctx.rotate(tilt);
      if (spin) {
        ctx.translate(0, -w / 2);
        ctx.rotate(spin);
        ctx.drawImage(img, -w / 2, -w / 2, w, w);
      } else {
        ctx.drawImage(img, -w / 2, -w, w, w);
      }
      ctx.restore();
    }

    // 円柱（タンク・缶・瓶）
    function cylinder(i, j, k0, k1, r, fill, top, stroke) {
      const a = P(i, j, k0), b = P(i, j, k1), rx = r * u * 1.41, ry = rx / 2;
      ctx.beginPath();
      ctx.ellipse(a[0], a[1], rx, ry, 0, 0, Math.PI);
      ctx.lineTo(b[0] - rx, b[1]);
      ctx.ellipse(b[0], b[1], rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = stroke || wire; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(b[0], b[1], rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = top; ctx.fill(); ctx.stroke();
    }

    return { ctx, u, P, poly, line, on, quad, box, onFace, billboard, cylinder, wire };
  }

  /* ───────── 部屋の中身 ─────────
     家具の位置は部屋に対する割合（fx: i 方向, fy: j 方向, z: 高さ）で書くので、
     マンションの小さな部屋と、個別ページの大きな部屋で同じものが使える */
  function drawRoom(pen, r, key, img, opt) {
    const { ctx, P, poly, line, quad, box, onFace, billboard, cylinder } = pen;
    const w = r.i1 - r.i0, d = r.j1 - r.j0, h = r.k1 - r.k0;
    const I = fx => r.i0 + fx * w, J = fy => r.j0 + fy * d, K = z => r.k0 + z * h;
    const F = (fx0, fx1, fy0, fy1, z0, z1) => B(I(fx0), I(fx1), J(fy0), J(fy1), K(z0), K(z1));
    const wood = { left: '#4a3324', right: '#5a3f2b', top: '#7a5638', stroke: 'rgba(20,12,8,0.9)' };
    const dark = { left: '#14161d', right: '#191c24', top: '#232733', stroke: 'rgba(243,230,216,0.45)' };

    // 床下のスラブと、張り出しを支える方杖
    if (opt.brace) {
      const k = r.k0 - 0.18;
      if (opt.brace === 'L') for (const fx of [0.08, 0.92]) line(P(I(fx), r.j1, k), P(I(fx), r.j0, k - d * 0.7), pen.wire, 1);
      else for (const fy of [0.08, 0.92]) line(P(r.i1, J(fy), k), P(r.i0, J(fy), k - w * 0.7), pen.wire, 1);
    }
    box(B(r.i0 - 0.08, r.i1, r.j0 - 0.08, r.j1, r.k0 - 0.18, r.k0), { left: '#171a22', right: '#1b1f28', top: '#2a2019' });

    // 奥の壁（灯りは上から）
    const wall = (face, len, base, glow) => {
      const top = pen.on(face, r, len / 2, h), bot = pen.on(face, r, len / 2, 0);
      const g = ctx.createLinearGradient(top[0], top[1], bot[0], bot[1]);
      g.addColorStop(0, glow); g.addColorStop(1, base);
      quad(face, r, 0, len, 0, h, g, pen.wire, 0.9);
    };
    wall('BL', w, '#3b2a20', '#8a6440');
    wall('BR', d, '#2f2119', '#6e4f34');
    // 床
    poly([P(r.i0, r.j0, r.k0), P(r.i1, r.j0, r.k0), P(r.i1, r.j1, r.k0), P(r.i0, r.j1, r.k0)], '#4c3626', 'rgba(20,12,8,0.6)');
    for (let n = 1; n < 6; n++) line(P(r.i0, J(n / 6), r.k0), P(r.i1, J(n / 6), r.k0), 'rgba(20,12,8,0.45)');
    // 灯りの色（その人の色をうっすら）
    ctx.save();
    ctx.globalAlpha = 0.14;
    quad('BL', r, 0, w, 0, h, accent(key));
    quad('BR', r, 0, d, 0, h, accent(key));
    ctx.restore();

    // 窓（左の壁）：外は夜明け
    const win = (s0, s1, t0, t1) => {
      const a = pen.on('BL', r, s0, t1), b = pen.on('BL', r, s0, t0);
      const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, '#b4442e'); g.addColorStop(0.6, '#5b2a4a'); g.addColorStop(1, '#1b2034');
      quad('BL', r, s0, s1, t0, t1, g, '#1a110c', 1.4);
      line(pen.on('BL', r, (s0 + s1) / 2, t0), pen.on('BL', r, (s0 + s1) / 2, t1), '#1a110c', 1);
    };
    // 額に入れたアイコン（右の壁）
    const frame = (s, t, size) => {
      quad('BR', r, s - 0.05, s + size + 0.05, t - 0.05, t + size + 0.05, '#e9e2d4', '#1a110c', 1);
      if (img && img._ok) {
        onFace('BR', r, s, t + size, c => c.drawImage(img, 0, 0, size * 100, size * 100));
      }
    };
    const papers = (n, seed) => {
      const R = mulberry(seed);
      for (let k = 0; k < n; k++) {
        const fx = 0.15 + R() * 0.7, fy = 0.3 + R() * 0.6;
        poly([P(I(fx), J(fy), r.k0), P(I(fx + 0.09), J(fy + 0.02), r.k0), P(I(fx + 0.07), J(fy + 0.11), r.k0), P(I(fx - 0.02), J(fy + 0.09), r.k0)], '#d9d2c2', '#6b6255', 0.6);
      }
    };
    const shelfBooks = (face, s0, s1, t, th, seed) => {
      const R = mulberry(seed), cols = ['#b5564a', '#4f7f86', '#c99b47', '#6d5a8c', '#d8d0c0', '#55704a'];
      let s = s0;
      while (s < s1 - 0.04) {
        const bw = 0.05 + R() * 0.07, bh = th * (0.65 + R() * 0.35);
        quad(face, r, s, Math.min(s + bw, s1), t, t + bh, cols[Math.floor(R() * cols.length)], 'rgba(20,12,8,0.8)', 0.5);
        s += bw + 0.008;
      }
      line(pen.on(face, r, s0 - 0.05, t), pen.on(face, r, s1 + 0.05, t), '#2a1a10', 2);
    };

    if (key === 'ina') {            // 管理人室：行先案内板・鯖のクッションの棚・はしご（上の 201 へ）
      quad('BL', r, w * 0.3, w * 0.86, h * 0.48, h * 0.86, '#0d0f14', 'rgba(243,230,216,0.6)', 1);
      for (let row = 0; row < 3; row++) {
        const t = h * (0.76 - row * 0.1);
        quad('BL', r, w * 0.34, w * 0.4, t, t + h * 0.05, LAMP);
        quad('BL', r, w * 0.43, w * (0.62 + (row % 2) * 0.08), t, t + h * 0.05, '#ebe7df');
        quad('BL', r, w * 0.76, w * 0.82, t, t + h * 0.05, LAMP);
      }
      // 鯖のクッション（アイコンの鯖缶の中身）を、壁の棚に寝かせて置く
      const saba = (s, t, len, tall) => onFace('BR', r, s, t + tall, c => {
        const W = len * 100, H = tall * 100;
        const body = () => { c.beginPath(); c.ellipse(W * 0.6, H * 0.54, W * 0.38, H * 0.45, 0, 0, Math.PI * 2); };
        c.fillStyle = '#3f6a84';                               // 尾びれ
        c.beginPath(); c.moveTo(W * 0.28, H * 0.54); c.quadraticCurveTo(W * 0.1, H * 0.2, W * 0.02, H * 0.18);
        c.quadraticCurveTo(W * 0.1, H * 0.54, W * 0.02, H * 0.9); c.quadraticCurveTo(W * 0.1, H * 0.86, W * 0.28, H * 0.54); c.fill();
        body(); c.fillStyle = '#4d7d99'; c.fill();
        c.save(); body(); c.clip();
        c.fillStyle = '#dfe7ea'; c.fillRect(0, H * 0.6, W, H);  // 腹
        c.strokeStyle = '#24394a'; c.lineWidth = H * 0.07; c.lineCap = 'round';
        for (const x of [0.46, 0.58, 0.7]) {                   // 背の縞
          c.beginPath(); c.moveTo(W * x, H * 0.1);
          c.quadraticCurveTo(W * (x + 0.06), H * 0.32, W * x, H * 0.52); c.stroke();
        }
        c.restore();
        body(); c.strokeStyle = 'rgba(20,30,40,0.75)'; c.lineWidth = H * 0.05; c.stroke();
        c.fillStyle = '#f3efe5'; c.beginPath(); c.arc(W * 0.84, H * 0.42, H * 0.13, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#0d0f14'; c.beginPath(); c.arc(W * 0.855, H * 0.43, H * 0.075, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#24394a'; c.lineWidth = H * 0.04;     // 口
        c.beginPath(); c.arc(W * 0.93, H * 0.64, H * 0.07, Math.PI * 0.6, Math.PI * 1.2); c.stroke();
      });
      for (const [t, fish] of [[0.34, [[0.17, 0.3, 0.25], [0.46, 0.27, 0.22]]], [0.62, [[0.36, 0.28, 0.23]]]]) {
        line(pen.on('BR', r, d * 0.12, h * t), pen.on('BR', r, d * 0.78, h * t), '#2a1a10', 2);
        for (const [s0, len, tall] of fish) saba(d * s0, h * t, d * len, h * tall);
      }
      // はしご
      const lx = 0.13, ly = 0.07;
      for (const o of [0, 0.11]) line(P(I(lx + o), J(ly), r.k0), P(I(lx + o), J(ly), r.k1 + (opt.ladderUp || 0)), '#e9d9bd', 1.2);
      for (let z = 0.1; z < 1 + (opt.ladderUp || 0) / h; z += 0.12) line(P(I(lx), J(ly), K(z)), P(I(lx + 0.11), J(ly), K(z)), '#e9d9bd', 1);
      box(F(0.38, 0.84, 0.3, 0.52, 0, 0.3), wood);                       // 帳場の机
      box(F(0.7, 0.76, 0.34, 0.4, 0.3, 0.44), dark);
      cylinder(I(0.73), J(0.37), K(0.44), K(0.5), w * 0.05, '#e8a54a', '#ffe1a6', '#1a110c');
      box(F(0.42, 0.58, 0.34, 0.46, 0.3, 0.33), { left: '#d9d2c2', right: '#c9c1b0', top: '#efe9da', stroke: '#6b6255' });
      box(F(0.52, 0.68, 0.62, 0.78, 0, 0.18), dark);                     // 椅子
    }

    if (key === 'qidri') {          // 和室：短冊・ちゃぶ台・傘
      for (let n = 1; n < 4; n++) line(P(I(n / 4), r.j0, r.k0), P(I(n / 4), r.j1, r.k0), 'rgba(190,200,120,0.55)', 1.2);
      poly([P(I(0.04), J(0.04), r.k0), P(I(0.96), J(0.04), r.k0), P(I(0.96), J(0.96), r.k0), P(I(0.04), J(0.96), r.k0)], 'rgba(150,160,80,0.28)', 'rgba(40,34,12,0.8)');
      win(w * 0.66, w * 0.92, h * 0.4, h * 0.82);
      const tz = ['#e46a83', '#ebe7df', '#9a72d4'];
      for (let n = 0; n < 3; n++) {
        const s = w * (0.12 + n * 0.17);
        quad('BL', r, s, s + w * 0.09, h * 0.3, h * 0.9, tz[n], '#1a110c', 0.8);
        for (let q = 0; q < 5; q++) line(pen.on('BL', r, s + w * 0.045, h * (0.82 - q * 0.1)), pen.on('BL', r, s + w * 0.045, h * (0.76 - q * 0.1)), '#2a1a10', 1.2);
      }
      billboard(img, I(0.19), J(0.72), K(0), h * 0.58, -0.12);              // 傘
      box(F(0.56, 0.72, 0.28, 0.44, 0, 0.06), { left: '#5a3a6e', right: '#684580', top: '#7c5596', stroke: '#1a110c' });
      for (const [fx, fy] of [[0.38, 0.5], [0.68, 0.5], [0.38, 0.72], [0.68, 0.72]]) line(P(I(fx), J(fy), K(0)), P(I(fx), J(fy), K(0.18)), '#2a1a10', 2);
      box(F(0.34, 0.72, 0.46, 0.76, 0.18, 0.22), wood);
      box(F(0.42, 0.54, 0.54, 0.68, 0.22, 0.235), { left: '#d9d2c2', right: '#c9c1b0', top: '#efe9da', stroke: '#6b6255' });
      cylinder(I(0.63), J(0.6), K(0.22), K(0.3), w * 0.035, '#5c7f73', '#a9c4a0', '#1a110c');
    }

    if (key === 'mewoka') {         // ゲーム部：大きな画面・ゲーム機・猫
      quad('BL', r, w * 0.18, w * 0.82, h * 0.34, h * 0.84, '#05070b', 'rgba(243,230,216,0.7)', 1.4);
      if (!opt.noScreen) screen(pen, r, 0);
      box(F(0.26, 0.74, 0.08, 0.26, 0, 0.18), dark);
      box(F(0.34, 0.5, 0.12, 0.22, 0.18, 0.25), { left: '#3a3f4c', right: '#454b5a', top: '#59607a', stroke: '#0a0b0e' });
      box(F(0.2, 0.46, 0.54, 0.8, 0, 0.12), { left: '#3a5a6e', right: '#456a80', top: '#55809a', stroke: '#1a110c' });
      line(P(I(0.42), J(0.24), K(0.2)), P(I(0.4), J(0.62), K(0.12)), '#0a0b0e', 1);
      box(F(0.36, 0.46, 0.6, 0.66, 0.12, 0.17), dark);
      frame(d * 0.42, h * 0.5, h * 0.26);
      billboard(img, I(0.74), J(0.66), K(0), h * 0.46);                   // 黒猫
    }

    if (key === 'hasuma') {         // 電算担当：サーバー棚・画面二枚・蓮の水鉢
      quad('BL', r, w * 0.36, w * 0.62, h * 0.42, h * 0.7, '#0b1418', 'rgba(243,230,216,0.6)', 1);
      quad('BL', r, w * 0.65, w * 0.91, h * 0.42, h * 0.7, '#0b1418', 'rgba(243,230,216,0.6)', 1);
      for (let n = 0; n < 5; n++) {
        const t = h * (0.66 - n * 0.048);
        quad('BL', r, w * 0.38, w * (0.44 + ((n * 7) % 5) * 0.035), t, t + h * 0.018, '#6fe0b0');
        quad('BL', r, w * 0.67, w * (0.75 + ((n * 3) % 4) * 0.035), t, t + h * 0.018, '#8fc6ff');
      }
      box(F(0.04, 0.24, 0.12, 0.46, 0, 0.82), dark);                     // サーバー棚
      for (let n = 0; n < 6; n++) line(P(I(0.24), J(0.46), K(0.12 + n * 0.12)), P(I(0.24), J(0.12), K(0.12 + n * 0.12)), 'rgba(243,230,216,0.3)');
      if (!opt.noScreen) leds(pen, r, 0);
      box(F(0.34, 0.92, 0.12, 0.34, 0.24, 0.3), wood);
      for (const fx of [0.36, 0.9]) line(P(I(fx), J(0.32), K(0)), P(I(fx), J(0.32), K(0.24)), '#2a1a10', 2.4);
      box(F(0.48, 0.72, 0.24, 0.32, 0.3, 0.33), dark);
      line(P(I(0.24), J(0.3), K(0.06)), P(I(0.5), J(0.42), K(0)), '#0a0b0e', 1.4);
      line(P(I(0.5), J(0.42), K(0)), P(I(0.62), J(0.3), K(0.1)), '#0a0b0e', 1.4);
      cylinder(I(0.62), J(0.72), K(0), K(0.1), w * 0.13, '#2f5560', '#4f8a92', '#1a110c');
      billboard(img, I(0.62), J(0.72), K(0.07), h * 0.34);                // 蓮
      frame(d * 0.2, h * 0.46, h * 0.26);
    }

    if (key === 'naruha') {         // 研究者：黒板・実験台の瓶・本棚
      quad('BL', r, w * 0.14, w * 0.86, h * 0.36, h * 0.88, '#1f3b30', '#8a6a48', 2);
      const chalk = 'rgba(235,240,230,0.85)';
      const bl = (s0, t0, s1, t1) => line(pen.on('BL', r, w * s0, h * t0), pen.on('BL', r, w * s1, h * t1), chalk, 0.9);
      bl(0.2, 0.78, 0.42, 0.78); bl(0.46, 0.79, 0.5, 0.79); bl(0.46, 0.76, 0.5, 0.76); bl(0.54, 0.78, 0.8, 0.78);
      bl(0.2, 0.66, 0.6, 0.66); bl(0.2, 0.55, 0.34, 0.55);
      bl(0.62, 0.44, 0.72, 0.66); bl(0.72, 0.66, 0.82, 0.44); bl(0.62, 0.44, 0.82, 0.44);
      shelfBooks('BR', d * 0.1, d * 0.5, h * 0.18, h * 0.2, 11);
      shelfBooks('BR', d * 0.1, d * 0.5, h * 0.46, h * 0.2, 23);
      frame(d * 0.6, h * 0.48, h * 0.28);                                 // 楓
      box(F(0.24, 0.86, 0.36, 0.6, 0.26, 0.31), dark);
      for (const fx of [0.27, 0.83]) line(P(I(fx), J(0.58), K(0)), P(I(fx), J(0.58), K(0.26)), '#14161d', 3);
      const flasks = [[0.36, '#3fb6a8', 0.13], [0.5, '#e46a83', 0.2], [0.64, '#a184e6', 0.1], [0.75, '#e3a73b', 0.16]];
      for (const [fx, col, hh] of flasks) {
        cylinder(I(fx), J(0.48), K(0.31), K(0.31 + hh), w * 0.038, col, '#e9f2f0', 'rgba(243,230,216,0.85)');
        line(P(I(fx), J(0.48), K(0.31 + hh)), P(I(fx), J(0.48), K(0.37 + hh)), 'rgba(243,230,216,0.85)', 1.6);
      }
      papers(4, 5);
    }

    if (key === 'naduki') {         // マスコット：おもちゃ箱・積み木・風船・クロワッサン
      win(w * 0.56, w * 0.88, h * 0.4, h * 0.82);
      box(F(0.1, 0.42, 0.1, 0.36, 0, 0.26), { left: '#9a3f36', right: '#b04a3e', top: '#3a1d16', stroke: '#1a110c' });
      quad('BL', r, w * 0.1, w * 0.42, h * 0.3, h * 0.5, '#b04a3e', '#1a110c', 1);
      const cube = (fx, fy, z, col) => box(F(fx, fx + 0.1, fy, fy + 0.1, z, z + 0.12), { left: col, right: col, top: '#f3efe5', stroke: '#1a110c' });
      cube(0.17, 0.18, 0.26, '#5da9e9'); cube(0.29, 0.16, 0.26, '#e3a73b');
      cube(0.12, 0.58, 0, '#3fb6a8'); cube(0.23, 0.58, 0, '#a184e6'); cube(0.17, 0.58, 0.12, '#e46a83');
      const b0 = P(I(0.84), J(0.18), K(0.1)), b1 = P(I(0.84), J(0.18), K(0.72));
      line(b0, b1, 'rgba(243,230,216,0.7)', 0.8);
      ctx.beginPath(); ctx.ellipse(b1[0], b1[1] - pen.u * h * 0.08, pen.u * h * 0.08, pen.u * h * 0.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e2564a'; ctx.fill();
      for (const [fx, fy] of [[0.52, 0.52], [0.76, 0.52], [0.52, 0.74], [0.76, 0.74]]) line(P(I(fx), J(fy), K(0)), P(I(fx), J(fy), K(0.18)), '#2a1a10', 2);
      box(F(0.48, 0.8, 0.48, 0.78, 0.18, 0.23), wood);
      cylinder(I(0.64), J(0.63), K(0.23), K(0.245), w * 0.1, '#cfc8ba', '#efe9da', '#6b6255');
      billboard(img, I(0.64), J(0.65), K(0.21), h * 0.3, 0, Math.PI);     // クロワッサン（ひっくり返して皿に座らせる）
      frame(d * 0.34, h * 0.5, h * 0.24);
    }

    if (key === 'sento') {          // 物語創作担当：本棚・原稿の机・万年筆
      win(w * 0.6, w * 0.9, h * 0.42, h * 0.84);
      for (let n = 0; n < 3; n++) shelfBooks('BR', d * 0.08, d * 0.86, h * (0.12 + n * 0.27), h * 0.2, 31 + n);
      shelfBooks('BL', w * 0.12, w * 0.48, h * 0.62, h * 0.18, 47);
      for (const [fx, fy] of [[0.36, 0.3], [0.84, 0.3], [0.36, 0.5], [0.84, 0.5]]) line(P(I(fx), J(fy), K(0)), P(I(fx), J(fy), K(0.28)), '#2a1a10', 2);
      box(F(0.32, 0.88, 0.26, 0.54, 0.28, 0.33), wood);
      const sheet = { left: '#c9c1b0', right: '#bdb5a3', top: '#efe9da', stroke: '#6b6255' };
      box(F(0.38, 0.54, 0.3, 0.46, 0.33, 0.42), sheet);
      box(F(0.6, 0.74, 0.34, 0.5, 0.33, 0.345), sheet);
      billboard(img, I(0.8), J(0.4), K(0.33), h * 0.3);                   // 万年筆
      box(F(0.5, 0.68, 0.62, 0.8, 0, 0.18), dark);
      papers(9, 9);
    }

    if (!['ina', 'qidri', 'mewoka', 'hasuma', 'naruha', 'naduki', 'sento'].includes(key)) {
      win(w * 0.6, w * 0.9, h * 0.42, h * 0.84);
      frame(d * 0.36, h * 0.46, h * 0.3);
      box(F(0.34, 0.72, 0.42, 0.72, 0.2, 0.25), wood);
    }
  }

  // 動くもの：ゲーム画面と、サーバーのランプ
  function screen(pen, r, t) {
    const w = r.i1 - r.i0, h = r.k1 - r.k0, step = Math.floor(t / 420);
    pen.quad('BL', r, w * 0.21, w * 0.79, h * 0.38, h * 0.8, step % 9 === 0 ? '#2d4a7a' : '#1d3358');
    pen.quad('BL', r, w * 0.21, w * 0.79, h * 0.38, h * 0.47, '#3f8a52');
    const x = 0.25 + ((step * 0.045) % 0.45), jump = (step % 6 < 3) ? 0 : 0.08;
    pen.quad('BL', r, w * x, w * (x + 0.07), h * (0.47 + jump), h * (0.57 + jump), '#f4b860');
    pen.quad('BL', r, w * 0.6, w * 0.7, h * 0.62, h * 0.67, '#ebe7df');
  }
  function leds(pen, r, t) {
    const w = r.i1 - r.i0, d = r.j1 - r.j0, h = r.k1 - r.k0;
    const R = mulberry(77 + Math.floor(t / 300));
    for (let n = 0; n < 6; n++) for (let m = 0; m < 3; m++) {
      const on = R() > 0.45;
      const p = pen.P(r.i0 + w * 0.24, r.j0 + d * (0.4 - m * 0.07), r.k0 + h * (0.17 + n * 0.12));
      pen.ctx.fillStyle = on ? (m === 2 ? '#f4b860' : '#6fe0b0') : '#23302c';
      pen.ctx.fillRect(p[0] - 1, p[1] - 1, Math.max(1.4, pen.u * 0.07), Math.max(1.4, pen.u * 0.07));
    }
  }

  /* ───────── 建物の設計図 ───────── */
  // 構成員の部屋。side は張り出している面、tag は名札を出す側
  const ROOMS = [
    { key: 'naruha', b: B(0.3, 2.7, 8, 10, 10.6, 12.4), side: 'L', tag: 'left',  dy: -34, mdy: -52 },
    { key: 'mewoka', b: B(0.4, 2.8, 8, 10, 6.4, 8.2),   side: 'L', tag: 'left',  dy: -26, mdy: -52 },
    { key: 'qidri',  b: B(2.2, 4.6, 8, 10, 2.9, 4.7),   side: 'L', tag: 'left',  dy: -14, mdy: -48 },
    { key: 'ina',    b: B(4.6, 7.0, 8, 10, 0.2, 2.0),   side: 'L', tag: 'left',  dy: 34,  mdy: 44 },
    { key: 'naduki', b: B(5.6, 8.0, 3.2, 5.6, 12.2, 14.0), side: null, tag: 'right', dy: -40, mdy: -40 },
    { key: 'sento',  b: B(8, 10, 0.4, 2.8, 8.0, 9.8),   side: 'R', tag: 'right', dy: -26, mdy: -56 },
    { key: 'hasuma', b: B(8, 10, 3.4, 5.8, 3.6, 5.4),   side: 'R', tag: 'right', dy: 22,  mdy: 46 },
  ];

  // 塔の束：[i0, i1, j0, j1, 高さ, 屋上に置くもの]
  const TOWERS = [
    [0, 3, 0, 3, 18, 'antenna'], [3, 6, 0, 3, 15, 'tank'],  [6, 8, 0, 3, 13, 'antenna'],
    [0, 3, 3, 6, 15, 'shack'],   [3, 6, 3, 6, 17, 'tank'],  [6, 8, 3, 6, 12, null],
    [0, 3, 6, 8, 13, 'tank'],    [3, 6, 6, 8, 10, 'laundry'], [6, 8, 6, 8, 7, 'laundry'],
  ];

  // 突き出し看板。サイトの部署の名前を掲げる
  const SIGNS = [
    { b: B(3.9, 4.05, 8, 9.0, 6.0, 9.6),   face: 'R', text: 'すばこ',   color: '#e3a73b' },
    { b: B(0.0, 0.15, 8, 8.8, 0.6, 4.0),   face: 'R', text: '短歌',     color: '#e46a83' },
    { b: B(5.9, 6.05, 8, 8.9, 5.4, 9.4),   face: 'R', text: '夢似科学', color: '#a184e6' },
    { b: B(8, 9.0, 6.6, 6.75, 6.4, 9.8),   face: 'L', text: '測候所',   color: '#3fb6a8' },
    { b: B(8, 9.0, 0.0, 0.15, 2.6, 6.0),   face: 'L', text: '文芸部',   color: '#e46a83' },
    { b: B(8, 9.0, 7.6, 7.75, 2.0, 5.0),   face: 'L', text: '工作',     color: '#5da9e9' },
  ];

  const hit = (a, b) => a.i0 < b.i1 && b.i0 < a.i1 && a.j0 < b.j1 && b.j0 < a.j1 && a.k0 < b.k1 && b.k0 < a.k1;
  // u=1 のときの画面上の外接矩形
  const flat = b => ({ x0: b.i0 - b.j1, x1: b.i1 - b.j0, y0: (b.i0 + b.j0) / 2 - b.k1, y1: (b.i1 + b.j1) / 2 - b.k0 });
  const cross2 = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

  function plan() {
    const R = mulberry(20240415);
    const items = [];

    // 塔を数階ずつの箱に分けて、少しずつずらして積む
    TOWERS.forEach(([i0, i1, j0, j1, top, roof], t) => {
      let k = 0, n = 0;
      while (k < top) {
        let hh = 2 + Math.floor(R() * 3);
        if (top - k - hh < 2) hh = top - k;
        const inset = () => R() < 0.45 ? 0 : R() * 0.28;
        const b = B(i0 + inset(), i1 - inset(), j0 + inset(), j1 - inset(), k, k + hh);
        items.push({ b, kind: 'block', seed: t * 100 + n });
        k += hh; n++;
        // 階の境の庇
        if (k < top && R() < 0.5) {
          items.push({ b: B(i0, i1, j0, j1, k, k + 0.12), kind: 'slab' });
          k += 0.12;
        }
      }
      items.push({ b: B(i0, i1, j0, j1, k, k + 0.16), kind: 'slab' });
      if (roof) items.push({ b: B(i0 + 0.2, i1 - 0.2, j0 + 0.2, j1 - 0.2, k + 0.16, k + 2.4), kind: 'roof', roof, seed: t });
    });

    ROOMS.forEach(r => items.push({ b: r.b, kind: 'room', room: r }));
    SIGNS.forEach(s => items.push({ b: s.b, kind: 'sign', sign: s }));

    // 外壁の出窓・室外機・違法な建て増し。部屋と看板にかぶるものは置かない
    const keep = ROOMS.map(r => ({ b: r.b, f: flat(r.b), d: r.b.i0 + r.b.i1 + r.b.j0 + r.b.j1 + r.b.k0 + r.b.k1 }))
      .concat(SIGNS.map(s => ({ b: s.b, f: flat(s.b), d: s.b.i0 + s.b.i1 + s.b.j0 + s.b.j1 + s.b.k0 + s.b.k1 })));
    const extra = [];
    for (let n = 0; n < 260 && extra.length < 58; n++) {
      const left = R() < 0.5;
      const big = R() < 0.18;
      const len = big ? 1.4 + R() * 0.8 : 0.45 + R() * 0.8;
      const dep = big ? 0.6 + R() * 0.7 : 0.18 + R() * 0.32;
      const hh = big ? 1 + R() * 0.8 : 0.35 + R() * 0.55;
      const s = R() * (8 - len);
      const tw = left ? [[0, 3, 13], [3, 6, 10], [6, 8, 7]] : [[0, 3, 13], [3, 6, 12], [6, 8, 7]];
      const top = tw.find(q => s + len / 2 < q[1])[2];
      const k = 0.4 + R() * (top - hh - 0.6);
      const b = left ? B(s, s + len, 8, 8 + dep, k, k + hh) : B(8, 8 + dep, s, s + len, k, k + hh);
      const f = flat(b), dist = b.i0 + b.i1 + b.j0 + b.j1 + b.k0 + b.k1;
      const grown = B(b.i0 - 0.1, b.i1 + 0.1, b.j0, b.j1, b.k0 - 0.1, b.k1 + 0.1);
      if (extra.some(e => hit(e.b, grown))) continue;
      if (keep.some(q => hit(q.b, grown) || (cross2(q.f, f) && dist > q.d - 3))) continue;
      extra.push({ b, kind: big ? 'annex' : (R() < 0.55 ? 'cage' : 'unit'), side: left ? 'L' : 'R', seed: 1000 + n });
    }
    return sortBoxes(items.concat(extra));
  }

  // 奥から手前へ並べる（重ならない直方体どうしの前後関係を見て整列）
  function sortBoxes(items) {
    const n = items.length, after = items.map(() => []), deg = new Array(n).fill(0);
    const E = 1e-6;
    const behind = (a, b) => a.i1 <= b.i0 + E || a.j1 <= b.j0 + E || a.k1 <= b.k0 + E;
    for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) {
      const a = items[x].b, b = items[y].b;
      if (!cross2(flat(a), flat(b))) continue;
      const ab = behind(a, b), ba = behind(b, a);
      if (ab && !ba) { after[x].push(y); deg[y]++; }
      else if (ba && !ab) { after[y].push(x); deg[x]++; }
    }
    const depth = it => it.b.i0 + it.b.i1 + it.b.j0 + it.b.j1 + it.b.k0 + it.b.k1;
    const done = new Array(n).fill(false), out = [];
    while (out.length < n) {
      let best = -1;
      for (let x = 0; x < n; x++) if (!done[x] && deg[x] <= 0 && (best < 0 || depth(items[x]) < depth(items[best]))) best = x;
      if (best < 0) for (let x = 0; x < n; x++) if (!done[x] && (best < 0 || deg[x] < deg[best])) best = x;
      done[best] = true; out.push(items[best]);
      after[best].forEach(y => deg[y]--);
    }
    return out;
  }

  function windows(pen, face, b, len, height, R, rate) {
    const cols = Math.max(1, Math.floor(len / 0.62)), cw = len / cols;
    for (let k = 0; k + 1 <= height + 0.05; k++) for (let m = 0; m < cols; m++) {
      const roll = R(), tone = R(), bar = R();
      const s0 = m * cw + cw * 0.2, s1 = m * cw + cw * 0.8, t0 = k + 0.28, t1 = k + 0.72;
      if (t1 > height) continue;
      if (roll < rate) pen.quad(face, b, s0, s1, t0, t1, tone < 0.8 ? LAMP : PALE);
      else if (roll < 0.75) pen.quad(face, b, s0, s1, t0, t1, '#07090e', pen.wire, 0.5);
      if (bar < 0.16) pen.line(pen.on(face, b, s0 - 0.05, t0 - 0.08), pen.on(face, b, s1 + 0.05, t0 - 0.08), pen.wire, 1.4);
    }
  }

  function drawItem(pen, it, imgs) {
    const { b } = it, { ctx } = pen;
    const w = b.i1 - b.i0, d = b.j1 - b.j0, h = b.k1 - b.k0;

    if (it.kind === 'block') {
      const R = mulberry(it.seed * 7919 + 13);
      const tone = ['#0a0c12', '#0c0b11', '#0a0e14', '#0e0d10'][Math.floor(R() * 4)];
      pen.box(b, { left: tone });
      windows(pen, 'L', b, w, h, R, 0.17);
      windows(pen, 'R', b, d, h, R, 0.12);
      // 配管
      if (R() < 0.6) {
        const s = 0.08 + R() * (w - 0.2);
        pen.line(pen.on('L', b, s, 0), pen.on('L', b, s, h), 'rgba(155,140,160,0.6)', 1.6);
      }
      if (R() < 0.4) {
        const s = 0.08 + R() * (d - 0.2), t = R() * h;
        pen.line(pen.on('R', b, s, 0), pen.on('R', b, s, t), 'rgba(155,140,160,0.5)', 1.4);
        pen.line(pen.on('R', b, s, t), pen.on('R', b, d, t), 'rgba(155,140,160,0.5)', 1.4);
      }
    } else if (it.kind === 'slab') {
      pen.box(b, { left: '#151823', right: '#191d29', top: '#10131c' });
    } else if (it.kind === 'cage') {
      const R = mulberry(it.seed);
      const lit = R() < 0.35;
      pen.box(b, { left: lit && it.side === 'L' ? '#4a3620' : '#0b0d13', right: lit && it.side === 'R' ? '#4a3620' : '#0e111a' });
      const face = it.side, len = face === 'L' ? w : d;
      for (let s = 0.12; s < len - 0.05; s += 0.16) pen.line(pen.on(face, b, s, 0), pen.on(face, b, s, h), pen.wire, 0.6);
      if (R() < 0.5) for (let q = 0; q < 3; q++) {
        const s = R() * (len - 0.14);
        pen.quad(face, b, s, s + 0.13, -0.3, -0.02, ['#d9d2c2', '#8fa6b8', '#b06a6a'][q]);
      }
    } else if (it.kind === 'unit') {
      pen.box(b, { left: '#161922', right: '#1b1f2a', top: '#222735' });
      const p = pen.on(it.side, b, (it.side === 'L' ? w : d) / 2, h / 2);
      ctx.beginPath(); ctx.ellipse(p[0], p[1], pen.u * h * 0.24, pen.u * h * 0.24, 0, 0, Math.PI * 2);
      ctx.strokeStyle = pen.wire; ctx.lineWidth = 0.7; ctx.stroke();
    } else if (it.kind === 'annex') {
      const R = mulberry(it.seed);
      const k = b.k0;
      if (it.side === 'L') for (const s of [0.1, w - 0.1]) pen.line(pen.P(b.i0 + s, b.j1, k), pen.P(b.i0 + s, b.j0, k - d * 0.8), pen.wire, 0.9);
      else for (const s of [0.1, d - 0.1]) pen.line(pen.P(b.i1, b.j0 + s, k), pen.P(b.i0, b.j0 + s, k - w * 0.8), pen.wire, 0.9);
      pen.box(b, { left: '#0c0f16', right: '#10131c' });
      windows(pen, 'L', b, w, h, R, 0.3);
      windows(pen, 'R', b, d, h, R, 0.3);
      pen.box(B(b.i0 - 0.08, b.i1 + 0.08, b.j0, b.j1 + 0.08, b.k1, b.k1 + 0.08), { left: '#2a1b22', right: '#33202a', top: '#1c1820' });
    } else if (it.kind === 'roof') {
      const R = mulberry(it.seed + 500), k = b.k0, ci = (b.i0 + b.i1) / 2, cj = (b.j0 + b.j1) / 2;
      // 手すり
      for (let s = 0; s <= w; s += 0.4) pen.line(pen.P(b.i0 + s, b.j1, k), pen.P(b.i0 + s, b.j1, k + 0.35), pen.wire, 0.6);
      pen.line(pen.P(b.i0, b.j1, k + 0.35), pen.P(b.i1, b.j1, k + 0.35), pen.wire, 0.7);
      if (it.roof === 'tank') {
        for (const [di, dj] of [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]) pen.line(pen.P(ci + di, cj + dj, k), pen.P(ci + di, cj + dj, k + 0.5), pen.wire, 1.2);
        pen.cylinder(ci, cj, k + 0.5, k + 1.7, 0.6, '#0e1119', '#181c27');
      } else if (it.roof === 'antenna') {
        for (let n = 0; n < 3; n++) {
          const ai = b.i0 + 0.3 + R() * (w - 0.6), aj = b.j0 + 0.3 + R() * (d - 0.6), th = 1 + R() * 1.4;
          pen.line(pen.P(ai, aj, k), pen.P(ai, aj, k + th), pen.wire, 1);
          for (let q = 0; q < 3; q++) pen.line(pen.P(ai - 0.25, aj, k + th - q * 0.22), pen.P(ai + 0.25, aj, k + th - q * 0.22), pen.wire, 0.7);
        }
      } else if (it.roof === 'shack') {
        const s = B(b.i0 + 0.2, b.i1 - 0.4, b.j0 + 0.4, b.j1 - 0.2, k, k + 1.1);
        pen.box(s);
        pen.quad('L', s, 0.3, 0.7, 0.3, 0.75, LAMP);
        pen.quad('R', s, 0.4, 0.8, 0, 0.8, '#07090e', pen.wire);
      } else if (it.roof === 'laundry') {
        for (const s of [0.1, w - 0.1]) pen.line(pen.P(b.i0 + s, cj + 0.3, k), pen.P(b.i0 + s, cj + 0.3, k + 1.1), pen.wire, 1);
        const lb = B(b.i0, b.i1, b.j0, cj + 0.3, k, k + 1.1);
        pen.line(pen.on('L', lb, 0.1, 1.05), pen.on('L', lb, w - 0.1, 1.05), pen.wire, 0.7);
        for (let s = 0.3; s < w - 0.5; s += 0.5) pen.quad('L', lb, s, s + 0.3, 0.55 + R() * 0.2, 1.04, ['#7d8494', '#d9d2c2', '#7a4a52', '#486a78'][Math.floor(R() * 4)]);
      }
    } else if (it.kind === 'sign') {
      const s = it.sign;
      pen.box(b, { left: '#0d0f16', right: '#0d0f16', top: '#191c26', stroke: s.color, lw: 1 });
      const len = s.face === 'L' ? w : d, chars = [...s.text];
      const cell = Math.min(len * 100 * 0.82, h * 100 / chars.length * 0.86);
      pen.onFace(s.face, b, len / 2, h, c => {
        c.fillStyle = s.color;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `700 ${cell}px "Noto Sans JP", sans-serif`;
        chars.forEach((ch, n) => c.fillText(ch, 0, h * 100 / chars.length * (n + 0.5)));
      });
    } else if (it.kind === 'room') {
      const r = it.room;
      drawRoom(pen, b, r.key, imgs[r.key], {
        brace: r.side, noScreen: false,
        ladderUp: r.key === 'ina' ? 0.9 : 0,
      });
      if (r.side === null) {        // 屋上の小屋だけは屋根の梁を見せる
        for (const [i, j] of [[b.i0, b.j1], [b.i1, b.j0], [b.i0, b.j0]]) pen.line(pen.P(i, j, b.k1), pen.P(i, j, b.k1 + 0.5), pen.wire, 1);
        pen.line(pen.P(b.i0, b.j1, b.k1 + 0.5), pen.P(b.i0, b.j0, b.k1 + 0.5), pen.wire, 1.2);
        pen.line(pen.P(b.i0, b.j0, b.k1 + 0.5), pen.P(b.i1, b.j0, b.k1 + 0.5), pen.wire, 1.2);
      }
    }
  }

  // 線路から外階段へ。手前の低い棟に取り付ける
  function stairs(pen) {
    const b = B(6, 8, 6, 8, 0, 7);
    let s = 0.15, dir = 1;
    for (let k = 2.1; k < 6.6; k += 0.9) {
      const next = dir > 0 ? 1.85 : 0.15;
      pen.line(pen.on('R', b, s, k), pen.on('R', b, next, k + 0.9), 'rgba(243,230,216,0.55)', 1.4);
      pen.line(pen.on('R', b, s, k + 0.35), pen.on('R', b, next, k + 1.25), 'rgba(243,230,216,0.3)', 0.8);
      s = next; dir = -dir;
    }
  }

  function cables(pen) {
    const c = pen.ctx;
    const runs = [
      [[0.4, 3, 19.4], [6.6, 1, 14.6], 1.4], [[1.5, 7, 15.2], [-7, 9, 3], 1.6],
      [[7, 1.4, 15], [13, -3, 6], 2.0],      [[3, 6, 13.2], [6.4, 3.4, 14.6], 0.8],
      [[8, 7.6, 7.2], [15, 8, 2.4], 1.2],
    ];
    c.lineWidth = 0.6; c.strokeStyle = 'rgba(200,180,190,0.38)';
    for (const [a, b, sag] of runs) {
      const p = pen.P(...a), q = pen.P(...b);
      c.beginPath(); c.moveTo(p[0], p[1]);
      c.quadraticCurveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + sag * pen.u * 1.5, q[0], q[1]);
      c.stroke();
    }
  }

  // 建物の画面上の範囲（u=1）
  const EXT = { top: -21.5, bottom: 13.4, half: 10.4 };

  // els: data-key（または data-room）・data-accent・data-avatar を持つ要素
  function loadImages(els) {
    const imgs = {};
    return Promise.all(els.map(el => new Promise(res => {
      const key = el.dataset.key || el.dataset.room;
      ACCENT[key] = el.dataset.accent;
      const im = new Image();
      im.onload = () => { im._ok = true; res(); };
      im.onerror = () => res();
      im.src = el.dataset.avatar;
      imgs[key] = im;
    }))).then(() => imgs);
  }

  function layer(W, H, dpr) {
    const l = document.createElement('canvas');
    l.width = Math.max(1, Math.round(W * dpr)); l.height = Math.max(1, Math.round(H * dpr));
    const c = l.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineJoin = 'round';
    return [l, c];
  }

  function gradient(ctx, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#e2724f');
    g.addColorStop(0.4, '#9a6c9c');
    g.addColorStop(1, '#3a7d95');
    return g;
  }

  /* ───────── 全景（構成員のページ） ───────── */
  function mansion(scene, imgs) {
    const stage = scene.querySelector('.mn-stage');
    const cv = scene.querySelector('canvas');
    const svg = stage.querySelector('.mn-lines');
    const tags = [...stage.querySelectorAll('.mn-tag')];
    scene.classList.add('is-ready');     // ここから名札を部屋のそばに置く
    const ctx = cv.getContext('2d');
    const items = plan();
    let W, H, BW, u, ox, oy, dpr, back, front, live, hot = null;

    function render() {
      W = stage.clientWidth;
      BW = scene.clientWidth;                      // 背景の街は画面幅いっぱい
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const wide = W >= 860;
      u = wide ? 25 : Math.min(24, (W - 8) / (EXT.half * 2));
      H = Math.ceil((EXT.bottom - EXT.top) * u);
      ox = BW / 2; oy = -EXT.top * u;
      stage.style.height = H + 'px';
      scene.style.height = H + 'px';
      cv.width = BW * dpr; cv.height = H * dpr;
      stage.classList.toggle('is-narrow', !wide);

      // 奥：地面と遠くの街、そして建物
      let c;
      [back, c] = layer(BW, H, dpr);
      let pen = Pen(c, u, ox, oy, dpr, gradient(c, 0, H));
      city(c, pen, false);
      const glow = c.createRadialGradient(ox, H * 0.42, u * 2, ox, H * 0.42, u * 17);
      glow.addColorStop(0, 'rgba(178,62,58,0.34)');
      glow.addColorStop(1, 'rgba(178,62,58,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, BW, H);
      for (const it of items) drawItem(pen, it, imgs);
      stairs(pen);
      for (const dk of [0, 0.35]) pen.line(pen.P(4.6, 10, 2.9 + dk), pen.P(4.9, 8.14, 2.9 + dk), '#e9d9bd', 1.2);
      cables(pen);

      [front, c] = layer(BW, H, dpr);
      pen = Pen(c, u, ox, oy, dpr, gradient(c, 0, H));
      city(c, pen, true);

      live = Pen(ctx, u, ox, oy, dpr, gradient(ctx, 0, H));
      place(wide);
      draw(performance.now());
    }

    // ヒーローと同じ低い街並みと線路
    function city(c, pen, near) {
      const reach = Math.ceil(BW / u / 2) + 20;
      if (!near) {
        c.strokeStyle = 'rgba(120,140,175,0.12)'; c.lineWidth = 0.8;
        for (let k = -reach; k <= reach; k += 1.5) {
          c.beginPath(); c.moveTo(...pen.P(k, -reach, 0)); c.lineTo(...pen.P(k, reach, 0)); c.stroke();
          c.beginPath(); c.moveTo(...pen.P(-reach, k, 0)); c.lineTo(...pen.P(reach, k, 0)); c.stroke();
        }
      }
      const STEP = 1.6;
      const cells = [];
      for (let i = -reach; i < reach; i += STEP) for (let j = -reach; j < reach; j += STEP) cells.push([i, j]);
      cells.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
      c.save();
      for (const [i, j] of cells) {
        const isNear = j > 13.4 || i > 13.4 && j > 2;
        if (isNear !== near) continue;
        if (i > -2 && i < 11 && j > -2 && j < 11) continue;       // 建物の敷地
        if (j > 11 && j < 13.8) continue;                          // 線路
        const p = pen.P(i, j, 0);
        if (p[0] < -u * 3 || p[0] > BW + u * 3 || p[1] < -u * 6 || p[1] > H + u * 4) continue;
        const R = mulberry(Math.round(i * 10) * 7919 + Math.round(j * 10) * 104729);
        if (R() < 0.2) continue;
        const far = (i + j) < 0;
        c.globalAlpha = near ? 0.36 : Math.max(0.12, Math.min(0.4, 0.4 + (i + j) * 0.007));
        const hh = near ? 0.3 + R() * 0.6 : 0.3 + Math.pow(R(), 2.2) * (far ? 2.6 : 1.4);
        const bb = B(i, i + 1.25, j, j + 1.25, 0, hh);
        pen.box(bb);
        windows(pen, 'L', bb, 1.25, hh, R, 0.14);
        windows(pen, 'R', bb, 1.25, hh, R, 0.1);
      }
      c.restore();
      if (!near) {
        c.lineWidth = 0.9;
        c.strokeStyle = 'rgba(200,180,170,0.55)';
        for (const o of [12.1, 12.7]) { c.beginPath(); c.moveTo(...pen.P(-reach, o, 0)); c.lineTo(...pen.P(reach, o, 0)); c.stroke(); }
        c.strokeStyle = 'rgba(200,180,170,0.22)';
        for (let i = -reach; i <= reach; i += 0.5) { c.beginPath(); c.moveTo(...pen.P(i, 11.9, 0)); c.lineTo(...pen.P(i, 12.9, 0)); c.stroke(); }
      }
    }

    // 名札を置いて、部屋へ矢印を引く
    function place(wide) {
      const off = (BW - W) / 2;                    // 名札は .mn-stage の座標
      const NS = 'http://www.w3.org/2000/svg';
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.textContent = '';
      for (const r of ROOMS) {
        const tag = tags.find(t => t.dataset.key === r.key);
        if (!tag) continue;
        const b = r.b, left = r.tag === 'left';
        const h = b.k1 - b.k0;
        // 矢印の先：部屋の外側の壁の、手前寄り
        const target = left
          ? live.P(b.i0 + (b.i1 - b.i0) * 0.06, b.j1, b.k0 + h * 0.4)
          : live.P(b.i1, b.j0 + (b.j1 - b.j0) * 0.06, b.k0 + h * 0.4);
        const tx = target[0] - off, ty = target[1];
        const tw = tag.offsetWidth, th = tag.offsetHeight;
        const x = left ? 0 : W - tw;
        let y = ty + (wide ? r.dy : r.mdy) - th / 2;
        y = Math.max(4, Math.min(H - th - 4, y));
        tag.style.left = x + 'px';
        tag.style.top = y + 'px';
        const base = y + th;
        const inner = left ? x + tw : x;
        const elbow = left ? Math.min(inner + (wide ? 22 : 4), tx - 4) : Math.max(inner - (wide ? 22 : 4), tx + 4);
        const g = document.createElementNS(NS, 'g');
        g.dataset.key = r.key;
        g.style.setProperty('--c', accent(r.key));
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', `M${left ? x : x + tw},${base} L${elbow},${base} L${tx},${ty}`);
        const ang = Math.atan2(ty - base, tx - elbow);
        const head = document.createElementNS(NS, 'polygon');
        const L = wide ? 10 : 7;
        head.setAttribute('points', [
          [tx, ty],
          [tx - L * Math.cos(ang - 0.42), ty - L * Math.sin(ang - 0.42)],
          [tx - L * Math.cos(ang + 0.42), ty - L * Math.sin(ang + 0.42)],
        ].map(p => p.join(',')).join(' '));
        g.append(path, head);
        svg.appendChild(g);
        if (hot === r.key) g.classList.add('is-hot');
      }
    }

    // 列車：ヒーローと同じ「入線 → 停車 → 発車」
    const CARS = 5, CAR = 1.6, GAP = 0.13;
    const STOP = 15, START = -42, END = 52;
    const T_IN = 9000, T_DWELL = 3500, T_OUT = 9000, T_REST = 5000;
    function headAt(t) {
      if (reduce) return STOP;
      t %= T_IN + T_DWELL + T_OUT + T_REST;
      if (t < T_IN) return START + (STOP - START) * (1 - Math.pow(1 - t / T_IN, 2.2));
      t -= T_IN;
      if (t < T_DWELL) return STOP;
      t -= T_DWELL;
      if (t < T_OUT) return STOP + (END - STOP) * Math.pow(t / T_OUT, 2.2);
      return END + 40;
    }
    function train(head) {
      for (let k = CARS - 1; k >= 0; k--) {
        const i0 = head - (k + 1) * CAR - k * GAP;
        const b = B(i0, i0 + CAR, 12.15, 12.65, 0.05, 0.65);
        live.box(b, { stroke: 'rgba(243,230,216,0.9)', left: '#121520', right: '#0f121a', top: '#171b26' });
        live.quad('L', b, 0.12, CAR - 0.12, 0.28, 0.48, 'rgba(244,184,96,0.85)');
      }
    }

    function draw(now) {
      if (!back) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = reduce ? 0 : now;
      for (const r of ROOMS) {
        if (r.key === 'mewoka') screen(live, r.b, t);
        if (r.key === 'hasuma') leds(live, r.b, t);
      }
      // 名札にカーソルを乗せた部屋だけ灯りを強める
      if (hot) {
        const b = ROOMS.find(r => r.key === hot).b, P = live.P;
        ctx.save();
        ctx.beginPath();
        [[b.i0, b.j0, b.k1], [b.i1, b.j0, b.k1], [b.i1, b.j0, b.k0], [b.i1, b.j1, b.k0], [b.i0, b.j1, b.k0], [b.i0, b.j1, b.k1]]
          .forEach((p, n) => ctx[n ? 'lineTo' : 'moveTo'](...P(...p)));
        ctx.closePath();
        ctx.shadowColor = accent(hot); ctx.shadowBlur = 22;
        ctx.strokeStyle = accent(hot); ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.14; ctx.fillStyle = '#f4b860'; ctx.shadowBlur = 0; ctx.fill();
        ctx.restore();
      }
      // てっぺんの航空灯
      if (reduce || Math.floor(now / 900) % 2) {
        const p = live.P(1.5, 1.5, 21);
        ctx.fillStyle = '#ff5a48';
        ctx.beginPath(); ctx.arc(p[0], p[1], 2.4, 0, Math.PI * 2); ctx.fill();
      }
      train(headAt(now + 5200));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(front, 0, 0);
    }

    const setHot = key => {
      hot = key;
      svg.querySelectorAll('g').forEach(g => g.classList.toggle('is-hot', g.dataset.key === key));
      if (reduce) draw(performance.now());
    };
    for (const t of tags) {
      t.addEventListener('pointerenter', () => setHot(t.dataset.key));
      t.addEventListener('pointerleave', () => setHot(null));
      t.addEventListener('focus', () => setHot(t.dataset.key));
      t.addEventListener('blur', () => setHot(null));
    }

    render();
    if (!reduce) {
      let onScreen = true;
      new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }).observe(cv);
      const loop = now => { if (onScreen) draw(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    let rt, lastW = BW;
    addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (scene.clientWidth !== lastW) { render(); lastW = BW; }
      }, 150);
    });
  }

  /* ───────── 一部屋を大きく（個別ページ） ───────── */
  function roomView(cv, imgs) {
    const key = cv.dataset.room;
    const ctx = cv.getContext('2d');
    const room = B(0, 6, 0, 6, 0, 3.6);
    let back, u, ox, oy, dpr, live;

    function render() {
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr;
      u = Math.min((W - 16) / 13.4, (H - (W < 500 ? 132 : 84)) / 9.9);
      ox = W / 2;
      oy = H - 54 - 6.3 * u;
      let c;
      [back, c] = layer(W, H, dpr);
      const pen = Pen(c, u, ox, oy, dpr, gradient(c, 0, H));

      // まわりの壁と配管、隣の部屋の窓（薄く）
      c.save(); c.globalAlpha = 0.42;
      const R = mulberry([...key].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
      const around = [];
      const reach = Math.ceil(W / u / 3) + 3;
      for (let n = -reach; n <= reach; n++) {
        if (n === 0) continue;
        const shift = n * 6.5;
        for (let k = -2; k <= 1; k++) {
          const i0 = shift > 0 ? shift : 0, j0 = shift < 0 ? -shift : 0;
          around.push(B(i0, i0 + 6, j0, j0 + 6, k * 3.9 + R(), k * 3.9 + 3.4 + R()));
        }
      }
      sortBoxes(around.map(b => ({ b }))).forEach(({ b }) => {
        pen.box(b);
        windows(pen, 'L', b, b.i1 - b.i0, b.k1 - b.k0, R, 0.12);
        windows(pen, 'R', b, b.j1 - b.j0, b.k1 - b.k0, R, 0.1);
      });
      c.restore();

      drawRoom(pen, room, key, imgs[key], { noScreen: false, brace: null, ladderUp: key === 'ina' ? 1.4 : 0 });

      live = Pen(ctx, u, ox, oy, dpr, gradient(ctx, 0, H));
      draw(0);
    }
    function draw(now) {
      if (!back) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (key === 'mewoka') screen(live, room, now);
      if (key === 'hasuma') leds(live, room, now);
    }
    render();
    if (!reduce && (key === 'mewoka' || key === 'hasuma')) {
      let onScreen = true;
      new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }).observe(cv);
      const loop = now => { if (onScreen) draw(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    let rt, lastW = cv.clientWidth;
    addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (cv.clientWidth !== lastW) { render(); lastW = cv.clientWidth; } }, 150);
    });
  }

  /* ───────── 起動 ───────── */
  const scene = document.querySelector('.mn-scene');
  const view = document.querySelector('canvas[data-room]');
  const sources = scene ? [...scene.querySelectorAll('.mn-tag')] : view ? [view] : [];
  if (sources.length) {
    const fonts = document.fonts
      ? Promise.all([document.fonts.load('700 20px "Noto Sans JP"', 'すばこ短歌夢似科学測候所文芸部工作'), document.fonts.ready]).catch(() => {})
      : Promise.resolve();
    Promise.all([loadImages(sources), fonts]).then(([imgs]) => {
      if (scene) mansion(scene, imgs);
      else roomView(view, imgs);
    });
  }
})();
