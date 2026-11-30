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
  function groupKey(s) { var m = s.method || {}; return (s.lang || 'th') + '|' + (m.key || '-') + '|' + (m.version || 0) + '|' + (m.levels || 0); }
  function scaleLabel(s) { var m = s.method; return m ? ((m.label && m.label.th) || m.key) + (m.key === 'org' ? ' รุ่น ' + m.version : '') : '–'; }

  window.pages.org = function (view, arg) {
    if (arg === 'scale') { scalePage(view); return; }
    ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('output.orgKinds', {}).then(function (r) { render(r); }, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });

    function render(r) {
      if (!r.kinds.length) { ui.mount(view, [ui.pageHead('ภาพรวมองค์กร', 'รายงานรวมหลายตำแหน่ง'), ui.note('info', 'ฟีเจอร์นี้ยังไม่เปิดให้ใช้')]); return; }
      ui.mount(view, [ui.pageHead('ภาพรวมองค์กร', 'รายงานรวมหลายตำแหน่ง', h('div.row', {}, h('a.btn', { href: '#org/scale', text: 'สเกล Competency ของบริษัท' }))),
        h('p.muted', { text: 'รวมเอกสารของหลายตำแหน่งเป็นรายงานเดียว · อ่านจากเอกสารต้นทางอย่างเดียว ไม่แก้เอกสารเดิม' })].concat(r.kinds.map(kindCard)));
    }

    function kindCard(k) {
      var picked = [];
      var status = h('div');
      // newest first; an older document of the same position is marked, so the latest one is the obvious pick
      k.sources.sort(function (a, b) { return String(b.updated_at).localeCompare(String(a.updated_at)); });
      var seenTitle = {};
      k.sources.forEach(function (s) { s.older = !!seenTitle[s.title]; seenTitle[s.title] = true; });
      var btn = ui.button('primary', 'สร้าง' + k.name + ' · ' + k.credits + ' เครดิต', function () { create(); }, { disabled: true });
      var list = h('div.pick-list');
      function draw() {
        var key = picked.length ? groupKey(k.sources.filter(function (s) { return s.id === picked[0]; })[0]) : null;
        ui.mount(list, k.sources.length ? k.sources.map(function (s) {
          var on = picked.indexOf(s.id) >= 0;
          var fits = !key || groupKey(s) === key;
          var full = !on && picked.length >= k.cap;
          return h('label.pick-row' + (fits && !full ? '' : '.off'), {},
            h('input', { type: 'checkbox', checked: on ? 'checked' : null, disabled: (!fits || full) && !on ? 'disabled' : null, onchange: function (e) {
              if (e.target.checked) picked.push(s.id); else picked = picked.filter(function (x) { return x !== s.id; });
              draw();
            } }),
            h('span.pick-main', {}, h('strong', { text: s.title }), h('small', { text: 'สเกล ' + scaleLabel(s) + ' · ' + (s.lang === 'en' ? 'อังกฤษ' : 'ไทย') + ' · Rev. ' + s.version + ' · ' + when(s.updated_at) }),
              s.older ? h('small.muted', { text: 'ฉบับเก่า · ตำแหน่งนี้มีฉบับที่ใหม่กว่าด้านบน' }) : null),
            h('span.row-tight', {}, !fits ? h('span.small.muted', { text: 'สเกลหรือภาษาไม่ตรงกับที่เลือก' }) : null, h('a.small', { href: '#doc/' + s.id, text: 'เปิด' })));
        }) : h('p.muted', { text: 'ยังไม่มี' + k.fromName + ' · สร้างได้จากหน้า JD แต่ละตำแหน่ง (กล่อง "ต่อยอดจาก JD นี้")' }));
        var n = picked.length;
        ui.mount(status, h('div.pick-status' + (n >= 2 ? '.ok' : '.bad'), {}, h('span', { text: 'เลือกแล้ว ' + n + ' / สูงสุด ' + k.cap + ' ฉบับ' + (n < 2 ? ' · เลือกอย่างน้อย 2 ฉบับ' : '') })));
        btn.disabled = n < 2;
      }
      function create() {
        var body = h('div.stack', {}, h('p', { text: 'รวม ' + picked.length + ' ' + k.fromName + ' เป็น' + k.name + ' · เอกสารต้นทางไม่ถูกแก้' }),
          h('p', {}, 'ใช้ ', h('strong', { text: k.credits + ' เครดิต' }), ' · เหลือ ' + ui.fmtCredits(app.me.credits.balance) + ' เครดิต'),
          h('p.muted.small', { text: 'ถ้าระบบขัดข้องจะคืนเครดิตอัตโนมัติ' }));
        ui.confirmBox('สร้าง' + k.name, body, 'สร้าง · ' + k.credits + ' เครดิต').then(function (yes) {
          if (!yes) return;
          var done = waiting('กำลังรวม' + k.name);
          api.call('output.generate', { kind: k.key, outputIds: picked }).then(function (r) {
            done();
            if (r.running) { ui.toast('รายงานนี้กำลังสร้างอยู่ รอสักครู่แล้วเปิดใหม่'); return; }
            app.refreshMe(); ui.toast('สร้างแล้ว · ใช้ ' + r.charged + ' เครดิต'); app.go('#doc/' + r.output.id);
          }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
        });
      }
      draw();
      return h('section.card.stack', {},
        h('div', {}, h('h2', { text: k.name }), h('p.muted.small', { text: k.desc })),
        k.reports.length ? h('div', {}, h('h3', { text: 'รายงานที่สร้างแล้ว' }), h('ul.plain-list', {}, k.reports.map(function (x) {
          return h('li', {}, h('a', { href: '#doc/' + x.id, text: x.title + ' · Rev. ' + x.version }), h('span.small.muted', { text: ' · ' + when(x.updated_at) }));
        }))) : null,
        h('h3', { text: 'เลือก' + k.fromName + 'ที่จะรวม' }), status, list, h('div.row.end', {}, btn));
    }
  };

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
      ui.mount(view, [ui.pageHead('ภาพรวมองค์กร', 'สเกล Competency ของบริษัท', h('a.btn', { href: '#org', text: 'กลับ' })),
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
