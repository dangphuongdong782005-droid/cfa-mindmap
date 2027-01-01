"use strict";
/* Trắc nghiệm. Câu hỏi KHÔNG nằm trong repo: người dùng chọn file của mình, trình duyệt giữ lại trên máy đó (IndexedDB). */
window.makeQuiz = ({ DATA, HUES, esc, math, current, changed }) => {
  const box = document.getElementById('quiz');
  const KEY = 'cfa-quiz';
  let bank = null, at = new Map(), ses = null, screen = '', ctxOpen = true;
  let log = {};
  try { log = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* trình duyệt chặn lưu trữ */ }

  /* ---------- lưu trữ ---------- */
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* bỏ qua */ } };
  const db = (mode, run) => new Promise((ok, no) => {
    const o = indexedDB.open('cfa-quiz', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('kv');
    o.onerror = () => no(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction('kv', mode), r = run(t.objectStore('kv'));
      t.oncomplete = () => { ok(r.result); o.result.close(); };
      t.onerror = t.onabort = () => { no(t.error); o.result.close(); };
    };
  });
  function use(data) {
    if (data?.format !== 'cfa-quiz-1' || !data.subjects) throw new Error('format');
    const map = new Map();
    for (const [s, mods] of Object.entries(data.subjects)) for (const [m, d] of Object.entries(mods))
      for (const q of d.q) map.set(`${s}.${m}.${q.n}`, { ...q, id: `${s}.${m}.${q.n}`, s: +s, m: +m, ctx: q.c == null ? null : d.ctx[q.c] });
    if (!map.size) throw new Error('empty');
    bank = data; at = map;
  }
  async function pick(file) {
    const err = box.querySelector('.err');
    err.textContent = '';
    let data;
    try { data = JSON.parse(await file.text()); use(data); }
    catch { err.textContent = 'File này không đúng. Hãy chọn file cfa-cau-hoi.json.'; return; }
    let kept = true;
    try { await db('readwrite', (s) => s.put(data, 'bank')); navigator.storage?.persist?.(); } catch { kept = false; }
    changed();
    home(kept ? '' : 'Trình duyệt này không lưu được file, lần sau bạn phải chọn lại.');
  }
  const ready = (async () => {
    try { const d = await db('readonly', (s) => s.get('bank')); if (d) use(d); } catch { /* chưa có file */ }
  })();

  /* ---------- số liệu ---------- */
  const ids = (s, m) => [...at.values()].filter((q) => q.s === s && (m == null || q.m === m)).map((q) => q.id);
  const done = (id) => log[id]?.k != null;
  function stats(s, m) {
    const l = ids(s, m);
    return { n: l.length, done: l.filter(done).length, ok: l.filter((id) => log[id]?.k === 1).length };
  }
  const line = (t) => t.done ? `${t.n} câu, đã làm ${t.done}, đúng ${t.ok}` : `${t.n} câu`;

  /* ---------- vẽ ---------- */
  const text = (s) => math(s).replace(/\ue000/g, '<em>').replace(/\ue001/g, '</em>');
  const blocks = (l) => l.map((x) => typeof x === 'string' ? `<p>${text(x)}</p>`
    : `<div class="pic"><img src="${esc(x.i)}" alt="Bảng, hình hoặc công thức trong curriculum" style="width:min(100%,${Math.round(x.w * 1.3)}px);min-width:${Math.round(Math.min(x.w * 1.3, x.w > 300 ? x.w : x.w * 1.1))}px"></div>`).join('');
  const subj = (s) => DATA.find((d) => d.id === s);
  function paint(name, title, html, back) {
    screen = name;
    const s = ses ? ses.s : DATA[current()].id;
    box.style.setProperty('--h', HUES[DATA.indexOf(subj(s))]);
    box.innerHTML = `<header>${back ? '<button data-do="home" class="ghost">‹ Các bài</button>' : ''}<h2 tabindex="-1">${title}</h2>` +
      '<button data-do="close" class="ghost" aria-label="Đóng trắc nghiệm">✕</button></header>' + `<div class="body">${html}</div>`;
    box.scrollTop = 0;
  }
  const focus = () => box.querySelector('h2').focus({ preventScroll: true });
  function show() {
    if (!box.hidden) return;
    box.hidden = false; document.body.classList.add('quizzing');
  }
  function close() {
    box.hidden = true; ses = null; screen = ''; document.body.classList.remove('quizzing');
  }

  function ask() {
    ses = null;
    paint('file', 'Trắc nghiệm', `<p>Câu hỏi nằm trong file <b>cfa-cau-hoi.json</b> của riêng bạn, không có trên trang web này.</p>
      <p>Chọn file đó một lần trên mỗi máy. Trình duyệt sẽ giữ lại và không gửi đi đâu.</p>
      <label class="main file">Chọn file câu hỏi<input type="file"></label>
      <p class="err" role="alert"></p>${bank ? '<button data-do="home">Quay lại</button>' : ''}`);
  }
  function home(note = '') {
    ses = null;
    if (!bank) return ask();
    const s = DATA[current()], all = ids(s.id), t = stats(s.id);
    const wrong = all.filter((id) => log[id]?.k === 0), marked = all.filter((id) => log[id]?.m);
    paint('home', 'Trắc nghiệm', `<p class="sub"><b lang="en">${esc(s.en)}</b><br>${all.length ? line(t) : 'File của bạn chưa có câu hỏi môn này.'}</p>` +
      (note ? `<p class="err">${note}</p>` : '') +
      (all.length ? `<div class="row"><button class="main" data-do="mix">Trộn cả môn</button>
        ${wrong.length ? `<button data-do="wrong">Làm lại câu sai (${wrong.length})</button>` : ''}
        ${marked.length ? `<button data-do="marked">Câu đánh dấu (${marked.length})</button>` : ''}</div>
      <div class="mods">${s.c.map((m) => {
        const k = stats(s.id, m.n);
        return k.n ? `<button data-mod="${m.n}"><span>${m.n}</span><b lang="en">${esc(m.en)}</b><small>${line(k)}</small><i style="--p:${k.done / k.n}"></i></button>` : '';
      }).join('')}</div>` : '') +
      `<p class="foot">${t.done ? '<button class="ghost" data-do="reset">Xóa kết quả môn này</button>' : ''}<button class="ghost" data-do="file">Đổi file câu hỏi</button></p>`);
  }

  function start(title, s, list, resume, m = null) {
    ses = { title, s, m, list, ans: {}, i: 0 };
    if (resume) {
      for (const id of list) if (done(id)) ses.ans[id] = log[id].a;
      const next = list.findIndex((id) => !(id in ses.ans));
      if (next < 0) return result();
      ses.i = next;
    }
    question(); focus();
  }
  function question() {
    const id = ses.list[ses.i], q = at.get(id), a = ses.ans[id], told = id in ses.ans || ses.peek === id;
    const L = 'ABC';
    let html = `<div class="meta"><span>Câu ${ses.i + 1}/${ses.list.length}</span><button class="ghost" data-do="mark" aria-pressed="${!!log[id]?.m}">${log[id]?.m ? '★ Đã đánh dấu' : '☆ Đánh dấu'}</button></div>
      <div class="track"><i style="--p:${(ses.i + 1) / ses.list.length}"></i></div><div lang="en">`;
    if (ses.m == null) html += `<p class="from">${q.m}. ${esc(subj(q.s).c.find((m) => m.n === q.m)?.en || '')}</p>`;
    if (q.ctx) html += `<details class="ctx"${ctxOpen ? ' open' : ''}><summary lang="vi">Dữ kiện chung</summary>${blocks(q.ctx)}</details>`;
    html += `<div class="q">${blocks(q.q)}</div>`;
    if (q.o.length) {
      html += '<div class="opts">' + q.o.map((o, i) => {
        const c = !told ? '' : i === q.a ? 'ok' : i === a ? 'no' : 'off';
        return `<button data-opt="${i}" class="${c}"${told ? ' aria-disabled="true"' : ''}><b>${L[i]}</b><span>${o.length ? blocks(o) : 'Đáp án ' + L[i] + ' trong bảng'}</span></button>`;
      }).join('') + '</div>';
    } else if (!told) html += '<div class="row" lang="vi"><button class="main" data-do="peek">Xem đáp án</button></div>';
    html += '</div>';
    if (told) {
      const ok = log[id]?.k === 1;
      const verdict = q.o.length ? (a === q.a ? `Đúng, đáp án ${L[q.a]}` : `Chưa đúng, đáp án ${L[q.a]}`) : 'Đáp án';
      html += `<section class="why ${q.o.length ? (a === q.a ? 'ok' : 'no') : ''}"><h3 role="status">${verdict}</h3><div lang="en">${blocks(q.e)}</div>` +
        (q.v ? `<details><summary>Xem tiếng Việt</summary><p>${esc(q.v)}</p></details>` : '') +
        (q.o.length ? '' : `<div class="row"><button data-self="1" aria-pressed="${a === 1 && ok}">Tôi làm đúng</button><button data-self="0" aria-pressed="${a === 0}">Tôi làm sai</button></div>`) + '</section>';
    }
    html += `<div class="nav">${ses.i ? '<button data-do="prev">Câu trước</button>' : '<span></span>'}<button data-do="next" class="${id in ses.ans ? 'main' : ''}">${ses.i < ses.list.length - 1 ? (id in ses.ans ? 'Câu tiếp' : 'Bỏ qua') : 'Xem kết quả'}</button></div>`;
    const top = box.scrollTop;
    paint('q', `<span lang="en">${esc(ses.title)}</span>`, html, true);
    return top;
  }
  function answer(i, k) {
    const id = ses.list[ses.i];
    ses.ans[id] = i; ses.peek = null;
    log[id] = { ...log[id], a: i, k };
    save(); changed();
    box.scrollTop = question();
    box.querySelector('.why')?.scrollIntoView({ block: 'nearest' });
    box.querySelector('[data-do=next]').focus({ preventScroll: true });
  }
  function result() {
    const right = (id) => id in ses.ans && (at.get(id).o.length ? ses.ans[id] === at.get(id).a : ses.ans[id] === 1);
    const ok = ses.list.filter(right), bad = ses.list.filter((id) => id in ses.ans && !right(id)), skip = ses.list.filter((id) => !(id in ses.ans));
    const n = ok.length + bad.length;
    ses.bad = bad; ses.skip = skip;
    paint('end', `<span lang="en">${esc(ses.title)}</span>`, `<p class="score"><b>${ok.length}/${n}</b> đúng${n ? ', ' + Math.round(ok.length / n * 100) + '%' : ''}</p>
      ${skip.length ? `<p class="sub">Còn ${skip.length} câu chưa làm.</p>` : ''}
      <div class="row">${bad.length ? `<button class="main" data-do="bad">Làm lại ${bad.length} câu sai</button>` : ''}
      ${skip.length ? '<button data-do="rest">Làm câu còn lại</button>' : ''}<button data-do="again">Làm lại từ đầu</button></div>
      <h3>Xem lại từng câu</h3><div class="dots">${ses.list.map((id, i) => `<button data-go="${i}" class="${id in ses.ans ? (right(id) ? 'ok' : 'no') : ''}" aria-label="Câu ${i + 1}: ${id in ses.ans ? (right(id) ? 'đúng' : 'sai') : 'chưa làm'}">${i + 1}</button>`).join('')}</div>`, true);
    focus();
  }

  const shuffle = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  // câu dùng chung dữ kiện phải đi liền nhau khi trộn
  function mix(s) {
    const g = new Map();
    for (const id of ids(s)) { const q = at.get(id), k = q.ctx ? `${q.m}c${q.c}` : id; g.set(k, [...(g.get(k) || []), id]); }
    return shuffle([...g.values()]).flat();
  }
  const does = {
    close, file: ask,
    home: () => { home(); focus(); },
    mix: () => start('Trộn cả môn', DATA[current()].id, mix(DATA[current()].id)),
    wrong: () => { const s = DATA[current()].id; start('Câu sai', s, ids(s).filter((id) => log[id]?.k === 0)); },
    marked: () => { const s = DATA[current()].id; start('Câu đánh dấu', s, ids(s).filter((id) => log[id]?.m)); },
    reset: (b) => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Bấm lần nữa để xóa'; return; }
      for (const id of ids(DATA[current()].id)) { if (log[id]?.m) log[id] = { m: 1 }; else delete log[id]; }
      save(); changed(); home(); focus();
    },
    mark: (b) => {
      const id = ses.list[ses.i], on = !log[id]?.m;
      log[id] = { ...log[id], m: on ? 1 : 0 }; save();
      b.setAttribute('aria-pressed', on); b.textContent = on ? '★ Đã đánh dấu' : '☆ Đánh dấu';
    },
    peek: () => { ses.peek = ses.list[ses.i]; box.scrollTop = question(); box.querySelector('.why').scrollIntoView({ block: 'nearest' }); },
    prev: () => { ses.i--; question(); focus(); },
    next: () => { if (ses.i < ses.list.length - 1) { ses.i++; question(); focus(); } else result(); },
    bad: () => start(ses.title, ses.s, ses.bad, false, ses.m),
    rest: () => { ses.i = ses.list.indexOf(ses.skip[0]); question(); focus(); },
    again: () => start(ses.title, ses.s, ses.list, false, ses.m),
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.do) does[d.do](b);
    else if (d.mod) module(DATA[current()].id, +d.mod);
    else if (d.go) { ses.i = +d.go; question(); focus(); }
    else if (d.self) answer(+d.self, +d.self);
    else if (d.opt && !b.hasAttribute('aria-disabled')) choose(+d.opt);
  });
  const choose = (i) => answer(i, i === at.get(ses.list[ses.i]).a ? 1 : 0);
  box.addEventListener('toggle', (e) => { if (e.target.matches('.ctx')) ctxOpen = e.target.open; }, true);
  box.addEventListener('change', (e) => { if (e.target.type === 'file' && e.target.files[0]) pick(e.target.files[0]); });
  box.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return close();
    if (screen !== 'q') return;
    const i = { a: 0, b: 1, c: 2, 1: 0, 2: 1, 3: 2 }[e.key.toLowerCase()], q = at.get(ses.list[ses.i]);
    if (i < q.o.length && !(q.id in ses.ans)) choose(i);
    else if (e.key === 'ArrowRight') does.next();
    else if (e.key === 'ArrowLeft' && ses.i) does.prev();
  });

  function module(s, m) {
    show();
    if (!bank) return ask();
    start(subj(s).c.find((x) => x.n === m).en, s, ids(s, m), true, m);
  }
  return {
    ready, stats, line, module, close,
    open: () => { if (box.hidden) { show(); home(); focus(); } else close(); },
    subject: () => { if (!box.hidden && screen !== 'file') home(); },
  };
};
