/* pages-import.js – start a position from an old JD (docs/DESIGN-jd-import.md). Behind me.jdImport (setting 'import'; admins always).
 *   #import        paste text or choose a Word file → the AI reads it (about 1 minute) → a new position
 *   #import/<id>   what was read: per question found / summarised / missing, then "start reviewing" → JD Quest in order
 * The file never leaves the browser (docx-text.js); only the text is sent. The text is not kept.
 */
(function () {
  var h = ui.h;
  var STATUS = {
    ok: { label: 'ดึงได้', cls: 'ok' },
    check: { label: 'ระบบสรุปเอง', cls: 'guess' },
    miss: { label: 'JD เดิมไม่มี', cls: 'miss' }
  };
  var PEOPLE = { NONE: 'ไม่มีหน้าที่ดูแลคน', PROJECT_OR_FUNCTIONAL_LEAD: 'นำทีมงานหรือโครงการ', DIRECT_REPORTS: 'มีลูกน้องโดยตรง' };

  function off(view) {
    ui.mount(view, [ui.pageHead('นำเข้า JD เดิม', 'ยังไม่เปิดให้ใช้'),
      ui.note('info', 'ฟีเจอร์นี้ยังไม่เปิดให้ใช้ สร้าง JD ด้วยการตอบคำถามได้ตามปกติ'),
      h('p', {}, ui.button('primary', 'ไปสร้าง JD', function () { app.go('#quest'); }))]);
  }

  window.pages['import'] = function (view, arg) {
    if (!app.me.jdImport) { off(view); return; }
    if (arg) result(view, arg); else upload(view);
  };

  // ---------------- paste / upload ----------------
  function upload(view) {
    var st = { tab: window.docxText && docxText.supported() ? 'word' : 'paste', text: '', fileText: '', fileName: '', left: null, maxChars: 15000, busy: false };
    var els = {};
    ui.mount(view, [ui.pageHead('นำเข้า JD เดิม', 'วาง JD หรืออัปโหลดไฟล์ Word'), h('p.muted', { text: 'กำลังโหลด…' })]);
    api.call('jd.import.quota', {}).then(function (q) { st.left = q.left; st.maxChars = q.maxChars; render(); },
      function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });

    function render() {
      els.pane = h('div.imp-pane');
      els.tabs = h('div.imp-tabs', { role: 'tablist' });
      els.read = h('div.row');
      els.consent = h('input', { type: 'checkbox', id: 'imp-consent', onchange: renderRead });
      ui.mount(view, [
        h('a.back-link', { href: '#quest', text: '← กลับไปสร้าง JD' }),
        ui.pageHead('นำเข้า JD เดิม', 'วาง JD หรืออัปโหลดไฟล์ Word', ui.videoLink('import')),
        h('p.muted', { text: 'ครั้งละ 1 ตำแหน่ง ระบบอ่านแล้วเติมคำตอบให้ จากนั้นคุณทบทวนทีละข้อเหมือนตอบ JD Quest ปกติ ยังไม่หักเครดิต' }),
        h('div.imp-grid', {},
          h('section.card.stack', {}, els.tabs, els.pane,
            h('label.imp-consent', { for: 'imp-consent' }, els.consent,
              h('span', {}, 'ฉันลบชื่อคน เงินเดือน และข้อมูลส่วนตัวออกแล้ว หรือยินยอมให้ระบบอ่านข้อมูลนี้ · ระบบ',
                h('strong', { text: 'ไม่เก็บไฟล์และข้อความต้นฉบับ' }), ' เก็บแค่คำตอบ (', h('a', { href: '../privacy.html', target: '_blank', text: 'นโยบายความเป็นส่วนตัว' }), ')')),
            els.read),
          h('aside.stack', {},
            h('section.card.imp-side', {}, h('h3', { text: 'นำเข้าฟรี' }),
              h('div.imp-quota', {}, h('strong', { text: String(st.left) }), h('span', { text: 'จาก 5 ครั้ง เหลือวันนี้' })),
              h('p.muted.small', { text: 'หักเครดิตตอนสร้าง JD เท่านั้น ตามระดับที่เลือก' })),
            h('section.card.imp-side', {}, h('h3', { text: 'ระบบจะหาอะไรใน JD เดิม' }),
              h('ul', {}, ['ชื่อตำแหน่ง หน่วยงาน หัวหน้า', 'งานหลัก ผลงาน ตัวชี้วัด', 'คุณสมบัติ อำนาจตัดสินใจ', 'ผู้ที่ทำงานด้วย สภาพการทำงาน']
                .map(function (x) { return h('li', { text: x }); }))),
            h('section.card.imp-side', {}, h('h3', { text: 'ไม่ต้องจัดรูปแบบ' }),
              h('p.small', { text: 'JD เขียนแบบไหนก็ได้ ภาษาไทยหรืออังกฤษ ระบบจับคู่กับคำถามให้เอง' }))))
      ]);
      renderTabs(); renderPane(); renderRead();
    }

    function renderTabs() {
      ui.mount(els.tabs, [['word', 'อัปโหลด Word'], ['paste', 'วางข้อความ']].map(function (t) {
        var on = st.tab === t[0];
        return h('button.imp-tab' + (on ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(on), text: t[1],
          onclick: function () { st.tab = t[0]; renderTabs(); renderPane(); renderRead(); } });
      }));
    }

    function renderPane() {
      if (st.tab === 'paste') {
        var count = h('span', { text: st.text.length.toLocaleString('th-TH') + ' ตัวอักษร' });
        ui.mount(els.pane, [
          h('label.sr-only', { for: 'imp-text', text: 'ข้อความ JD เดิม' }),
          h('textarea.imp-text', { id: 'imp-text', rows: '14', placeholder: 'คัดลอกข้อความ JD เดิมมาวางที่นี่ ทั้งหัวข้อ หน้าที่ และคุณสมบัติ',
            oninput: function (e) { st.text = e.target.value; count.textContent = st.text.length.toLocaleString('th-TH') + ' ตัวอักษร'; renderRead(); } }, st.text),
          h('div.row-between.muted.small', {}, count, h('span', { text: 'ไม่เกิน ' + st.maxChars.toLocaleString('th-TH') + ' ตัวอักษร' }))
        ]);
        return;
      }
      var input = h('input', { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', hidden: true,
        onchange: function () { if (input.files[0]) pick(input.files[0]); input.value = ''; } });
      if (st.fileName) {
        ui.mount(els.pane, [input,
          h('div.imp-file', {}, h('span.imp-ext', { text: 'DOCX' }),
            h('div', {}, h('strong', { text: st.fileName }), h('div.muted.small', { text: 'อ่านข้อความได้ ' + st.fileText.length.toLocaleString('th-TH') + ' ตัวอักษร (รวมหัวกระดาษ)' })),
            h('span.spacer'), ui.button('ghost.small-btn', 'เปลี่ยนไฟล์', function () { input.click(); })),
          h('details.imp-raw', {}, h('summary', { text: 'ดูข้อความที่ระบบอ่านได้จากไฟล์' }), h('pre', { text: st.fileText }))
        ]);
        return;
      }
      var drop = h('button.imp-drop', { type: 'button', onclick: function () { input.click(); },
        ondragover: function (e) { e.preventDefault(); drop.classList.add('over'); },
        ondragleave: function () { drop.classList.remove('over'); },
        ondrop: function (e) { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); } },
        h('span.imp-drop-big', { text: '.DOCX' }),
        h('span', {}, h('strong', { text: 'ลากไฟล์มาวางที่นี่' }), ' หรือกดเพื่อเลือกไฟล์'),
        h('span.muted.small', { text: 'ไฟล์ Word ไม่เกิน 5 MB · 1 ไฟล์ = 1 ตำแหน่ง' }));
      ui.mount(els.pane, [input, drop]);
    }

    function pick(file) {
      if (file.size > 5 * 1024 * 1024) { ui.toast('ไฟล์ใหญ่เกิน 5 MB', 'err'); return; }
      docxText.read(file).then(function (text) {
        if (text.replace(/\s/g, '').length < 40) { ui.toast('ไฟล์นี้แทบไม่มีข้อความ ถ้าเป็นภาพสแกน ให้พิมพ์หรือคัดลอกข้อความมาวางแทน', 'err'); return; }
        st.fileText = text; st.fileName = file.name;
        renderPane(); renderRead();
      }, function (e) { ui.toast(e.message, 'err'); });
    }

    function current() { return st.tab === 'paste' ? st.text : st.fileText; }

    function renderRead() {
      var text = current().trim();
      var why = !st.left ? 'วันนี้นำเข้าครบ 5 ครั้งแล้ว ตอบคำถามเองได้เลย หรือนำเข้าใหม่พรุ่งนี้'
        : !text ? (st.tab === 'paste' ? 'วางข้อความ JD ก่อน' : 'เลือกไฟล์ Word ก่อน')
        : !els.consent.checked ? 'ติ๊กยินยอมด้านบนก่อน'
        : text.length > st.maxChars ? 'ข้อความยาวเกิน ระบบจะอ่านแค่ ' + st.maxChars.toLocaleString('th-TH') + ' ตัวอักษรแรก' : 'ยังไม่หักเครดิต';
      var can = !!st.left && !!text && els.consent.checked && !st.busy;
      ui.mount(els.read, [ui.button('primary', 'อ่าน JD นี้', go, { disabled: !can }), h('span.muted.small', { text: why })]);
    }

    function go() {
      st.busy = true; renderRead();
      var wait = reading();
      api.call('jd.import.read', { text: current(), source: st.tab === 'paste' ? 'paste' : 'docx', fileName: st.fileName,
        jdLang: (app.me.org && app.me.org.jd_lang) || 'th' }).then(function (r) {
        wait.done();
        if (r.cut) ui.toast('ข้อความยาว ระบบอ่านแค่ส่วนแรก ตรวจข้อที่อยู่ท้าย JD ให้ดี');
        app.go('#import/' + r.position.id);
      }, function (e) {
        wait.done();
        st.busy = false;
        if (e.code === 'LIMITED') st.left = 0;
        renderRead();
        ui.toast(ui.errorText(e), 'err');
      });
    }

    /** Full-screen progress while the AI reads (~1 minute). */
    function reading() {
      var steps = ['อ่านข้อความ', 'ซ่อนชื่อบริษัทก่อนส่งให้ AI', 'จับคู่กับคำถาม JD Quest', 'ตรวจว่าข้อไหนมีอยู่ใน JD เดิมจริง', 'เตรียมคำตอบให้ทบทวน'];
      var i = 0;
      var line = h('p.wait-step', { text: steps[0] });
      var back = h('div.modal-back', { role: 'alertdialog', 'aria-label': 'กำลังอ่าน JD' },
        h('div.modal.center', {}, h('div.spinner', { 'aria-hidden': 'true' }), h('h2', { text: 'กำลังอ่าน JD' }), line,
          h('p.muted.small', { text: 'ใช้เวลาราว 1–2 นาที อย่าเพิ่งปิดหน้านี้' })));
      document.body.appendChild(back);
      var timer = setInterval(function () { if (i < steps.length - 1) line.textContent = steps[++i]; }, 11000);
      return { done: function () { clearInterval(timer); back.remove(); } };
    }
  }

  // ---------------- what was read ----------------
  function valueOf(q, a) {
    if (q.id === 'people') {
      return [PEOPLE[a.people_management_type] || '', a.direct_report_count ? 'ลูกน้อง ' + a.direct_report_count : '', a.people_management_input || '']
        .filter(Boolean).join(' · ');
    }
    return q.fields.map(function (f) {
      var v = a[f];
      return Array.isArray(v) ? v.join(' · ') : (v || '');
    }).filter(Boolean).join(' · ');
  }

  function result(view, id) {
    ui.mount(view, [ui.pageHead('นำเข้า JD เดิม · ผลการอ่าน', ' '), h('p.muted', { text: 'กำลังโหลด…' })]);
    var filter = 'all';
    Promise.all([app.loadQuestions(), api.call('positions.get', { id: id })]).then(function (r) {
      var meta = r[0], pos = r[1], imp = pos.imported;
      if (!imp) { app.go('#quest/' + id); return; }
      var qs = meta.questions;
      var c = { ok: 0, check: 0, miss: 0 };
      qs.forEach(function (q) { var it = imp.items[q.id]; if (it) c[it.status]++; });
      var started = qs.some(function (q) { var it = imp.items[q.id]; return it && it.reviewed; });
      var list = h('div.stack.imp-list');
      var filters = h('div.imp-filters');

      function readiness() {
        return ui.TIERS.map(function (tier) {
          var upto = ui.TIERS.indexOf(tier);
          var mine = qs.filter(function (q) { return ui.TIERS.indexOf(q.tier) <= upto; });
          var miss = mine.filter(function (q) { return (imp.items[q.id] || {}).status === 'miss'; });
          var pct = Math.round((mine.length - miss.length) / mine.length * 100);
          return h('div.imp-ready-row', {}, ui.tierPill(tier),
            h('div.meter', {}, h('span', { style: 'width:' + pct + '%' })),
            h('span.small' + (miss.length ? '.imp-need' : '.imp-go'), { text: miss.length ? 'JD เดิมไม่มี ' + miss.length + ' ข้อ (ตอบเพิ่มระหว่างทบทวนได้)' : 'JD เดิมมีข้อมูลครบ' }));
        });
      }

      function drawList() {
        ui.mount(filters, [['all', 'ทั้งหมด ' + qs.length], ['ok', 'ดึงได้ ' + c.ok], ['check', 'ระบบสรุปเอง ' + c.check], ['miss', 'JD เดิมไม่มี ' + c.miss]].map(function (f) {
          return h('button.imp-filter' + (filter === f[0] ? '.on' : ''), { type: 'button', text: f[1], 'aria-pressed': String(filter === f[0]),
            onclick: function () { filter = f[0]; drawList(); } });
        }));
        ui.mount(list, qs.map(function (q, i) {
          var it = imp.items[q.id] || { status: 'miss' };
          if (filter !== 'all' && filter !== it.status) return null;
          var S = STATUS[it.status];
          var v = it.status === 'miss' ? '' : valueOf(q, pos.answers);
          return h('div.imp-item.' + S.cls, {},
            h('div.imp-item-head', {}, h('span.imp-no', { text: ('0' + (i + 1)).slice(-2) }), h('strong', { text: q.label }),
              h('span.imp-tag.' + S.cls, { text: S.label }), q.tier !== 'bronze' ? ui.tierPill(q.tier, true) : null,
              it.reviewed ? h('span.imp-tag.done', { text: 'ทบทวนแล้ว' }) : null),
            v ? h('div.imp-val', { text: v }) : null,
            it.quote ? h('div.imp-src', {}, h('strong', { text: 'จาก JD เดิม: ' }), '“' + it.quote + '”') : null,
            it.note && it.status !== 'ok' ? h('div.imp-why', { text: it.note }) : null);
        }).concat([competencies(imp)]));
      }

      ui.mount(view, [
        ui.pageHead('นำเข้า JD เดิม · ผลการอ่าน', pos.title || 'ตำแหน่งใหม่'),
        h('p.lead-text', {}, 'ระบบเติมคำตอบจาก JD เดิมไว้ให้แล้ว ขั้นต่อไปคุณจะ', h('strong', { text: 'ทบทวนทีละข้อตามลำดับ' }),
          'เหมือนตอบ JD Quest ปกติ แต่เร็วกว่าเพราะมีคำตอบตั้งต้น และได้ตรวจ JD เดิมไปในตัวว่ายังตรงกับงานจริงไหม'),
        imp.cut ? ui.note('warn', 'JD นี้ยาวเกิน ระบบอ่านแค่ส่วนแรก ข้อที่อยู่ท้าย JD อาจไม่ถูกดึงมา') : null,
        h('div.imp-sum', {},
          h('div.imp-score', {}, h('span.imp-score-k', { text: 'ดึงได้จาก JD เดิม' }),
            h('div.imp-score-n', {}, h('span', { text: String(c.ok + c.check) }), h('small', { text: '/' + qs.length })),
            h('span.small', { text: 'ข้อ (ระบบสรุปเอง ' + c.check + ' ข้อ) · JD เดิมไม่มี ' + c.miss + ' ข้อ' })),
          h('section.card.stack', {}, readiness())),
        h('h2.imp-h2', { text: 'สิ่งที่ระบบอ่านได้' }),
        filters, list,
        h('div.imp-bar', {},
          ui.button('primary', started ? 'ทบทวนต่อ →' : 'เริ่มทบทวนทีละข้อ →', function () { app.go('#quest/' + id); }),
          h('span.muted.small', { text: qs.length + ' ข้อ ราว 3–5 นาที · แก้คำตอบได้ระหว่างทาง · ยังไม่หักเครดิต' }))
      ]);
      drawList();
    }, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
  }

  /** Competencies from the old JD: kept and shown, not used to write the JD (owner 2026-12-01). */
  function competencies(imp) {
    var comps = imp.competencies || [], traits = imp.traits || [];
    if (!comps.length && !traits.length) return null;
    var groups = Object.create(null);
    comps.forEach(function (x) { (groups[x.group || 'สมรรถนะ'] = groups[x.group || 'สมรรถนะ'] || []).push(x.name); });
    return h('div.imp-item.comp', {},
      h('div.imp-item-head', {}, h('span.imp-no', { text: '+' }), h('strong', { text: 'สมรรถนะจาก JD เดิม · ' + comps.length + ' ข้อ' }),
        h('span.imp-tag.keep', { text: 'เก็บไว้ ไม่ใช้เขียน JD' })),
      h('div.imp-val', {}, 'ระบบจะเขียนหมวดสมรรถนะใหม่จากงานหลักของตำแหน่งนี้ (Core ของบริษัท + Functional 5 ข้อ) เพื่อให้ JD ทุกตำแหน่งใช้มาตรฐานเดียวกัน ',
        h('strong', { text: 'ถ้าอยากใช้ชื่อเดิม แก้ได้ในหมวดสมรรถนะหลังสร้าง JD' }), ' (แก้เองฟรี)'),
      h('details.imp-raw', {}, h('summary', { text: 'ดูรายการเดิม' }),
        Object.keys(groups).map(function (g) { return h('p.small', {}, h('strong', { text: g + ': ' }), groups[g].join(' · ')); }),
        traits.length ? h('p.small', {}, h('strong', { text: 'คุณลักษณะส่วนบุคคล (ใช้กับทุกคนในบริษัท ไม่ใช่เฉพาะตำแหน่งนี้): ' }), traits.join(' · ')) : null));
  }
})();
