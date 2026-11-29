/* ═══════════════════════════════════════════════
   人工言語ページの縦書き（conlang: true のページだけ読み込まれる）
   本文（.prose）の中の U+101400〜U+1014FF の字の並びを見つけて <span class="tate"> で囲む。
   間に半角空白・改行があっても、同じ範囲の字が続くかぎり一続きとみなす。
   段落がその並びだけなら、段落ごと縦書きの組（.tate-block）にする。
   回転・列の高さは _sass/conlang.scss で決めている
   ═══════════════════════════════════════════════ */
(function () {
  const RUN = /[\u{101400}-\u{1014FF}]+(?:\s+[\u{101400}-\u{1014FF}]+)*/gu;
  const SKIP = 'script, style, textarea, pre, code, [data-flap], .tate';

  function wrap(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!n.data.trim()) return NodeFilter.FILTER_REJECT;
        if (n.parentElement.closest(SKIP)) return NodeFilter.FILTER_REJECT;
        RUN.lastIndex = 0;
        return RUN.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach(node => {
      const text = node.data;
      const frag = document.createDocumentFragment();
      let last = 0;
      RUN.lastIndex = 0;
      for (const m of text.matchAll(RUN)) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const span = document.createElement('span');
        span.className = 'tate';
        span.textContent = m[0];
        frag.appendChild(span);
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.replaceWith(frag);
    });

    // 中身がその並びだけの段落は、段落ごと縦書きの組にする
    root.querySelectorAll('.tate').forEach(span => {
      const p = span.parentElement;
      if (p.tagName === 'P' && p.children.length === 1 && p.textContent.trim() === span.textContent) {
        span.classList.add('tate-block');
      }
    });
  }

  function start() {
    document.querySelectorAll('.prose').forEach(wrap);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
