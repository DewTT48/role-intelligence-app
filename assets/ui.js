/* ui.js – tiny DOM helpers shared by every page. Text always goes in via textContent. */
(function () {
  /** h('div.card.wide', {attrs, onclick, text}, ...children) */
  function h(tag, attrs) {
    var parts = tag.split('.');
    var el = document.createElement(parts[0]);
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function mount(el, children) { clear(el); append(el, children); }

  function pageHead(eyebrow, title, right) {
    return h('header.page-head.row-between', {},
      h('div', {}, h('span.eyebrow', { text: eyebrow }), h('h1', { text: title })),
      right || null);
  }

  /** "▶ ดูวิธีใช้ 1:05 นาที" for the feature's tutorial video (app.GUIDE_VIDEOS[key]), or null when there is none yet. */
  function videoLink(key) {
    var v = window.app && app.GUIDE_VIDEOS && app.GUIDE_VIDEOS[key];
    if (!v) return null;
    return h('a.video-link', { href: v.url, target: '_blank', rel: 'noopener' }, h('span.video-link-play', { 'aria-hidden': 'true', text: '▶' }), 'ดูวิธีใช้ ' + v.len + ' นาที');
  }

  /** Plays a YouTube video in a window on our page (youtube-nocookie, allowed by the CSP frame-src). The player loads only now and stops on close. */
  function playVideo(url, title) {
    var m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|\/embed\/)([\w-]{11})/);
    if (!m) { window.open(url, '_blank', 'noopener'); return; }
    var old = document.querySelector('dialog.vid-pop'); if (old) old.remove();
    var f = h('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0', title: title || 'วิดีโอวิธีใช้',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: 'allowfullscreen' });
    var d = h('dialog.vid-pop', { 'aria-label': title || 'วิดีโอวิธีใช้' },
      h('button.vid-close', { type: 'button', 'aria-label': 'ปิดวิดีโอ', text: '×', onclick: function () { d.close(); } }),
      h('div.vid-player', {}, f));
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });   // click outside closes
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  // every "watch the video" link in the app (sidebar, welcome page, feature pages) opens the window; the href stays as a fallback
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.video-link, a.video-side');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); playVideo(a.href, a.textContent.replace('▶', '').trim());
  });

  function note(kind, text) {
    var rep = kind === 'err' ? reportButton() : null;
    return rep ? h('div.note.err.has-report', { role: 'status' }, h('span', { text: text }), rep) : h('div.note.' + kind, { role: 'status', text: text });
  }

  /** Single-stroke line icons (24×24, 1.75px stroke, currentColor). Drawn for this app. */
  var ICONS = {
    quest: ['M4 20h4L19 9l-4-4L4 16v4z', 'M14 6l4 4'],
    jds: ['M7 3h7l5 5v13H7z', 'M14 3v5h5', 'M10 13h6', 'M10 17h6'],
    credits: ['M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z', 'M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6', 'M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6'],
    company: ['M4 21V5l8-2v18', 'M12 9h8v12', 'M3 21h18', 'M7.5 8h1', 'M7.5 12h1', 'M7.5 16h1', 'M15.5 13h1', 'M15.5 17h1'],
    back: ['M15 6l-6 6 6 6'],
    more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
    org: ['M12 3v5', 'M5 12h14', 'M5 12v4', 'M12 8v8', 'M19 12v4', 'M9.5 3h5v5h-5z', 'M3 16h4v5H3z', 'M10 16h4v5h-4z', 'M17 16h4v5h-4z'],
    admin: ['M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z', 'M9 12l2 2 4-4'],
    'ai-settings': ['M4 6h9', 'M17 6h3', 'M4 12h3', 'M11 12h9', 'M4 18h11', 'M19 18h1', 'M15 4v4', 'M9 10v4', 'M17 16v4'],
    lock: ['M6 11h12v10H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
    ai: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M18.5 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z'],
    download: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
    edit: ['M4 20h4L19 9l-4-4L4 16v4z'],
    plus: ['M12 5v14', 'M5 12h14'],
    history: ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4h4', 'M12 8v4l3 2'],
    copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
    up: ['M12 19V5', 'M6 11l6-6 6 6'],
    check: ['M5 12l5 5 9-10'],
    info: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 11v6', 'M12 7.5v.5'],
    down: ['M12 5v14', 'M6 13l6 6 6-6'],
    logout: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h10'],
    finance: ['M3 7h18v10H3z', 'M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z', 'M6 10v4', 'M18 10v4'],
    globe: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9', 'M12 3c-2.5 2.6-3.8 5.6-3.8 9s1.3 6.4 3.8 9'],
    mic: ['M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z', 'M5 11a7 7 0 0 0 14 0', 'M12 18v3'],
    star: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'],
    route: ['M6 21a2 2 0 1 0 0-4a2 2 0 0 0 0 4z', 'M18 7a2 2 0 1 0 0-4a2 2 0 0 0 0 4z', 'M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8'],
    book: ['M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2z', 'M5 20a2 2 0 0 0 2 1h12v-3'],
    scale: ['M12 4v16', 'M8 20h8', 'M5 7h14', 'M5 7l-3 6a3 3 0 0 0 6 0z', 'M19 7l-3 6a3 3 0 0 0 6 0z'],
    layers: ['M12 3l9 5-9 5-9-5z', 'M3 13l9 5 9-5'],
    chart: ['M4 4v16h16', 'M8 16v-5', 'M12 16V8', 'M16 16v-3']
  };
  function icon(name) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    (ICONS[name] || []).forEach(function (d) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }

  /** extra.icon adds a line icon; AI buttons get the AI icon automatically. Label lives in .btn-label so busy() keeps the icon. */
  function button(cls, label, onclick, extra) {
    extra = Object.assign({}, extra || {});
    var name = extra.icon || (/\bai-(go|btn)\b/.test(cls || '') ? 'ai' : '');
    delete extra.icon;
    return h('button.btn' + (cls ? '.' + cls : '') + (name ? '.has-icon' : ''), Object.assign({ type: 'button', onclick: onclick }, extra),
      name ? icon(name) : null, h('span.btn-label', { text: label }));
  }
  function setLabel(btn, text) { (btn.querySelector('.btn-label') || btn).textContent = text; }

  /** Disables the button and shows a label while fn() (a promise) runs. */
  function busy(btn, label, fn) {
    if (btn.disabled) return Promise.resolve();
    var lab = btn.querySelector('.btn-label') || btn;
    var old = lab.textContent;
    btn.disabled = true;
    lab.textContent = label;
    return fn().then(function (x) { btn.disabled = false; lab.textContent = old; return x; },
      function (e) { btn.disabled = false; lab.textContent = old; throw e; });
  }

  /** A small "please wait" box for short loads (a few seconds) between two steps. Returns close(). */
  function loadingBox(title, sub) {
    var back = h('div.modal-back', { role: 'alertdialog', 'aria-busy': 'true', 'aria-label': title },
      h('div.modal.center.loading-box', {}, h('div.spinner', { 'aria-hidden': 'true' }), h('h2', { text: title }), sub ? h('p.muted.small', { text: sub }) : null));
    document.body.appendChild(back);
    return function () { back.remove(); };
  }

  /**
   * Full-screen wait (owner 2026-12-11). The server answers once, when everything is done, so a step is shown as done only
   * when the app knows it is: the request was sent, or the answer came back (finish). The bar while waiting is an estimate
   * from the measured time (90% at `expect` seconds, then creeping on), and says so. No clock is shown.
   * `expect` is the slow-normal time (about p90), not the median: most runs finish before the bar is full, and the
   * 'still working' line only shows well past it (1.8x), so a normal run never says it is slow (owner 2026-12-11).
   * opts: {title, expect, steps: [label], active: index of the step under way, items: [{label, count}], itemsTitle, note, lang, late}
   * Returns {step(i, state, label), queued(text), finish(results: [{i, state, label}], then), done()}.
   * States: done | active | wait | warn | queued.
   */
  function progressWait(opts) {
    var en = opts.lang === 'en';
    var T = Math.max(5, opts.expect || 30);
    var fill = h('div.pw-fill');
    var bar = h('div.pw-bar', { 'aria-hidden': 'true' }, fill);
    var labels = (opts.steps || []).slice();
    var active = opts.active || 0;
    var rows = labels.map(function (l, i) {
      var li = h('li', {}, h('span.pw-ico', { 'aria-hidden': 'true' }), h('span.pw-lab', { text: l }));
      li.className = i < active ? 'done' : i === active ? 'active' : 'wait';
      return li;
    });
    var est = h('p.muted.small.pw-est', { text: en ? 'The bar is an estimate from the usual time' : 'แถบนี้ประมาณจากเวลาที่ใช้โดยปกติ' });
    var note = h('p.muted.small', { text: opts.note || '' });
    var items = (opts.items || []).map(function (x) {
      return h('li', {}, h('span', { text: x.label }), x.count ? h('span.muted', { text: ' · ' + x.count + (en ? ' items' : ' ข้อ') }) : null);
    });
    var back = h('div.modal-back', { role: 'alertdialog', 'aria-busy': 'true', 'aria-label': opts.title },
      h('div.modal.center.pw', {},
        h('h2', { text: opts.title }), bar, est,
        rows.length ? h('ul.pw-steps', { 'aria-live': 'polite' }, rows) : null,
        items.length ? h('div.pw-used', {}, h('p.small.pw-used-title', { text: opts.itemsTitle || (en ? 'Written from your answers' : 'เขียนจากคำตอบของคุณ') }), h('ul.pw-items', {}, items)) : null,
        note));
    document.body.appendChild(back);
    var start = Date.now(), paused = false, closed = false;
    function setStep(i, state, label) {
      if (!rows[i]) return;
      rows[i].className = state;
      if (label) rows[i].querySelector('.pw-lab').textContent = label;
    }
    function tick() {
      if (paused) return;
      var t = (Date.now() - start) / 1000;
      var f = t < T ? 0.9 * t / T : 0.9 + 0.08 * (1 - Math.exp(-(t - T) / T));
      fill.style.width = (f * 100).toFixed(1) + '%';
      if (rows[active] && t > T * 1.8) rows[active].querySelector('.pw-lab').textContent = labels[active] + (opts.late || (en ? ' · still working' : ' · ยังทำงานอยู่'));
      if (t > T * 3) note.textContent = en ? 'This one takes longer than usual. Please keep this page open.' : 'ฉบับนี้ใช้เวลานานกว่าปกติ อย่าเพิ่งปิดหน้านี้';
    }
    tick();
    var timer = setInterval(tick, 500);
    function close() { if (closed) return; closed = true; clearInterval(timer); back.remove(); }
    return {
      step: setStep,
      /** Waiting in line: the bar stops at the start; call step(active, 'active') again (resume) when the next try starts. */
      queued: function (text) { paused = true; fill.style.width = '0%'; setStep(active, 'queued', text); },
      resume: function () { paused = false; start = Date.now(); setStep(active, 'active', labels[active]); tick(); },
      /** The server's answer: shows what really happened for a moment, then closes. */
      finish: function (results, then, ms) {
        clearInterval(timer);
        fill.style.width = '100%';
        est.textContent = '';
        (results || []).forEach(function (r) { setStep(r.i, r.state, r.label); });
        setTimeout(function () { close(); if (then) then(); }, ms || 1600);
      },
      done: function () { fill.style.width = '100%'; setTimeout(close, 200); }
    };
  }

  /** In-page confirm (no window.confirm). Resolves true/false. */
  function confirmBox(title, body, okLabel, cancelLabel) {
    return new Promise(function (resolve) {
      var back = h('div.modal-back', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
      function close(v) { back.remove(); resolve(v); }
      back.appendChild(h('div.modal', {},
        h('h2', { text: title }),
        typeof body === 'string' ? h('p', { text: body }) : body,
        h('div.row.end', {}, button('', cancelLabel || 'ยกเลิก', function () { close(false); }), button('primary', okLabel || 'ตกลง', function () { close(true); }))));
      back.addEventListener('click', function (e) { if (e.target === back) close(false); });
      document.body.appendChild(back);
      // focus the main button without scrolling a tall dialog to its bottom: it opens at the top
      back.querySelector('.btn.primary').focus({ preventScroll: true });
      back.querySelector('.modal').scrollTop = 0;
    });
  }

  function toast(text, kind) {
    var rep = kind === 'err' ? reportButton(function () { t.remove(); }) : null;
    var t = rep ? h('div.toast.err.has-report', { role: 'status' }, h('span', { text: text }), rep) : h('div.toast.' + (kind || 'ok'), { role: 'status', text: text });
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, rep ? 10000 : 3500);
  }

  function debounce(fn, ms) {
    var t;
    return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); };
  }

  function fmtCredits(n) { return (Math.round(Number(n) * 10) / 10).toLocaleString('th-TH'); }

  // Internal ids stay bronze/silver/gold; customers see these names (same as backend TIER_NAMES).
  var TIER = {
    bronze: { label: 'Role Brief', short: 'Brief', name: 'ร่างดูบนจอ', cls: 'brief' },
    silver: { label: 'Role Profile', short: 'Profile', name: 'พร้อมสรรหา', cls: 'profile' },
    gold: { label: 'Role Blueprint', short: 'Blueprint', name: 'ฉบับเต็ม', cls: 'blueprint' }
  };
  var TIERS = ['bronze', 'silver', 'gold'];

  function tierPill(tier, short) {
    var t = TIER[tier];
    return t ? h('span.tier.' + t.cls + (short ? '.mini' : ''), { text: short ? t.short : t.label }) : null;
  }

  function errorText(e) {
    lastErr = { e: e, at: Date.now() };
    if (e && e.code === 'NOT_ENOUGH_CREDITS') return 'เครดิตไม่พอ ต้องใช้ ' + e.needed + ' เครดิต แต่เหลือ ' + e.balance + ' เครดิต';
    return ((e && e.message) || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง') + (e && e.ref ? ' (รหัสอ้างอิง ' + e.ref + ')' : '');
  }
  /**
   * "แจ้งปัญหานี้" next to an error message, only for an error that is not the customer's doing: one the backend gave a reference
   * (Problems.js), or no answer from the server. It must be the error errorText() just turned into this message.
   */
  var lastErr = null;
  function reportButton(after) {
    var x = lastErr;
    if (!x || Date.now() - x.at > 1500 || !window.report || !window.app || !app.me) return null;
    var e = x.e || {};
    if (!e.ref && e.code !== 'NETWORK') return null;
    lastErr = null;
    return h('button.report-btn', { type: 'button', text: 'แจ้งปัญหานี้', onclick: function () { if (after) after(); window.report.open({ errorRef: e.ref || '' }); } });
  }

  /** "⋯ เพิ่มเติม": less-used actions in a small menu. items: [{label, icon?, note?, danger?, onClick}] or 'sep'; null items are skipped. */
  function moreMenu(items, label) {
    items = (items || []).filter(Boolean);
    while (items.length && items[0] === 'sep') items.shift();
    while (items.length && items[items.length - 1] === 'sep') items.pop();
    if (!items.length) return null;
    var wrap = h('div.more');
    var menu = h('div.more-menu', { role: 'menu', hidden: true });
    var btn = button('ghost', label || 'เพิ่มเติม', function (e) { e.stopPropagation(); toggle(menu.hidden); }, { icon: 'more', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
    function toggle(open) {
      menu.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { var f = menu.querySelector('[role=menuitem]'); if (f) f.focus(); document.addEventListener('click', away); document.addEventListener('keydown', key); }
      else { document.removeEventListener('click', away); document.removeEventListener('keydown', key); }
    }
    function away(e) { if (!wrap.contains(e.target)) toggle(false); }
    function key(e) {
      var list = Array.prototype.slice.call(menu.querySelectorAll('[role=menuitem]')), i = list.indexOf(document.activeElement);
      if (e.key === 'Escape') { toggle(false); btn.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    }
    items.forEach(function (it) {
      if (it === 'sep') { menu.appendChild(h('hr', { role: 'separator' })); return; }
      menu.appendChild(h('button.more-item' + (it.danger ? '.danger' : ''), { type: 'button', role: 'menuitem', onclick: function () { toggle(false); it.onClick(); } },
        it.icon ? icon(it.icon) : null, h('span', { text: it.label }), it.note ? h('small', { text: it.note }) : null));
    });
    wrap.appendChild(btn); wrap.appendChild(menu);
    return wrap;
  }

  // ---------- standard page parts (docs/UI-STANDARD.md, styles in standard.css) ----------
  /** Numbers strip under the page head. items: [{n, label, kind: 'done'|'credit'|''}] (null items skipped). */
  function stats(items) {
    items = items.filter(Boolean);
    return h('div.s-stats', { style: '--n:' + items.length }, items.map(function (x) {
      return h('div', {}, h('b' + (x.kind ? '.' + x.kind : ''), { text: String(x.n) }), h('span', { text: x.label }));
    }));
  }
  /** Section heading: number in a white box, title, short grey line, things on the right. */
  function secHead(no, title, sub, right) {
    return h('div.s-head', {}, no ? h('span.s-no', { text: String(no), 'aria-hidden': 'true' }) : null,
      h('h2', { text: title }), sub ? h('span.s-sub', { text: sub }) : null, right ? h('div.s-right', {}, right) : null);
  }
  /** A section: secHead + body. opts.alt = grey band (sections alternate white and grey); opts.id. */
  function section(no, title, sub, body, opts) {
    opts = opts || {};
    return h('section.s-sec' + (opts.alt ? '.alt' : ''), { id: opts.id }, secHead(no, title, sub, opts.right), body);
  }
  /** Black step bar. steps: [{label, sub, state: 'ok'|'now'|'', onclick?}] */
  function stepBar(steps) {
    return h('ol.s-steps', {}, steps.map(function (s, i) {
      var inner = [h('b', { text: s.state === 'ok' ? '✓' : String(i + 1) }), h('span', {}, h('strong', { text: s.label }), s.sub ? h('small', { text: s.sub }) : null)];
      return h('li' + (s.state ? '.' + s.state : ''), { 'aria-current': s.state === 'now' ? 'step' : null },
        s.onclick ? h('button', { type: 'button', onclick: s.onclick }, inner) : inner);
    }));
  }
  /** Credit chip: the only look credits have (price and balance). */
  function price(n, unit) { return h('span.s-price', {}, h('b', { text: fmtCredits(n) }), unit || 'เครดิต'); }
  /** Status tag: done, todo, ai, warn, err, new or '' (grey). */
  function tag(kind, text) { return h('span.s-tag' + (kind ? '.' + kind : ''), { text: text }); }
  /** A revision as written everywhere: Rev.03_TH (docs/DESIGN-jd-languages.md 2.9). Same as backend revLabel_ in JdCatalog.js. */
  function rev(n, lang) {
    var v = Math.max(1, Math.floor(Number(n) || 1));
    return 'Rev.' + (v < 10 ? '0' : '') + v + '_' + (String(lang || '').toLowerCase() === 'en' ? 'EN' : 'TH');
  }

  window.ui = {
    h: h, append: append, clear: clear, mount: mount, pageHead: pageHead, videoLink: videoLink, playVideo: playVideo, note: note, button: button, busy: busy,
    confirmBox: confirmBox, loadingBox: loadingBox, progressWait: progressWait, toast: toast, debounce: debounce, fmtCredits: fmtCredits, TIER: TIER, TIERS: TIERS,
    tierPill: tierPill, errorText: errorText, icon: icon, setLabel: setLabel, moreMenu: moreMenu,
    stats: stats, secHead: secHead, section: section, stepBar: stepBar, price: price, tag: tag, rev: rev
  };
})();
