/* pages-org.js – #org: reports over several documents (backend Outputs.orgKinds / generate with outputIds), and
   #org/scale: the company's own competency scale (Methods: presets free, own scale 1 credit each save). */
(function () {
  var h = ui.h;
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); }
  function waiting(title) {
    var back = h('div.modal-back', { role: 'alertdialog', 'aria-label': title },
      h('div.modal.center', {}, h('div.spinner', { 'aria-hidden': 'true' }), h('h2', { text: title }), h('p.muted.small', { text: 'ใช้เวลาราว 1–2 นาที อย่าเพิ่งปิดหน้านี้' })));
    document.body.appendChild(back);
    return function () { back.remove(); };
  }
  /** Two dictionaries can be combined when they use the same scale (and version of the company's own) and language. */
  function groupKey(s) { if (s.group) return s.group; var m = s.method || {}; return (s.lang || 'th') + '|' + (m.key || '-') + '|' + (m.version || 0) + '|' + (m.levels || 0); }
  function scaleLabel(s) { var m = s.method; return m ? ((m.label && m.label.th) || m.key) + (m.key === 'org' ? ' รุ่น ' + m.version : '') : '–'; }

  var TIER_RANK = { bronze: 0, silver: 1, gold: 2 };
  var TIER_NAME = { bronze: 'Role Brief', silver: 'Role Profile', gold: 'Role Blueprint' };
  // what each tool gives, in a few words (the card's "ได้" line)
  var GETS = {
    interview_kit: 'คลังคำถาม ใบให้คะแนน แบบฟอร์มพร้อมพิมพ์', appraisal: 'คู่มือ + แบบฟอร์ม KPI / Competency พร้อมน้ำหนัก',
    dev_plan: 'แนวทาง 70-20-10 + แบบฟอร์ม IDP เปล่า', comp_dictionary: 'นิยาม พฤติกรรมทุกระดับ ระดับที่ตำแหน่งต้องการ',
    job_eval: 'คะแนน 8 ปัจจัย + ระดับงาน พร้อมเหตุผล', comp_library: 'Competency ทั้งบริษัท ตำแหน่งไหนใช้ระดับไหน ชื่อที่ควรรวม',
    grade_report: 'เรียงคะแนน จัดระดับงาน ชี้จุดหัวหน้า–ลูกน้องที่ควรตรวจ'
  };

  // what each tool is for: the problem it solves for HR (the card's "ใช้เพื่อ" line)
  var WHY = {
    interview_kit: 'สัมภาษณ์ทุกคนด้วยคำถามและเกณฑ์เดียวกัน เทียบผู้สมัครได้ยุติธรรม',
    appraisal: 'ประเมินผลงานจาก KPI และ Competency ของตำแหน่งจริง ไม่ใช่ฟอร์มกลาง',
    dev_plan: 'วางแผนพัฒนาพนักงานรายคน หัวหน้าคุยกับลูกน้องได้เป็นรูปธรรม',
    comp_dictionary: 'ทุกคนเข้าใจตรงกันว่าแต่ละระดับหน้าตาเป็นอย่างไร ใช้ต่อได้ทั้งสัมภาษณ์ ประเมิน และพัฒนา',
    job_eval: 'รู้ว่าตำแหน่งไหนใหญ่กว่ากัน ใช้วางระดับงานและโครงสร้างเงินเดือน',
    comp_library: 'เห็น Competency ทั้งบริษัทในที่เดียว ชื่อไม่ซ้ำซ้อน ระดับไม่ขัดกันระหว่างหัวหน้ากับลูกน้อง',
    grade_report: 'เห็นภาพระดับงานทั้งบริษัท ใช้ทำโครงสร้างระดับงาน เส้นทางอาชีพ และช่วงเงินเดือน'
  };

  window.pages.org = function (view, arg) {
    if (arg === 'scale') { scalePage(view); return; }
    if (arg === 'weights') { weightsPage(view); return; }
    ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
    // a line icon for each tool card (set before api.cached: it may draw the copy from the last visit at once)
    var ICON = { interview_kit: 'mic', appraisal: 'star', dev_plan: 'route', comp_dictionary: 'book', job_eval: 'scale', comp_library: 'layers', grade_report: 'chart' };
    // The page is drawn twice: at once from the last visit, again when fresh data comes. A picker opened in between is
    // drawn again from the fresh data with what was ticked (owner 2026-12-11: it closed and needed a second click).
    var open = null;   // {key, st: {picked, doc, q}} of the report picker on screen
    api.cached('output.hub', {}, render, view).catch(function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });

    function render(d) {
      var head = ui.pageHead('เครื่องมือ HR', 'ต่อยอดจาก JD', ui.videoLink('docs'));
      if (!d.kinds.length && !d.org.length) { ui.mount(view, [head, ui.note('info', 'ฟีเจอร์นี้ยังไม่เปิดให้ใช้')]); return; }
      var reportBox = h('div');
      var again = open && d.org.filter(function (k) { return k.key === open.key; })[0];
      if (again) ui.mount(reportBox, kindCard(again, open.st));
      else open = null;
      var ready = d.positions.filter(function (p) { return TIER_RANK[p.tier] >= 1; }).length;
      var reports = d.documents.filter(function (x) { return x.scope === 'org'; }).length;
      var top = [head,
        h('p.s-lead', { text: 'สร้างเอกสาร HR จาก JD ที่มีอยู่ · JD ต้นทางไม่ถูกแก้ · แก้เอกสารต่อเองได้ฟรี' }),
        ui.stats([{ n: d.documents.length, label: 'เอกสารที่สร้างแล้ว' }, { n: ready, label: 'JD ระดับ Profile ขึ้นไป' },
          { n: reports, label: 'รายงานรวมหลายตำแหน่ง' }, app.me.credits ? { n: ui.fmtCredits(app.me.credits.balance), label: 'เครดิตคงเหลือ', kind: 'credit' } : null]),
        ui.stepBar([{ label: 'เลือกสิ่งที่อยากได้', sub: 'การ์ดด้านล่าง', state: 'now' }, { label: 'เลือก JD', sub: 'หรือหลายตำแหน่งสำหรับรายงานรวม' },
          { label: 'ได้เอกสาร', sub: 'ดูบนเว็บ แก้ได้ ดาวน์โหลด Word' }])];

      function cardTop(k) {
        return h('div.s-top', {}, h('span.s-ico', {}, ui.icon(ICON[k.key] || 'jds')),
          h('div', {}, h('h3', { text: k.name }), WHY[k.key] ? h('p.muted.small', { text: WHY[k.key] }) : null));
      }
      function toolCard(k) {
        return h('div.s-card.band', {}, cardTop(k),
          h('dl.s-meta', {}, h('dt', { text: 'ได้' }), h('dd', { text: GETS[k.key] || k.desc }), h('dt', { text: 'สร้างจาก' }), h('dd', { text: 'JD ระดับ ' + TIER_NAME[k.minTier] + (k.minTier === 'gold' ? '' : ' ขึ้นไป') })),
          k.made || k.isNew ? h('div.row-tight', {}, k.isNew ? ui.tag('new', 'ใหม่') : null, k.made ? ui.tag('done', '✓ สร้างแล้ว ' + k.made) : null) : null,
          h('div.s-foot', {}, ui.price(k.credits), h('span.s-spacer'),
            k.hasSample ? h('a.btn.ghost.small-btn', { href: '#doc/sample:' + k.key, text: 'ดูตัวอย่าง' }) : null,
            ui.button('primary.small-btn', 'สร้าง', function () { pickJd(k, d); })));
      }
      function reportCard(k) {
        var groups = {};
        k.sources.forEach(function (s) { var g = s.group || ''; groups[g] = (groups[g] || 0) + 1; });
        var best = Object.keys(groups).reduce(function (m, g) { return Math.max(m, groups[g]); }, 0);
        var ok = best >= 2;
        return h('div.s-card.band', {}, cardTop(k),
          h('dl.s-meta', {}, h('dt', { text: 'ได้' }), h('dd', { text: GETS[k.key] || k.desc }), h('dt', { text: 'สร้างจาก' }), h('dd', { text: k.fromName + ' 2–' + k.cap + ' ฉบับ' })),
          h('div.row-tight', {}, k.isNew ? ui.tag('new', 'ใหม่') : null,
            ok ? ui.tag('done', '✓ พร้อมรวม · คุณมี ' + k.sources.length + ' ฉบับ')
              : ui.tag('todo', 'ต้องมี ' + k.fromName + ' อย่างน้อย 2 ฉบับ' + (best !== k.sources.length ? ' (สเกลหรือภาษาเดียวกัน)' : '') + ' · ตอนนี้มี ' + best)),
          h('div.s-foot', {}, ui.price(k.credits), h('span.s-spacer'),
            k.reports.length ? h('a.small', { href: '#doc/' + k.reports[0].id, text: 'สร้างแล้ว ' + k.reports.length + ' · เปิดล่าสุด' }) : null,
            ui.button((ok ? 'primary' : 'ghost') + '.small-btn', 'เลือกตำแหน่ง', function () {
              if (!ok) { var src = d.kinds.filter(function (x) { return x.key === k.from; })[0]; if (src) pickJd(src, d); return; }
              open = { key: k.key, st: {} };
              ui.mount(reportBox, kindCard(k, open.st)); reportBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })));
      }
      function setCard(href, ico, title, now) {
        return h('a.s-card.quiet', { href: href }, h('div.s-top', {}, h('span.s-ico.soft', {}, ui.icon(ico)),
          h('div', {}, h('h3', { text: title }), h('p.muted.small', { text: now }))), h('span.small', { text: 'เปลี่ยน →' }));
      }
      var settings = [];
      if (d.methods.comp_scale) settings.push(setCard('#org/scale', 'scale', 'สเกล Competency', 'ตอนนี้: ' + d.methods.comp_scale.label + (d.methods.comp_scale.own ? ' รุ่น ' + d.methods.comp_scale.version : '') + ' · ใช้กับ Dictionary'));
      if (d.methods.job_weights) settings.push(setCard('#org/weights', 'ai-settings', 'น้ำหนักประเมินค่างาน', 'ตอนนี้: ' + d.methods.job_weights.label + (d.methods.job_weights.own ? ' รุ่น ' + d.methods.job_weights.version : '') + ' · ใช้กับประเมินค่างาน'));

      // sections alternate white and grey (docs/UI-STANDARD.md)
      var parts = [], no = 0;
      function add(title, sub, body) { no++; parts.push(ui.section(no, title, sub, body, { alt: no % 2 === 0 })); }
      if (d.kinds.length) add('สร้างจาก JD ฉบับเดียว', 'เอกสารของตำแหน่งนั้น', h('div.s-grid.g3', {}, d.kinds.map(toolCard)));
      var maxCap = Math.max.apply(null, d.org.map(function (k) { return k.cap || 20; }));
      if (d.org.length) add('รวมหลายตำแหน่ง', 'ภาพรวมของทั้งบริษัท · 2–' + maxCap + ' ตำแหน่ง', [h('div.s-grid.g2', {}, d.org.map(reportCard)), reportBox]);
      if (settings.length) add('ตั้งค่าของบริษัท', 'ไม่บังคับ · ใช้ค่ามาตรฐานได้เลย', h('div.s-grid.g2', {}, settings));
      var docs = docsSection(d.documents);
      add('เอกสารที่สร้างแล้ว', d.documents.length + ' ฉบับ', docs);
      ui.mount(view, top.concat(parts));
    }

    /** All documents made, newest first, filtered by kind. */
    function docsSection(docs) {
      var kinds = [], filter = '';
      docs.forEach(function (x) { if (kinds.indexOf(x.name) < 0) kinds.push(x.name); });
      var chips = h('div.hub-chips', { role: 'group', 'aria-label': 'กรองตามชนิด' }), body = h('div');
      function draw() {
        ui.mount(chips, [''].concat(kinds).map(function (n) {
          return h('button.hub-chip' + (n === filter ? '.on' : ''), { type: 'button', 'aria-pressed': n === filter ? 'true' : 'false', text: n || 'ทั้งหมด', onclick: function () { filter = n; draw(); } });
        }));
        var list = docs.filter(function (x) { return !filter || x.name === filter; });
        ui.mount(body, list.length ? h('div.table-wrap', {}, h('table.doc-table.hub-docs', {},
          h('thead', {}, h('tr', {}, h('th', { text: 'เอกสาร' }), h('th', { text: 'ตำแหน่ง' }), h('th', { text: 'แก้ล่าสุด' }), h('th', { text: '' }))),
          h('tbody', {}, list.map(function (x) {
            var pos = x.scope === 'org' ? x.sourceCount + ' ตำแหน่ง' : String(x.title || '');
            return h('tr', {}, h('td', {}, h('span.hub-kind' + (x.scope === 'org' ? '.r' : ''), { text: x.name })), h('td', { text: pos + (x.lang === 'en' ? ' · อังกฤษ' : '') }),
              h('td.small', { text: when(x.updated_at || x.created_at) }), h('td', {}, h('a', { href: '#doc/' + x.id, text: 'เปิด' })));
          })))) : h('p.muted', { text: 'ยังไม่มีเอกสาร · เริ่มจากการ์ดด้านบน' }));
      }
      draw();
      return h('div', {}, docs.length ? chips : null, body);
    }

    /** Pick the JD for a tool: every position, those at a lower tier faded with a link to upgrade. */
    function pickJd(k, d) {
      var chosen = null;
      var ok = d.positions.filter(function (p) { return TIER_RANK[p.tier] >= TIER_RANK[k.minTier]; });
      var list = h('div.stack-tight', { role: 'radiogroup', 'aria-label': 'เลือก JD' }, d.positions.length ? d.positions.map(function (p) {
        var can = TIER_RANK[p.tier] >= TIER_RANK[k.minTier];
        var label = [p.code, p.title].filter(Boolean).join(' · ');
        return h('label.hub-pick' + (can ? '' : '.off'), {},
          h('input', { type: 'radio', name: 'hub-jd', value: p.id, disabled: can ? null : 'disabled', onchange: function () { chosen = p; } }),
          h('span', {}, h('strong', { text: label }), h('small', { text: TIER_NAME[p.tier] + ' · ' + ui.rev(p.version, p.lang) + (can ? '' : ' · ต้องอัปเกรดก่อน') })),
          can ? h('span') : h('a.btn.ghost.small-btn', { href: '#quest/' + p.id, text: 'อัปเกรด', onclick: function () { document.querySelectorAll('.modal-back').forEach(function (m) { m.remove(); }); } }));
      }) : h('p.muted', {}, 'ยังไม่มี JD · ', h('a', { href: '#quest', text: 'สร้าง JD แรก →' })));
      var body = h('div.stack', {}, h('p.muted.small', { text: 'ต้องเป็น JD ระดับ ' + TIER_NAME[k.minTier] + (k.minTier === 'gold' ? '' : ' ขึ้นไป') + ' · ' + k.credits + ' เครดิต · ' + (ok.length ? 'เลือกได้ ' + ok.length + ' ตำแหน่ง' : 'ยังไม่มีตำแหน่งที่ใช้ได้') }), list);
      ui.confirmBox('สร้าง' + (/^[A-Za-z]/.test(k.name) ? ' ' : '') + k.name + ' · เลือก JD', body, 'ต่อไป').then(function (yes) {
        if (!yes) return;
        if (!chosen) { ui.toast('เลือก JD ก่อน', 'err'); return; }
        var done = ui.loadingBox('กำลังเตรียม' + (/^[A-Za-z]/.test(k.name) ? ' ' : '') + k.name, 'เช็ก JD ' + [chosen.code, chosen.title].filter(Boolean).join(' · ') + ' · ไม่กี่วินาที');
        api.call('output.kinds', { positionId: chosen.id }).then(function (kk) {
          done();
          var x = kk.kinds.filter(function (y) { return y.key === k.key; })[0];
          if (!x || !x.can) { ui.toast((x && x.reason) || 'ใช้ JD นี้ไม่ได้', 'err'); return; }
          window.outputCreate(x, kk, chosen.id);
        }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
      });
    }

    function kindCard(k, st) {
      st = st || {};
      // One row per position (docs/DESIGN-grade-report-v2.md, 7): its newest document, another revision can be chosen.
      // picked = position keys; doc[key] = the document used for that position. The backend refuses two of one position.
      var posKey = function (s) { return s.positionId || ('t:' + s.title); };
      var groups = {}, order = [];
      k.sources.slice().sort(function (a, b) { return String(b.updated_at).localeCompare(String(a.updated_at)); }).forEach(function (s) {
        var key = posKey(s);
        if (!groups[key]) { groups[key] = []; order.push(key); }
        groups[key].push(s);
      });
      var doc = {}; order.forEach(function (key) {   // newest, or the revision chosen before the page was drawn again
        var was = (st.doc || {})[key];
        doc[key] = was && groups[key].some(function (s) { return s.id === was; }) ? was : groups[key][0].id;
      });
      var src = function (key) { return groups[key].filter(function (s) { return s.id === doc[key]; })[0]; };
      var name = function (key) { var s = groups[key][0]; return s.positionTitle || s.title; };
      order.sort(function (a, b) { return String(src(a).department || '~').localeCompare(String(src(b).department || '~'), 'th') || name(a).localeCompare(name(b), 'th', { numeric: true }); });
      var deps = []; order.forEach(function (key) { var d = src(key).department; if (d && deps.indexOf(d) < 0) deps.push(d); });
      var picked = (st.picked || []).filter(function (key) { return groups[key]; }), q = st.q || '';
      var ids = function () { return picked.map(function (key) { return doc[key]; }); };
      var status = h('div'), list = h('div.pick-list.pick-scroll');
      var btn = ui.button('primary', 'สร้าง' + k.name + ' · ' + k.credits + ' เครดิต', function () { create(); }, { disabled: true });
      var baseKey = function () { return picked.length ? groupKey(src(picked[0])) : null; };
      var fits = function (key) { var b = baseKey(); return !b || groupKey(src(key)) === b; };
      // add many at once: only rows that fit what is picked (or the largest group when nothing is), up to the cap
      function addMany(keys) {
        var before = picked.length, skipped = 0, over = 0;
        if (!picked.length && keys.length) {
          var count = {}; keys.forEach(function (key) { var g = groupKey(src(key)); count[g] = (count[g] || 0) + 1; });
          var best = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0];
          var first = keys.filter(function (key) { return groupKey(src(key)) === best; })[0];
          picked.push(first);
        }
        keys.forEach(function (key) {
          if (picked.indexOf(key) >= 0) return;
          if (!fits(key)) { skipped++; return; }
          if (picked.length >= k.cap) { over++; return; }
          picked.push(key);
        });
        ui.toast('เลือกเพิ่ม ' + (picked.length - before) + ' ตำแหน่ง' + (skipped ? ' · ข้าม ' + skipped + ' ตำแหน่งที่เกณฑ์หรือภาษาไม่ตรง' : '') + (over ? ' · เกินสูงสุด ' + k.cap + ' ข้าม ' + over : ''));
        draw();
      }
      function shown() {
        var t = q.trim().toLowerCase();
        return order.filter(function (key) { var s = src(key); return !t || (name(key) + ' ' + (s.code || '') + ' ' + (s.department || '')).toLowerCase().indexOf(t) >= 0; });
      }
      function draw() {
        st.picked = picked; st.doc = doc; st.q = q;
        var rows = shown(), lastDep = null;
        ui.mount(list, !order.length ? h('p.muted', { text: 'ยังไม่มี' + k.fromName + ' · สร้างได้จากหน้า JD แต่ละตำแหน่ง (กล่อง "ต่อยอดจาก JD นี้")' })
          : !rows.length ? h('p.muted.small', { text: 'ไม่พบตำแหน่งที่ตรงกับที่ค้น' })
          : rows.map(function (key) {
            var s = src(key), on = picked.indexOf(key) >= 0, ok = fits(key), full = !on && picked.length >= k.cap, vs = groups[key];
            var head = deps.length && (s.department || 'ไม่ระบุหน่วยงาน') !== lastDep ? h('div.pick-dep', { text: (lastDep = s.department || 'ไม่ระบุหน่วยงาน') }) : null;
            var other = vs.length > 1 ? h('select.pick-ver', { 'aria-label': 'ฉบับที่ใช้ของ ' + name(key), onchange: function (e) {
              doc[key] = e.target.value;
              if (on && !fits(key) && picked[0] !== key) { picked = picked.filter(function (x) { return x !== key; }); ui.toast('ฉบับนี้เกณฑ์หรือภาษาไม่ตรงกับที่เลือก · เอาตำแหน่งนี้ออกแล้ว'); }
              draw();
            } }, vs.map(function (v, n) {
              var op = h('option', { value: v.id, text: (n ? 'ฉบับเก่า ' : 'ล่าสุด ') + when(v.updated_at) + ' · ' + scaleLabel(v) + ' · ' + ui.rev(v.version, v.lang) });
              if (v.id === doc[key]) op.selected = true; return op;
            })) : null;
            return [head, h('label.pick-row' + (ok && !full ? '' : '.off'), {},
              h('input', { type: 'checkbox', checked: on ? 'checked' : null, disabled: (!ok || full) && !on ? 'disabled' : null, onchange: function (e) {
                if (e.target.checked) picked.push(key); else picked = picked.filter(function (x) { return x !== key; });
                draw();
              } }),
              h('span.pick-main', {}, h('strong', { text: name(key) }),
                h('small', { text: [s.code, s.department].filter(Boolean).join(' · ') + ([s.code, s.department].filter(Boolean).length ? ' · ' : '') + (k.weights ? 'น้ำหนัก ' : 'สเกล ') + scaleLabel(s) + ' · ' + (s.lang === 'en' ? 'อังกฤษ' : 'ไทย') + ' · ' + ui.rev(s.version, s.lang) + ' · ' + when(s.updated_at) }),
                vs.length > 1 ? h('span.pick-verline', {}, h('small.muted', { text: 'มี ' + vs.length + ' ฉบับ · ใช้ตำแหน่งละ 1 ฉบับ:' }), other) : null),
              h('span.row-tight', {}, !ok ? h('span.small.muted', { text: k.weights ? 'เกณฑ์หรือภาษาไม่ตรงกับที่เลือก' : 'สเกลหรือภาษาไม่ตรงกับที่เลือก' }) : null))];
          }));
        var n = picked.length;
        ui.mount(status, h('div.pick-status' + (n >= 2 ? '.ok' : '.bad'), {}, h('span', { text: 'เลือกแล้ว ' + n + ' / สูงสุด ' + k.cap + ' ตำแหน่ง' + (n < 2 ? ' · เลือกอย่างน้อย 2 ตำแหน่ง' : '') })));
        btn.disabled = n < 2;
      }
      function create() {
        var wp = k.weights ? window.jobWeightPicker(k.weights, 'ระบบคิดคะแนนทุกตำแหน่งใหม่ด้วยชุดนี้ จากระดับในเอกสารประเมินแต่ละฉบับ') : null;
        var body = h('div.stack', {}, h('p', { text: 'รวม ' + picked.length + ' ตำแหน่ง (' + k.fromName + ')' + ' เป็น' + k.name + ' · เอกสารต้นทางไม่ถูกแก้' }), wp ? wp.el : null,
          h('p', {}, 'ใช้ ', h('strong', { text: k.credits + ' เครดิต' }), ' · เหลือ ' + ui.fmtCredits(app.me.credits.balance) + ' เครดิต'),
          h('p.muted.small', { text: 'ถ้าระบบขัดข้องจะคืนเครดิตอัตโนมัติ' }));
        ui.confirmBox('สร้าง' + k.name, body, 'สร้าง · ' + k.credits + ' เครดิต').then(function (yes) {
          if (!yes) return;
          var done = waiting('กำลังรวม' + k.name);
          api.call('output.generate', { kind: k.key, outputIds: ids(), weights: wp ? wp.value() : undefined }).then(function (r) {
            done();
            if (r.running) { ui.toast('รายงานนี้กำลังสร้างอยู่ รอสักครู่แล้วเปิดใหม่'); return; }
            app.refreshMe(); ui.toast('สร้างแล้ว · ใช้ ' + r.charged + ' เครดิต'); app.go('#doc/' + r.output.id);
          }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
        });
      }
      var search = h('input', { type: 'search', placeholder: 'ค้นชื่อตำแหน่ง รหัส หรือหน่วยงาน', 'aria-label': 'ค้นตำแหน่ง', value: q, oninput: function (e) { q = e.target.value; draw(); } });
      var depSel = deps.length ? h('select', { 'aria-label': 'เลือกทั้งหน่วยงาน', onchange: function (e) {
        var d = e.target.value; e.target.value = '';
        if (d) addMany(order.filter(function (key) { return src(key).department === d; }));
      } }, [h('option', { value: '', text: 'เลือกทั้งหน่วยงาน ▾' })].concat(deps.map(function (d) {
        return h('option', { value: d, text: d + ' (' + order.filter(function (key) { return src(key).department === d; }).length + ')' });
      }))) : null;
      var tools = order.length > 1 ? h('div.pick-tools', {}, search,
        ui.button('small-btn', 'เลือกทั้งหมด' + (q ? 'ที่ค้นเจอ' : ''), function () { addMany(shown()); }),
        depSel, ui.button('ghost.small-btn', 'ล้างที่เลือก', function () { picked = []; draw(); })) : null;
      draw();
      return h('section.s-card.lift.stack', { style: 'margin-top:16px' },
        h('div', {}, h('h2', { text: k.name }), h('p.muted.small', { text: k.desc })),
        k.reports.length ? h('div', {}, h('h3', { text: 'รายงานที่สร้างแล้ว' }), h('ul.plain-list', {}, k.reports.map(function (x) {
          return h('li', {}, h('a', { href: '#doc/' + x.id, text: x.title + ' · ' + ui.rev(x.version, x.lang) }), h('span.small.muted', { text: ' · ' + when(x.updated_at) }));
        }))) : null,
        h('h3', { text: 'เลือกตำแหน่งที่จะรวม (' + order.length + ' ตำแหน่งที่มี' + k.fromName + ')' }), tools, status, list, h('div.row.end', {}, btn));
    }
  };

  // ---------------- #org/weights ----------------
  function weightsPage(view) {
    ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('method.get', { kind: 'job_weights' }).then(render, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
    function render(m) {
      var cur = m.current;
      var w = {}; m.factors.forEach(function (f) { w[f.key] = (cur.weights || m.presets[0].weights)[f.key]; });
      var grades = (cur.grades || m.grades).slice();
      var total = h('div');
      function sum() { return m.factors.reduce(function (s, f) { return s + (Number(w[f.key]) || 0); }, 0); }
      function drawTotal() { var n = sum(); ui.mount(total, h('div.pick-status' + (n === 100 ? '.ok' : '.bad'), {}, h('span', { text: 'รวม ' + n + '%' + (n === 100 ? '' : ' · ต้องเท่ากับ 100%') }))); save.disabled = n !== 100; }
      var rows = m.factors.map(function (f) {
        return h('div.weight-row', {}, h('strong', { text: f.name }),
          h('input', { type: 'number', min: 0, max: 40, step: 1, value: w[f.key], 'aria-label': 'น้ำหนัก ' + f.name, oninput: function (e) { w[f.key] = Number(e.target.value); drawTotal(); } }),
          h('span.small.muted', { text: '%' }), h('span'));
      });
      var gbox = h('div.stack-tight');
      function drawGrades() {
        ui.mount(gbox, [grades.map(function (g, i) {
          return h('div.weight-row.grade', {}, h('strong.mono', { text: 'G' + (i + 1) }),
            i === 0 ? h('span.small', { text: 'ตั้งแต่ 0' }) : h('input', { type: 'number', min: 1, max: 999, value: g, 'aria-label': 'คะแนนเริ่มของ G' + (i + 1), oninput: function (e) { grades[i] = Number(e.target.value); } }),
            h('span.small.muted', { text: i === grades.length - 1 ? 'ถึง 1,000' : 'ถึงก่อนระดับถัดไป' }),
            grades.length > 3 && i === grades.length - 1 ? ui.button('ghost.small-btn.danger', '', function () { grades.pop(); drawGrades(); }, { icon: 'trash', 'aria-label': 'ลบ G' + (i + 1) }) : h('span'));
        }), grades.length < 12 ? ui.button('small-btn', 'เพิ่มระดับงาน', function () { grades.push(Math.min(999, grades[grades.length - 1] + 100)); drawGrades(); }, { icon: 'plus' }) : null]);
      }
      var save = ui.button('primary', 'บันทึกเป็นน้ำหนักของบริษัท · ' + m.cost + ' เครดิต', function () {
        ui.confirmBox('บันทึกน้ำหนักของบริษัท', 'ใช้ ' + m.cost + ' เครดิต · เอกสารประเมินค่างานและรายงานที่สร้างหลังจากนี้เลือกใช้ชุดนี้ได้ ฉบับที่สร้างไปแล้วไม่เปลี่ยน', 'บันทึก · ' + m.cost + ' เครดิต').then(function (yes) {
          if (!yes) return;
          ui.busy(save, 'กำลังบันทึก…', function () {
            return api.call('method.saveOwn', { kind: 'job_weights', weights: w, grades: grades }).then(function (r) { app.refreshMe(); ui.toast('บันทึกแล้ว · ใช้ ' + r.charged + ' เครดิต'); render(r); });
          }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      drawGrades();
      var short = function (ws) { return m.factors.map(function (f) { return ws[f.key]; }).join(' / '); };
      ui.mount(view, [ui.pageHead('ต่อยอดจาก JD', 'น้ำหนักประเมินค่างานของบริษัท', h('a.btn', { href: '#org', text: 'กลับ' })),
        h('section.card.stack', {}, h('h2', { text: 'ตอนนี้ใช้' }),
          h('p', { text: cur.mode === 'own' ? 'ตั้งค่าเอง (ของบริษัท รุ่น ' + cur.version + ')' : 'ชุดสำเร็จรูป ' + ((m.presets.filter(function (p) { return p.key === cur.preset; })[0] || m.presets[0]).label.th) }),
          h('p.small.wt-note', { text: window.JOB_WEIGHT_NOTE }),
          window.jobWeightTable(m, cur.mode === 'own' ? 'org' : cur.preset, null),
          h('div.row', {}, m.presets.map(function (p) {
            return cur.mode !== 'own' && cur.preset === p.key ? h('span.pill', { text: 'ใช้อยู่: ' + p.label.th }) : ui.button('small-btn', 'ใช้ ' + p.label.th + ' (ฟรี)', function () {
              api.call('method.choose', { kind: 'job_weights', preset: p.key }).then(function (r) { ui.toast('เปลี่ยนเป็น ' + p.label.th + ' แล้ว'); render(r); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
            });
          }))),
        h('section.card.stack', {}, h('h2', { text: 'เกณฑ์ 8 ปัจจัย × 6 ระดับ' }),
          h('p.small.muted', { text: 'เหมือนกันทุกชุดน้ำหนัก AI ใช้คำอธิบายนี้เลือกระดับ แล้วระบบคิดคะแนน = น้ำหนัก % × 10 × ระดับ ÷ 6 (ปัดทีละ 5)' }),
          h('div.stack-tight', {}, m.factors.map(function (f, i) {
            return h('details.crit', {}, h('summary', {}, h('strong', { text: (i + 1) + '. ' + f.name })),
              h('ol.crit-levels', {}, f.levels.map(function (t, j) { return h('li', {}, h('span.mono', { text: String(j + 1) }), h('span', { text: t }), h('span')); })));
          }))),
        h('section.card.stack', {}, h('h2', { text: 'ตั้งค่าเอง' }),
          h('p.muted.small', { text: 'ปัจจัยทั้ง 8 ข้อและความหมายของระดับคงที่ ปรับได้เฉพาะน้ำหนัก (0–40% รวม 100%) และช่วงคะแนนของระดับงาน · ' + m.cost + ' เครดิตทุกครั้งที่บันทึก' }),
          h('div.stack-tight', {}, rows), total,
          h('h3', { text: 'ระดับงาน (คะแนนเริ่มของแต่ละระดับ เต็ม 1,000)' }), gbox,
          h('div.row.end', {}, save))]);
      drawTotal();
    }
  }

  // ---------------- #org/scale ----------------
  function scalePage(view) {
    ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('method.get', { kind: 'comp_scale' }).then(render, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
    function render(m) {
      var cur = m.current;
      var rows = (cur.levels && cur.levels.length ? cur.levels : m.presets[0].levels).map(function (l) { return { name: l.name, desc: l.desc || '' }; });
      var box = h('div.stack');
      function draw() {
        ui.mount(box, [rows.map(function (r, i) {
          var name = h('input', { type: 'text', value: r.name, 'aria-label': 'ชื่อระดับ ' + (i + 1), oninput: function (e) { r.name = e.target.value; } });
          var desc = h('input', { type: 'text', value: r.desc, 'aria-label': 'ความหมายระดับ ' + (i + 1), oninput: function (e) { r.desc = e.target.value; } });
          return h('div.scale-row', {}, h('strong.mono', { text: String(i + 1) }), name, desc,
            rows.length > 3 ? ui.button('ghost.small-btn.danger', '', function () { rows.splice(i, 1); draw(); }, { icon: 'trash', 'aria-label': 'ลบระดับ ' + (i + 1) }) : h('span'));
        }), rows.length < 6 ? ui.button('small-btn', 'เพิ่มระดับ', function () { rows.push({ name: '', desc: '' }); draw(); }, { icon: 'plus' }) : null]);
      }
      draw();
      var save = ui.button('primary', 'บันทึกเป็นสเกลของบริษัท · ' + m.cost + ' เครดิต', function () {
        ui.confirmBox('บันทึกสเกลของบริษัท', 'ใช้ ' + m.cost + ' เครดิต · Dictionary ที่สร้างหลังจากนี้จะใช้สเกลนี้ได้ ฉบับที่สร้างไปแล้วไม่เปลี่ยน · คลัง Competency รวมได้เฉพาะ Dictionary ที่ใช้สเกลเดียวกัน', 'บันทึก · ' + m.cost + ' เครดิต').then(function (yes) {
          if (!yes) return;
          ui.busy(save, 'กำลังบันทึก…', function () {
            return api.call('method.saveOwn', { kind: 'comp_scale', levels: rows }).then(function (r) { app.refreshMe(); ui.toast('บันทึกแล้ว · ใช้ ' + r.charged + ' เครดิต'); render(r); });
          }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      ui.mount(view, [ui.pageHead('ต่อยอดจาก JD', 'สเกล Competency ของบริษัท', h('a.btn', { href: '#org', text: 'กลับ' })),
        h('section.card.stack', {}, h('h2', { text: 'ตอนนี้ใช้' }),
          h('p', { text: cur.mode === 'own' ? 'สเกลของบริษัท รุ่น ' + cur.version + ' (' + (cur.levels || []).length + ' ระดับ)' : 'สเกลสำเร็จรูป ' + ((m.presets.filter(function (p) { return p.key === cur.preset; })[0] || m.presets[0]).label.th) }),
          h('div.stack-tight', {}, m.presets.map(function (p) {
            return h('div.row-between', {}, h('span', {}, h('strong', { text: p.label.th }), h('span.small.muted', { text: ' · ' + p.levels.map(function (l) { return l.name; }).join(' · ') })),
              cur.mode !== 'own' && cur.preset === p.key ? h('span.pill', { text: 'ใช้อยู่' }) : ui.button('small-btn', 'ใช้ชุดนี้ (ฟรี)', function () {
                api.call('method.choose', { kind: 'comp_scale', preset: p.key }).then(function (r) { ui.toast('เปลี่ยนเป็น ' + p.label.th + ' แล้ว'); render(r); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
              }));
          }))),
        h('section.card.stack', {}, h('h2', { text: 'ตั้งสเกลของบริษัทเอง' }),
          h('p.muted.small', { text: '3–6 ระดับ ใส่ชื่อและความหมายสั้น ๆ ของแต่ละระดับ · AI จะเขียนพฤติกรรมให้ตรงกับความหมายนี้ · ' + m.cost + ' เครดิตทุกครั้งที่บันทึก (เป็นมาตรฐานของทั้งบริษัท)' }),
          box, h('div.row.end', {}, save))]);
    }
  }
})();
