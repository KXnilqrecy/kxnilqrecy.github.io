/* 恵生ニルクレシィ サイト共通スクリプト
 *   1. パタパタ（反転フラップ）案内板
 *   2. 夜明け前の街（アイソメトリック・ワイヤーフレーム）
 *   3. 路線図
 *   4. すばこの @メンション / $タグ 色付け
 *   5. 短歌のたまてばこ
 * 時計は _includes/clock.html にそのまま置いてある。
 */
(function () {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ───────── 1. パタパタ ───────── */
  const Flap = (function () {
    const KANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン';
    const DIGITS = '0123456789';
    const LATIN = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789&#.-';
    const pick = pool => pool[Math.floor(Math.random() * pool.length)];
    let wordPool = [];

    function make(text) {
      const el = document.createElement('span');
      el.className = 'flap';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML =
        '<span class="half top"><span class="face"></span></span>' +
        '<span class="half bot"><span class="face"></span></span>' +
        '<span class="leaf top"><span class="face"></span></span>' +
        '<span class="leaf bot"><span class="face"></span></span>';
      el.querySelectorAll('.face').forEach(f => f.textContent = text);
      el._v = el._final = text;
      el._tok = 0;
      return el;
    }

    // 1枚めくる：上半分が倒れ、下半分が起き上がる
    function flip(el, next, dur, tok) {
      const [ht, hb, lt, lb] = el.children;
      lt.firstChild.textContent = el._v;
      lb.firstChild.textContent = next;
      ht.firstChild.textContent = next;
      lt.style.visibility = 'visible';
      const a1 = lt.animate(
        [{ transform: 'rotateX(0deg)', filter: 'brightness(1)' },
         { transform: 'rotateX(-90deg)', filter: 'brightness(0.55)' }],
        { duration: dur / 2, easing: 'ease-in', fill: 'forwards' });
      return a1.finished.then(() => {
        if (el._tok !== tok) return;
        lt.style.visibility = 'hidden';
        a1.cancel();
        lb.style.visibility = 'visible';
        const a2 = lb.animate(
          [{ transform: 'rotateX(90deg)', filter: 'brightness(1.4)' },
           { transform: 'rotateX(0deg)', filter: 'brightness(1)' }],
          { duration: dur / 2, easing: 'cubic-bezier(.3,1.6,.6,1)', fill: 'forwards' });
        return a2.finished.then(() => {
          if (el._tok !== tok) return;
          hb.firstChild.textContent = next;
          lb.style.visibility = 'hidden';
          a2.cancel();
          el._v = next;
        });
      }).catch(() => {});
    }

    // 最終表示へ即座に揃える（アニメーションが止まったときの保険にも使う）
    function snap(el) {
      el._tok++;
      el.getAnimations({ subtree: true }).forEach(a => a.cancel());
      el.querySelectorAll('.face').forEach(f => f.textContent = el._final);
      el.querySelectorAll('.leaf').forEach(l => l.style.visibility = 'hidden');
      el._v = el._final;
    }

    async function run(el, seq, dur, delay) {
      const tok = ++el._tok;
      el._final = seq[seq.length - 1];
      await sleep(delay);
      for (const s of seq) {
        if (el._tok !== tok) return;
        await flip(el, s, dur, tok);
      }
    }

    // 文字タイル：数字は順送り、それ以外は数枚めくってから止まる
    function charSeq(target, from) {
      if (DIGITS.includes(target)) {
        let k = DIGITS.includes(from) ? +from + 1 : Math.floor(Math.random() * 10);
        const seq = [];
        while (DIGITS[k % 10] !== target || seq.length < 2) {
          seq.push(DIGITS[k % 10]);
          if (seq.length > 11) break;
          k++;
        }
        seq.push(target);
        return seq;
      }
      if (target === from) return [target];
      const seq = [];
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) seq.push(/[^\x00-\x7f]/.test(target) ? pick(KANA) : pick(LATIN));
      seq.push(target);
      return seq;
    }

    function wordSeq(target) {
      const others = wordPool.filter(w => w !== target);
      const seq = [];
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n && others.length; k++) seq.push(pick(others));
      seq.push(target);
      return seq;
    }

    // ホスト要素の中身をタイルに置き換える
    function build(host, initialBlank) {
      const text = host.textContent.trim();
      host.textContent = '';
      host._flaps = [];
      if (host.dataset.flap === 'word') {
        const f = make(initialBlank ? ' ' : text);
        f._final = text;
        host.appendChild(f);
        host._flaps.push(f);
      } else {
        for (const ch of text) {
          const f = make(initialBlank ? ' ' : ch);
          f._final = ch;
          host.appendChild(f);
          host._flaps.push(f);
        }
      }
      host._text = text;
      return host._flaps;
    }

    // 文字タイルのホストを新しい文字列へめくる（たまてばこ用）
    function setChars(host, text, baseDelay) {
      const chars = [...text];
      while (host._flaps.length < chars.length) {
        const f = make(' ');
        host.appendChild(f);
        host._flaps.push(f);
      }
      while (host._flaps.length > chars.length) host._flaps.pop().remove();
      const jobs = chars.map((ch, i) => {
        const f = host._flaps[i];
        if (reduce) { f._final = ch; snap(f); return Promise.resolve(); }
        return run(f, charSeq(ch, f._v), 100, (baseDelay || 0) + i * 40);
      });
      host._text = text;
      guard(host._flaps, 4000);
      return Promise.all(jobs);
    }

    function guard(flaps, ms) {
      setTimeout(() => flaps.forEach(f => { if (f._v !== f._final) snap(f); }), ms);
    }

    function init() {
      const hosts = [...document.querySelectorAll('[data-flap]')];
      wordPool = hosts.filter(h => h.dataset.flap === 'word').map(h => h.textContent.trim());
      const started = [];
      let order = 0;
      hosts.forEach(host => {
        const animate = !reduce && !('flapStatic' in host.dataset);
        const flaps = build(host, animate);
        if (!animate) return;
        const row = host.closest('[data-row]');
        const base = row ? 700 + (+row.dataset.row) * 110 : 150 + (order++) * 160;
        if (host.dataset.flap === 'word') {
          run(flaps[0], wordSeq(host._text), 190, base + 80);
        } else {
          const big = flaps.length > 0 && host.closest('.hero-title, .sec-title');
          flaps.forEach((f, i) => run(f, charSeq(f._final, null), big ? 150 : 110, base + i * (big ? 80 : 45)));
        }
        started.push(...flaps);
      });
      if (started.length) guard(started, 6500);
    }

    return { init, setChars };
  })();

  /* ───────── 2. 夜明け前の街 ───────── */
  function city(cv) {
    const ctx = cv.getContext('2d');
    const hero = cv.dataset.mode === 'hero';
    const N = 64, C = N / 2, RJ = C;                  // マップの大きさと線路の行
    const STA0 = hero ? C + 6 : C + 9, STA1 = STA0 + 9; // ホームの範囲

    function mulberry(seed) {
      return function () {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }

    // 高さマップ（階数）を固定シードで生成。開設日がシード
    const LV = new Uint8Array(N * N);
    (function () {
      const R = mulberry(20240415);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const road = (i % 6 === 0) || (j % 7 === 3);
        const nearRail = j >= RJ - 1 && j <= RJ + 1;
        let lv = 0;
        if (!road && !nearRail && R() > 0.16) {
          const d = Math.hypot(i - C, (j - C) * 1.25) / C;
          const p = Math.max(0, 1 - d);
          lv = 1 + Math.floor(Math.pow(R(), 1.7) * (1 + p * p * 15));
        }
        if (j > RJ + 1 && j < RJ + 6) lv = Math.min(lv, 2);
        LV[j * N + i] = lv;
      }
    })();

    let TW, TH, LH, W, H, dpr, offX, offY, back, front, wire;
    const P = (i, j) => [(i - j) * TW / 2 + offX, (i + j) * TH / 2 + offY];
    const up = (p, h) => [p[0], p[1] - h];

    function poly(c, pts, fill, stroke) {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]);
      c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.stroke(); }
    }

    function windows(c, a, b, lv, R, rate) {
      for (let k = 0; k < lv; k++) for (let m = 0; m < 2; m++) {
        if (R() > rate) continue;
        const u0 = 0.14 + m * 0.44, u1 = u0 + 0.26;
        const v0 = k * LH + LH * 0.3, v1 = k * LH + LH * 0.68;
        const q = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        poly(c, [up(q(u0), v0), up(q(u1), v0), up(q(u1), v1), up(q(u0), v1)],
             R() < 0.8 ? 'rgba(244,184,96,0.85)' : 'rgba(254,244,244,0.7)');
      }
    }

    function box(c, i, j, di, dj, h, opt) {
      const T = P(i, j), Rr = P(i + di, j), B = P(i + di, j + dj), L = P(i, j + dj);
      const s = opt.stroke || wire;
      poly(c, [L, B, up(B, h), up(L, h)], opt.left || '#0a0c12', s);
      poly(c, [B, Rr, up(Rr, h), up(B, h)], opt.right || '#0d1018', s);
      poly(c, [up(T, h), up(Rr, h), up(B, h), up(L, h)], opt.top || '#10131c', s);
      return { T, Rr, B, L };
    }

    function visible(i, j, extra) {
      const p = P(i + 0.5, j + 0.5);
      return p[0] > -TW && p[0] < W + TW && p[1] > -extra && p[1] < H + TH * 2;
    }

    function building(c, i, j) {
      const lv = LV[j * N + i];
      if (!lv || !visible(i, j, lv * LH + TH)) return;
      const f = box(c, i, j, 1, 1, lv * LH, {});
      const R = mulberry(i * 7919 + j * 104729);
      windows(c, f.L, f.B, lv, R, 0.2);
      windows(c, f.B, f.Rr, lv, R, 0.14);
    }

    function layer() {
      const l = document.createElement('canvas');
      l.width = Math.max(1, W * dpr); l.height = Math.max(1, H * dpr);
      const c = l.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.lineWidth = 0.8;
      c.lineJoin = 'round';
      return [l, c];
    }

    function render() {
      const rect = cv.getBoundingClientRect();
      W = rect.width; H = rect.height;
      if (!W || !H) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr;

      TW = hero ? (W < 720 ? 26 : 34) : (W < 720 ? 18 : 22);
      TH = TW / 2; LH = TH * 0.55;
      offX = W / 2;
      offY = H * (hero ? 0.42 : 0.62) - ((STA0 + STA1) / 2 + RJ + 1) * TH / 2;

      // 線の色：上（朝日側）は赤く、下は夜の青
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#e2724f');
      g.addColorStop(0.4, '#8c6aa0');
      g.addColorStop(1, '#3a7d95');
      wire = g;

      let c;
      // 奥：地面のグリッド＋線路より奥の建物＋線路
      [back, c] = layer();
      c.strokeStyle = 'rgba(120,140,175,0.13)';
      for (let k = 0; k <= N; k++) {
        c.beginPath(); c.moveTo(...P(k, 0)); c.lineTo(...P(k, N)); c.stroke();
        c.beginPath(); c.moveTo(...P(0, k)); c.lineTo(...P(N, k)); c.stroke();
      }
      for (let s = 0; s <= 2 * (N - 1); s++)
        for (let j = Math.max(0, s - N + 1); j <= Math.min(N - 1, s); j++)
          if (j < RJ) building(c, s - j, j);
      c.strokeStyle = 'rgba(200,180,170,0.55)';
      for (const o of [0.36, 0.64]) {
        c.beginPath(); c.moveTo(...P(0, RJ + o)); c.lineTo(...P(N, RJ + o)); c.stroke();
      }
      c.strokeStyle = 'rgba(200,180,170,0.22)';
      for (let i = 0; i <= N; i += 0.5) {
        c.beginPath(); c.moveTo(...P(i, RJ + 0.28)); c.lineTo(...P(i, RJ + 0.72)); c.stroke();
      }

      // 手前：ホーム＋線路より手前の建物
      [front, c] = layer();
      box(c, STA0, RJ + 1.05, STA1 - STA0, 0.55, LH * 0.45, { top: '#141720' });
      c.strokeStyle = wire;
      for (let i = STA0 + 0.5; i <= STA1; i += 3) {
        const a = P(i, RJ + 1.3);
        c.beginPath(); c.moveTo(...up(a, LH * 0.45)); c.lineTo(...up(a, LH * 1.7)); c.stroke();
      }
      const roof = LH * 1.7;
      poly(c, [up(P(STA0, RJ + 1.0), roof), up(P(STA1, RJ + 1.0), roof),
               up(P(STA1, RJ + 1.6), roof), up(P(STA0, RJ + 1.6), roof)],
           'rgba(16,19,28,0.92)', wire);
      for (let s = 0; s <= 2 * (N - 1); s++)
        for (let j = Math.max(0, s - N + 1); j <= Math.min(N - 1, s); j++)
          if (j > RJ) building(c, s - j, j);

      draw(performance.now());
    }

    // 列車：入線 → 停車 → 発車 をくり返す
    const CARS = hero ? 5 : 4, CAR = 1.5, GAP = 0.12, LEN = CARS * (CAR + GAP);
    const STOP = STA1 - 0.3;
    const START = -LEN - 4, END = N + 4;
    const T_IN = 9000, T_DWELL = 3500, T_OUT = 9000, T_REST = 2500;
    const CYCLE = T_IN + T_DWELL + T_OUT + T_REST;
    const phase = hero ? 0 : Math.random() * CYCLE; // ページごとに列車の位置をずらす

    function headAt(t) {
      if (reduce) return STOP;
      t = (t + phase) % CYCLE;
      if (t < T_IN) { const u = t / T_IN; return START + (STOP - START) * (1 - Math.pow(1 - u, 2.2)); }
      t -= T_IN;
      if (t < T_DWELL) return STOP;
      t -= T_DWELL;
      if (t < T_OUT) { const u = t / T_OUT; return STOP + (END - STOP) * Math.pow(u, 2.2); }
      return END + 10;
    }

    function train(c, head) {
      c.lineWidth = 0.9;
      for (let k = CARS - 1; k >= 0; k--) {
        const i0 = head - (k + 1) * CAR - k * GAP;
        if (i0 > N + 1 || i0 + CAR < -1) continue;
        const f = box(c, i0, RJ + 0.27, CAR, 0.46, LH * 0.8,
          { stroke: 'rgba(243,230,216,0.9)', left: '#121520', right: '#0f121a', top: '#171b26' });
        const q = u => [f.L[0] + (f.B[0] - f.L[0]) * u, f.L[1] + (f.B[1] - f.L[1]) * u];
        poly(c, [up(q(0.08), LH * 0.38), up(q(0.92), LH * 0.38), up(q(0.92), LH * 0.62), up(q(0.08), LH * 0.62)],
             'rgba(244,184,96,0.9)');
      }
    }

    function draw(now) {
      if (!back) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      train(ctx, headAt(now));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(front, 0, 0);
    }

    let onScreen = true;
    function loop(now) {
      if (onScreen) draw(now);
      requestAnimationFrame(loop);
    }

    render();
    if (!reduce) {
      new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }).observe(cv);
      requestAnimationFrame(loop);
    }
    let rt, lastW = W;
    addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (cv.getBoundingClientRect().width !== lastW) { render(); lastW = W; }
      }, 150);
    });
  }

  /* ───────── 3. 路線図 ───────── */
  function routeMap(svg, data) {
    const NS = 'http://www.w3.org/2000/svg';
    const FONT = 'Noto Sans JP, sans-serif';
    const UX = 80, UY = 60, OX = 400, OY = 56;
    const X = x => OX + x * UX, Y = y => OY + y * UY;
    const el = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(e);
      return e;
    };
    const color = code => (data.lines.find(l => l.code === code) || {}).color || '#ebe7df';

    // 線（下に暗い縁取りを敷いて、交差しても読めるように）
    data.lines.forEach(ln => {
      const d = 'M' + ln.path.map(([x, y]) => `${X(x)},${Y(y)}`).join(' L');
      el('path', { d, fill: 'none', stroke: '#0d0f14', 'stroke-width': 10, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      el('path', { d, fill: 'none', stroke: ln.color, 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    });

    // 始発駅（トップページ）＝全路線の乗換駅
    el('rect', { x: X(0) - 14, y: Y(-0.4), width: 28, height: Y(6.4) - Y(-0.4), rx: 14, fill: '#ebe7df', stroke: '#0d0f14', 'stroke-width': 3 });
    el('text', { x: X(0), y: Y(6.4) + 22, 'text-anchor': 'middle', fill: '#fef4f4', 'font-size': 13, 'font-weight': 700, 'font-family': FONT })
      .textContent = '恵生ニルクレシィ';

    data.stations.forEach(s => {
      const cx = X(s.x), cy = Y(s.y);
      const a = el('a', { href: s.href });
      if (s.transfer) {
        el('circle', { cx, cy, r: 10, fill: '#ebe7df', stroke: '#0d0f14', 'stroke-width': 3 }, a);
      } else {
        el('circle', { cx, cy, r: 6.5, fill: '#0d0f14', stroke: color(s.lines[0]), 'stroke-width': 3 }, a);
      }
      const pos = {
        n:  [cx, cy - 16, 'middle'],
        s:  [cx, cy + 26, 'middle'],
        e:  [cx + 17, cy + 5, 'start'],
        w:  [cx - 17, cy + 5, 'end'],
        ne: [cx + 13, cy - 13, 'start'],
      }[s.lab] || [cx, cy - 16, 'middle'];
      el('text', { x: pos[0], y: pos[1], 'text-anchor': pos[2], fill: '#ebe7df', 'font-size': 13, 'font-weight': 500, 'font-family': FONT }, a)
        .textContent = s.name;
    });

    svg.setAttribute('viewBox', `0 0 ${X(7) + 70} ${Y(6.4) + 40}`);
  }

  /* ───────── 4. すばこの色付け ───────── */
  function colorizeSubako(root) {
    root.querySelectorAll('.sb-body').forEach(body => {
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) {
        if (!walker.currentNode.parentElement.closest('a') && /[@$]\S/.test(walker.currentNode.data)) nodes.push(walker.currentNode);
      }
      nodes.forEach(node => {
        const frag = document.createDocumentFragment();
        node.data.split(/([@$][^\s<]+)/).forEach((part, k) => {
          if (k % 2) {
            const span = document.createElement('span');
            span.className = part[0] === '@' ? 'sb-mention' : 'sb-tag';
            span.textContent = part;
            frag.appendChild(span);
          } else if (part) {
            frag.appendChild(document.createTextNode(part));
          }
        });
        node.replaceWith(frag);
      });
    });
  }

  /* ───────── 5. たまてばこ ───────── */
  function tamatebako(box) {
    const tiles = box.querySelector('#tb-tiles');
    const poem = box.querySelector('#tb-poem');
    const link = box.querySelector('#tb-link');
    const btn = box.querySelector('#tb-draw');
    let list = null, reveal = 0;

    function draw() {
      if (!list || !list.length) return;
      const t = list[Math.floor(Math.random() * list.length)];
      link.href = t.u;
      poem.classList.remove('is-shown');
      poem.textContent = t.t;
      Flap.setChars(tiles, 'No.' + t.n);
      // 番号がめくれ終わるころに歌を出す（アニメーションの完了は待たない）
      clearTimeout(reveal);
      reveal = setTimeout(() => poem.classList.add('is-shown'), reduce ? 0 : 900);
    }

    fetch(box.dataset.index)
      .then(r => r.json())
      .then(data => { list = data; draw(); })
      .catch(() => { poem.textContent = '読み込めませんでした。'; poem.classList.add('is-shown'); });
    btn.addEventListener('click', draw);
  }

  /* ───────── 起動 ───────── */
  function start() {
    document.querySelectorAll('canvas.city').forEach(city);

    const svg = document.getElementById('route-map');
    const rd = document.getElementById('route-data');
    if (svg && rd) routeMap(svg, JSON.parse(rd.textContent));

    colorizeSubako(document);

    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      Flap.init();
      const tb = document.querySelector('.tamatebako');
      if (tb) tamatebako(tb);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
