/*
 * Katafanis engine — ルールの実装(盤面・合法手生成・適用/巻き戻し)。
 * ブラウザ(グローバル Katafanis)と Node(require)の両方で動く UMD 形式。
 * ルールの正典は RULES.md。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Katafanis = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EMPTY = 0, WC = 1, WK = 2, BC = 3, BK = 4;
  var DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  var FILES = 'abcdefgh';

  function sq(x, y) { return y * 8 + x; }
  function inB(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8; }
  function ownerOf(p) { return (p === WC || p === WK) ? 0 : (p === BC || p === BK) ? 1 : -1; }
  function isCat(p) { return p === WC || p === BC; }
  function isKing(p) { return p === WK || p === BK; }
  function sqName(i) { return FILES[i % 8] + (((i / 8) | 0) + 1); }

  // 幾何テーブル: NEIGH=隣接マス, JUMPS=[中間マス, 着地マス, 方向], RAYS=方向ごとの射線
  var NEIGH = [], JUMPS = [], RAYS = [];
  (function () {
    for (var i = 0; i < 64; i++) {
      var x = i % 8, y = (i / 8) | 0;
      var n = [], j = [], r = [];
      for (var d = 0; d < 8; d++) {
        var dx = DIRS[d][0], dy = DIRS[d][1];
        if (inB(x + dx, y + dy)) n.push(sq(x + dx, y + dy));
        if (inB(x + 2 * dx, y + 2 * dy)) j.push([sq(x + dx, y + dy), sq(x + 2 * dx, y + 2 * dy), d]);
        var ray = [], cx = x + dx, cy = y + dy;
        while (inB(cx, cy)) { ray.push(sq(cx, cy)); cx += dx; cy += dy; }
        r.push(ray);
      }
      NEIGH.push(n); JUMPS.push(j); RAYS.push(r);
    }
  })();

  function initialBoard() {
    var b = new Array(64);
    for (var i = 0; i < 64; i++) b[i] = EMPTY;
    for (var x = 0; x < 8; x++) { b[sq(x, 1)] = WC; b[sq(x, 6)] = BC; }
    b[sq(4, 0)] = WK;
    b[sq(4, 7)] = BK;
    return b;
  }

  // 各駒が敵猫ににらまれている方向数(0-8)。3以上で「動けない」。
  function computeGlare(board) {
    var g = new Int8Array(64);
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (p === EMPTY) continue;
      var side = ownerOf(p), rays = RAYS[i], c = 0;
      for (var d = 0; d < 8; d++) {
        var ray = rays[d];
        for (var k = 0; k < ray.length; k++) {
          var q = board[ray[k]];
          if (q !== EMPTY) {
            if (isCat(q) && ownerOf(q) !== side) c++;
            break;
          }
        }
      }
      g[i] = c;
    }
    return g;
  }

  function computeFrozen(board) {
    var g = computeGlare(board), f = new Array(64);
    for (var i = 0; i < 64; i++) f[i] = g[i] >= 3;
    return f;
  }

  // 合法手の形式:
  //   移動   {type:'m', from, to}                        (1歩 or はね連鎖の最終着地。着地マスだけが局面に影響)
  //   押す   {type:'push', from, target, to, capture}    (target=押される駒, to=行き先。capture=true なら相手玉捕獲で to=-1)
  function genMoves(board, side) {
    var frozen = computeFrozen(board);
    var moves = [];
    for (var from = 0; from < 64; from++) {
      var p = board[from];
      if (p === EMPTY || ownerOf(p) !== side || frozen[from]) continue;

      var n = NEIGH[from], i, d;
      for (i = 0; i < n.length; i++) {
        if (board[n[i]] === EMPTY) moves.push({ type: 'm', from: from, to: n[i] });
      }

      // はね連鎖: 出発マスは空扱い。一度着地したマス(出発点含む)には再着地不可。
      // 盤面は移動中不変なのでジャンプグラフは静的であり、BFS 到達集合 = 到達可能な最終着地の全体。
      var visited = {}; visited[from] = true;
      var stack = [from];
      while (stack.length) {
        var u = stack.pop(), ju = JUMPS[u];
        for (i = 0; i < ju.length; i++) {
          var mid = ju[i][0], land = ju[i][1];
          var midOcc = board[mid] !== EMPTY && mid !== from;
          var landEmpty = (board[land] === EMPTY || land === from);
          if (!midOcc || !landEmpty || visited[land]) continue;
          visited[land] = true;
          moves.push({ type: 'm', from: from, to: land });
          stack.push(land);
        }
      }

      // 押す: 押し手は猫のみ。B は敵味方問わず、C(from+2d)は自陣の駒(玉でも可)。
      // v2ルール: 敵の駒(猫も玉も)を押すと盤面から除去(捕獲)。味方は従来どおり横に押し出す。
      if (isCat(p)) {
        var jf = JUMPS[from];
        for (i = 0; i < jf.length; i++) {
          var b = jf[i][0], c = jf[i][1];
          d = jf[i][2];
          var bP = board[b], cP = board[c];
          if (bP === EMPTY || cP === EMPTY || ownerOf(cP) !== side) continue;
          if (ownerOf(bP) !== side) {
            moves.push({ type: 'push', from: from, target: b, to: -1, capture: true });
            continue;
          }
          var dx = DIRS[d][0], dy = DIRS[d][1];
          var bx = b % 8, by = (b / 8) | 0;
          var dests;
          if (dx !== 0 && dy !== 0) dests = [[bx + dx, by], [bx, by + dy]]; // 斜め: Cに接する2マス
          else if (dx === 0) dests = [[bx - 1, by], [bx + 1, by]];
          else dests = [[bx, by - 1], [bx, by + 1]];
          for (var k = 0; k < 2; k++) {
            var tx = dests[k][0], ty = dests[k][1];
            if (inB(tx, ty) && board[sq(tx, ty)] === EMPTY) {
              moves.push({ type: 'push', from: from, target: b, to: sq(tx, ty), capture: false });
            }
          }
        }
      }
    }
    return moves;
  }

  function applyMove(board, m) {
    var undo = { m: m, p: 0 };
    if (m.type === 'm') {
      board[m.to] = board[m.from];
      board[m.from] = EMPTY;
    } else if (m.capture) {
      undo.p = board[m.target];
      board[m.target] = EMPTY;
    } else {
      board[m.to] = board[m.target];
      board[m.target] = EMPTY;
    }
    return undo;
  }

  function undoMove(board, undo) {
    var m = undo.m;
    if (m.type === 'm') {
      board[m.from] = board[m.to];
      board[m.to] = EMPTY;
    } else if (m.capture) {
      board[m.target] = undo.p;
    } else {
      board[m.target] = board[m.to];
      board[m.to] = EMPTY;
    }
  }

  function hashPosition(board, side) { return board.join('') + side; }

  function kingSquare(board, side) {
    var k = side === 0 ? WK : BK;
    for (var i = 0; i < 64; i++) if (board[i] === k) return i;
    return -1;
  }

  // 手の正規化キー(定石帳の照合用。表示用の moveToString と違い盤面に依存しない)
  function moveKey(m) {
    return m.type === 'm' ? 'm' + m.from + '-' + m.to
      : 'p' + m.from + '-' + m.target + '-' + (m.capture ? 'X' : m.to);
  }

  function moveToString(board, m) {
    var p = board[m.from];
    var name = isKing(p) ? '玉' : '猫';
    if (m.type === 'm') {
      var cheb = Math.max(Math.abs(m.from % 8 - m.to % 8), Math.abs(((m.from / 8) | 0) - ((m.to / 8) | 0)));
      return name + sqName(m.from) + (cheb === 1 ? '→' : '⇒') + sqName(m.to);
    }
    if (m.capture) {
      return name + sqName(m.from) + '⊳' + sqName(m.target) +
        (isKing(board[m.target]) ? '!! 玉捕獲' : '×猫');
    }
    return name + sqName(m.from) + '⊳' + sqName(m.target) + '→' + sqName(m.to);
  }

  // KFEN: FEN風の局面文字列。rank8→rank1 を '/' 区切り、C/K=先手 c/k=後手、数字=空きの連続。末尾に " w"|" b"。
  function toKfen(board, side) {
    var rows = [];
    for (var y = 7; y >= 0; y--) {
      var row = '', run = 0;
      for (var x = 0; x < 8; x++) {
        var p = board[sq(x, y)];
        if (p === EMPTY) { run++; continue; }
        if (run) { row += run; run = 0; }
        row += { 1: 'C', 2: 'K', 3: 'c', 4: 'k' }[p];
      }
      if (run) row += run;
      rows.push(row);
    }
    return rows.join('/') + ' ' + (side === 0 ? 'w' : 'b');
  }

  function parseKfen(str) {
    var parts = str.trim().split(/\s+/);
    var rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('KFEN: 8段必要です: ' + str);
    var board = new Array(64);
    for (var i = 0; i < 64; i++) board[i] = EMPTY;
    var map = { C: WC, K: WK, c: BC, k: BK };
    for (var r = 0; r < 8; r++) {
      var y = 7 - r, x = 0;
      for (var j = 0; j < rows[r].length; j++) {
        var ch = rows[r][j];
        if (ch >= '1' && ch <= '8') x += +ch;
        else if (map[ch] !== undefined) board[sq(x++, y)] = map[ch];
        else throw new Error('KFEN: 不正な文字 "' + ch + '"');
      }
      if (x !== 8) throw new Error('KFEN: ' + (r + 1) + '行目の幅が8ではありません');
    }
    var side = (parts[1] === 'b') ? 1 : 0;
    return { board: board, side: side };
  }

  // 対局の進行管理(千日手カウント・結果判定・待った)。
  function Game(board, side) {
    this.board = board ? board.slice() : initialBoard();
    this.side = side || 0;
    this.history = [];   // {undo, side, repHash, notation}
    this.notation = [];
    this.repCount = {};
    this.result = null;  // {winner: 0|1|null, reason: 'capture'|'stalemate'|'repetition'}
    this._record();
    if (genMoves(this.board, this.side).length === 0) {
      this.result = { winner: this.side ^ 1, reason: 'stalemate' };
    }
  }

  Game.prototype._record = function () {
    var h = hashPosition(this.board, this.side);
    this.repCount[h] = (this.repCount[h] || 0) + 1;
    return { hash: h, count: this.repCount[h] };
  };

  Game.prototype.legalMoves = function () {
    return this.result ? [] : genMoves(this.board, this.side);
  };

  Game.prototype.play = function (m) {
    if (this.result) throw new Error('対局は終了しています');
    var str = moveToString(this.board, m);
    var undo = applyMove(this.board, m);
    var entry = { undo: undo, side: this.side, repHash: null, notation: str };
    var mover = this.side;
    this.side ^= 1;
    this.history.push(entry);
    this.notation.push(str);
    if (m.capture && isKing(undo.p)) {
      // 玉の捕獲のみ終局。猫の捕獲(除去)は対局続行。
      this.result = { winner: mover, reason: 'capture' };
      return;
    }
    var rec = this._record();
    entry.repHash = rec.hash;
    if (rec.count >= 3) {
      this.result = { winner: null, reason: 'repetition' };
      return;
    }
    if (genMoves(this.board, this.side).length === 0) {
      this.result = { winner: mover, reason: 'stalemate' };
    }
  };

  Game.prototype.undo = function () {
    if (!this.history.length) return false;
    var e = this.history.pop();
    this.notation.pop();
    if (e.repHash) {
      if (this.repCount[e.repHash] <= 1) delete this.repCount[e.repHash];
      else this.repCount[e.repHash]--;
    }
    undoMove(this.board, e.undo);
    this.side = e.side;
    this.result = null;
    return true;
  };

  return {
    EMPTY: EMPTY, WC: WC, WK: WK, BC: BC, BK: BK,
    DIRS: DIRS, NEIGH: NEIGH, JUMPS: JUMPS, RAYS: RAYS,
    sq: sq, sqName: sqName, ownerOf: ownerOf, isCat: isCat, isKing: isKing,
    initialBoard: initialBoard,
    computeGlare: computeGlare, computeFrozen: computeFrozen,
    genMoves: genMoves, applyMove: applyMove, undoMove: undoMove,
    hashPosition: hashPosition, kingSquare: kingSquare,
    moveKey: moveKey, moveToString: moveToString, toKfen: toKfen, parseKfen: parseKfen,
    Game: Game
  };
});
