/* pages-doc.js – documents made from a finished JD (backend Outputs.js): #doc/<id> (latest) or #doc/<id>/<rev> (read only).
   Also outputsCard(): the "ต่อยอดจาก JD นี้" box on the JD page. Sections are drawn from their schema, so a new kind needs no code here. */
(function () {
  var h = ui.h;

  function modal(title, body, foot) {
    var back = h('div.modal-back', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: function (e) { if (e.target === back) back.remove(); } });
    var close = function () { back.remove(); };
    back.appendChild(h('div.modal.wide-modal.doc-modal', {}, h('div.row-between', {}, h('h2', { text: title }), ui.button('ghost.small-btn', 'ปิด', close)), body, foot ? foot(close) : null));
    document.body.appendChild(back);
    return close;
  }
  function waiting(title) {
    var back = h('div.modal-back', { role: 'alertdialog', 'aria-label': title },
      h('div.modal.center', {}, h('div.spinner', { 'aria-hidden': 'true' }), h('h2', { text: title }), h('p.muted.small', { text: 'ใช้เวลาราว 1–2 นาที อย่าเพิ่งปิดหน้านี้' })));
    document.body.appendChild(back);
    return function () { back.remove(); };
  }
  function download(r) {
    var bytes = Uint8Array.from(atob(r.docxBase64), function (c) { return c.charCodeAt(0); });
    var url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    var a = h('a', { href: url, download: r.fileName });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); }
  function label(schema, k, lang) { var p = schema.items.properties[k]; return (p.title && (p.title[lang] || p.title.th)) || k; }

  // ---------------- weights that must add up to sec.total (backend Outputs.js checks it too) ----------------
  function numKeys(schema) { return Object.keys(schema.properties || {}).filter(function (k) { var t = schema.properties[k].type; return t === 'integer' || t === 'number'; }); }
  function weights(sec, value) {
    if (!sec.total) return null;
    if (sec.schema.type === 'array') return (value || []).map(function (it) { return Number(it[sec.weightField]) || 0; });
    return numKeys(sec.schema).map(function (k) { return Number((value || {})[k]) || 0; });
  }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  /** Same proportions, whole numbers, exactly total (largest remainder); all zero → equal shares. Same as Outputs.balance_. */
  function balance(nums, total) {
    if (!nums.length) return [];
    var s0 = nums.reduce(function (a, b) { return a + Math.max(0, b); }, 0);
    var raw = nums.map(function (n) { return s0 > 0 ? Math.max(0, n) * total / s0 : total / nums.length; });
    var out = raw.map(Math.floor);
    var left = total - sum(out);
    raw.map(function (r, i) { return { i: i, f: r - Math.floor(r) }; }).sort(function (a, b) { return b.f - a.f || a.i - b.i; })
      .slice(0, left).forEach(function (x) { out[x.i]++; });
    return out;
  }
  function withWeights(sec, value, nums) {
    if (sec.schema.type === 'array') return value.map(function (it, i) { var o = Object.assign({}, it); o[sec.weightField] = nums[i]; return o; });
    var o = Object.assign({}, value);
    numKeys(sec.schema).forEach(function (k, i) { o[k] = nums[i]; });
    return o;
  }
  function totalLine(sec, value) {
    var w = weights(sec, value);
    if (!w || sec.schema.type !== 'array') return null;
    var t = sum(w);
    return h('p.small.doc-total' + (t === sec.total ? '' : '.bad'), { text: 'รวมน้ำหนัก ' + t + '%' + (t === sec.total ? '' : ' · ต้องรวมเป็น ' + sec.total + '%') });
  }

  /** Text of one field: several lines become a bullet list (the AI puts one point per line); 3–5 never breaks at the dash. */
  function lines(x) { return String(x === '' || x === undefined || x === null ? '-' : x).replace(/(\d)\s*[–-]\s*(\d)/g, '$1\u2060–\u2060$2'); }
  function textBlock(x) {
    var ls = lines(x).split('\n').map(function (l) { return l.replace(/^\s*(?:[•·\-*–]|\d+[.)])\s*/, '').trim(); }).filter(Boolean);
    return ls.length > 1 ? h('ul.doc-bullets', {}, ls.map(function (l) { return h('li', { text: l }); })) : h('span', { text: ls[0] || '-' });
  }

  // ---------------- showing a section from its schema ----------------
  function show(sec, value, lang) {
    var s = sec.schema;
    if (s.type === 'string') return h('p.doc-text', { text: lines(value) });
    if (s.type === 'object') {
      return h('dl.doc-dl', {}, Object.keys(s.properties).map(function (k) {
        var p = s.properties[k], num = p.type === 'integer' || p.type === 'number';
        return [h('dt', { text: (p.title && (p.title[lang] || p.title.th)) || k }), h('dd', {}, h('strong', { text: String((value || {})[k]) + (num && sec.total ? '%' : '') }))];
      }));
    }
    if (s.type !== 'array') return h('p', { text: String(value) });
    if (!value || !value.length) return h('p.muted', { text: '-' });
    if (s.items.type !== 'object') return h('ol.jd-list', {}, value.map(function (x) { return h('li', { text: x }); }));
    var keys = Object.keys(s.items.properties);
    if (sec.layout === 'cards') {
      return h('div.doc-items', {}, value.map(function (it, i) {
        return h('div.doc-item', {},
          h('div.doc-item-head', {}, h('span.doc-no', { text: String(i + 1) }), h('strong', { text: String(it[keys[0]] || '-') }),
            it.type ? h('span.pill', { text: it.type }) : null),
          h('dl.doc-dl', {}, keys.slice(1).filter(function (k) { return k !== 'type'; }).map(function (k) {
            return [h('dt', { text: label(s, k, lang) }), h('dd', {}, textBlock(it[k]))];
          })));
      }));
    }
    return h('div.table-wrap', {}, h('table.doc-table', {},
      h('thead', {}, h('tr', {}, keys.map(function (k) { return h('th', { text: label(s, k, lang) }); }))),
      h('tbody', {}, value.map(function (it) { return h('tr', {}, keys.map(function (k) { return h('td', {}, textBlock(it[k])); })); }))));
  }

  // ---------------- editing a section from its schema → {el, value()} ----------------
  function area(value, aria, onInput) {
    var t = h('textarea.grow', { rows: 2, 'aria-label': aria, oninput: function () { fit(); if (onInput) onInput(); } });
    t.value = value === undefined || value === null ? '' : String(value);
    function fit() { t.style.height = 'auto'; t.style.height = Math.min(600, t.scrollHeight + 2) + 'px'; }
    setTimeout(fit, 0);
    return t;
  }
  function blank(schema) {
    if (schema.type === 'object') { var o = {}; Object.keys(schema.properties).forEach(function (k) { o[k] = blank(schema.properties[k]); }); return o; }
    return schema.type === 'integer' || schema.type === 'number' ? 0 : '';
  }
  function editor(sec, value, lang) {
    var s = sec.schema;
    if (s.type === 'string') { var t = area(value, sec.title.th); return { el: t, value: function () { return t.value; } }; }
    var totalBox = h('div.row.doc-total-row');
    var api_ = { value: null };
    function refreshTotal() {
      if (!sec.total) return;
      var w = weights(sec, api_.value()), t = sum(w);
      ui.mount(totalBox, [h('span.doc-total' + (t === sec.total ? '' : '.bad'), { text: 'รวม ' + t + '%' + (t === sec.total ? ' ✓' : t < sec.total ? ' · ขาดอีก ' + (sec.total - t) + '%' : ' · เกิน ' + (t - sec.total) + '%') }),
        t === sec.total || !w.length ? null : ui.button('small-btn', 'เกลี่ยให้ครบ ' + sec.total + '%', function () { setWeights(balance(w, sec.total)); }),
        h('span.small.muted', { text: 'น้ำหนักกำหนดเองได้ตามงาน ไม่ใช้เครดิต · ต้องรวมเป็น ' + sec.total + '% จึงบันทึกได้' })]);
    }
    var setWeights;
    if (s.type === 'object') {
      var inputs = {};
      var rows = Object.keys(s.properties).map(function (k) {
        var p = s.properties[k], num = p.type === 'integer' || p.type === 'number';
        var input = num ? h('input', { type: 'number', min: p.minimum, max: p.maximum, value: String((value || {})[k]), oninput: function () {
          // a split of two numbers (e.g. results / behaviours): the other one follows, so they always add up
          var nk = numKeys(s);
          if (sec.total && nk.length === 2) { var other = inputs[nk[0] === k ? nk[1] : nk[0]].el; other.value = String(Math.max(0, sec.total - (Number(input.value) || 0))); }
          refreshTotal();
        } }) : area((value || {})[k], k);
        inputs[k] = { el: input, num: num };
        return h('label.field.doc-field', {}, h('span', { text: (p.title && (p.title[lang] || p.title.th)) || k }), input);
      });
      api_.value = function () { var o = {}; Object.keys(inputs).forEach(function (k) { o[k] = inputs[k].num ? Number(inputs[k].el.value) : inputs[k].el.value; }); return o; };
      setWeights = function (nums) { numKeys(s).forEach(function (k, i) { inputs[k].el.value = String(nums[i]); }); refreshTotal(); };
      refreshTotal();
      return { el: h('div.stack', {}, h('div.doc-edit-fields', {}, rows), totalBox), value: api_.value };
    }
    var items = JSON.parse(JSON.stringify(value || []));
    var box = h('div.doc-edit-list');
    var getters = [], weightInputs = [];
    function draw() {
      getters = []; weightInputs = [];
      ui.mount(box, items.map(function (it, i) {
        var row;
        if (s.items.type !== 'object') {
          var t = area(it, 'ข้อ ' + (i + 1));
          getters.push(function () { return t.value; });
          row = t;
        } else {
          var fields = Object.keys(s.items.properties).map(function (k) {
            var p = s.items.properties[k];
            var input = p.type === 'integer' || p.type === 'number'
              ? h('input', { type: 'number', min: p.minimum, max: p.maximum, value: String(it[k] === undefined ? 0 : it[k]), oninput: refreshTotal })
              : area(it[k], label(s, k, lang));
            if (k === sec.weightField) weightInputs.push(input);
            return { k: k, el: h('label.field.doc-field', {}, h('span', { text: label(s, k, lang) }), input), input: input, num: p.type !== 'string' };
          });
          getters.push(function () { var o = {}; fields.forEach(function (f) { o[f.k] = f.num ? Number(f.input.value) : f.input.value; }); return o; });
          row = h('div.doc-edit-fields', {}, fields.map(function (f) { return f.el; }));
        }
        return h('fieldset.doc-edit-item', {}, h('legend', { text: 'ข้อ ' + (i + 1) }), row,
          ui.button('ghost.small-btn.danger', 'ลบข้อนี้', function () { collect(); items.splice(i, 1); draw(); }, { icon: 'trash' }));
      }));
      refreshTotal();
    }
    function collect() { items = getters.map(function (g) { return g(); }); }
    api_.value = function () { collect(); return items; };
    setWeights = function (nums) { weightInputs.forEach(function (inp, i) { inp.value = String(nums[i]); }); refreshTotal(); };
    draw();
    var add = ui.button('small-btn', 'เพิ่มข้อ', function () { collect(); items.push(blank(s.items)); draw(); }, { icon: 'plus' });
    return { el: h('div.stack', {}, box, h('div.row', {}, add), totalBox), value: api_.value };
  }

  // ---------------- #doc/<id>[/<rev>] ----------------
  window.pages.doc = function (view, arg) {
    var id = String(arg || '').split('/')[0];
    var rev = Number(String(arg || '').split('/')[1]) || 0;
    if (!id) { app.go('#jds'); return; }
    ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
    load();
    function load() {
      return api.call('output.get', rev ? { id: id, version: rev } : { id: id }).then(render, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
    }

    function render(d) {
      var o = d.output, c = d.content, lang = c.lang === 'en' ? 'en' : 'th';
      var editable = d.latest;
      var src = o.source || {};
      var editing = null;   // section key open for editing (one at a time)
      app.leaveGuard = null;

      var actions = h('div.row', {},
        ui.button('', 'กลับไปที่ JD', function () { app.go('#jd/' + src.positionId); }),
        wordBtn(),
        ui.button('', 'ประวัติ · ' + d.versions.length + ' Rev.', history, { icon: 'history' }),
        editable ? ui.button('', lang === 'en' ? 'เปลี่ยนเป็นภาษาไทย' : 'เปลี่ยนเป็นภาษาอังกฤษ', changeLang, { icon: 'globe' }) : null);

      var secs = h('div.stack');
      function drawSections() {
        ui.mount(secs, d.sections.map(function (sec, i) { return sectionCard(sec, i); }));
      }
      function sectionCard(sec, i) {
        var title = sec.title[lang] || sec.title.th;
        var card = h('section.card.doc-sec', { id: 'sec-' + sec.key });
        if (editing === sec.key) {
          var ed = editor(sec, c.sections[sec.key], lang);
          app.leaveGuard = function () { return true; };
          var saveBtn = ui.button('primary', 'บันทึกเป็น Rev. ' + (d.version + 1), function () {
            ui.busy(saveBtn, 'กำลังบันทึก…', function () {
              var ch = {}; ch[sec.key] = ed.value();
              return api.call('output.save', { id: id, version: d.version, sections: ch }).then(function (r) {
                app.leaveGuard = null; editing = null; ui.toast('บันทึกแล้ว เป็น Rev. ' + r.version); render(r);
              });
            }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
          });
          ui.mount(card, [h('h2', { text: (i + 1) + '. ' + title }), ed.el,
            h('div.row.end', {}, ui.button('ghost', 'ยกเลิก', function () { app.leaveGuard = null; editing = null; drawSections(); }), saveBtn)]);
          return card;
        }
        ui.mount(card, [
          h('div.row-between', {}, h('h2', { text: (i + 1) + '. ' + title }),
            editable && !editing ? h('div.row-tight', {},
              ui.button('ghost.small-btn', 'แก้', function () { editing = sec.key; drawSections(); }, { icon: 'edit' }),
              sec.aiEdit ? ui.button('ghost.small-btn.ai-btn', 'AI ช่วยแก้', function () { aiEdit(sec); }, { icon: 'ai' }) : null) : null),
          show(sec, c.sections[sec.key], lang), totalLine(sec, c.sections[sec.key])]);
        return card;
      }

      function aiEdit(sec) {
        var value = c.sections[sec.key];
        var isList = Array.isArray(value) && value.length;
        var target = h('select', { 'aria-label': 'ส่วนที่จะให้ AI แก้' },
          h('option', { value: '', text: 'ทั้งหมวด' }),
          isList ? value.map(function (it, i) {
            var first = typeof it === 'object' ? it[Object.keys(it)[0]] : it;
            return h('option', { value: String(i), text: 'ข้อ ' + (i + 1) + ' · ' + String(first).slice(0, 40) });
          }) : null);
        var instr = area('', 'อยากให้แก้อย่างไร');
        instr.placeholder = 'เช่น ใช้ภาษาที่ง่ายขึ้น / เพิ่มคำถามเรื่องการทำงานเป็นกะ / ปรับน้ำหนักให้ KPI ยอดขายมากขึ้น';
        var cost = d.freeAiEdits ? 'ฟรี (เหลือ ' + d.freeAiEdits + ' ครั้งในเอกสารนี้)' : 'ทีละข้อ ' + d.editCosts.item + ' · ทั้งหมวด ' + d.editCosts.section + ' เครดิต';
        var out = h('div');
        var body = h('div.stack', {},
          isList ? h('label.field', {}, h('span', { text: 'ให้แก้ส่วนไหน' }), target) : null,
          h('label.field', {}, h('span', { text: 'บอก AI ว่าอยากให้แก้อย่างไร' }), instr),
          h('p.small.muted', { text: 'ค่าใช้: ' + cost + ' · AI เสนอให้ดูก่อน ยังไม่บันทึกจนกว่าคุณกดใช้' }), out);
        var close = modal('AI ช่วยแก้ · ' + (sec.title[lang] || sec.title.th), body, function (close) {
          var go = ui.button('ai-go', 'ให้ AI เสนอ', function () {
            ui.busy(go, 'AI กำลังเขียน…', function () {
              var p = { id: id, version: d.version, sectionKey: sec.key, instruction: instr.value };
              if (isList && target.value !== '') p.itemIndex = Number(target.value);
              return api.call('output.aiEdit', p).then(function (r) {
                app.refreshMe();
                var sub = r.scope === 'item' ? { key: sec.key, title: sec.title, schema: { type: 'array', items: sec.schema.items }, layout: sec.layout } : sec;
                ui.mount(out, h('div.stack.doc-proposal', {}, h('strong', { text: 'ข้อเสนอของ AI' + (r.charged ? ' · ใช้ ' + r.charged + ' เครดิต' : ' · ฟรี') }),
                  show(sub, r.scope === 'item' ? [r.proposal] : r.proposal, lang),
                  h('div.row.end', {},
                    ui.button('ghost', 'ไม่ใช้', function () { api.call('output.reject', { id: id, editId: r.editId }).catch(function () {}); close(); }),
                    ui.button('primary', 'ใช้ข้อเสนอนี้', function () {
                      var next = r.scope === 'item' ? value.slice() : r.proposal;
                      if (r.scope === 'item') next[r.itemIndex] = r.proposal;
                      var w = weights(sec, next);
                      if (w && w.length && sum(w) !== sec.total) {
                        var fixed = withWeights(sec, next, balance(w, sec.total));
                        ui.confirmBox('น้ำหนักรวมไม่ครบ ' + sec.total + '%', 'ข้อเสนอนี้ทำให้น้ำหนักรวมเป็น ' + sum(w) + '% ระบบจะเกลี่ยตามสัดส่วนเป็น ' +
                          weights(sec, fixed).join(' / ') + ' แล้วบันทึก (แก้เองต่อได้ภายหลัง ฟรี)', 'เกลี่ยแล้วบันทึก').then(function (yes) { if (yes) { next = fixed; useIt(); } });
                        return;
                      }
                      useIt();
                      function useIt() {
                      var ch = {}; ch[sec.key] = next;
                      api.call('output.save', { id: id, version: d.version, sections: ch, aiEditId: r.editId, note: 'AI: ' + instr.value.slice(0, 80) }).then(function (s) {
                        close(); ui.toast('บันทึกแล้ว เป็น Rev. ' + s.version); render(s);
                      }, function (e) { ui.toast(ui.errorText(e), 'err'); });
                      }
                    }))));
              });
            }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
          });
          return h('div.row.end', {}, go);
        });
        return close;
      }

      function wordBtn() {
        var b = ui.button('go', 'ดาวน์โหลด Word', function () {
          ui.busy(b, 'กำลังเตรียมไฟล์…', function () { return api.call('output.exportDocx', { id: id, version: d.version }).then(download); })
            .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        }, { icon: 'download' });
        return b;
      }

      function history() {
        modal('ประวัติเวอร์ชัน · ' + o.name, h('div.rev-list', {}, d.versions.map(function (r, i) {
          return h('div.rev-row' + (r.version === d.version ? '.on' : ''), {},
            h('div', {}, h('div.row-tight', {}, h('strong.mono', { text: 'Rev. ' + r.version }), h('span.pill', { text: r.lang === 'en' ? 'EN' : 'TH' }),
              i === 0 ? h('span.pill', { text: 'ล่าสุด' }) : null),
              h('div.small', { text: r.note || '' }), h('div.small.muted', { text: when(r.created_at) + (r.by ? ' · ' + r.by : '') })),
            r.version === d.version ? null : h('a.btn.small-btn', { href: i === 0 ? '#doc/' + id : '#doc/' + id + '/' + r.version, text: 'เปิดดู',
              onclick: function () { document.querySelectorAll('.modal-back').forEach(function (m) { m.remove(); }); } }));
        })));
      }

      function changeLang() {
        var to = lang === 'en' ? 'th' : 'en', toName = to === 'en' ? 'ภาษาอังกฤษ' : 'ภาษาไทย';
        var body = h('div.stack', {},
          h('p', { text: 'AI เขียนเอกสารนี้ใหม่เป็น' + toName + 'ทุกหมวด รวมส่วนที่คุณแก้ไว้ โครงเดิมไม่เปลี่ยน' }),
          h('p', { text: 'ได้เป็น Rev. ' + (d.version + 1) + ' ฉบับเดิมยังอยู่ในประวัติ · JD ไม่ถูกแตะ' }),
          h('p', {}, 'ใช้ ', h('strong', { text: d.editCosts.translate + ' เครดิต' }), ' · เหลือ ' + ui.fmtCredits(app.me.credits.balance) + ' เครดิต'));
        ui.confirmBox('เปลี่ยนเป็น' + toName, body, 'เปลี่ยนภาษา · ' + d.editCosts.translate + ' เครดิต').then(function (yes) {
          if (!yes) return;
          var done = waiting('กำลังเขียนเป็น' + toName);
          api.call('output.translate', { id: id, version: d.version, lang: to }).then(function (r) {
            done(); app.refreshMe(); ui.toast('เปลี่ยนเป็น' + toName + 'แล้ว เป็น Rev. ' + r.version); render(r);
          }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
        });
      }

      drawSections();
      ui.mount(view, [
        ui.pageHead((lang === 'en' ? o.name.replace(/^.*\((.*)\)$/, '$1') : o.name) + ' · Rev. ' + d.version, o.title, actions),
        h('p.muted.small', {}, 'ทำจาก ', h('a', { href: '#jd/' + src.positionId + '/' + src.version, text: 'JD Rev. ' + src.version }),
          ' · JD ไม่ถูกแก้ไขจากเอกสารนี้'),
        o.jdNewer ? ui.note('info', 'JD ของตำแหน่งนี้มี Rev. ใหม่กว่าที่ใช้ทำเอกสารนี้แล้ว ถ้าต้องการให้ตรงกับ JD ล่าสุด สร้างเอกสารใหม่ได้จากหน้า JD (1 เครดิต) ฉบับนี้ยังอยู่') : null,
        !d.latest ? ui.note('warn', 'กำลังดู Rev. ' + d.version + ' (ฉบับเก่า อ่านอย่างเดียว)') : null,
        editable ? h('div.edit-help', {}, h('strong', { text: 'แก้ได้ทุกหมวด' }),
          h('span', { text: 'กด "แก้" แล้วพิมพ์ได้เลย (ฟรี) · หรือ "AI ช่วยแก้" ฟรี เหลือ ' + d.freeAiEdits + ' ครั้งในเอกสารนี้ จากนั้นทีละข้อ ' + d.editCosts.item +
            ' / ทั้งหมวด ' + d.editCosts.section + ' เครดิต · ทุกการบันทึกเป็น Rev. ใหม่' })) : null,
        secs]);
    }
  };

  // ---------------- the box on the JD page ----------------
  /** v = jd.get result; resolves to a card, or null when nothing is switched on for this user. */
  window.outputsCard = function (positionId, v) {
    var slot = h('div');
    if (!app.me.outputs) return slot;   // switched off: no extra call on every JD page
    api.call('output.kinds', { positionId: positionId, version: v.version }).then(function (k) {
      if (!k.kinds.length) return;
      ui.mount(slot, h('section.card.out-card', { 'aria-labelledby': 'out-h' },
        h('div', {}, h('span.eyebrow', { text: 'ต่อยอดจาก JD นี้ · Rev. ' + k.jdVersion }), h('h2', { id: 'out-h', text: 'ใช้ JD นี้ทำเอกสาร HR ต่อ' }),
          h('p.muted.small', { text: 'อ่านจาก JD อย่างเดียว ไม่แก้ JD · เอกสารละ 1 เครดิต แก้ต่อเองได้ฟรี' })),
        h('div.out-tiles', {}, k.kinds.map(function (x) {
          var made = x.made && x.made.length;
          return h('div.out-tile' + (x.can ? '' : '.disabled'), {},
            h('strong', { text: x.name }), h('span.small', { text: x.desc }),
            !x.can ? h('span.small.muted', { text: x.reason }) : h('div.row-tight', {},
              made ? h('a.btn.small-btn', { href: '#doc/' + x.made[x.made.length - 1], text: 'เปิด' }) : null,
              ui.button(made ? 'ghost.small-btn' : 'primary.small-btn', (made ? 'สร้างใหม่' : 'สร้าง') + ' · ' + x.credits + ' เครดิต', function () { create(x, k); })));
        }))));
    }, function () { /* the box is optional */ });

    function create(x, k) {
      var lang = k.jdLang === 'en' ? 'en' : 'th';
      var pick = function (val, text) {
        return h('label.option' + (val === lang ? '.on' : ''), {}, h('input', { type: 'radio', name: 'out-lang', value: val, checked: val === lang ? 'checked' : null,
          onchange: function () { lang = val; document.querySelectorAll('[name=out-lang]').forEach(function (r) { r.parentNode.classList.toggle('on', r.checked); }); } }), ' ' + text);
      };
      var body = h('div.stack', {},
        h('p', { text: 'AI อ่าน JD Rev. ' + k.jdVersion + ' แล้วเขียน' + x.name + ' · JD ไม่ถูกแก้' }),
        h('div', {}, h('span.small', { text: 'ภาษาของเอกสาร' }), h('div.row', {}, pick('th', 'ไทย'), pick('en', 'อังกฤษ'))),
        h('p', {}, 'ใช้ ', h('strong', { text: x.credits + ' เครดิต' }), ' · เหลือ ' + ui.fmtCredits(app.me.credits.balance) + ' เครดิต'),
        h('p.muted.small', { text: 'ใช้เวลาราว 1–2 นาที ถ้าระบบขัดข้องจะคืนเครดิตอัตโนมัติ' }));
      ui.confirmBox('สร้าง' + x.name, body, 'สร้าง · ' + x.credits + ' เครดิต').then(function (yes) {
        if (!yes) return;
        var done = waiting('กำลังเขียน' + x.name);
        api.call('output.generate', { kind: x.key, positionId: positionId, version: k.jdVersion, lang: lang }).then(function (r) {
          done();
          if (r.running) { ui.toast('เอกสารนี้กำลังสร้างอยู่ รอสักครู่แล้วเปิดใหม่'); return; }
          app.refreshMe();
          ui.toast('สร้างแล้ว · ใช้ ' + r.charged + ' เครดิต');
          app.go('#doc/' + r.output.id);
        }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
      });
    }
    return slot;
  };
})();
