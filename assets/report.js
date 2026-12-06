/**
 * report.js – "แจ้งปัญหา" (backend Problems.js). report.open({errorRef}) shows a short form; the app attaches the page,
 * the browser and the last calls to the backend (api.recent(): action, ok/code, time – never the content).
 * Opened from the sidebar button and from the "แจ้งปัญหานี้" button on an unexpected error (ui.toast / ui.note).
 */
(function () {
  var h = ui.h;
  var AREAS = [['quest', 'สร้าง JD (JD Quest)'], ['import', 'นำเข้า JD เดิม'], ['jd', 'แก้ไข อัปเกรด หรือดาวน์โหลด JD'], ['outputs', 'เอกสารต่อยอด'],
    ['chart', 'ผังองค์กร'], ['export', 'ส่งออกรายการ JD'], ['credits', 'เครดิตและการชำระเงิน'], ['account', 'เข้าสู่ระบบและบัญชี'], ['other', 'อื่นๆ']];
  var BY_ROUTE = { quest: 'quest', welcome: 'quest', import: 'import', jds: 'jd', jd: 'jd', sample: 'jd', org: 'outputs', doc: 'outputs',
    chart: 'chart', export: 'export', credits: 'credits', buy: 'credits', order: 'credits', finance: 'credits', account: 'account' };
  var CHARGED = [['yes', 'ถูกหัก'], ['no', 'ไม่ถูกหัก'], ['unsure', 'ไม่แน่ใจ']];

  function appVersion() {
    var s = document.querySelector('script[src*="assets/app.js"]');
    var m = s && /[?&]v=([^&]+)/.exec(s.getAttribute('src'));
    return m ? m[1] : '';
  }
  function context() {
    var hash = location.hash || '';
    var pos = /pos_[a-f0-9]{20}/.exec(hash);
    return { page: hash.slice(0, 120), positionId: pos ? pos[0] : '', app: appVersion() + (api.demo ? ' demo' : ''),
      browser: String(navigator.userAgent || '').slice(0, 200), screen: window.innerWidth + 'x' + window.innerHeight,
      lang: navigator.language || '', online: navigator.onLine !== false, recent: api.recent() };
  }
  function contextText(c) {
    var t = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
    return ['หน้า: ' + (c.page || '-'), 'เวอร์ชัน: ' + (c.app || '-'), 'เบราว์เซอร์: ' + c.browser, 'ขนาดจอ: ' + c.screen + (c.online ? '' : ' · ออฟไลน์'),
      'คำสั่งล่าสุด:'].concat(c.recent.length ? c.recent.slice().reverse().map(function (x) {
      return '  ' + t(x.at) + '  ' + x.a + '  ' + (x.ok ? 'สำเร็จ' : 'ไม่สำเร็จ ' + x.code + (x.ref ? ' ' + x.ref : '')) + '  ' + (x.ms / 1000).toFixed(1) + ' วินาที';
    }) : ['  (ยังไม่มี)']).join('\n');
  }

  var openBack = null;
  function open(opts) {
    opts = opts || {};
    if (openBack) openBack.remove();
    var ctx = context();
    var route = (location.hash.replace(/^#/, '').split('/')[0]) || 'quest';
    var area = h('select', { id: 'rp-area' }, AREAS.map(function (a) { return h('option', { value: a[0], text: a[1] }); }));
    area.value = BY_ROUTE[route] || 'other';
    var what = h('textarea', { id: 'rp-what', rows: 4, maxlength: 2000,
      placeholder: 'เช่น กดสร้าง JD แล้วหมุนค้างเกิน 3 นาที จากนั้นขึ้นว่า "สร้างด้วย AI ไม่สำเร็จ"' });
    var charged = '';
    var chargedRow = h('div.rp-charged', { role: 'radiogroup', 'aria-label': 'เครดิตถูกหักไปไหม' }, CHARGED.map(function (c) {
      return h('label.chip.rp-chip', {}, h('input', { type: 'radio', name: 'rp-charged', value: c[0], onchange: function () {
        charged = c[0];
        chargedRow.querySelectorAll('.rp-chip').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').checked); });
      } }), h('span', { text: c[1] }));
    }));
    var msg = h('div');
    var back = h('div.modal-back', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rp-title' });
    var modal = h('div.modal.rp-modal');
    function close() { back.remove(); openBack = null; document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    var cancel = ui.button('', 'ยกเลิก', close);
    var send = ui.button('primary', 'ส่งเรื่อง', function () {
      if (!what.value.trim() && !opts.errorRef) { ui.mount(msg, ui.note('err', 'เล่าสั้นๆ ว่าเกิดอะไรขึ้น')); what.focus(); return; }
      ui.busy(send, 'กำลังส่ง…', function () {
        return api.call('problem.submit', { area: area.value, what: what.value, charged: charged, errorRef: opts.errorRef || '', context: ctx }).then(done);
      }).catch(function (e) { ui.mount(msg, h('div.note.err', { role: 'status', text: ui.errorText(e) + ' · ถ้ายังส่งไม่ได้ ส่งอีเมลหาเราที่ ' + SUPPORT })); });
    });
    function done(r) {
      ui.mount(modal, [h('h2', { id: 'rp-title', text: 'ได้รับเรื่องแล้ว' }),
        h('p', {}, 'เลขเรื่อง ', h('strong.mono', { text: r.id })),
        h('p.muted', { text: 'เราจะดูและตอบกลับทางอีเมล ' + r.email + ' ถ้ามีเครดิตที่ถูกหักไปโดยไม่ได้งาน เราจะคืนให้' }),
        h('div.row.end', {}, ui.button('primary', 'ปิด', close))]);
      modal.querySelector('.btn.primary').focus();
    }
    ui.mount(modal, [
      h('h2', { id: 'rp-title', text: 'แจ้งปัญหา' }),
      h('p.muted.small', { text: 'เล่าสั้นๆ ก็พอ ระบบแนบหน้าที่คุณอยู่และคำสั่งล่าสุดไปให้เอง (ไม่แนบเนื้อหา JD)' }),
      opts.errorRef ? h('div.note.info', { text: 'แนบรหัสอ้างอิง ' + opts.errorRef + ' ไปด้วยแล้ว ทีมงานจะเห็นว่าเกิดอะไรขึ้นในระบบ' }) : null,
      h('label.field', {}, h('span', { text: 'ใช้ส่วนไหนอยู่' }), area),
      h('label.field', {}, h('span', { text: 'เกิดอะไรขึ้น' + (opts.errorRef ? ' (ไม่บังคับ)' : '') }), what),
      h('div.field', {}, h('span.muted.small', { text: 'เครดิตถูกหักไปไหม' }), chargedRow),
      h('details.rp-attach', {}, h('summary', { text: 'ดูสิ่งที่แนบไปด้วย' }), h('pre', { text: contextText(ctx) })),
      msg,
      h('div.row.end', {}, cancel, send)]);
    back.appendChild(modal);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    document.addEventListener('keydown', esc);
    document.body.appendChild(back);
    openBack = back;
    what.focus();
  }
  var SUPPORT = 'dewteerapap@seederschool.com';

  window.report = { open: open };
})();
