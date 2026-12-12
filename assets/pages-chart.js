/* pages-chart.js – #chart: the company's org chart from its JDs (docs/DESIGN-org-structure.md 7, design/mock-org-chart.html).
 * Behind me.features.orgChart (setting 'org_chart'; admins always). Two steps on one page:
 *   1 ตรวจโครงสร้าง: who reports to whom, headcount, level, department; boxes without a JD (planned); department names
 *   2 ผังองค์กร: the chart drawn here as SVG (Apps Script sends data only), a side panel, the checks; PDF (print), PNG (canvas), Excel (backend)
 * The same layout feeds the SVG on screen and the canvas of the PNG, so the picture matches what the customer sees.
 */
(function () {
  var h = ui.h;
  var NS = 'http://www.w3.org/2000/svg';
  var COLOR = { indigo: '#30388C', pink: '#FF4FA3', green: '#1F9D55', amber: '#D69A00', teal: '#0E9F9A', violet: '#7C4DCC', orange: '#F26B1D', slate: '#5B6472' };
  var COLOR_TH = { indigo: 'คราม', pink: 'ชมพู', green: 'เขียว', amber: 'เหลือง', teal: 'เขียวน้ำทะเล', violet: 'ม่วง', orange: 'ส้ม', slate: 'เทา' };
  var NO_DEPT = '#9AA0A6';
  var BW = 208, BH = 82, HG = 22, VG = 48, SG = 12, IND = 26;   // box, gaps, indent of a stacked column
  var FONT = '"Chakra Petch", "IBM Plex Sans Thai", sans-serif', MONO = '"IBM Plex Mono", monospace';
  var TIER_SHORT = { bronze: 'Brief', silver: 'Profile', gold: 'Blueprint' };

  window.pages.chart = function (view, arg) {
    if (!(app.me.features || {}).orgChart) {
      ui.mount(view, [ui.pageHead('ผังองค์กร', 'ยังไม่เปิดให้ใช้'), ui.note('info', 'ฟีเจอร์นี้ยังไม่เปิดให้ใช้')]);
      return;
    }
    ui.mount(view, [ui.pageHead('ผังองค์กร', 'ผังองค์กร'), h('p.muted', { text: 'กำลังโหลด…' })]);
    api.call('org.structure', {}).then(function (st) { start(view, st, arg); }, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
  };

  function start(view, st, arg) {
    currentSt = st;
    var S = { step: 0, sel: '', collapsed: {}, showCount: true, showCode: true, dept: '', zoom: 1, edit: null };
    var steps = h('div'), body = h('div.chart-host', { style: 'margin-top:22px' });
    ui.mount(view, [ui.pageHead('ผังองค์กร', 'ผังองค์กร', ui.videoLink('chart')),
      h('p.s-lead', { text: 'ผังจากตำแหน่งที่มี JD · แก้สายบังคับบัญชาและจำนวนคนได้ฟรี ไม่สร้าง JD ใหม่ ไม่ใช้เครดิต' }), steps, body]);
    // first visit or something to look at: the table; otherwise straight to the chart
    S.step = arg === 'edit' || needsReview() ? 1 : 2;
    render();
    // full screen (the chart area only): fit the chart to the new space; stop listening once the page is gone
    var onFull = function () {
      if (!document.body.contains(body)) { document.removeEventListener('fullscreenchange', onFull); return; }
      if (S.step === 2) { S.fitted = false; stepChart(); }
    };
    document.addEventListener('fullscreenchange', onFull);

    // The table first only when there is something the system guessed, or nothing is set up yet. A position without a boss
    // no longer keeps the chart closed (owner 2026-12-11): it shows on its own, and the checks say so.
    function needsReview() {
      var ps = chartPos();
      return ps.some(function (p) { return p.parentStatus === 'guess'; }) ||
        (ps.length > 1 && !ps.some(function (p) { return p.parentId || p.parentStatus === 'top'; })) ||
        st.departments.some(function (d) { return !d.confirmed && d.aliases.length; });
    }
    /** The boxes in the chart: positions not left out by the customer; a box whose boss was left out has no boss here. */
    function chartPos() {
      var shown = {};
      st.positions.forEach(function (p) { if (!p.hidden) shown[p.id] = true; });
      return st.positions.filter(function (p) { return !p.hidden; }).map(function (p) { return p.parentId && !shown[p.parentId] ? Object.assign({}, p, { parentId: '' }) : p; });
    }
    function go(n) {
      if (n === 1 && document.fullscreenElement) document.exitFullscreen();
      S.step = n; S.edit = null; render(); window.scrollTo(0, 0);
    }
    function render() {
      var nPlanned = st.positions.filter(function (p) { return p.status === 'planned'; }).length;
      ui.mount(steps, ui.stepBar([
        { label: 'ตรวจโครงสร้าง', sub: S.step === 1 ? 'กำลังทำ' : (st.positions.length - nPlanned) + ' ตำแหน่ง', state: S.step === 1 ? 'now' : 'ok', onclick: S.step !== 1 ? function () { go(1); } : null },
        { label: 'ดูผังองค์กร', sub: S.step === 2 ? 'กำลังดู' : 'ดาวน์โหลดได้', state: S.step === 2 ? 'now' : '', onclick: S.step !== 2 ? function () { go(2); } : null }]));
      if (!st.positions.length) {
        ui.mount(body, h('section.card.empty', {}, h('h2', { text: 'ยังไม่มีตำแหน่ง' }), h('p.muted', { text: 'สร้าง JD อย่างน้อย 1 ตำแหน่ง แล้วกลับมาดูผังได้' }),
          h('div.row', {}, ui.button('primary', 'สร้าง JD', function () { app.go('#quest'); }))));
        return;
      }
      if (S.step === 1) stepTable(); else stepChart();
    }
    function byId() { var m = {}; st.positions.forEach(function (p) { m[p.id] = p; }); return m; }
    function deptOf(p) { return st.departments.filter(function (d) { return d.id === p.departmentId; })[0] || null; }
    function colorOf(p) { var d = deptOf(p); return d ? COLOR[d.color] || NO_DEPT : NO_DEPT; }
    function deptName(p) { var d = deptOf(p); return d ? d.name : (p.departmentText || ''); }
    function checksOf(id) { return st.checks.filter(function (c) { return c.id === id; }); }
    function saved(r) { st = currentSt = r; S.edit = null; }

    // ---------------- 1. the table ----------------
    function stepTable() {
      var m = byId();
      var E = S.edit || (S.edit = {
        rows: st.positions.map(function (p) { return { id: p.id, parentId: p.parentId, top: p.parentStatus === 'top', headcount: p.headcount, level: p.level, departmentId: p.departmentId, guess: p.parentStatus === 'guess', hidden: !!p.hidden }; }),
        added: [], n: 0, dirty: false
      });
      var all = E.rows.map(function (r) { return { id: r.id, title: (m[r.id] || {}).title, hidden: r.hidden }; }).concat(E.added.map(function (a) { return { id: a.tempId, title: a.title || '(ตำแหน่งใหม่)' }; }));
      var mark = function () { E.dirty = true; app.leaveGuard = function () { return !!(S.edit && S.edit.dirty); }; };
      function bossSelect(r, selfId) {
        var cls = r.top ? '' : r.parentId ? (r.guess ? '.guess' : '') : '.missing';
        var sel = h('select.chart-boss' + cls, { 'aria-label': 'รายงานต่อ (ในผัง)', onchange: function (e) {
          var v = e.target.value;
          r.top = v === '__top'; r.parentId = r.top ? '' : v; r.guess = false; r.changed = true; mark();
          sel.className = 'chart-boss' + (r.top ? '' : r.parentId ? '' : ' missing');
          redrawStatus(r);
        } },
          h('option', { value: '', text: '— เลือกหัวหน้า —' }),
          h('option', { value: '__top', text: '★ บนสุดของผัง', selected: r.top ? 'selected' : null }),
          all.filter(function (x) { return x.id !== selfId && (!x.hidden || (!r.top && r.parentId === x.id)); }).sort(function (a, b) { return String(a.title).localeCompare(String(b.title), 'th'); }).map(function (x) {
            return h('option', { value: x.id, text: x.title, selected: !r.top && r.parentId === x.id ? 'selected' : null });
          }));
        return sel;
      }
      function deptSelect(r) {
        return h('select', { 'aria-label': 'หน่วยงาน', onchange: function (e) { r.departmentId = e.target.value; r.changed = true; mark(); redrawStatus(r); } },
          h('option', { value: '', text: '— ไม่ระบุ —' }),
          st.departments.map(function (d) { return h('option', { value: d.id, text: d.name, selected: r.departmentId === d.id ? 'selected' : null }); }));
      }
      var num = function (r, k, label, w) {
        return h('input', { type: k === 'headcount' ? 'number' : 'text', min: k === 'headcount' ? '0' : null, value: r[k] || '', 'aria-label': label, style: 'width:' + w,
          oninput: function (e) { r[k] = e.target.value; mark(); } });
      };
      function status(p, r) {
        if (p && p.status === 'planned') return ui.tag('', 'ยังไม่มี JD');
        var c = p ? checksOf(p.id).filter(function (x) { return x.kind !== 'wide'; }) : [];
        if (r.hidden) return ui.tag('', 'ไม่แสดงในผัง');
        if (r.top) return ui.tag('done', 'บนสุด');
        if (!r.parentId) return ui.tag('err', 'หาหัวหน้าไม่เจอ');
        if (r.changed) return ui.tag('', 'แก้แล้ว · ยังไม่บันทึก');   // the checks below are from the last save
        if (r.guess) return ui.tag('ai', 'ระบบเดา · ตรวจด้วย');
        if (c.length) return h('span.small', { text: c.map(function (x) { return x.text; }).join(' · ') });
        return ui.tag('done', 'ตรงกัน');
      }
      var statusEls = {};
      function redrawStatus(r) { if (statusEls[r.id]) ui.mount(statusEls[r.id], [status(m[r.id], r)]); }
      var rows = E.rows.map(function (r) {
        var p = m[r.id];
        statusEls[r.id] = h('span', {}, status(p, r));
        return h('tr' + (r.hidden ? '.chart-off' : ''), {},
          h('td.chart-in', {}, h('input', { type: 'checkbox', checked: r.hidden ? null : 'checked', 'aria-label': 'แสดง ' + (p.title || '') + ' ในผัง',
            onchange: function (e) { r.hidden = !e.target.checked; mark(); stepTable(); } })),
          h('td', {}, h('strong', { text: p.title || '-' }), h('br'), p.status === 'planned' ? h('small.muted', { text: 'ยังไม่มี JD' })
            : h('small.mono.muted', { text: (p.code || '') + (p.hasJd ? ' · ' + (TIER_SHORT[p.tier] || '') : ' · ยังไม่เสร็จ') })),
          h('td', {}, deptSelect(r)),
          h('td.small', { text: p.reportsToText || '—' }),
          h('td', {}, bossSelect(r, r.id)),
          h('td', {}, num(r, 'headcount', 'จำนวนคน', '78px')),
          h('td', {}, num(r, 'level', 'ระดับตำแหน่ง', '70px')),
          h('td', {}, statusEls[r.id],
            p.status === 'planned' ? h('div.row-tight', { style: 'margin-top:4px' },
              ui.button('small-btn', 'สร้าง JD', function (e) { startJd(p, e.currentTarget); }),
              ui.button('ghost.small-btn', 'ลบ', function (e) { removePlanned(p, e.currentTarget); })) : null));
      }).concat(E.added.map(function (a, i) {
        return h('tr.chart-new', {},
          h('td.chart-in', {}, h('input', { type: 'checkbox', checked: 'checked', disabled: 'disabled', 'aria-label': 'อยู่ในผัง' })),
          h('td', {}, h('input', { type: 'text', value: a.title, placeholder: 'ชื่อตำแหน่ง', 'aria-label': 'ชื่อตำแหน่งใหม่', maxlength: '200',
            oninput: function (e) { a.title = e.target.value; mark(); }, onchange: function () { stepTable(); } }), h('br'), h('small.muted', { text: 'ยังไม่มี JD · กล่องเส้นประในผัง' })),
          h('td', {}, deptSelect(a)), h('td.small', { text: '—' }), h('td', {}, bossSelect(a, a.tempId)),
          h('td', {}, num(a, 'headcount', 'จำนวนคน', '78px')), h('td', {}, num(a, 'level', 'ระดับตำแหน่ง', '70px')),
          h('td', {}, ui.button('ghost.small-btn', 'เอาออก', function () { E.added.splice(i, 1); mark(); stepTable(); })));
      }));
      var planned = st.positions.filter(function (p) { return p.status === 'planned'; }).length;
      var people = st.positions.reduce(function (n, p) { return n + (Number(p.headcount) || 0); }, 0);
      var toCheck = E.rows.filter(function (r) { return !r.hidden && !r.top && (!r.parentId || r.guess); }).length;
      var save = ui.button('ghost', 'บันทึกไว้ก่อน', function () { doSave(save, false); });
      var next = ui.button('primary', 'บันทึกแล้วดูผัง →', function () { doSave(next, true); });
      ui.mount(body, [
        aliasBox(),
        h('section.s-card.stack', {},
          h('div', {}, h('h2', { text: 'ตรวจสายบังคับบัญชาและจำนวนคน' }),
            h('p.muted', { text: 'ระบบจับคู่ "รายงานต่อ" ใน JD ให้แล้ว ช่องสีม่วงคือที่ระบบเดา ช่องสีชมพูคือหาไม่เจอ แก้ได้ทุกช่อง แล้วใส่จำนวนคนจริงในแต่ละตำแหน่ง · เอาติ๊ก "ในผัง" ออกเพื่อไม่แสดงตำแหน่งนั้นในผัง เช่น JD ที่ทำซ้ำ (JD ยังอยู่) · บันทึกแล้วเลือกได้ว่าจะให้ข้อความใน JD เปลี่ยนตามด้วยไหม' })),
          ui.stats([{ n: st.positions.length - planned, label: 'ตำแหน่งที่มีในระบบ' }, { n: planned + E.added.length, label: 'ยังไม่มี JD' }, { n: people, label: 'จำนวนคนรวม' }, { n: toCheck, label: 'ต้องตรวจ' }]),
          h('div.table-wrap', {}, h('table.chart-table', {},
            h('thead', {}, h('tr', {}, ['ในผัง', 'ตำแหน่ง', 'หน่วยงาน', 'รายงานต่อ (ใน JD)', 'รายงานต่อ (ในผัง)', 'จำนวนคน', 'ระดับ', 'สถานะ'].map(function (t) { return h('th', { text: t }); }))),
            h('tbody', {}, rows))),
          h('div', {}, ui.button('ghost', '+ เพิ่มตำแหน่งที่ยังไม่มี JD', function () {
            E.added.push({ tempId: 'new' + (++E.n), title: '', parentId: '', top: false, headcount: '', level: '', departmentId: '' }); mark(); stepTable();
            var inputs = body.querySelectorAll('.chart-new input[type=text]'); if (inputs.length) inputs[inputs.length - 1].focus();
          })),
          h('div.row-between', {}, h('span.small.muted', { text: 'บันทึกได้ทุกเมื่อ ฟรี' }), h('div.row', {}, save, next))),
        deptBox()
      ]);

      function doSave(btn, toChart) {
        if (E.added.some(function (a) { return !String(a.title || '').trim(); })) { ui.toast('ใส่ชื่อตำแหน่งที่เพิ่มให้ครบ', 'err'); return; }
        var payload = { rows: E.rows.map(function (r) { return { id: r.id, parentId: r.parentId, top: r.top, headcount: r.headcount, level: r.level, departmentId: r.departmentId, hidden: r.hidden }; }),
          added: E.added.map(function (a) { return { tempId: a.tempId, title: a.title, parentId: a.parentId, headcount: a.headcount, level: a.level, departmentId: a.departmentId }; }) };
        var moved = E.rows.filter(function (r) { return r.changed; }).map(function (r) { return r.id; });
        ui.busy(btn, 'กำลังบันทึก…', function () {
          return api.call('org.structure.save', payload).then(function (r) {
            app.leaveGuard = null; saved(r); ui.toast('บันทึกโครงสร้างแล้ว');
            if (toChart) go(2); else render();
            if (moved.length) offerJdSync(moved);
          });
        }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
      }
    }

    /**
     * After the table is saved (owner 2026-12-12): JDs whose "reports to" or department now differ from the chart can follow it,
     * each as a new Rev. (free). A Role Brief is read-only and is only counted.
     */
    function offerJdSync(ids) {
      api.call('org.structure.syncJd', { ids: ids }).then(function (r) {
        if (!r.items.length) return;
        var line = function (x) {
          var parts = [];
          if (x.to.reports_to !== undefined) parts.push('รายงานต่อ "' + (x.from.reports_to || '—') + '" → "' + x.to.reports_to + '"');
          if (x.to.department !== undefined) parts.push('หน่วยงาน "' + (x.from.department || '—') + '" → "' + x.to.department + '"');
          return h('li', {}, h('b', { text: x.title + (x.code ? ' · ' + x.code : '') }), h('br'), h('span.small', { text: parts.join(' · ') }));
        };
        ui.confirmBox('อัปเดตข้อความใน JD ให้ตรงกับผังด้วยไหม', h('div.stack', {},
          h('p', { text: r.items.length + ' ตำแหน่งที่แก้ในผัง ข้อความใน JD ยังเป็นแบบเดิม:' }),
          h('ul.small', {}, r.items.slice(0, 20).map(line)),
          r.items.length > 20 ? h('p.small.muted', { text: 'และอีก ' + (r.items.length - 20) + ' ตำแหน่ง' }) : null,
          h('p.small.muted', { text: 'ฟรี · แต่ละ JD เป็น Rev. ใหม่ ไฟล์ Word ใหม่ใช้ข้อความนี้ · ฉบับแปลขึ้นว่าล้าสมัย' + (r.briefs ? ' · Role Brief ' + r.briefs + ' ตำแหน่งแก้ไม่ได้ จะคงข้อความเดิม' : '') })),
          'อัปเดต JD', 'ไม่ต้อง เปลี่ยนแค่ในผัง').then(function (yes) {
          if (!yes) return;
          api.call('org.structure.syncJd', { ids: r.items.map(function (x) { return x.id; }), dryRun: false })
            .then(function (d) {
              ui.toast('อัปเดต JD แล้ว ' + d.updated + ' ตำแหน่ง');
              if (!S.edit || !S.edit.dirty) return api.call('org.structure', {}).then(function (s) { saved(s); render(); });   // the "reports to (in JD)" column
            }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      }, function () { /* the chart is saved; the JDs simply stay as they are */ });
    }

    /** Step 0 (first visit): spellings merged into one department — the same one, or split off? */
    function aliasBox() {
      var ask = st.departments.filter(function (d) { return !d.confirmed && d.aliases.length; });
      if (!ask.length) return null;
      return h('section.note.warn.stack-tight', { role: 'status', style: 'margin-bottom:16px' },
        h('strong', { text: 'ชื่อหน่วยงานที่ระบบรวมให้ ใช่หน่วยงานเดียวกันไหม' }),
        ask.map(function (d) {
          return h('div.stack-tight', {}, h('div', {}, h('b', { text: d.name }), ' รวมชื่อที่พิมพ์ไว้: ', d.aliases.join(', ')),
            h('div.row', {},
              ui.button('small-btn', 'ใช่ หน่วยงานเดียวกัน', function (e) { deptSave(e.currentTarget, { confirm: [d.id] }); }),
              d.aliases.map(function (a) { return ui.button('ghost.small-btn', 'แยก "' + a + '" เป็นหน่วยงานใหม่', function (e) { deptSave(e.currentTarget, { split: [{ id: d.id, alias: a }] }); }); })));
        }));
    }
    /** Names and colours of the departments (one level). */
    function deptBox() {
      if (!st.departments.length) return null;
      var items = st.departments.map(function (d) { return { id: d.id, name: d.name, color: d.color }; });
      var btn = ui.button('ghost', 'บันทึกหน่วยงาน', function () { deptSave(btn, { items: items }); });
      return h('details.s-card', { style: 'margin-top:16px' }, h('summary', {}, h('strong', { text: 'หน่วยงาน (' + items.length + ')' }), h('span.muted.small', { text: ' · เปลี่ยนชื่อและสีในผัง' })),
        h('div.stack-tight', { style: 'margin-top:12px' }, items.map(function (it) {
          return h('div.row', {}, h('span.chart-swatch', { style: 'background:' + COLOR[it.color] }),
            h('input', { type: 'text', value: it.name, 'aria-label': 'ชื่อหน่วยงาน', maxlength: '200', oninput: function (e) { it.name = e.target.value; } }),
            h('select', { 'aria-label': 'สีของ ' + it.name, onchange: function (e) { it.color = e.target.value; e.target.previousSibling.previousSibling.style.background = COLOR[it.color]; } },
              st.colors.map(function (c) { return h('option', { value: c, text: COLOR_TH[c] || c, selected: c === it.color ? 'selected' : null }); })));
        }), h('div', {}, btn)));
    }
    function deptSave(btn, payload) {
      var run = function () {
        ui.busy(btn, 'กำลังบันทึก…', function () {
          return api.call('org.departments.save', payload).then(function (r) { app.leaveGuard = null; saved(r); ui.toast('บันทึกหน่วยงานแล้ว'); render(); });
        }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
      };
      if (!(S.edit && S.edit.dirty)) { run(); return; }
      ui.confirmBox('บันทึกหน่วยงาน', 'ที่แก้ในตารางยังไม่ได้บันทึก จะหายไป ทำต่อไหม?', 'ทำต่อ').then(function (yes) { if (yes) run(); });
    }
    function startJd(p, btn) {
      ui.busy(btn, 'กำลังเปิด…', function () {
        return api.call('org.planned.start', { id: p.id }).then(function (r) { app.leaveGuard = null; app.go('#quest/' + r.id); });
      }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
    }
    function removePlanned(p, btn) {
      ui.confirmBox('ลบ "' + p.title + '"', h('p', { text: 'ลบกล่องนี้ออกจากผัง (ยังไม่มี JD จึงไม่มีอะไรหาย)' }), 'ลบ').then(function (yes) {
        if (!yes) return;
        ui.busy(btn, 'กำลังลบ…', function () {
          return api.call('org.planned.delete', { id: p.id }).then(function (r) { saved(r); ui.toast('ลบแล้ว'); render(); });
        }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }

    // ---------------- 2. the chart ----------------
    function stepChart() {
      var tree = buildTree(chartPos(), S);
      var lay = layout(tree, S);
      var old = body.querySelector('.chart-canvas');
      var keep = old ? { left: old.scrollLeft, top: old.scrollTop, y: window.scrollY } : null;
      var wrap = h('div.chart-canvas', { tabindex: '0', 'aria-label': 'ผังองค์กร ลากเพื่อเลื่อน กด Ctrl หรือ ⌘ พร้อมเลื่อนล้อเมาส์เพื่อซูม' });
      var side = h('aside.chart-side');
      wrap.appendChild(drawSvg(lay, S, { onPick: function (id) { S.sel = id; stepChart(); }, onToggle: function (id) { S.collapsed[id] = !S.collapsed[id]; stepChart(); } }));
      var shownPos = chartPos();
      var depts = st.departments.filter(function (d) { return shownPos.some(function (p) { return p.departmentId === d.id; }); });
      var chip = function (on, text, fn) { return h('button.chip' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!on), text: text, onclick: fn }); };
      var dl = ui.button('primary', 'ดาวน์โหลด', function () { download(lay, tree, dl); }, { icon: 'download' });
      var setZoom = function (z) { S.zoom = Math.round(Math.min(1.6, Math.max(0.2, z)) * 100) / 100; stepChart(); };
      var full = !!document.fullscreenElement;
      ui.mount(body, [
        h('section.stack.chart-view', {},
          h('div.row-between.chart-bar', {},
            h('div.row', {},
              chip(S.showCount, 'จำนวนคน', function () { S.showCount = !S.showCount; stepChart(); }),
              chip(S.showCode, 'รหัส JD', function () { S.showCode = !S.showCode; stepChart(); }),
              h('span.nav-sep'),
              chip(!S.dept, 'ทั้งองค์กร', function () { S.dept = ''; S.fitted = false; stepChart(); }),
              depts.map(function (d) { return chip(S.dept === d.id, d.name, function () { S.dept = S.dept === d.id ? '' : d.id; S.fitted = false; stepChart(); }); })),
            h('div.row', {},
              ui.button('ghost.small-btn', 'ขยายทั้งหมด', function () { S.collapsed = {}; S.fitted = false; stepChart(); }),
              ui.button('ghost.small-btn', 'ย่อถึงระดับผู้จัดการ', function () { S.collapsed = collapseBelow(tree, fanOut(tree).depth); S.fitted = false; stepChart(); }),
              ui.button('ghost.small-btn', '−', function () { setZoom(S.zoom - 0.1); }, { 'aria-label': 'ย่อ' }),
              h('span.small.mono', { text: Math.round(S.zoom * 100) + '%' }),
              ui.button('ghost.small-btn', '+', function () { setZoom(S.zoom + 0.1); }, { 'aria-label': 'ขยาย' }),
              ui.button('ghost.small-btn', 'พอดีจอ', function () { setZoom(fitZoom(wrap, lay)); }),
              document.fullscreenEnabled ? ui.button('ghost.small-btn', full ? 'ออกจากเต็มจอ' : 'เต็มจอ', function () {
                if (document.fullscreenElement) document.exitFullscreen(); else body.requestFullscreen();
              }) : null,
              full ? null : ui.button('ghost', 'แก้โครงสร้าง', function () { go(1); }), full ? null : dl)),
          checksBar(),
          h('div.chart-legend.small.muted', {}, depts.map(function (d) { return h('span', {}, h('i.chart-swatch', { style: 'background:' + COLOR[d.color] }), d.name); }),
            h('span', { text: '▭ เส้นประ = ยังไม่มี JD' }), h('span', { text: '! = มีเรื่องให้ตรวจ' }), h('span', { text: 'คลิกกล่องเพื่อดูรายละเอียด · ลากเพื่อเลื่อน' })),
          h('div.chart-stage', {}, wrap, side))
      ]);
      drawSide(side);
      dragToPan(wrap);
      wrap.addEventListener('wheel', function (e) {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        setZoom(S.zoom + (e.deltaY < 0 ? 0.1 : -0.1));
      }, { passive: false });
      // first look: the whole chart when it is bigger than the space (never larger than 100%)
      if (!S.fitted) {
        S.fitted = true;
        var z = fitZoom(wrap, lay);
        if (Math.abs(z - S.zoom) > 0.001) { S.zoom = z; stepChart(); return; }
      }
      // keep the place on a redraw; otherwise show the top box in the middle
      if (keep) { wrap.scrollLeft = keep.left; wrap.scrollTop = keep.top; window.scrollTo(0, keep.y); }
      else {
        var root = lay.items.filter(function (n) { return tree.kids[0] && n.p === tree.kids[0].p; })[0];
        if (root) wrap.scrollLeft = Math.max(0, (root.x + 20 + BW / 2) * S.zoom - wrap.clientWidth / 2);
      }
    }
    /** Zoom that shows the whole chart in the space on screen, 20% to 100%. */
    function fitZoom(wrap, lay) {
      var aw = wrap.clientWidth - 24, ah = wrap.clientHeight - 24;
      if (aw <= 0 || ah <= 0) return S.zoom;
      var z = Math.min(1, aw / (lay.w + 40), ah / (lay.h + 40));
      return Math.max(0.2, Math.floor(z * 100) / 100);
    }
    /** Drag the empty space (not a box) to move around the chart. */
    function dragToPan(wrap) {
      var from = null;
      wrap.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || (e.target.closest && e.target.closest('.chart-box, .chart-tog'))) return;
        from = { x: e.clientX, y: e.clientY, l: wrap.scrollLeft, t: wrap.scrollTop };
        wrap.classList.add('dragging');
        wrap.setPointerCapture(e.pointerId);
      });
      wrap.addEventListener('pointermove', function (e) {
        if (!from) return;
        wrap.scrollLeft = from.l - (e.clientX - from.x);
        wrap.scrollTop = from.t - (e.clientY - from.y);
      });
      var stop = function () { from = null; wrap.classList.remove('dragging'); };
      wrap.addEventListener('pointerup', stop);
      wrap.addEventListener('pointercancel', stop);
    }
    /** "เรื่องที่ระบบเจอ" above the chart, folded (open when a position has no boss yet). */
    function checksBar() {
      var m = byId(), list = st.checks;
      var noBoss = list.filter(function (c) { return c.kind === 'noBoss'; }).length;
      return h('details.chart-checks-bar.s-card', { open: noBoss ? 'open' : null },
        h('summary', {}, h('strong', { text: 'เรื่องที่ระบบเจอ' + (list.length ? ' (' + list.length + ')' : '') }),
          h('span.small.muted', { text: list.length ? (noBoss ? ' · ' + noBoss + ' ตำแหน่งยังไม่มีหัวหน้า จึงแสดงแยกในผัง' : '') : ' · ไม่พบเรื่องที่ต้องตรวจ' })),
        list.length ? h('ul.chart-checks', {}, list.map(function (c) {
          var x = m[c.id];
          return h('li', {}, x ? h('button.link-btn', { type: 'button', text: x.title, onclick: function () { S.sel = x.id; stepChart(); } }) : null, h('span.small', { text: (x ? ' · ' : '') + c.text }));
        })) : null,
        h('p.small.muted', { text: 'ข้อมูลมาจาก JD ฉบับล่าสุด และโครงสร้างที่บันทึกไว้ · ซ่อนตำแหน่งที่ไม่ต้องการ (เช่น JD ที่ทำซ้ำ) ได้ใน "แก้โครงสร้าง"' }));
    }

    /** Details of the box picked: a panel over the chart's right side, closed until a box is clicked. */
    function drawSide(side) {
      var m = byId(), p = m[S.sel];
      if (!p || p.hidden) { side.hidden = true; return; }
      var inChart = chartPos(), me = inChart.filter(function (x) { return x.id === p.id; })[0] || p;
      var boss = m[me.parentId];
      var under = inChart.filter(function (x) { return x.parentId === p.id; });
      ui.mount(side, h('section.s-card.stack-tight', {},
        h('div.row-between', {}, h('span.chart-swatch.wide', { style: 'background:' + colorOf(p) }),
          h('button.link-btn', { type: 'button', text: '✕ ปิด', 'aria-label': 'ปิดรายละเอียด', onclick: function () { S.sel = ''; stepChart(); } })),
        h('h3', { text: p.title }),
        h('p.small.muted', { text: [deptName(p) || 'ไม่ระบุหน่วยงาน', p.level].filter(Boolean).join(' · ') }),
        h('dl.chart-dl', {},
          h('dt', { text: 'JD' }), h('dd', { text: p.status === 'planned' ? 'ยังไม่มี JD' : p.hasJd ? (p.code ? p.code + ' · ' : '') + ui.TIER[p.tier].label + ' · ' + ui.rev(p.version, p.lang) : 'ยังไม่เสร็จ' }),
          h('dt', { text: 'จำนวนคน' }), h('dd', { text: p.headcount ? p.headcount + ' คน' : '—' }),
          h('dt', { text: 'รายงานต่อ' }), h('dd', { text: boss ? boss.title : p.parentStatus === 'top' ? 'บนสุดของผัง' : '—' }),
          h('dt', { text: 'ลูกน้องโดยตรง' }), h('dd', { text: under.length ? under.map(function (x) { return x.title; }).join(', ') : '—' })),
        checksOf(p.id).map(function (c) { return ui.note('warn', c.text); }),
        h('div.row', {},
          p.status === 'planned' ? ui.button('primary.small-btn', 'สร้าง JD', function (e) { startJd(p, e.currentTarget); })
            : ui.button('small-btn', p.hasJd ? 'เปิด JD' : 'ทำ JD ต่อ', function () { app.go(p.hasJd ? '#jd/' + p.id : '#quest/' + p.id); }))));
    }

    // ---------------- downloads ----------------
    function download(lay, tree, btn) {
      if (!st.canDownload) {
        ui.confirmBox('ดาวน์โหลดผังองค์กร', h('div.stack', {}, h('p', { text: 'ดูผังได้ฟรี · ดาวน์โหลดได้เมื่อมี JD ระดับ Role Profile ขึ้นไปอย่างน้อย 1 ตำแหน่ง' }),
          h('p.muted.small', { text: 'อัปเกรด JD ตำแหน่งใดก็ได้เป็น Role Profile แล้วกลับมาดาวน์โหลด' })), 'ไปที่ JD ของฉัน').then(function (yes) { if (yes) app.go('#jds'); });
        return;
      }
      var fmt = 'pdf', split = false;
      var fit = paperFit(lay);
      var opt = function (val, title, sub) {
        return h('label.option' + (val === fmt ? '.on' : ''), {}, h('span', {}, h('input', { type: 'radio', name: 'chart-fmt', value: val, checked: val === fmt ? 'checked' : null,
          onchange: function () { fmt = val; document.querySelectorAll('[name=chart-fmt]').forEach(function (r) { r.closest('.option').classList.toggle('on', r.checked); }); } }), ' ', h('strong', { text: title })), h('small', { text: sub }));
      };
      var splitBox = h('label.exp-field', {}, h('input', { type: 'checkbox', checked: fit.small ? 'checked' : null, onchange: function (e) { split = e.target.checked; } }),
        h('span', { text: 'PDF แยกหน้าตามสาย (หน้าแรกภาพรวม แล้วทีละสายใต้ตำแหน่งบนสุด)' }));
      split = fit.small;
      var body2 = h('div.stack', {},
        h('p.small.muted', { text: 'ใช้ผังเดียวกับที่เห็นบนจอ รวมการแสดง/ซ่อนจำนวนคนและรหัส JD' }),
        h('div.stack-tight', {},
          opt('pdf', 'PDF · A3 แนวนอน', 'สำหรับพิมพ์หรือแนบเอกสาร · เลือก "บันทึกเป็น PDF" ในหน้าพิมพ์'),
          opt('png', 'PNG · รูปภาพความละเอียดสูง', 'ใส่สไลด์ ส่ง LINE หรืออีเมล'),
          opt('xlsx', 'Excel · ตารางโครงสร้าง', 'ตำแหน่ง · รายงานต่อ · จำนวนคน · รหัส JD ใช้นำเข้า HRIS')),
        splitBox,
        fit.small ? ui.note('info', 'ผังกว้างมาก ถ้าพิมพ์หน้าเดียวตัวอักษรจะเล็กราว ' + fit.pt + ' pt · แนะนำแยกหน้าตามสาย') : null);
      ui.confirmBox('ดาวน์โหลดผังองค์กร', body2, 'ดาวน์โหลด').then(function (yes) {
        if (!yes) return;
        // the server takes 10-15 s: show it on the button and block a second click (testing 2026-12-08 got two files)
        if (fmt === 'xlsx') {
          ui.busy(btn, 'กำลังเตรียมไฟล์ Excel…', function () {
            return api.call('org.structure.xlsx', {}).then(function (x) {
              var bytes = Uint8Array.from(atob(x.base64), function (c) { return c.charCodeAt(0); });
              save(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), x.fileName);
              ui.toast('ดาวน์โหลดแล้ว');
            });
          }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
          return;
        }
        ui.busy(btn, fmt === 'png' ? 'กำลังเตรียมรูปภาพ…' : 'กำลังเตรียมหน้าพิมพ์…', function () {
          return api.call('jd.export.log', { kind: 'org_chart', format: fmt });
        }).then(function () {
          if (fmt === 'png') png(lay); else printPdf(lay, tree, split);
        }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
    function title() { return 'ผังองค์กร' + (st.org.name ? ' · ' + st.org.name : ''); }
    function subtitle() {
      var ps = chartPos();
      var people = ps.reduce(function (n, p) { return n + (Number(p.headcount) || 0); }, 0);
      return 'ณ ' + new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) + (people ? ' · ' + people.toLocaleString('th-TH') + ' คน' : '') + ' · ' + ps.length + ' ตำแหน่ง';
    }
    /** A3 landscape at 96 dpi less margins ≈ 1512 × 1050 px; font size on paper when the whole chart fits one page. */
    function paperFit(lay) {
      var k = Math.min(1, 1512 / lay.w, 1000 / lay.h);
      var pt = Math.round(13 * k * 0.75 * 10) / 10;
      return { k: k, pt: pt, small: pt < 7 };
    }
    function png(lay) {
      var scale = 2, head = 70, pad = 24;
      var c = document.createElement('canvas');
      c.width = (lay.w + pad * 2) * scale; c.height = (lay.h + pad * 2 + head) * scale;
      var ctx = c.getContext('2d');
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
        ctx.scale(scale, scale);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#111111'; ctx.font = '700 22px ' + FONT; ctx.textBaseline = 'top';
        ctx.fillText(title(), pad, pad);
        ctx.fillStyle = '#5B6472'; ctx.font = '400 13px ' + FONT; ctx.fillText(subtitle() + ' · สร้างด้วย Role Intelligence', pad, pad + 32);
        ctx.translate(pad, pad + head);
        drawCanvas(ctx, lay, S);
        c.toBlob(function (b) { save(b, 'ผังองค์กร_' + new Date().toISOString().slice(0, 10) + '.png'); ui.toast('ดาวน์โหลดแล้ว'); }, 'image/png');
      });
    }
    function printPdf(lay, tree, split) {
      // split where the chart first fans out (skip a chain of one boss over one boss): an overview down to that level, then one page per branch
      var f = fanOut(tree), fan = f.nodes;
      var pages = [{ name: 'ทั้งองค์กร', lay: split ? layout(tree, Object.assign({}, S, { collapsed: collapseBelow(tree, f.depth) })) : lay }];
      if (split) {
        fan.forEach(function (branch) {
          if (branch.kids.length) pages.push({ name: branch.p.title, lay: layout({ kids: [branch], p: null }, S) });
        });
      }
      var box = h('div.chart-print', { id: 'chart-print' }, pages.map(function (pg, i) {
        var svg = drawSvg(pg.lay, S, {});
        svg.setAttribute('width', '100%'); svg.removeAttribute('height');
        svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
        return h('section.chart-page', {},
          h('header', {}, h('strong', { text: title() }), h('span', { text: subtitle() + (pages.length > 1 ? ' · หน้า ' + (i + 1) + '/' + pages.length + ' ' + pg.name : '') })),
          h('div.chart-page-svg', {}, svg),
          h('footer', { text: 'สร้างด้วย Role Intelligence · ข้อมูลจาก JD ที่บริษัทจัดทำ' }));
      }));
      document.body.appendChild(box);
      document.body.classList.add('printing-chart');
      var done = function () { document.body.classList.remove('printing-chart'); box.remove(); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(function () { window.print(); setTimeout(done, 1500); }, 50);
    }
  }

  // ---------------- tree and layout (shared by SVG and PNG) ----------------
  /** Roots and children; a department filter keeps the boxes of that department and their bosses. */
  function buildTree(positions, S) {
    var nodes = {};
    positions.forEach(function (p) { nodes[p.id] = { p: p, kids: [] }; });
    var keep = null;
    if (S.dept) {
      keep = {};
      positions.forEach(function (p) {
        if (p.departmentId !== S.dept) return;
        var cur = p, guard = 0;
        while (cur && !keep[cur.id] && guard++ < 500) { keep[cur.id] = true; cur = nodes[cur.parentId] ? nodes[cur.parentId].p : null; }
      });
    }
    var roots = [];
    positions.forEach(function (p) {
      if (keep && !keep[p.id]) return;
      var n = nodes[p.id];
      if (p.parentId && nodes[p.parentId] && (!keep || keep[p.parentId])) nodes[p.parentId].kids.push(n); else roots.push(n);
    });
    var order = function (a, b) { return (b.kids.length ? 1 : 0) - (a.kids.length ? 1 : 0) || String(a.p.title).localeCompare(String(b.p.title), 'th'); };
    Object.keys(nodes).forEach(function (k) { nodes[k].kids.sort(order); });
    roots.sort(function (a, b) { return (b.p.parentStatus === 'top' ? 1 : 0) - (a.p.parentStatus === 'top' ? 1 : 0) || order(a, b); });
    return { p: null, kids: roots };
  }
  /** Where the chart first fans out (past a chain of one boss over one boss): the managers level. */
  function fanOut(tree) {
    var depth = 1, nodes = tree.kids;
    while (nodes.length === 1 && nodes[0].kids.length && depth < 6) { nodes = nodes[0].kids; depth++; }
    return { nodes: nodes, depth: depth };
  }
  function collapseBelow(tree, depth) {
    var out = {};
    (function walk(n, d) { n.kids.forEach(function (k) { if (d >= depth && k.kids.length) out[k.p.id] = true; walk(k, d + 1); }); })(tree, 1);
    return out;
  }
  function countAll(n) { return n.kids.reduce(function (s, k) { return s + 1 + countAll(k); }, 0); }
  /** Tidy layout: a row of children under the boss, or a column when every child is a leaf (keeps wide teams narrow). */
  function layout(tree, S) {
    var items = [], edges = [];
    function measure(n) {
      var kids = S.collapsed[n.p.id] ? [] : n.kids;
      n.show = kids;
      if (!kids.length) { n.w = BW; n.h = BH; n.mode = 'leaf'; return; }
      kids.forEach(measure);
      if (kids.length >= 3 && kids.every(function (k) { return k.mode === 'leaf'; })) {
        n.mode = 'stack'; n.w = Math.max(BW, IND + BW); n.h = BH + VG + kids.length * (BH + SG) - SG;
      } else {
        n.mode = 'row';
        n.w = Math.max(BW, kids.reduce(function (s, k) { return s + k.w; }, 0) + HG * (kids.length - 1));
        n.h = BH + VG + Math.max.apply(null, kids.map(function (k) { return k.h; }));
      }
    }
    function place(n, x, y) {
      if (n.mode === 'stack') {
        n.x = x; n.y = y;
        n.show.forEach(function (k, i) {
          place(k, x + IND, y + BH + VG + i * (BH + SG));
          edges.push({ kind: 'stack', x1: x + IND / 2, y1: y + BH, x2: k.x, y2: k.y + BH / 2 });
        });
      } else {
        n.x = x + (n.w - BW) / 2; n.y = y;
        var total = n.show.reduce(function (s, k) { return s + k.w; }, 0) + HG * (n.show.length - 1);
        var cx = x + (n.w - total) / 2;
        n.show.forEach(function (k) {
          place(k, cx, y + BH + VG);
          edges.push({ kind: 'row', x1: n.x + BW / 2, y1: y + BH, x2: k.x + BW / 2, y2: k.y });
          cx += k.w + HG;
        });
      }
      items.push({ p: n.p, x: n.x, y: n.y, mode: n.mode, kids: n.kids });   // a copy: another layout of the same tree (print pages) moves the nodes
    }
    var x = 0, h0 = 0;
    tree.kids.forEach(function (r) { measure(r); place(r, x, 0); x += r.w + HG * 2; h0 = Math.max(h0, r.h); });
    return { items: items, edges: edges, w: Math.max(BW, x - HG * 2), h: h0 + 18 };
  }

  // ---------------- drawing ----------------
  var measurer = null;
  function textWidth(t, font) {
    measurer = measurer || document.createElement('canvas').getContext('2d');
    measurer.font = font;
    return measurer.measureText(t).width;
  }
  /** Up to `lines` lines that fit `w` (Thai has no spaces: words from Intl.Segmenter); the last one ends in … when cut. */
  function wrap(text, font, w, lines) {
    var words = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(text), function (s) { return s.segment; }) : String(text).split('');
    var out = [''];
    words.forEach(function (wd) {
      var cur = out[out.length - 1];
      if (textWidth(cur + wd, font) <= w || !cur) { out[out.length - 1] = cur + wd; return; }
      out.push(wd.replace(/^\s+/, ''));
    });
    if (out.length > lines) {
      out = out.slice(0, lines);
      var last = out[lines - 1];
      while (last && textWidth(last + '…', font) > w) last = last.slice(0, -1);
      out[lines - 1] = last + '…';
    }
    return out;
  }
  /** What a box shows: [{text, font, color, x, y, anchor}] — one list for SVG and canvas. */
  function boxText(n, S, deptName, color) {
    var p = n.p, out = [];
    var tf = '700 13px ' + FONT, sf = '400 11px ' + FONT;
    var lines = wrap(p.title || '-', tf, BW - 24, 2);
    lines.forEach(function (l, i) { out.push({ text: l, font: tf, color: '#111111', x: 12, y: 20 + i * 16 }); });
    out.push({ text: wrap(deptName || 'ไม่ระบุหน่วยงาน', sf, BW - 24, 1)[0], font: sf, color: '#5B6472', x: 12, y: 20 + lines.length * 16 + 1 });
    if (S.showCount) out.push({ text: p.headcount ? '×' + p.headcount + ' คน' : '–', font: '700 12px ' + FONT, color: color, x: 12, y: BH - 10 });
    if (S.showCode || p.status === 'planned') {
      out.push({ text: p.status === 'planned' ? 'ยังไม่มี JD' : p.hasJd ? (p.code || '') : 'ยังไม่เสร็จ', font: (p.status === 'planned' || !p.hasJd ? '400 11px ' + FONT : '500 11px ' + MONO),
        color: p.status === 'planned' ? '#B0006A' : '#5B6472', x: BW - 12, y: BH - 10, anchor: 'end' });
    }
    return out;
  }
  function svgEl(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]); });
    return el;
  }
  function drawSvg(lay, S, on) {
    var st = currentSt;
    var W = lay.w + 40, H = lay.h + 40;
    var svg = svgEl('svg', { viewBox: '-20 -20 ' + W + ' ' + H, width: W * (S.zoom || 1), height: H * (S.zoom || 1), role: 'img', 'aria-label': 'ผังองค์กร', 'font-family': FONT });
    lay.edges.forEach(function (e) {
      var d = e.kind === 'row' ? 'M' + e.x1 + ' ' + e.y1 + ' V' + (e.y1 + VG / 2) + ' H' + e.x2 + ' V' + e.y2 : 'M' + e.x1 + ' ' + e.y1 + ' V' + e.y2 + ' H' + e.x2;
      svg.appendChild(svgEl('path', { d: d, fill: 'none', stroke: '#9AA0A6', 'stroke-width': '1.5' }));
    });
    lay.items.forEach(function (n) {
      var p = n.p, dep = st ? deptInfo(p) : { name: '', color: NO_DEPT };
      var warn = st && st.checks.some(function (c) { return c.id === p.id && c.kind !== 'text' && c.kind !== 'planned'; });
      var g = svgEl('g', { transform: 'translate(' + n.x + ' ' + n.y + ')', class: 'chart-box' + (S.sel === p.id ? ' sel' : ''), tabindex: on.onPick ? '0' : null, role: on.onPick ? 'button' : null,
        'aria-label': p.title + (p.status === 'planned' ? ' ยังไม่มี JD' : '') });
      g.appendChild(svgEl('rect', { width: BW, height: BH, rx: 4, fill: p.status === 'planned' ? '#FBFAF7' : '#FFFFFF', stroke: S.sel === p.id ? '#111111' : '#C9CCD1',
        'stroke-width': S.sel === p.id ? 2 : 1.2, 'stroke-dasharray': p.status === 'planned' ? '6 4' : null }));
      g.appendChild(svgEl('rect', { width: BW, height: 5, fill: dep.color }));
      boxText(n, S, dep.name, dep.color).forEach(function (t) {
        var parts = t.font.split(' ');
        var el = svgEl('text', { x: t.x, y: t.y, fill: t.color, 'font-weight': parts[0], 'font-size': parts[1].replace('px', ''), 'font-family': t.font.indexOf('Mono') >= 0 ? MONO : FONT, 'text-anchor': t.anchor || null });
        el.textContent = t.text;
        g.appendChild(el);
      });
      if (warn) {
        g.appendChild(svgEl('circle', { cx: BW - 10, cy: 16, r: 9, fill: '#FF4FA3', stroke: '#111', 'stroke-width': 1 }));
        var ex = svgEl('text', { x: BW - 10, y: 20.5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#111' }); ex.textContent = '!'; g.appendChild(ex);
      }
      if (on.onPick) {
        g.addEventListener('click', function () { on.onPick(p.id); });
        g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on.onPick(p.id); } });
      }
      svg.appendChild(g);
      if (n.kids.length && (on.onToggle || S.collapsed[p.id])) {
        // the button sits on the middle of the box's bottom edge, above where the lines to the team begin (never on a line)
        var closed = !!S.collapsed[p.id], pl = pill(n, closed);
        var t = svgEl('g', { transform: 'translate(' + pl.cx + ' ' + pl.cy + ')', class: 'chart-tog' + (closed ? ' closed' : ''), tabindex: on.onToggle ? '0' : null, role: on.onToggle ? 'button' : null,
          'aria-label': on.onToggle ? (closed ? 'ขยายทีมของ ' : 'ย่อทีมของ ') + p.title + (closed ? ' (' + pl.n + ' ตำแหน่ง)' : '') : null, 'aria-expanded': on.onToggle ? String(!closed) : null });
        if (on.onToggle) t.appendChild(svgEl('title', {})).textContent = closed ? 'แสดงทีม ' + pl.n + ' ตำแหน่ง' : 'ย่อทีมนี้';
        t.appendChild(svgEl('rect', { x: -pl.w / 2 - 6, y: -12, width: pl.w + 12, height: 26, fill: 'transparent' }));   // a bigger target for the mouse
        t.appendChild(svgEl('rect', { class: 'tog-face', x: -pl.w / 2, y: -PH / 2, width: pl.w, height: PH, rx: 4, fill: closed ? '#30388C' : '#FFFFFF', stroke: closed ? '#30388C' : '#111111', 'stroke-width': 1.2 }));
        t.appendChild(svgEl('path', { d: pl.icon, fill: 'none', stroke: closed ? '#FFFFFF' : '#111111', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        if (closed) {
          var tt = svgEl('text', { x: pl.tx, y: 4, 'font-size': 11, 'font-weight': 700, fill: '#FFFFFF', 'font-family': FONT }); tt.textContent = pl.label; t.appendChild(tt);
        }
        if (on.onToggle) {
          t.addEventListener('click', function (e) { e.stopPropagation(); on.onToggle(p.id); });
          t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on.onToggle(p.id); } });
        }
        svg.appendChild(t);
      }
    });
    return svg;
  }
  var PH = 16;   // height of the collapse button
  /** The collapse button of a box: open = a small chevron-up; closed = indigo with chevron-down and the number of hidden positions. */
  function pill(n, closed) {
    var cx = n.x + BW / 2, cy = n.y + BH + 4;   // top edge 4px inside the box, under its last line of text
    if (!closed) return { cx: cx, cy: cy, w: 26, icon: 'M-4 2 L0 -2 L4 2', n: 0 };
    var count = countAll(n), label = count + ' ตำแหน่ง';
    var tw = textWidth(label, '700 11px ' + FONT), w = 12 + 8 + 5 + tw + 10;
    var ix = -w / 2 + 12 + 4;
    return { cx: cx, cy: cy, w: w, n: count, label: label, tx: ix + 4 + 5, icon: 'M' + (ix - 4) + ' -2 L' + ix + ' 2 L' + (ix + 4) + ' -2' };
  }
  function drawCanvas(ctx, lay, S) {
    ctx.strokeStyle = '#9AA0A6'; ctx.lineWidth = 1.5;
    lay.edges.forEach(function (e) {
      ctx.beginPath(); ctx.moveTo(e.x1, e.y1);
      if (e.kind === 'row') { ctx.lineTo(e.x1, e.y1 + VG / 2); ctx.lineTo(e.x2, e.y1 + VG / 2); ctx.lineTo(e.x2, e.y2); } else { ctx.lineTo(e.x1, e.y2); ctx.lineTo(e.x2, e.y2); }
      ctx.stroke();
    });
    lay.items.forEach(function (n) {
      var p = n.p, dep = deptInfo(p);
      ctx.save(); ctx.translate(n.x, n.y);
      ctx.fillStyle = p.status === 'planned' ? '#FBFAF7' : '#FFFFFF'; ctx.fillRect(0, 0, BW, BH);
      ctx.setLineDash(p.status === 'planned' ? [6, 4] : []); ctx.strokeStyle = '#C9CCD1'; ctx.lineWidth = 1.2; ctx.strokeRect(0, 0, BW, BH); ctx.setLineDash([]);
      ctx.fillStyle = dep.color; ctx.fillRect(0, 0, BW, 5);
      ctx.textBaseline = 'alphabetic';
      boxText(n, S, dep.name, dep.color).forEach(function (t) {
        ctx.font = t.font; ctx.fillStyle = t.color; ctx.textAlign = t.anchor === 'end' ? 'right' : 'left';
        ctx.fillText(t.text, t.x, t.y);
      });
      ctx.restore();
      if (n.kids.length && S.collapsed[p.id]) {
        var pl = pill(n, true);
        ctx.save(); ctx.translate(pl.cx, pl.cy);
        ctx.fillStyle = '#30388C'; ctx.fillRect(-pl.w / 2, -PH / 2, pl.w, PH);
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(new Path2D(pl.icon));
        ctx.fillStyle = '#FFFFFF'; ctx.font = '700 11px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(pl.label, pl.tx, 4);
        ctx.restore();
      }
    });
  }
  // the structure the drawing functions read department colours from (set when the page draws)
  var currentSt = null;
  function deptInfo(p) {
    var d = currentSt.departments.filter(function (x) { return x.id === p.departmentId; })[0];
    return { name: d ? d.name : (p.departmentText || ''), color: d ? COLOR[d.color] || NO_DEPT : NO_DEPT };
  }
  function save(blob, name) {
    var a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  window.orgChartLayout_ = { buildTree: buildTree, layout: layout };   // for tests in the browser
})();
