/* Katafanis ブラウザUI。engine.js / ai.js に依存。 */
(function () {
  'use strict';
  var K = window.Katafanis, AI = window.KatafanisAI;

  var boardEl = document.getElementById('board');
  var statusEl = document.getElementById('status');
  var kifuEl = document.getElementById('kifu');
  var modeEl = document.getElementById('mode');
  var levelEl = document.getElementById('level');

  var LEVELS = {
    weak:   { timeMs: 300,  maxDepth: 2 },
    normal: { timeMs: 900,  maxDepth: 32 },
    strong: { timeMs: 2600, maxDepth: 32 }
  };

  var game = null;
  var sel = null;      // {from, moves: その駒の合法手}
  var pushSel = null;  // {target, moves: 行き先候補の押し手}
  var lastMove = null;
  var thinking = false;

  function humanSide() { return modeEl.value === 'cpu-w' ? 1 : 0; }
  function isHumanTurn() { return modeEl.value === 'pvp' || game.side === humanSide(); }
  function flipped() { return modeEl.value === 'cpu-w'; }

  function newGame() {
    game = new K.Game();
    sel = null; pushSel = null; lastMove = null; thinking = false;
    render();
    maybeAI();
  }

  function maybeAI() {
    if (game.result || modeEl.value === 'pvp' || isHumanTurn()) return;
    thinking = true;
    render();
    setTimeout(function () {
      var r = AI.chooseMove(game, LEVELS[levelEl.value]);
      thinking = false;
      if (r && r.move) playMove(r.move);
      else render();
    }, 60);
  }

  function playMove(m) {
    lastMove = m;
    sel = null; pushSel = null;
    game.play(m);
    render();
    maybeAI();
  }

  function onCellClick(i, viaBadge) {
    if (thinking || game.result || !isHumanTurn()) return;

    if (pushSel) {
      var pm = null;
      for (var k = 0; k < pushSel.moves.length; k++) {
        if (pushSel.moves[k].to === i) pm = pushSel.moves[k];
      }
      if (pm) { playMove(pm); return; }
      pushSel = null; // 候補以外をクリック → 選び直しに落ちる
    }

    var p = game.board[i];

    if (sel) {
      var mv = null, pushes = [];
      for (var j = 0; j < sel.moves.length; j++) {
        var m = sel.moves[j];
        if (m.type === 'm' && m.to === i) mv = m;
        if (m.type === 'push' && m.target === i) pushes.push(m);
      }
      if (mv) { playMove(mv); return; }
      if (pushes.length && (viaBadge || K.ownerOf(p) !== game.side)) {
        var cap = null;
        for (j = 0; j < pushes.length; j++) if (pushes[j].capture) cap = pushes[j];
        if (cap) { playMove(cap); return; }
        pushSel = { target: i, moves: pushes };
        render();
        return;
      }
    }

    if (p !== K.EMPTY && K.ownerOf(p) === game.side) {
      if (sel && sel.from === i) {
        sel = null;
      } else {
        var all = game.legalMoves(), mine = [];
        for (var t = 0; t < all.length; t++) if (all[t].from === i) mine.push(all[t]);
        sel = { from: i, moves: mine };
      }
      render();
      return;
    }

    sel = null;
    render();
  }

  function lastMoveSquares() {
    if (!lastMove) return {};
    var s = {};
    s[lastMove.from] = true;
    if (lastMove.type === 'm') s[lastMove.to] = true;
    else { s[lastMove.target] = true; if (lastMove.to >= 0) s[lastMove.to] = true; }
    return s;
  }

  function render() {
    var glare = K.computeGlare(game.board);
    var last = lastMoveSquares();
    var dests = {}, pushTargets = {}, pushDots = {};
    if (sel) {
      for (var j = 0; j < sel.moves.length; j++) {
        var m = sel.moves[j];
        if (m.type === 'm') dests[m.to] = true;
        else pushTargets[m.target] = true;
      }
    }
    if (pushSel) {
      for (j = 0; j < pushSel.moves.length; j++) pushDots[pushSel.moves[j].to] = true;
    }

    boardEl.innerHTML = '';
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var y = flipped() ? r : 7 - r;
        var x = flipped() ? 7 - c : c;
        var i = y * 8 + x;
        var cell = document.createElement('div');
        cell.className = 'cell ' + (((x + y) % 2 === 0) ? 'dark' : 'light');
        if (last[i]) cell.className += ' last';
        if (sel && sel.from === i) cell.className += ' sel';
        if (pushTargets[i] || (pushSel && pushSel.target === i)) cell.className += ' push-target';

        var p = game.board[i];
        if (p !== K.EMPTY) {
          var pc = document.createElement('div');
          pc.className = 'piece ' + (K.ownerOf(p) === 0 ? 'w' : 'b') + (K.isKing(p) ? ' king' : '');
          pc.textContent = K.isKing(p) ? '玉' : '猫';
          cell.appendChild(pc);
          if (glare[i] >= 3) {
            cell.className += ' frozen';
            var badge = document.createElement('div');
            badge.className = 'frozen-badge';
            badge.textContent = '❄';
            cell.appendChild(badge);
            cell.title = K.sqName(i) + ': ' + glare[i] + '方向からにらまれて動けない';
          } else if (glare[i] > 0) {
            cell.title = K.sqName(i) + ': ' + glare[i] + '方向からにらまれている(3方向で動けなくなる)';
          }
          // 自分の駒が押し対象のときは「押」バッジで区別する(クリックは選択になるため)
          if (pushTargets[i] && K.ownerOf(p) === game.side) {
            var pb = document.createElement('div');
            pb.className = 'push-badge';
            pb.textContent = '押';
            (function (idx) {
              pb.addEventListener('click', function (ev) {
                ev.stopPropagation();
                onCellClick(idx, true);
              });
            })(i);
            cell.appendChild(pb);
          }
        }
        if (dests[i]) {
          var dot = document.createElement('div');
          dot.className = 'dot';
          cell.appendChild(dot);
        }
        if (pushDots[i]) {
          var pd = document.createElement('div');
          pd.className = 'push-dot';
          cell.appendChild(pd);
        }
        if (y === (flipped() ? 7 : 0)) {
          var cf = document.createElement('div');
          cf.className = 'coord file';
          cf.textContent = 'abcdefgh'[x];
          cell.appendChild(cf);
        }
        if (x === (flipped() ? 7 : 0)) {
          var cr = document.createElement('div');
          cr.className = 'coord rank';
          cr.textContent = (y + 1);
          cell.appendChild(cr);
        }
        (function (idx) {
          cell.addEventListener('click', function () { onCellClick(idx, false); });
        })(i);
        boardEl.appendChild(cell);
      }
    }

    // ステータス
    statusEl.classList.remove('result');
    if (game.result) {
      statusEl.classList.add('result');
      var res = game.result;
      var reasons = { capture: '玉を捕獲!', stalemate: '相手が動けなくなりました。', repetition: '同一局面3回。' };
      statusEl.textContent = res.winner === null
        ? reasons[res.reason] + ' 引き分けです。'
        : reasons[res.reason] + ' ' + (res.winner === 0 ? '先手(白)' : '後手(黒)') + 'の勝ちです。';
    } else if (thinking) {
      statusEl.textContent = 'CPU思考中…';
    } else {
      var name = game.side === 0 ? '先手(白)' : '後手(黒)';
      var you = (modeEl.value !== 'pvp' && isHumanTurn()) ? ' — あなたの番です' : '';
      statusEl.textContent = name + 'の手番' + you +
        (pushSel ? ' / 押し出し先を選んでください' : '');
    }
    // 捕獲された猫の表示 (v2ルール)
    var wc = 0, bc = 0;
    for (var ci = 0; ci < 64; ci++) {
      if (game.board[ci] === K.WC) wc++;
      else if (game.board[ci] === K.BC) bc++;
    }
    if (wc < 8 || bc < 8) {
      statusEl.textContent += '  [取られた猫: 先手' + (8 - wc) + ' / 後手' + (8 - bc) + ']';
    }

    // 棋譜
    var html = '';
    for (var n = 0; n < game.notation.length; n++) {
      html += '<div><span class="num">' + (n + 1) + '.</span>' +
        (n % 2 === 0 ? '☖' : '☗') + ' ' + game.notation[n] + '</div>';
    }
    kifuEl.innerHTML = html;
    kifuEl.scrollTop = kifuEl.scrollHeight;
  }

  document.getElementById('primary-btn').addEventListener('click', newGame);

  document.getElementById('undo-btn').addEventListener('click', function () {
    if (thinking || !game.history.length) return;
    game.undo();
    // CPU対戦では人間の手番まで戻す
    if (modeEl.value !== 'pvp' && game.side !== humanSide() && game.history.length) game.undo();
    sel = null; pushSel = null;
    lastMove = null;
    render();
    maybeAI(); // CPUが先手で初手まで戻した場合など
  });

  document.getElementById('copy-btn').addEventListener('click', function () {
    var kfen = K.toKfen(game.board, game.side);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(kfen);
    } else {
      window.prompt('KFEN:', kfen);
    }
  });

  modeEl.addEventListener('change', newGame);
  levelEl.addEventListener('change', function () { /* 次のCPU手から反映 */ });

  newGame();
})();
