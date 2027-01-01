(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DATA = window.CFA;
  const HUES = [235, 160, 45, 285, 200, 20, 320, 130, 255, 85];
  const view = $('view'), stage = $('stage'), svg = $('links'), nav = $('subjects');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- chữ và công thức ---------- */
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const closing = (s, i, a, b) => {
    for (let n = 0, k = i; k < s.length; k++) {
      if (s[k] === a) n++;
      else if (s[k] === b && --n === 0) return k;
    }
    return -1;
  };
  // "x_p", "x_{…}" thành chỉ số dưới; "x^(…)", "x^−T" thành số mũ.
  function math(s) {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if ((c === '_' || c === '^') && i && i < s.length - 1) {
        const tag = c === '_' ? 'sub' : 'sup';
        let j = i + 1, sign = '';
        if (c === '^' && /[−-]/.test(s[j])) sign = s[j++];
        const close = { '(': ')', '{': '}', '[': ']' }[s[j]];
        const end = close ? closing(s, j, s[j], close) : -1;
        if (end > 0) {
          const inner = math(s.slice(j + 1, end));
          out += `<${tag}>${sign ? sign + '(' + inner + ')' : inner}</${tag}>`;
          i = end;
          continue;
        }
        const word = /^[\p{L}\p{M}\p{N}]+/u.exec(s.slice(j).split(/[²³ᵗᴺⁿᵀᵘᵈᵐ]/u)[0]);
        if (word) {
          out += `<${tag}>${sign}${esc(word[0])}</${tag}>`;
          i = j + word[0].length - 1;
          continue;
        }
      }
      out += esc(c);
    }
    return out;
  }

  /* ---------- trạng thái ---------- */
  let cur = 0;                       // môn đang xem
  const open = DATA.map(() => new Set(['']));  // các nút đang mở, khóa là đường dẫn "bài/chủ đề/mục"
  const nodes = new Map();           // nút đang hiển thị
  let tx = 0, ty = 0, scale = 1, raf = 0, camera = 0;

  const label = (en, vi) => `${esc(en)}<small>${esc(vi)}</small>`;
  function html(d, item) {
    if (item.quiz) return `Practice<small>${quiz.line(quiz.stats(DATA[cur].id, item.quiz))}</small>`;
    if (d === 1) return `<span class="no">${item.n}</span>${label(item.en, item.vi)}`;
    if (d < 4) return label(item.en, item.vi);
    return `<h3 lang="en">${esc(item.en)}</h3><p lang="en">${math(item.d)}</p><p class="vi">${math(item.dv)}</p>` +
      (item.f ? `<div class="f" lang="en">${math(item.f)}</div>` : '');
  }

  function visible() {
    const list = [], set = open[cur];
    (function walk(item, key, depth, parent) {
      const n = { item, key, depth, parent, kids: [] };
      list.push(n);
      if (parent) parent.kids.push(n);
      if (depth === 4 || item.quiz || !set.has(key)) return;
      if (depth === 3) walk(item, key + '/d', 4, n);
      else item.c.forEach((c, i) => walk(c, key ? key + '/' + i : String(i), depth + 1, n));
      if (depth === 1 && quiz.stats(DATA[cur].id, item.n).n) walk({ quiz: item.n }, key + '/p', 2, n);
    })(DATA[cur], '', 0, null);
    return list;
  }

  /* ---------- vẽ cây ---------- */
  function render(anchorKey, animate = true) {
    const before = anchorKey != null && nodes.get(anchorKey);
    const anchorY = before ? before.y : null;
    const list = visible(), keep = new Set(list.map((n) => n.key));
    for (const [k, n] of nodes) if (!keep.has(k)) { n.el.remove(); n.path?.remove(); nodes.delete(k); }

    for (const v of list) {
      let n = nodes.get(v.key);
      if (!n) {
        const el = document.createElement(v.depth === 4 ? 'div' : 'button');
        el.className = 'node n' + v.depth + (v.item.quiz ? ' practice' : '');
        el.innerHTML = html(v.depth, v.item);
        el.dataset.key = v.key;
        n = { el, fresh: true };
        if (v.parent) {
          n.path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          svg.append(n.path);
        }
        nodes.set(v.key, n);
      }
      if (v.depth < 4 && !v.item.quiz) n.el.setAttribute('aria-expanded', open[cur].has(v.key));
      n.v = v;
      n.parent = v.parent ? nodes.get(v.parent.key) : null;
      stage.append(n.el);            // giữ thứ tự Tab theo thứ tự cây
      v.n = n;
    }
    // đo kích thước, rồi xếp cột theo cấp và hàng theo lá
    const col = [0, 0, 0, 0, 0];
    for (const v of list) { v.w = v.n.el.offsetWidth; v.h = v.n.el.offsetHeight; col[v.depth] = Math.max(col[v.depth], v.w); }
    const x = [0];
    for (let d = 1; d < 5; d++) x[d] = x[d - 1] + col[d - 1] + 56;
    const GAP = [0, 10, 10, 8, 12];
    let cursor = 0;
    (function place(v) {
      const top = cursor;
      v.kids.forEach((k, i) => { if (i) cursor += GAP[k.depth]; place(k); });
      if (!v.kids.length) { v.y = cursor; cursor += v.h; return; }
      const a = v.kids[0], b = v.kids[v.kids.length - 1];
      v.y = (a.y + a.h / 2 + b.y + b.h / 2) / 2 - v.h / 2;
      if (v.y < top) { shift(v, top - v.y); }
      cursor = Math.max(cursor, v.y + v.h, bottom(v));
    })(list[0]);
    function shift(v, dy) { v.y += dy; v.kids.forEach((k) => shift(k, dy)); }
    function bottom(v) { return v.kids.length ? Math.max(v.y + v.h, bottom(v.kids[v.kids.length - 1])) : v.y + v.h; }

    for (const v of list) {
      const n = v.n;
      n.w = v.w; n.h = v.h; n.x1 = x[v.depth]; n.y1 = v.y;
      if (n.fresh) {
        n.x = n.parent ? n.parent.x : n.x1;
        n.y = n.parent ? n.parent.y : n.y1;
      }
      n.x0 = n.x; n.y0 = n.y; n.o0 = n.fresh ? 0 : 1; n.fresh = false;
    }
    // giữ nút vừa bấm đứng yên trên màn hình
    if (anchorY != null) {
      const a = nodes.get(anchorKey), dy = a.y1 - anchorY;
      for (const n of nodes.values()) { n.y1 -= dy; }
    }
    cancelAnimationFrame(raf);
    if (!animate || still.matches || document.hidden) return frame(1);
    const t0 = performance.now();
    (function tick(now) {
      const t = Math.min(1, Math.max(0, (now - t0) / 240));
      frame(1 - Math.pow(1 - t, 3));
      if (t < 1) raf = requestAnimationFrame(tick);
    })(t0);
  }

  function frame(e) {
    for (const n of nodes.values()) {
      n.x = n.x0 + (n.x1 - n.x0) * e;
      n.y = n.y0 + (n.y1 - n.y0) * e;
      n.el.style.transform = `translate(${n.x}px,${n.y}px)`;
      n.el.style.opacity = n.o0 + (1 - n.o0) * e;
    }
    for (const n of nodes.values()) {
      const p = n.parent;
      if (!p) continue;
      const ax = p.x + p.w, ay = p.y + p.h / 2, bx = n.x, by = n.y + n.h / 2, m = (ax + bx) / 2;
      n.path.setAttribute('d', bx > ax ? `M${ax} ${ay}C${m} ${ay} ${m} ${by} ${bx} ${by}` : '');
    }
  }

  /* ---------- camera ---------- */
  const apply = () => { stage.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`; };
  function moveTo(x, y, s = scale, animate = true) {
    cancelAnimationFrame(camera);
    if (!animate || still.matches || document.hidden) { tx = x; ty = y; scale = s; return apply(); }
    const a = [tx, ty, scale], t0 = performance.now();
    (function tick(now) {
      const t = Math.min(1, Math.max(0, (now - t0) / 260)), e = 1 - Math.pow(1 - t, 3);
      tx = a[0] + (x - a[0]) * e; ty = a[1] + (y - a[1]) * e; scale = a[2] + (s - a[2]) * e;
      apply();
      if (t < 1) camera = requestAnimationFrame(tick);
    })(t0);
  }
  function box(list) {
    const b = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
    for (const n of list) {
      b.l = Math.min(b.l, n.x1); b.t = Math.min(b.t, n.y1);
      b.r = Math.max(b.r, n.x1 + n.w); b.b = Math.max(b.b, n.y1 + n.h);
    }
    return b;
  }
  const PAD = 24, BAR = 70;
  // đưa một nhóm nút vào khung nhìn, ưu tiên thấy mép trái và mép trên
  function reveal(list, animate = true) {
    const b = box(list), W = view.clientWidth, H = view.clientHeight - BAR;
    let x = tx, y = ty;
    if (b.r * scale + x > W - PAD) x = W - PAD - b.r * scale;
    if (b.l * scale + x < PAD) x = PAD - b.l * scale;
    // màn hình hẹp: không đủ chỗ cho cả thuật ngữ và định nghĩa thì ưu tiên định nghĩa
    const card = list[list.length - 1];
    if (card.v.depth === 4 && card.x1 * scale + x + card.w * scale > W) x = Math.max(8, (W - card.w * scale) / 2) - card.x1 * scale;
    if (b.b * scale + y > H) y = H - b.b * scale;
    if (b.t * scale + y < PAD) y = PAD - b.t * scale;
    if (x !== tx || y !== ty) moveTo(x, y, scale, animate);
  }
  function fit(min = 0.12, animate = true) {
    const b = box(nodes.values()), W = view.clientWidth, H = view.clientHeight - BAR;
    const s = Math.min(1, Math.max(min, Math.min((W - 2 * PAD) / (b.r - b.l), (H - PAD) / (b.b - b.t))));
    const root = nodes.get(''), tall = (b.b - b.t) * s > H;
    const y = tall ? H / 2 - (root.y1 + root.h / 2) * s : (H + PAD - (b.b - b.t) * s) / 2 - b.t * s;
    moveTo(PAD - b.l * s, y, s, animate);
  }
  function zoom(f, cx = view.clientWidth / 2, cy = view.clientHeight / 2) {
    cancelAnimationFrame(camera);
    const s = Math.min(2.5, Math.max(0.12, scale * f));
    tx = cx - (cx - tx) * (s / scale); ty = cy - (cy - ty) * (s / scale); scale = s;
    apply();
  }

  /* ---------- thao tác ---------- */
  function toggle(key) {
    if (key.endsWith('/p')) { quiz.module(DATA[cur].id, nodes.get(key).v.item.quiz); return reveal([nodes.get(key)]); }
    const set = open[cur];
    if (set.has(key)) { for (const k of set) if (k === key || k.startsWith(key + '/') || !key) set.delete(k); }
    else set.add(key);
    render(key);
    const n = nodes.get(key);
    reveal(set.has(key) ? [n, ...n.v.kids.map((k) => k.n)] : [n]);
  }
  function show(i, animate = false) {
    const other = cur !== i;
    cur = i;
    for (const n of nodes.values()) { n.el.remove(); n.path?.remove(); }
    nodes.clear();
    view.style.setProperty('--h', HUES[i]);
    [...nav.children].forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    const b = nav.children[i];
    nav.scrollTo({ left: b.offsetLeft - nav.offsetLeft - 40, top: nav.scrollTop });
    history.replaceState(null, '', '#' + DATA[i].id);
    document.title = DATA[i].en + ' | CFA Level I Mind Map';
    render(null, animate);
    if (other) quiz.subject();
  }
  function goTo(i, key) {
    show(i);
    const parts = key.split('/');
    open[i].add('');
    parts.forEach((_, k) => open[i].add(parts.slice(0, k + 1).join('/')));
    render(null, false);
    if (scale < 0.8) scale = 1;
    const n = nodes.get(key);
    ty = (view.clientHeight - BAR) / 2 - (n.y1 + n.h / 2) * scale;
    apply();
    reveal([n, ...n.v.kids.map((k) => k.n)], false);
    n.el.classList.add('hit');
    setTimeout(() => n.el.classList.remove('hit'), 2200);
    n.el.focus({ preventScroll: true });
    history.replaceState(null, '', `#${DATA[i].id}/${key}`);
  }

  const quiz = window.makeQuiz({
    DATA, HUES, esc, math, current: () => cur,
    changed: () => {                 // có file câu hỏi mới hoặc vừa trả lời xong
      for (const n of nodes.values()) if (n.v.item.quiz) n.el.innerHTML = html(2, n.v.item);
      render(null, false);
    },
  });
  $('quizbtn').onclick = quiz.open;

  DATA.forEach((s, i) => {
    const b = document.createElement('button');
    b.style.setProperty('--h', HUES[i]);
    b.innerHTML = `<span>${s.id}</span><b>${esc(s.en)}</b><small>${esc(s.vi)}</small>`;
    b.onclick = () => { show(i); fit(0.75, false); };
    nav.append(b);
  });

  // kéo để di chuyển, chụm hai ngón để thu phóng
  const fingers = new Map();
  let moved = false, start = null;
  const onCard = (e) => e.pointerType === 'mouse' && e.target.closest('.n4');
  view.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('.bar') || onCard(e)) return;
    if (!fingers.size) moved = false;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start = { x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    if (!moved) { moved = true; view.classList.add('drag'); cancelAnimationFrame(camera); }
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], r = view.getBoundingClientRect();
    if (other) {
      const d0 = Math.hypot(p.x - other.x, p.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (d0 > 0) zoom(d1 / d0, other.x - r.left, other.y - r.top);
    } else { tx += e.clientX - p.x; ty += e.clientY - p.y; apply(); }
    p.x = e.clientX; p.y = e.clientY;
  });
  const lift = (e) => { fingers.delete(e.pointerId); if (!fingers.size) view.classList.remove('drag'); };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  view.addEventListener('click', (e) => {
    const el = e.target.closest('button.node');
    if (!el) return;
    if (moved && e.detail) return;   // vừa kéo xong thì không tính là bấm
    toggle(el.dataset.key);
  });
  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelAnimationFrame(camera);
    const r = view.getBoundingClientRect(), k = e.deltaMode === 1 ? 32 : 1;
    if (e.ctrlKey || e.metaKey) return zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * k)) * 0.006), e.clientX - r.left, e.clientY - r.top);
    if (e.shiftKey && !e.deltaX) tx -= e.deltaY * k; else { tx -= e.deltaX * k; ty -= e.deltaY * k; }
    apply();
  }, { passive: false });
  view.addEventListener('focusin', (e) => {
    const n = e.target.matches('.node:focus-visible') && nodes.get(e.target.dataset.key);
    if (n) reveal([n]);
  });

  document.querySelectorAll('[data-level]').forEach((b) => {
    b.onclick = () => {
      const level = +b.dataset.level, set = open[cur];
      set.clear();
      (function walk(item, key, d) {
        if (d >= level) return;
        set.add(key);
        if (d < 3) item.c.forEach((c, i) => walk(c, key ? key + '/' + i : String(i), d + 1));
      })(DATA[cur], '', 0);
      render(null, false);
      fit(0.75, false);
    };
  });
  $('in').onclick = () => zoom(1.25);
  $('out').onclick = () => zoom(0.8);
  $('fit').onclick = () => fit();

  /* ---------- tìm kiếm ---------- */
  const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
  const index = [];
  DATA.forEach((s, i) => s.c.forEach((m, a) => {
    index.push({ i, key: `${a}`, en: m.en, vi: m.vi, path: 'Bài ' + m.n, name: plain(m.en + ' ' + m.vi), body: '' });
    m.c.forEach((t, b) => {
      index.push({ i, key: `${a}/${b}`, en: t.en, vi: t.vi, path: m.en, name: plain(t.en + ' ' + t.vi), body: '' });
      t.c.forEach((x, c) => index.push({ i, key: `${a}/${b}/${c}`, en: x.en, vi: x.vi, path: m.en, name: plain(x.en + ' ' + x.vi), body: plain(x.d + ' ' + x.dv) }));
    });
  }));
  const q = $('q'), hits = $('hits');
  function search() {
    const text = plain(q.value.trim()), words = text.split(/\s+/);
    hits.hidden = !text;
    if (!text) return;
    const found = [];
    for (const r of index) {
      const inName = words.every((w) => r.name.includes(w));
      if (!inName && !words.every((w) => r.name.includes(w) || r.body.includes(w))) continue;
      const at = r.name.indexOf(text);
      found.push([at === 0 ? 0 : at > 0 && /\W/.test(r.name[at - 1]) ? 1 : inName ? 2 : 3, r]);
    }
    found.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length);
    hits.replaceChildren(...found.slice(0, 40).map(([, r]) => {
      const b = document.createElement('button');
      b.style.setProperty('--h', HUES[r.i]);
      b.innerHTML = `<b>${esc(r.en)}</b> · ${esc(r.vi)}<small><i>${esc(DATA[r.i].en)}</i>, ${esc(r.path)}</small>`;
      b.onclick = () => { hits.hidden = true; goTo(r.i, r.key); };
      return b;
    }));
    if (!found.length) hits.innerHTML = '<p>Không tìm thấy. Thử tên tiếng Anh hoặc từ ngắn hơn.</p>';
  }
  q.addEventListener('input', search);
  q.addEventListener('focus', search);
  document.querySelector('.search').addEventListener('keydown', (e) => {
    const items = [...hits.children].filter((c) => c.tagName === 'BUTTON'), at = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { hits.hidden = true; q.focus(); hits.hidden = true; }
    else if (e.key === 'Enter' && e.target === q) items[0]?.click();
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(at + 1, items.length - 1)]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); at > 0 ? items[at - 1].focus() : q.focus(); }
  });
  addEventListener('pointerdown', (e) => { if (!e.target.closest('.search')) hits.hidden = true; });

  /* ---------- mở trang ---------- */
  function fromHash() {
    const [id, ...rest] = location.hash.slice(1).split('/');
    const i = Math.max(0, DATA.findIndex((s) => s.id === +id)), key = rest.join('/');
    let item = DATA[i];
    if (rest.length === 2 && rest[1] === 'p' && item.c[rest[0]] && quiz.stats(item.id, item.c[rest[0]].n).n) {
      goTo(i, key);
      return quiz.module(DATA[i].id, item.c[rest[0]].n);
    }
    for (const k of rest) item = item?.c?.[k];
    if (rest.length && rest.length < 4 && item) goTo(i, key);
    else { show(i); fit(0.75, false); }
  }
  addEventListener('hashchange', fromHash);
  addEventListener('resize', () => apply());
  const first = location.hash;
  fromHash();
  quiz.ready.then(() => {
    if (first.endsWith('/p') && location.hash !== first) { location.hash = first; return; }
    render(null, false);
  });
})();
