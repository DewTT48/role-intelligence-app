/* pages-export.js – #export: the company's JD list as Excel or CSV (docs/DESIGN-org-structure.md 8, design/mock-jd-export.html).
 * Behind me.features.jdExport (setting 'jd_export'; admins always). Three steps on one page:
 *   1 choose JDs (filter by department)  2 choose fields (presets, groups, column order, header language, extra sheets)
 *   3 preview and download: Excel is made by the backend (jd.export.xlsx); CSV is made here from jd.export.preview and counted with jd.export.log.
 * The last field choice is remembered in localStorage (ri.export).
 */
(function () {
  var h = ui.h;
  var KEY = 'ri.export';
  var TIER_RANK = { bronze: 0, silver: 1, gold: 2 };
  var TIER = { bronze: 'Role Brief', silver: 'Role Profile', gold: 'Role Blueprint' };

  function remembered() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function remember(st) {
    try { localStorage.setItem(KEY, JSON.stringify({ fields: st.fields, preset: st.preset, lang: st.lang, sheets: st.sheets, format: st.format })); } catch (e) { /* private mode: fine */ }
  }

  function off(view) {
    ui.mount(view, [ui.pageHead('ส่งออกรายการ JD', 'ยังไม่เปิดให้ใช้'),
      ui.note('info', 'ฟีเจอร์นี้ยังไม่เปิดให้ใช้ ดาวน์โหลด JD ทีละฉบับเป็น Word ได้ที่หน้า JD ของฉัน'),
      h('p', {}, ui.button('primary', 'ไปที่ JD ของฉัน', function () { app.go('#jds'); }))]);
  }

  /** CSV of the first sheet: UTF-8 with BOM, CRLF, quotes where needed; locked cells empty. */
  function csvOf(sheet) {
    var q = function (v) {
      var t = v === null || v === undefined ? '' : String(v);
      return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    return '﻿' + [sheet.header].concat(sheet.rows).map(function (r) { return r.map(q).join(','); }).join('\r\n') + '\r\n';
  }
  function save(blob, name) {
    var a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  window.pages['export'] = function (view) {
    if (!(app.me.features || {}).jdExport) { off(view); return; }
    ui.mount(view, [ui.pageHead('ส่งออกรายการ JD', 'ส่งออกรายการ JD'), h('p.muted', { text: 'กำลังโหลด…' })]);
    api.call('jd.export.options', {}).then(function (o) { start(view, o); }, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
  };

  function start(view, o) {
    if (!o.jds.length) {
      ui.mount(view, [ui.pageHead('ส่งออกรายการ JD', 'ส่งออกรายการ JD'),
        h('section.card.empty', {}, h('h2', { text: 'ยังไม่มี JD ให้ส่งออก' }), h('p.muted', { text: 'สร้าง JD อย่างน้อย 1 ฉบับก่อน แล้วกลับมาส่งออกเป็น Excel หรือ CSV ได้' }),
          h('div.row', {}, ui.button('primary', 'สร้าง JD', function () { app.go('#quest'); })))]);
      return;
    }
    var FIELD = {};
    o.fields.forEach(function (f) { FIELD[f.key] = f; });
    var mem = remembered() || {};
    var preset = o.presets.filter(function (p) { return p.id === 'recruit'; })[0] || o.presets[0];
    var st = {
      step: 1, dept: '',
      chosen: o.jds.slice(0, o.max).map(function (j) { return j.id; }),
      fields: (mem.fields || preset.fields).filter(function (k) { return FIELD[k]; }),
      preset: mem.fields ? (mem.preset || '') : preset.id,
      lang: mem.lang === 'en' ? 'en' : 'th',
      sheets: mem.sheets || { competencies: true, kpi: true, structure: true },
      format: mem.format === 'csv' ? 'csv' : 'xlsx',
      preview: null, sheet: 0
    };
    if (!st.fields.length) st.fields = preset.fields.slice();
    var body = h('div.stack');
    var steps = h('div');
    ui.mount(view, [h('a.back-link', { href: '#jds', text: '← JD ของฉัน' }), ui.pageHead('รายการ JD ทั้งบริษัท', 'ส่งออกรายการ JD'),
      h('p.s-lead', { text: 'เลือก JD เลือกข้อมูล แล้วดาวน์โหลดเป็น Excel หรือ CSV · ฟรี ไม่ใช้เครดิต' }), steps, h('div', { style: 'margin-top:22px' }, body)]);
    render();

    function go(n) { st.step = n; render(); window.scrollTo(0, 0); }
    function render() {
      var subs = [st.chosen.length + ' JD', st.fields.length + ' คอลัมน์', st.format === 'csv' ? 'CSV' : 'Excel'];
      ui.mount(steps, ui.stepBar(['เลือก JD', 'เลือกข้อมูล', 'ตัวอย่างและดาวน์โหลด'].map(function (t, i) {
        var n = i + 1;
        return { label: t, sub: st.step === n ? 'กำลังทำ' : subs[i], state: st.step === n ? 'now' : st.step > n ? 'ok' : '',
          onclick: st.step > n ? function () { go(n); } : null };
      })));
      ({ 1: stepJds, 2: stepFields, 3: stepPreview })[st.step]();
    }

    // ---------------- 1. JDs ----------------
    function stepJds() {
      var depts = [];
      o.jds.forEach(function (j) { if (j.department && depts.indexOf(j.department) < 0) depts.push(j.department); });
      var shown = o.jds.filter(function (j) { return !st.dept || j.department === st.dept; });
      var count = h('strong.exp-count');
      var next = ui.button('primary', 'เลือกข้อมูล →', function () { go(2); });
      function paintCount() {
        count.textContent = st.chosen.length + ' JD ที่เลือก';
        next.disabled = !st.chosen.length;
      }
      var all = h('input', { type: 'checkbox', 'aria-label': 'เลือกทั้งหมดที่แสดง', checked: shown.every(function (j) { return st.chosen.indexOf(j.id) >= 0; }) ? 'checked' : null,
        onchange: function (e) {
          shown.forEach(function (j) {
            var i = st.chosen.indexOf(j.id);
            if (e.target.checked && i < 0) st.chosen.push(j.id);
            if (!e.target.checked && i >= 0) st.chosen.splice(i, 1);
          });
          if (st.chosen.length > o.max) { st.chosen = st.chosen.slice(0, o.max); ui.toast('ส่งออกได้ครั้งละไม่เกิน ' + o.max + ' JD', 'err'); }
          stepJds();
        } });
      ui.mount(body, h('section.s-card.stack', {},
        h('p.muted', { text: 'ใช้ฉบับล่าสุดของแต่ละ JD · ส่งออกได้ครั้งละไม่เกิน ' + o.max + ' JD · ฟรี ไม่ใช้เครดิต' }),
        depts.length > 1 ? h('div.chips', { role: 'group', 'aria-label': 'กรองตามหน่วยงาน' }, [''].concat(depts).map(function (d) {
          return h('button.chip' + (st.dept === d ? '.on' : ''), { type: 'button', 'aria-pressed': String(st.dept === d), text: d || 'ทุกหน่วยงาน', onclick: function () { st.dept = d; stepJds(); } });
        })) : null,
        h('div.table-wrap', {}, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, all), h('th', { text: 'รหัส' }), h('th', { text: 'ตำแหน่ง' }), h('th', { text: 'หน่วยงาน' }), h('th', { text: 'ระดับ JD' }), h('th', { text: 'Rev.' }), h('th', { text: 'แก้ล่าสุด' }))),
          h('tbody', {}, shown.map(function (j) {
            return h('tr', {},
              h('td', {}, h('input', { type: 'checkbox', 'aria-label': 'เลือก ' + j.title, checked: st.chosen.indexOf(j.id) >= 0 ? 'checked' : null, onchange: function (e) {
                var i = st.chosen.indexOf(j.id);
                if (e.target.checked && i < 0) {
                  if (st.chosen.length >= o.max) { e.target.checked = false; ui.toast('ส่งออกได้ครั้งละไม่เกิน ' + o.max + ' JD', 'err'); return; }
                  st.chosen.push(j.id);
                }
                if (!e.target.checked && i >= 0) st.chosen.splice(i, 1);
                paintCount();
              } })),
              h('td.mono', { text: j.code || '-' }), h('td', { text: j.title }), h('td', { text: j.department || '-' }),
              h('td', {}, ui.tierPill(j.tier, true)), h('td', { text: ui.rev(j.version, j.lang) }), h('td', { text: j.updated }));
          })))),
        h('div.row-between', {}, count, next)));
      paintCount();
    }

    // ---------------- 2. fields ----------------
    function stepFields() {
      var maxTier = Math.max.apply(null, o.jds.filter(function (j) { return st.chosen.indexOf(j.id) >= 0; }).map(function (j) { return TIER_RANK[j.tier] || 0; }));
      function toggle(k, onOff) {
        var i = st.fields.indexOf(k);
        if (onOff && i < 0) st.fields.push(k);
        if (!onOff && i >= 0) st.fields.splice(i, 1);
        st.preset = '';
        stepFields();
      }
      function move(i, d) {
        var j = i + d;
        if (j < 0 || j >= st.fields.length) return;
        var t = st.fields[i]; st.fields[i] = st.fields[j]; st.fields[j] = t;
        st.preset = '';
        stepFields();
      }
      var PICON = { register: 'jds', recruit: 'quest', evaluation: 'scale', all: 'layers' };
      var presets = h('div.s-grid.exp-pick', { role: 'group', 'aria-label': 'ชุดสำเร็จรูป' }, o.presets.map(function (p) {
        return h('button.s-card.band.s-pick' + (st.preset === p.id ? '.on' : ''), { type: 'button', 'aria-pressed': String(st.preset === p.id), onclick: function () {
          st.preset = p.id; st.fields = p.fields.slice(); stepFields();
        } }, h('div.s-top', {}, h('span.s-ico', {}, ui.icon(PICON[p.id] || 'jds')), h('div', {}, h('h3', { text: p.name }), h('p.muted.small', { text: p.desc }))));
      }));
      var groups = h('div.exp-groups', {}, o.groups.map(function (g) {
        var list = o.fields.filter(function (f) { return f.group === g.id; });
        return h('fieldset.exp-group', {}, h('legend', { text: g.name }), list.map(function (f) {
          var lockedAll = (TIER_RANK[f.tier] || 0) > maxTier;
          return h('label.exp-field', {},
            h('input', { type: 'checkbox', checked: st.fields.indexOf(f.key) >= 0 ? 'checked' : null, onchange: function (e) { toggle(f.key, e.target.checked); } }),
            h('span', { text: f.label }),
            f.tier !== 'bronze' ? h('small.exp-tier.' + f.tier, { text: TIER[f.tier], title: lockedAll ? 'JD ที่เลือกยังไม่ถึงระดับนี้ ช่องนี้จะว่าง' : 'JD ระดับต่ำกว่านี้จะเห็นช่องนี้ล็อก' }) : null);
        }));
      }));
      var order = h('ol.exp-order', {}, st.fields.map(function (k, i) {
        return h('li', {}, h('span', { text: FIELD[k].label }),
          h('span.row-tight', {},
            h('button.icon-btn', { type: 'button', 'aria-label': 'เลื่อนขึ้น ' + FIELD[k].label, disabled: i === 0 ? 'disabled' : null, text: '↑', onclick: function () { move(i, -1); } }),
            h('button.icon-btn', { type: 'button', 'aria-label': 'เลื่อนลง ' + FIELD[k].label, disabled: i === st.fields.length - 1 ? 'disabled' : null, text: '↓', onclick: function () { move(i, 1); } }),
            h('button.icon-btn', { type: 'button', 'aria-label': 'เอาออก ' + FIELD[k].label, text: '×', onclick: function () { toggle(k, false); } })));
      }));
      var both = !!(st.sheets.competencies && st.sheets.kpi);
      var next = ui.button('primary', 'ดูตัวอย่างไฟล์ →', function () { remember(st); st.preview = null; st.sheet = 0; go(3); });
      next.disabled = !st.fields.length;
      ui.mount(body, [
        ui.section(1, 'เริ่มจากชุดสำเร็จรูป', 'แล้วติ๊กเพิ่มหรือเอาออกได้ · ระบบจำชุดที่เลือกล่าสุดไว้ให้', presets, { right: null }),
        ui.section(2, 'เลือกข้อมูลและเรียงคอลัมน์', 'ข้อมูลที่ติดป้ายระดับ จะว่างใน JD ที่ยังไม่ถึงระดับนั้น', h('div.exp-fields', {},
          h('section.s-card.stack', {}, h('h3', { text: 'ข้อมูลที่มี' }), groups),
          h('section.s-card.stack.exp-side', {},
            h('h3', { text: 'คอลัมน์ในไฟล์ (' + st.fields.length + ')' }),
            st.fields.length ? order : h('p.muted', { text: 'ยังไม่ได้เลือกข้อมูล' }),
            h('div.stack-tight', {},
              h('span.small.muted', { text: 'ภาษาหัวคอลัมน์' }),
              h('div.chips', { role: 'radiogroup', 'aria-label': 'ภาษาหัวคอลัมน์' }, [['th', 'ภาษาไทย'], ['en', 'English']].map(function (x) {
                return h('button.chip' + (st.lang === x[0] ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(st.lang === x[0]), text: x[1], onclick: function () { st.lang = x[0]; stepFields(); } });
              })),
              h('p.muted.small', { text: 'เนื้อหาในช่องใช้ภาษาของ JD แต่ละฉบับ ไม่ได้แปลให้' }),
              otherLangNote()),
            h('label.exp-field', {}, h('input', { type: 'checkbox', checked: both ? 'checked' : null, onchange: function (e) { st.sheets.competencies = st.sheets.kpi = e.target.checked; } }),
              h('span', { text: 'ชีตสมรรถนะและ KPI แยก (หนึ่งแถวต่อหนึ่งรายการ ใช้ทำ pivot ได้)' })),
            h('label.exp-field', {}, h('input', { type: 'checkbox', checked: st.sheets.structure ? 'checked' : null, onchange: function (e) { st.sheets.structure = e.target.checked; } }),
              h('span', { text: 'ชีต "โครงสร้าง" (ใครรายงานต่อใคร จำนวนคน รวมตำแหน่งที่ยังไม่มี JD)' })),
            h('p.muted.small', { text: 'ชีตแยกมีเฉพาะใน Excel · CSV มีแค่ตารางรายการ JD' }))), { alt: true }),
        h('div.row-between', { style: 'margin-top:20px' }, ui.button('ghost', '← เลือก JD', function () { go(1); }), next)
      ]);
    }

    /** The chosen JDs written in the other language than the headers: a line under the language chips (null when none). */
    function otherLangNote() {
      var byId = {};
      o.jds.forEach(function (j) { byId[j.id] = j; });
      var n = st.chosen.filter(function (id) { return byId[id] && (byId[id].lang || 'th') !== st.lang; }).length;
      if (!n) return null;
      return ui.note('warn', 'JD ที่เลือก ' + n + ' ฉบับเป็น' + (st.lang === 'th' ? 'ภาษาอังกฤษ' : 'ภาษาไทย') + ' เนื้อหาของฉบับนั้นจะเป็น' +
        (st.lang === 'th' ? 'ภาษาอังกฤษ' : 'ภาษาไทย') + ' · ต้องการภาษาเดียวกันทั้งไฟล์ ให้เปลี่ยนภาษา JD ที่หน้า JD ก่อน (1 เครดิต/ฉบับ)');
    }

    /** Before the download: which JDs are in the other language, have locked or empty columns. Links open the JD. */
    function notesBox(r) {
      if (!r.notes) return null;   // older backend: nothing checked, say nothing
      var notes = r.notes;
      if (!notes.length) return ui.note('info', 'ข้อมูลครบทุกช่องใน JD ที่เลือก');
      var other = notes.filter(function (x) { return x.otherLang; }).length;
      var locked = notes.filter(function (x) { return x.locked.length; }).length;
      var empty = notes.filter(function (x) { return x.empty.length; }).length;
      var langName = function (l) { return l === 'en' ? 'ภาษาอังกฤษ' : 'ภาษาไทย'; };
      var lines = [];
      if (other) lines.push('เป็น' + langName(st.lang === 'th' ? 'en' : 'th') + ' ' + other + ' ฉบับ (ไม่ตรงกับภาษาหัวคอลัมน์)');
      if (locked) lines.push('มีช่องที่ล็อกตามระดับ JD ' + locked + ' ฉบับ (อัปเกรด JD แล้วส่งออกใหม่ได้)');
      if (empty) lines.push('มีช่องว่าง ' + empty + ' ฉบับ (ยังไม่ได้ตอบคำถามนั้น หรือ JD ไม่มีหมวดนั้น · เพิ่มคำตอบแล้วสร้าง JD ใหม่ได้)');
      return h('section.note.warn.stack-tight', { role: 'status' },
        h('strong', { text: 'ตรวจก่อนดาวน์โหลด: ' + notes.length + ' จาก ' + r.jdCount + ' JD มีเรื่องที่ควรรู้' }),
        h('ul', {}, lines.map(function (t) { return h('li', { text: t }); })),
        h('details', {}, h('summary', { text: 'ดูรายฉบับ' }),
          h('ul', {}, notes.map(function (x) {
            var bits = [];
            if (x.otherLang) bits.push(langName(x.lang));
            if (x.locked.length) bits.push('ล็อก: ' + x.locked.join(', '));
            if (x.empty.length) bits.push('ว่าง: ' + x.empty.join(', '));
            return h('li', {}, h('a', { href: '#jd/' + x.id, text: (x.code ? x.code + ' ' : '') + x.title }), h('span', { text: ' · ' + bits.join(' · ') }));
          }))));
    }

    // ---------------- 3. preview and download ----------------
    function req() { return { positionIds: st.chosen, fields: st.fields, lang: st.lang, sheets: st.sheets, preset: st.preset }; }
    function stepPreview() {
      if (!st.preview) {
        ui.mount(body, h('section.s-card', {}, h('p.muted', { text: 'กำลังเตรียมตัวอย่าง ' + st.chosen.length + ' JD…' })));
        api.call('jd.export.preview', req()).then(function (r) { st.preview = r; stepPreview(); },
          function (e) { ui.mount(body, [ui.note('err', ui.errorText(e)), h('div.row', {}, ui.button('ghost', '← แก้ข้อมูลที่เลือก', function () { go(2); }))]); });
        return;
      }
      var r = st.preview;
      var sheets = st.format === 'csv' ? r.sheets.slice(0, 1) : r.sheets;
      if (st.sheet >= sheets.length) st.sheet = 0;
      var sh = sheets[st.sheet];
      var dl = ui.button('primary', st.format === 'csv' ? 'ดาวน์โหลด CSV' : 'ดาวน์โหลด Excel', function () {
        if (st.format === 'csv') {
          save(new Blob([csvOf(r.sheets[0])], { type: 'text/csv;charset=utf-8' }), r.fileName + '.csv');
          api.call('jd.export.log', { format: 'csv', jdCount: r.jdCount, fieldCount: st.fields.length, preset: st.preset }).then(null, function () { /* counting only */ });
          ui.toast('ดาวน์โหลดแล้ว');
          return;
        }
        ui.busy(dl, 'กำลังสร้างไฟล์ Excel…', function () {
          return api.call('jd.export.xlsx', req()).then(function (x) {
            var bytes = Uint8Array.from(atob(x.base64), function (c) { return c.charCodeAt(0); });
            save(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), x.fileName);
            ui.toast('ดาวน์โหลดแล้ว');
          });
        }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
      var fmt = h('div.s-grid.g2', { role: 'radiogroup', 'aria-label': 'รูปแบบไฟล์' }, [
        ['xlsx', 'Excel (.xlsx)', 'หลายชีต ตัดบรรทัดในเซลล์ ตรึงหัวตาราง · เปิดใน Excel หรือ Google Sheets'],
        ['csv', 'CSV (UTF-8)', 'ตารางเดียว สำหรับนำเข้า HRIS หรือระบบอื่น · ภาษาไทยไม่เพี้ยน']].map(function (x) {
        return h('button.s-card.band.s-pick' + (st.format === x[0] ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(st.format === x[0]), onclick: function () { st.format = x[0]; remember(st); render(); } },
          h('div.s-top', {}, h('span.s-ico', {}, ui.icon(x[0] === 'csv' ? 'jds' : 'download')), h('div', {}, h('h3', { text: x[1] }), h('p.muted.small', { text: x[2] }))));
      }));
      var MAX_ROWS = 20;
      var cell = function (c) {
        if (c === null) return h('td.exp-locked', { text: st.format === 'csv' ? '' : r.lockedText });
        var t = String(c);
        return h('td', { text: t.length > 220 ? t.slice(0, 220) + '…' : t });
      };
      ui.mount(body, [
        h('section.stack', {}, fmt,
          ui.stats([{ n: r.jdCount, label: 'JD' }, { n: r.sheets[0].header.length, label: 'คอลัมน์' }, { n: sheets.length, label: 'ชีต' }, { n: r.locked, label: 'ช่องที่ล็อกตามระดับ JD' }]),
          notesBox(r),
          r.locked ? h('p.muted.small', { text: 'ช่องที่ล็อกคือหมวดที่ JD ฉบับนั้นยังไม่ถึงระดับ ' + (st.format === 'csv' ? '(ใน CSV ปล่อยว่าง)' : '(ใน Excel เขียนว่า "' + r.lockedText + '")') + ' อัปเกรด JD แล้วส่งออกใหม่ได้' }) : null,
          h('div.row.end', {}, dl)),
        h('section.s-sec.alt.stack', {},
          h('div.row-between', {}, h('h2', { text: 'ตัวอย่าง: ' + r.fileName + (st.format === 'csv' ? '.csv' : '.xlsx') }),
            sh.rows.length > MAX_ROWS ? h('span.small.muted', { text: 'แสดง ' + MAX_ROWS + ' จาก ' + sh.rows.length + ' แถว' }) : null),
          sheets.length > 1 ? h('div.chips', { role: 'tablist', 'aria-label': 'ชีตในไฟล์' }, sheets.map(function (s, i) {
            return h('button.chip' + (i === st.sheet ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(i === st.sheet), text: s.name + ' (' + s.rows.length + ')', onclick: function () { st.sheet = i; stepPreview(); } });
          })) : null,
          h('div.table-wrap.exp-grid', {}, h('table', {},
            h('thead', {}, h('tr', {}, sh.header.map(function (x) { return h('th', { text: x }); }))),
            h('tbody', {}, sh.rows.length ? sh.rows.slice(0, MAX_ROWS).map(function (row) { return h('tr', {}, row.map(cell)); })
              : h('tr', {}, h('td', { colspan: String(sh.header.length), text: 'ไม่มีรายการในชีตนี้' }))))),
          h('p.muted.small', { text: 'ข้อความที่ขึ้นต้นด้วย = + - @ ถูกใส่ \' นำหน้า เพื่อไม่ให้ Excel อ่านเป็นสูตร · ไฟล์ไม่ถูกเก็บไว้ในระบบ' })),
        h('div.row', {}, ui.button('ghost', '← แก้ข้อมูลที่เลือก', function () { go(2); }))
      ]);
    }
  }
})();
