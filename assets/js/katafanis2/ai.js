/*
 * Katafanis AI — 反復深化アルファベータ探索 + 置換表。
 * ブラウザ(グローバル KatafanisAI、要 Katafanis)と Node(require)の両対応。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.KatafanisAI = factory(root.Katafanis);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var WIN = 100000;
  var TIMEOUT = { timeout: true };

  // 中央寄り評価テーブル: min(x,7-x)+min(y,7-y) = 0(隅)〜6(中央)
  var CENT = [];
  (function () {
    for (var i = 0; i < 64; i++) {
      var x = i % 8, y = (i / 8) | 0;
      CENT.push(Math.min(x, 7 - x) + Math.min(y, 7 - y));
    }
  })();

  // side から見た静的評価。v2ルールでは猫が取られるため物量(マテリアル)項が主役。
  // 加えて、にらみ・機動力・挟まれて押される脅威(玉=捕獲、猫=除去)を評価する。
  var CATV = 120; // 猫1匹の物量価値
  function evaluate(board, side) {
    var glare = K.computeGlare(board);
    var score = 0;
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (p === K.EMPTY) continue;
      var o = K.ownerOf(p);
      var sign = (o === side) ? 1 : -1;
      var g = glare[i], frozen = g >= 3;
      var n = K.NEIGH[i], mob = 0, k, jl, a, c;
      if (!frozen) {
        for (k = 0; k < n.length; k++) if (board[n[k]] === K.EMPTY) mob++;
      }
      if (K.isCat(p)) {
        score += sign * CATV;
        if (frozen) score -= sign * 30;
        score += sign * (2 * mob + CENT[i]);
        // 挟まれ脅威: 敵猫 A が隣、反対側に敵駒 C → 次の相手番で除去されうる
        jl = K.JUMPS[i];
        for (k = 0; k < jl.length; k++) {
          a = board[jl[k][0]]; c = board[jl[k][1]];
          if (a !== K.EMPTY && K.isCat(a) && K.ownerOf(a) !== o && glare[jl[k][0]] < 3 &&
              c !== K.EMPTY && K.ownerOf(c) !== o) {
            score -= sign * 60;
          }
        }
      } else {
        if (frozen) score -= sign * 60;
        score -= sign * g * 12;       // 玉ににらみが集まるのは(3未満でも)悪い
        score += sign * (3 * mob + CENT[i]);
        // 押し捕獲の脅威: 敵猫 A が玉の隣、反対側に敵駒 C → 次の相手番で捕獲されうる
        jl = K.JUMPS[i];
        for (k = 0; k < jl.length; k++) {
          a = board[jl[k][0]]; c = board[jl[k][1]];
          if (a !== K.EMPTY && K.isCat(a) && K.ownerOf(a) !== o && glare[jl[k][0]] < 3 &&
              c !== K.EMPTY && K.ownerOf(c) !== o) {
            score -= sign * 250;
          }
        }
      }
    }
    return score;
  }

  function orderMoves(board, moves, ttMove) {
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], s = 0;
      if (m.capture) s = K.isKing(board[m.target]) ? 1000000 : 500000; // 玉捕獲 > 猫除去
      else if (m.type === 'push') s = 1000 + CENT[m.target];
      else s = CENT[m.to] - CENT[m.from];
      if (ttMove && m.type === ttMove.type && m.from === ttMove.from &&
          m.to === ttMove.to && m.target === ttMove.target) s = 2000000;
      m._s = s;
    }
    moves.sort(function (a, b) { return b._s - a._s; });
  }

  function negamax(board, stm, depth, alpha, beta, ply, ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) throw TIMEOUT;

    var moves = K.genMoves(board, stm);
    if (moves.length === 0) return -(WIN - ply); // 手詰まり: 手番側の負け
    for (var ci = 0; ci < moves.length; ci++) {
      if (moves[ci].capture && K.isKing(board[moves[ci].target])) return WIN - ply; // 玉を取れるなら勝ち
    }
    if (depth <= 0) return evaluate(board, stm);

    var hash = K.hashPosition(board, stm);
    var tt = ctx.tt[hash], ttMove = null;
    if (tt) {
      ttMove = tt.move;
      if (tt.depth >= depth) {
        if (tt.flag === 0) return tt.score;
        if (tt.flag === 1 && tt.score >= beta) return tt.score;
        if (tt.flag === 2 && tt.score <= alpha) return tt.score;
      }
    }

    orderMoves(board, moves, ttMove);
    var best = -Infinity, bestMove = null;
    var alphaOrig = alpha;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var undo = K.applyMove(board, m);
      var score;
      var h2 = K.hashPosition(board, stm ^ 1);
      var rc = (ctx.rep[h2] || 0) + 1;
      if (rc >= 3) {
        score = 0; // 千日手は引き分け
      } else {
        ctx.rep[h2] = rc;
        score = -negamax(board, stm ^ 1, depth - 1, -beta, -alpha, ply + 1, ctx);
        if (rc === 1) delete ctx.rep[h2]; else ctx.rep[h2] = rc - 1;
      }
      K.undoMove(board, undo);
      if (score > best) { best = score; bestMove = m; }
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }

    var flag = (best <= alphaOrig) ? 2 : (best >= beta) ? 1 : 0;
    ctx.tt[hash] = { depth: depth, score: best, flag: flag, move: bestMove };
    return best;
  }

  // game: Katafanis.Game(または {board, side, repCount})。盤面はコピーして探索する。
  // opts: {timeMs, maxDepth, exactRoot}
  //   exactRoot=true: ルートの全手を全窓で探索し、結果に rootScores([{move,score}]) を含める。
  //   枝刈りが効かないぶん遅くなるが、定石帳生成の「僅差の手からのランダム選択」に使う。
  function chooseMove(game, opts) {
    opts = opts || {};
    var timeMs = opts.timeMs || 1000;
    var maxDepth = opts.maxDepth || 32;
    var exactRoot = !!opts.exactRoot;
    var board = game.board.slice();
    var side = game.side;
    var rep = {};
    if (game.repCount) for (var h in game.repCount) rep[h] = game.repCount[h];

    var rootMoves = K.genMoves(board, side);
    if (rootMoves.length === 0) return null;
    for (var ci = 0; ci < rootMoves.length; ci++) {
      if (rootMoves[ci].capture && K.isKing(board[rootMoves[ci].target])) {
        return { move: rootMoves[ci], score: WIN, depth: 0, nodes: 1 };
      }
    }

    var ctx = { nodes: 0, deadline: Date.now() + timeMs, tt: {}, rep: rep };
    var best = { move: rootMoves[0], score: 0, depth: 0, nodes: 0 };

    for (var depth = 1; depth <= maxDepth; depth++) {
      var completed = true;
      var alpha = -Infinity, iterBest = null, iterScore = -Infinity;
      var iterScores = [];
      orderMoves(board, rootMoves, best.move);
      try {
        for (var i = 0; i < rootMoves.length; i++) {
          var m = rootMoves[i];
          var undo = K.applyMove(board, m);
          var score;
          var h2 = K.hashPosition(board, side ^ 1);
          var rc = (ctx.rep[h2] || 0) + 1;
          if (rc >= 3) {
            score = 0;
          } else {
            ctx.rep[h2] = rc;
            score = -negamax(board, side ^ 1, depth - 1, -Infinity, -alpha, 1, ctx);
            if (rc === 1) delete ctx.rep[h2]; else ctx.rep[h2] = rc - 1;
          }
          K.undoMove(board, undo);
          iterScores.push({ move: m, score: score });
          if (score > iterScore) { iterScore = score; iterBest = m; }
          if (!exactRoot && score > alpha) alpha = score; // exactRoot 時は窓を絞らない
        }
      } catch (e) {
        if (e !== TIMEOUT) throw e;
        completed = false;
      }
      if (completed && iterBest) {
        best = { move: iterBest, score: iterScore, depth: depth, nodes: ctx.nodes, rootScores: iterScores };
        if (iterScore >= WIN - 64 || iterScore <= -(WIN - 64)) break; // 詰みを発見
      }
      if (!completed || Date.now() > ctx.deadline) break;
    }
    best.nodes = ctx.nodes;
    return best;
  }

  return { chooseMove: chooseMove, evaluate: evaluate, WIN: WIN };
});
