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
  /** Indexes of the items that count: all, or those ticked in sec.pickField (e.g. "in the form"). */
  function counted(sec, value) { var out = []; (value || []).forEach(function (it, i) { if (!sec.pickField || it[sec.pickField]) out.push(i); }); return out; }
  function weights(sec, value) {
    if (!sec.total) return null;
    if (sec.schema.type === 'array') return counted(sec, value).map(function (i) { return Number(value[i][sec.weightField]) || 0; });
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
    if (sec.schema.type === 'array') {
      var idx = counted(sec, value);
      return value.map(function (it, i) { var o = Object.assign({}, it); var at = idx.indexOf(i); if (at >= 0) o[sec.weightField] = nums[at]; return o; });
    }
    var o = Object.assign({}, value);
    numKeys(sec.schema).forEach(function (k, i) { o[k] = nums[i]; });
    return o;
  }
  function totalLine(sec, value) {
    var w = weights(sec, value);
    if (!w || sec.schema.type !== 'array') return null;
    var t = sum(w);
    if (!w.length) return null;
    return h('p.small.doc-total' + (t === sec.total ? '' : '.bad'), { text: 'รวมน้ำหนัก ' + t + '%' + (sec.pickField ? ' (เฉพาะที่อยู่ในแบบฟอร์ม)' : '') + (t === sec.total ? '' : ' · ต้องรวมเป็น ' + sec.total + '%') });
  }

  /** Text of one field: several lines become a bullet list (the AI puts one point per line); 3–5 never breaks at the dash. */
  function lines(x) { return String(x === '' || x === undefined || x === null ? '-' : x).replace(/(\d)\s*[–-]\s*(\d)/g, '$1\u2060–\u2060$2'); }
  var LEVEL_HEAD = /^[1-6]\s+\S/;   // "3 ชำนาญ": a level head, the lines under it are its behaviours (same rule as Word)
  function textBlock(x) {
    var raw = lines(x).split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (raw.some(function (l) { return LEVEL_HEAD.test(l); }) && raw.some(function (l) { return !LEVEL_HEAD.test(l); })) {
      var groups = [], cur = null;
      raw.forEach(function (l) {
        if (LEVEL_HEAD.test(l)) { cur = { head: l, items: [] }; groups.push(cur); }
        else { if (!cur) { cur = { head: '', items: [] }; groups.push(cur); } cur.items.push(l.replace(/^\s*(?:[•·\-*–])\s*/, '')); }
      });
      // levels should have the same number of behaviours: mark a level that has fewer than the most common count
      var counts = groups.map(function (g) { return g.items.length; });
      var most = counts.slice().sort(function (a, b) { return counts.filter(function (x) { return x === b; }).length - counts.filter(function (x) { return x === a; }).length || b - a; })[0];
      return h('div.doc-groups', {}, groups.map(function (g) {
        return h('div', {}, g.head ? h('strong.doc-group-head', {}, g.head, g.items.length < most ? h('span.doc-short', { text: ' · มี ' + g.items.length + ' ข้อ (ระดับอื่นมี ' + most + ')' }) : null) : null,
          g.items.length ? h('ul.doc-bullets', {}, g.items.map(function (t) { return h('li', { text: t }); })) : null);
      }));
    }
    var ls = raw.map(function (l) { return l.replace(/^\s*(?:[•·\-*–]|\d+[.)])\s*/, '').trim(); }).filter(Boolean);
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
    var props = s.items.properties;
    var keys = Object.keys(props).filter(function (k) { return props[k].type !== 'boolean'; });
    var recKey = Object.keys(props).filter(function (k) { return props[k].role === 'recommended'; })[0];
    function pickTag(it) {
      if (!sec.pickField) return null;
      var on = !!it[sec.pickField], t = ((props[sec.pickField] || {}).title || {}).th || '';
      return on ? h('span.pill.doc-in', { text: '✓ ' + t }) : h('span.small.muted', { text: 'ยังไม่' + t });
    }
    if (sec.layout === 'cards') {
      return h('div.doc-items', {}, value.map(function (it, i) {
        return h('div.doc-item' + (sec.pickField && !it[sec.pickField] ? '.doc-out' : ''), {},
          h('div.doc-item-head', {}, h('span.doc-no', { text: String(i + 1) }), h('strong', { text: String(it[keys[0]] || '-') }),
            it.type ? h('span.pill', { text: it.type }) : null, recKey && it[recKey] ? h('span.rec-tag', { text: 'แนะนำ' }) : null, pickTag(it)),
          h('dl.doc-dl', {}, keys.slice(1).filter(function (k) { return k !== 'type'; }).map(function (k) {
            return [h('dt', { text: label(s, k, lang) }), h('dd', {}, textBlock(it[k]))];
          })));
      }));
    }
    return h('div.table-wrap', {}, h('table.doc-table', {},
      h('thead', {}, h('tr', {}, keys.map(function (k) { return h('th', { text: label(s, k, lang) }); }))),
      h('tbody', {}, value.map(function (it) { return h('tr', {}, keys.map(function (k) { return h('td', {}, textBlock(it[k])); })); }))));
    // (tables never carry ticks: kinds with ticks use cards)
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
    return schema.type === 'integer' || schema.type === 'number' ? 0 : schema.type === 'boolean' ? false : '';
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
          // a split where only one other number is in use (e.g. results / behaviours, Part 3 at 0): that one follows, so they always add up
          if (sec.total) {
            var others = numKeys(s).filter(function (x) { return x !== k && Number(inputs[x].el.value) > 0; });
            var zeros = numKeys(s).filter(function (x) { return x !== k && others.indexOf(x) < 0; });
            if (others.length === 1 && zeros.every(function (x) { return !Number(inputs[x].el.value); })) inputs[others[0]].el.value = String(Math.max(0, sec.total - (Number(input.value) || 0)));
          }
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
    var getters = [], weightInputs = [], pickInputs = [];
    /** A newly ticked item without a weight gets an average share, so the form never shows 0%; the total then says what to fix. */
    function gaveShare(i) {
      if (!sec.total || !pickInputs[i] || !pickInputs[i].checked || !weightInputs[i] || Number(weightInputs[i].value)) return;
      var n = pickInputs.filter(function (x) { return x && x.checked; }).length;
      weightInputs[i].value = String(Math.round(sec.total / Math.max(1, n)));
    }
    function draw() {
      getters = []; weightInputs = []; pickInputs = [];
      ui.mount(box, items.map(function (it, i) {
        var row;
        if (s.items.type !== 'object') {
          var t = area(it, 'ข้อ ' + (i + 1));
          getters.push(function () { return t.value; });
          row = t;
        } else {
          var fields = Object.keys(s.items.properties).map(function (k) {
            var p = s.items.properties[k];
            var input = p.type === 'boolean'
              ? h('input', { type: 'checkbox', checked: it[k] ? 'checked' : null, onchange: function () { if (k === sec.pickField) gaveShare(i); refreshTotal(); } })
              : p.type === 'integer' || p.type === 'number'
                ? h('input', { type: 'number', min: p.minimum, max: p.maximum, value: String(it[k] === undefined ? 0 : it[k]), oninput: refreshTotal })
                : area(it[k], label(s, k, lang));
            if (k === sec.weightField) weightInputs[i] = input;
            if (k === sec.pickField) pickInputs[i] = input;
            return { k: k, el: h('label.field.doc-field' + (p.type === 'boolean' ? '.doc-check' : ''), {}, h('span', { text: label(s, k, lang) }), input), input: input, type: p.type };
          });
          getters.push(function () { var o = {}; fields.forEach(function (f) { o[f.k] = f.type === 'boolean' ? f.input.checked : f.type === 'string' ? f.input.value : Number(f.input.value); }); return o; });
          row = h('div.doc-edit-fields', {}, fields.map(function (f) { return f.el; }));
        }
        return h('fieldset.doc-edit-item', {}, h('legend', { text: 'ข้อ ' + (i + 1) }), row,
          ui.button('ghost.small-btn.danger', 'ลบข้อนี้', function () { collect(); items.splice(i, 1); draw(); }, { icon: 'trash' }));
      }));
      refreshTotal();
    }
    function collect() { items = getters.map(function (g) { return g(); }); }
    api_.value = function () { collect(); return items; };
    setWeights = function (nums) { counted(sec, api_.value()).forEach(function (i, j) { if (weightInputs[i]) weightInputs[i].value = String(nums[j]); }); refreshTotal(); };
    draw();
    var add = ui.button('small-btn', 'เพิ่มข้อ', function () { collect(); items.push(blank(s.items)); draw(); }, { icon: 'plus' });
    return { el: h('div.stack', {}, box, h('div.row', {}, add), totalBox), value: api_.value };
  }

  // ---------------- picking what goes into the form + weights, without opening every text → {el, value()} ----------------
  /** warn(items) → [{ok, text}] extra lines for this kind (time, topics without questions, Core taken out …). */
  function picker(sec, value, lang, warn) {
    var s = sec.schema, props = s.items.properties;
    var keys = Object.keys(props).filter(function (k) { return props[k].type === 'string'; });
    var recKey = Object.keys(props).filter(function (k) { return props[k].role === 'recommended'; })[0];
    var items = JSON.parse(JSON.stringify(value || []));
    var box = h('div.pick-list'), status = h('div.stack-tight');
    function total() { var w = weights(sec, items); return w ? sum(w) : 0; }
    function refresh() {
      var lines_ = [];
      if (sec.total) {
        var w = weights(sec, items), t = sum(w);
        if (!w.length) lines_.push({ ok: !!sec.allowEmpty, text: sec.allowEmpty ? 'ยังไม่มีหัวข้อที่ให้คะแนน' : 'ต้องเลือกอย่างน้อย 1 ข้อ' });
        else lines_.push({ ok: t === sec.total, text: 'น้ำหนักรวม ' + t + '%' + (t === sec.total ? ' ✓' : t < sec.total ? ' · ขาดอีก ' + (sec.total - t) + '%' : ' · เกิน ' + (t - sec.total) + '%'),
          fix: t !== sec.total ? balance(w, sec.total) : null });
      }
      (warn ? warn(items) : []).forEach(function (x) { lines_.push(x); });
      ui.mount(status, lines_.map(function (x) {
        return h('div.pick-status' + (x.ok ? '.ok' : '.bad'), {}, h('span', { text: x.text }),
          x.fix ? ui.button('small-btn', 'ให้ระบบเกลี่ยตามสัดส่วน (' + x.fix.join(' / ') + ')', function () { items = withWeights(sec, items, x.fix); draw(); }) : null);
      }));
    }
    function draw() {
      ui.mount(box, items.map(function (it, i) {
        var tick = sec.pickField ? h('input', { type: 'checkbox', checked: it[sec.pickField] ? 'checked' : null, 'aria-label': 'เลือกข้อ ' + (i + 1), onchange: function (e) {
          it[sec.pickField] = e.target.checked;
          if (e.target.checked && sec.total && !Number(it[sec.weightField])) it[sec.weightField] = Math.round(sec.total / Math.max(1, counted(sec, items).length));
          draw();
        } }) : h('span');
        var active = !sec.pickField || it[sec.pickField];
        var w = sec.weightField ? (active ? h('input.w-in', { type: 'number', min: 0, max: sec.total, value: String(it[sec.weightField] || 0), 'aria-label': 'น้ำหนัก ข้อ ' + (i + 1),
          oninput: function (e) { it[sec.weightField] = Number(e.target.value) || 0; refresh(); } }) : h('span.small.muted', { text: '–' })) : null;
        return h('label.pick-row' + (active ? '' : '.off'), {}, tick,
          h('span.pick-main', {}, h('strong', { text: String(it[keys[0]] || '-') }), keys[1] && keys[1] !== 'type' ? h('small', { text: String(it[keys[1]] || '').slice(0, 140) }) : null),
          h('span.row-tight', {}, it.type ? h('span.pill', { text: it.type }) : null, recKey && it[recKey] ? h('span.rec-tag', { text: 'แนะนำ' }) : null, w, w ? h('span.small', { text: '%' }) : null));
      }));
      refresh();
    }
    var tools = h('div.row', {},
      recKey && sec.pickField ? ui.button('small-btn', 'ใช้ตามที่แนะนำ', function () { items.forEach(function (it) { it[sec.pickField] = !!it[recKey]; }); draw(); }) : null,
      sec.pickField ? ui.button('small-btn', 'เลือกทั้งหมด', function () { items.forEach(function (it) { it[sec.pickField] = true; }); draw(); }) : null);
    draw();
    return { el: h('div.stack', {}, tools, status, box), value: function () { return items; }, total: total };
  }

  // ---------------- #doc/<id>[/<rev>] ----------------
  window.pages.doc = function (view, arg) {
    var id = String(arg || '').split('/')[0];
    var rev = Number(String(arg || '').split('/')[1]) || 0;
    if (!id) { app.go('#jds'); return; }
    var sampleKind = /^sample:/.test(id) ? id.slice(7) : '';   // #doc/sample:<kind> = the read-only example
    ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
    load();
    function load() {
      var req = sampleKind ? api.call('output.sample', { kind: sampleKind }) : api.call('output.get', rev ? { id: id, version: rev } : { id: id });
      return req.then(render, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });
    }

    function render(d) {
      var o = d.output, c = d.content, lang = c.lang === 'en' ? 'en' : 'th';
      var editable = d.latest;
      var src = o.source || {};
      var editing = null;   // section key open for editing (one at a time)
      var mode = 'edit';    // 'edit' = all fields · 'pick' = ticks and weights only
      var gv = { sort: 'total', dir: -1, g: null, q: '', dep: '' };   // grade report table: sort, grade bar, search, department
      /** Extra warnings while picking, per kind (owner 2026-11-30: time for interviews, topics without questions, Core taken out, too many items). */
      function warnFor(sec) {
        if (o.kind === 'interview_kit' && (sec.key === 'competency_questions' || sec.key === 'job_questions')) {
          return function (items) {
            var other = sec.key === 'competency_questions' ? c.sections.job_questions : c.sections.competency_questions;
            var all = items.concat(other || []).filter(function (q) { return q.in_form; });
            var mins = all.length * 5 + 10;
            var topics = (c.sections.scorecard || []).map(function (t) { return t.criterion; });
            var empty = topics.filter(function (t) { return !all.some(function (q) { return q.criterion === t; }); });
            var out = [{ ok: mins <= 60, text: all.length + ' คำถามในแบบฟอร์ม (รวมทั้งสองหมวด) · สัมภาษณ์ราว ' + mins + ' นาที' + (mins > 60 ? ' · เกิน 60 นาที ลองลดคำถาม' : '') }];
            if (empty.length) out.push({ ok: false, text: 'หัวข้อที่ยังไม่มีคำถามในแบบฟอร์ม: ' + empty.join(', ') + ' · กรรมการจะไม่มีข้อมูลให้คะแนน' });
            return out;
          };
        }
        if (o.kind === 'appraisal' && sec.key === 'competencies') {
          return function (items) {
            var on = items.filter(function (x) { return x.in_form; });
            var coreOff = items.filter(function (x) { return /^core$/i.test(x.type) && !x.in_form; }).length;
            var out = [{ ok: on.length <= 12, text: 'ประเมิน ' + on.length + ' หัวข้อ' + (on.length > 12 ? ' · มากเกินไป หัวหน้ามักให้คะแนนกลาง ๆ ทุกข้อ แนะนำไม่เกิน 12' : '') }];
            if (coreOff) out.push({ ok: false, text: 'เอา Core ออก ' + coreOff + ' ตัว · Core ควรประเมินเหมือนกันทุกตำแหน่ง เพื่อเทียบคะแนนข้ามฝ่ายได้' });
            return out;
          };
        }
        return null;
      }
      app.leaveGuard = null;

      var actions = h('div.row.actions', {},
        wordBtn(), d.hasXlsx ? xlsxBtn() : null,
        o.scope === 'org' ? ui.button('', 'กลับไปต่อยอดจาก JD', function () { app.go('#org'); }) : ui.button('', 'กลับไปที่ JD', function () { app.go('#jd/' + src.positionId); }),
        ui.button('ghost', 'ประวัติ · ' + d.versions.length + ' Rev.', history, { icon: 'history' }),
        editable ? ui.moreMenu([
          { label: lang === 'en' ? 'เปลี่ยนเป็นภาษาไทย' : 'เปลี่ยนเป็นภาษาอังกฤษ', icon: 'globe', note: '1 เครดิต', onClick: changeLang },
          'sep',
          { label: 'ลบเอกสารนี้', icon: 'trash', danger: true, onClick: removeDoc }
        ]) : null);

      function removeDoc() {
        var body = h('div.stack', {},
          h('p', {}, 'ลบ ', h('strong', { text: o.name + ' · ' + o.title }), ' ทุก Rev.'),
          h('ul.plain-list', {},
            h('li', { text: 'เอกสารจะหายจากทุกรายการ และไฟล์ Word ที่ระบบเก็บไว้จะถูกย้ายไปถังขยะ' }),
            h('li', { text: 'ไม่คืนเครดิตที่ใช้สร้าง' }),
            o.scope === 'org' ? null : h('li', { text: 'JD ไม่ถูกแตะ · รายงานรวมที่เคยสร้างจากเอกสารนี้ยังอยู่' })),
          h('p.small.muted', { text: 'ไฟล์ Word ที่ดาวน์โหลดไปแล้วยังอยู่ในเครื่องของคุณ' }));
        ui.confirmBox('ลบเอกสารนี้?', body, 'ลบเอกสาร').then(function (yes) {
          if (!yes) return;
          api.call('output.remove', { id: id }).then(function (r) {
            app.leaveGuard = null;
            ui.toast('ลบแล้ว');
            app.go(r.scope === 'org' || !r.positionId ? '#org' : '#jd/' + r.positionId);
          }, function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      }

      var secs = h('div.stack');
      /** Job evaluation: a points table (factor × level, the level given marked), the grade bands, and every level's wording on demand. */
      function criteriaCard(cr) {
        var en = lang === 'en', myGrade = String(((c.sections || {}).result || {}).grade || '');
        var lv = [1, 2, 3, 4, 5, 6];
        var pts = h('div.table-wrap', {}, h('table.doc-table.je-table.je-points', {},
          h('thead', {}, h('tr', {}, h('th', { text: en ? 'Factor' : 'ปัจจัย' }), h('th.num', { text: en ? 'Weight' : 'น้ำหนัก' }),
            lv.map(function (n) { return h('th.num', { text: (en ? 'L' : 'ระดับ ') + n }); }))),
          h('tbody', {}, cr.factors.map(function (f, i) {
            return h('tr', {}, h('td', { text: (i + 1) + '. ' + f.name }), h('td.num', { text: f.weight + '%' }),
              f.levels.map(function (l) { return h('td.num' + (l.level === f.level ? '.on' : ''), { text: String(l.points) }); }));
          }))));
        var grades = h('div.table-wrap', {}, h('table.doc-table.je-table.je-grades', {},
          h('thead', {}, h('tr', {}, h('th', { text: en ? 'Job grade' : 'ระดับงาน' }), cr.grades.map(function (g) { return h('th.num' + (g.grade === myGrade ? '.on' : ''), { text: g.grade }); }))),
          h('tbody', {}, h('tr', {}, h('td', { text: en ? 'Points' : 'ช่วงคะแนน' }), cr.grades.map(function (g) { return h('td.num' + (g.grade === myGrade ? '.on' : ''), { text: g.min + '–' + g.max }); })))));
        return h('section.card.doc-sec', {}, h('h2', { text: en ? 'Criteria used (8 factors × 6 levels)' : 'เกณฑ์ที่ใช้ (8 ปัจจัย × 6 ระดับ)' }),
          h('h3.je-h', { text: en ? 'Points of each level' : 'คะแนนของแต่ละระดับ' }),
          h('p.small.muted', { text: (en ? 'Highlighted = level given in this evaluation · ' : 'ช่องที่ไฮไลต์ = ระดับที่ได้ในการประเมินนี้ · ') + cr.formula }),
          pts,
          h('h3.je-h', { text: en ? 'Job grades' : 'ช่วงคะแนนของระดับงาน' }),
          h('p.small.muted', { text: en ? 'Total points decide the job grade · highlighted = this position' : 'คะแนนรวมตกช่วงไหน ได้ระดับงานนั้น · ช่องที่ไฮไลต์ = ตำแหน่งนี้' }),
          grades,
          h('h3.je-h', { text: en ? 'What each level means' : 'ความหมายของแต่ละระดับ' }),
          h('p.small.muted', { text: en ? 'Open a factor to read all 6 levels' : 'กดที่ปัจจัยเพื่ออ่านทั้ง 6 ระดับ' }),
          h('div.stack-tight', {}, cr.factors.map(function (f, i) {
            var got = (f.levels[f.level - 1] || {}).points;
            return h('details.crit', {}, h('summary', {}, h('strong', { text: (i + 1) + '. ' + f.name }),
                h('span.crit-tags', {}, h('span.crit-tag', { text: (en ? 'Level ' : 'ระดับ ') + f.level }), h('span.crit-tag', { text: (en ? 'Weight ' : 'น้ำหนัก ') + f.weight + '%' }),
                  h('span.crit-tag.pts', { text: got + (en ? ' pts' : ' คะแนน') }))),
              h('ol.crit-levels', {}, f.levels.map(function (l) {
                return h('li' + (l.level === f.level ? '.on' : ''), {}, h('span.mono', { text: String(l.level) }), h('span', { text: l.text }), h('span.small', { text: l.points + (en ? ' pts' : ' คะแนน') }));
              })));
          })));
      }
      /** Job evaluation, editing the levels: the 8 factors are fixed, a level is picked from 1–6 (with its points), its meaning follows,
          the reason stays editable, and the total and grade update as you pick. The backend rewrites the meaning and the result on save too. */
      function jobFactorsEditor(list) {
        var en = lang === 'en', cr = d.criteria;
        list = list || [];
        var items = cr.factors.map(function (f, i) {
          var it = list[i] || {}, lv = Math.max(1, Math.min(6, Number(it.level) || f.level || 1));
          return { level: lv, was: lv, reason: String(it.reason || ''), reason0: String(it.reason || '') };
        });
        function pts(i, lv) { return (cr.factors[i].levels[lv - 1] || {}).points || 0; }
        function total(key) { return items.reduce(function (s, it, i) { return s + pts(i, it[key]); }, 0); }
        function gradeOf(t) { return (cr.grades.filter(function (g) { return t >= g.min && t <= g.max; })[0] || { grade: '-' }).grade; }
        var sum = h('div.je-live', { role: 'status', 'aria-live': 'polite' });
        function drawSum() {
          var t0 = total('was'), t1 = total('level'), g0 = gradeOf(t0), g1 = gradeOf(t1), changed = items.filter(function (it) { return it.level !== it.was; }).length;
          ui.mount(sum, [
            h('span.small', { text: en ? 'Total points' : 'คะแนนรวม' }),
            h('strong.je-live-num', { text: t1 === t0 ? String(t1) : t0 + ' → ' + t1 }),
            h('span.small', { text: en ? 'Job grade' : 'ระดับงาน' }),
            h('strong.je-live-num' + (g1 !== g0 ? '.up' : ''), { text: g1 === g0 ? g1 : g0 + ' → ' + g1 }),
            h('span.small.muted', { text: changed ? (en ? changed + ' factor(s) changed · not saved yet' : 'เปลี่ยน ' + changed + ' ปัจจัย · ยังไม่ได้บันทึก') : (en ? 'No change yet' : 'ยังไม่ได้เปลี่ยน') })]);
        }
        var blocks = items.map(function (it, i) {
          var f = cr.factors[i], btns = h('div.je-levels', { role: 'radiogroup', 'aria-label': f.name }), meaning = h('div.je-meaning'), warn = h('div');
          var reason = area(it.reason, (en ? 'Reason · ' : 'เหตุผล · ') + f.name, function () { it.reason = reason.value; drawWarn(); });
          function drawWarn() {
            ui.mount(warn, it.level !== it.was && it.reason === it.reason0 ? h('p.small.wt-warn', { text: en ? 'The reason was written for level ' + it.was + ' · update it for level ' + it.level
              : 'เหตุผลยังเขียนไว้สำหรับระดับ ' + it.was + ' · ควรแก้ให้ตรงกับระดับ ' + it.level }) : null);
          }
          function draw() {
            ui.mount(btns, [1, 2, 3, 4, 5, 6].map(function (n) {
              return h('button.je-lv' + (n === it.level ? '.on' : '') + (n === it.was && n !== it.level ? '.was' : ''), { type: 'button', role: 'radio', 'aria-checked': n === it.level ? 'true' : 'false',
                title: (f.levels[n - 1] || {}).text, onclick: function () { it.level = n; draw(); drawSum(); } },
                h('strong', { text: String(n) }), h('small', {}, String(pts(i, n)), h('span.je-unit', { text: en ? ' pts' : ' คะแนน' })));
            }));
            ui.mount(meaning, [h('span.small.muted', { text: (en ? 'Level ' : 'ระดับ ') + it.level + (en ? ' means' : ' หมายถึง') + (it.level !== it.was ? (en ? ' (was ' + it.was + ')' : ' (เดิม ' + it.was + ')') : '') }),
              h('p', { text: (f.levels[it.level - 1] || {}).text })]);
            drawWarn();
          }
          draw();
          return h('fieldset.je-factor', {}, h('legend', {}, h('strong', { text: (i + 1) + '. ' + f.name }), h('span.small.muted', { text: (en ? ' · weight ' : ' · น้ำหนัก ') + f.weight + '%' })),
            btns, meaning, h('label.field', {}, h('span', { text: en ? 'Reason (from the JD)' : 'เหตุผล (จาก JD)' }), reason), warn);
        });
        drawSum();
        return {
          el: h('div.stack', {}, h('p.small.muted', { text: en ? 'The 8 factors are fixed. Pick a level; its meaning and the points follow. Edit the reason to explain the level.'
            : 'ปัจจัยทั้ง 8 ข้อคงที่ · กดเลือกระดับ ความหมายและคะแนนเปลี่ยนตามให้เอง · แก้ "เหตุผล" ให้ตรงกับระดับที่เลือก' }), blocks, sum),
          value: function () {
            return items.map(function (it, i) { var f = cr.factors[i]; return { factor: f.name, level: it.level, level_meaning: (f.levels[it.level - 1] || {}).text, reason: it.reason }; });
          }
        };
      }
      /** Job evaluation result: total and grade up front, then one row per factor (level × weight → points). */
      function jobResult(v) {
        var en = lang === 'en', cr = d.criteria;
        v = v || {};
        var tiles = h('div.je-tiles', {},
          h('div.je-tile.main', {}, h('span.small', { text: en ? 'Total points (of 1,000)' : 'คะแนนรวม (เต็ม 1,000)' }), h('strong.je-big', { text: String(v.total) })),
          h('div.je-tile.grade', {}, h('span.small', { text: en ? 'Job grade' : 'ระดับงาน' }), h('strong.je-big', { text: String(v.grade) }), h('span.small', { text: (en ? 'Range ' : 'ช่วง ') + v.range })),
          h('div.je-tile', {}, h('span.small', { text: en ? 'Weight set' : 'ชุดน้ำหนักที่ใช้' }), h('strong', { text: String(v.weight_set) })));
        if (!cr) return h('div.stack', {}, tiles, h('p.doc-text', { text: lines(v.points) }));
        var rows = cr.factors.map(function (f, i) {
          return h('tr', {}, h('td', { text: (i + 1) + '. ' + f.name }), h('td.num', { text: String(f.level) }), h('td.num', { text: f.weight + '%' }),
            h('td.num.strong', { text: String((f.levels[f.level - 1] || {}).points) }));
        });
        return h('div.stack', {}, tiles, h('div.table-wrap', {}, h('table.doc-table.je-table.je-result', {},
          h('thead', {}, h('tr', {}, h('th', { text: en ? 'Factor' : 'ปัจจัย' }), h('th.num', { text: en ? 'Level' : 'ระดับ' }), h('th.num', { text: en ? 'Weight' : 'น้ำหนัก' }), h('th.num', { text: en ? 'Points' : 'คะแนน' }))),
          h('tbody', {}, rows),
          h('tfoot', {}, h('tr', {}, h('td', { colspan: '3', text: en ? 'Total' : 'รวม' }), h('td.num.strong', { text: String(v.total) }))))));
      }
      function drawSections() {
        var cards = [];
        d.sections.forEach(function (sec, i) {
          if (d.view && o.kind === 'grade_report' && GRADE_CARDS[sec.key]) { cards.push(GRADE_CARDS[sec.key](sec, i)); return; }
          cards.push(sectionCard(sec, i));
          if (d.criteria && d.criteria.after === sec.key) cards.push(criteriaCard(d.criteria));
          if (d.scale && d.scale.after === sec.key) {
            cards.push(h('section.card.doc-sec', {}, h('h2', { text: lang === 'en' ? 'Rating scale (same in the guide and the form)' : 'สเกลคะแนน (ใช้เหมือนกันทั้งคู่มือและแบบฟอร์ม)' }),
              h('div.table-wrap', {}, h('table.doc-table', {}, h('thead', {}, h('tr', {}, h('th', { text: lang === 'en' ? 'Score' : 'คะแนน' }), h('th', { text: lang === 'en' ? 'Level' : 'ระดับ' }), h('th', { text: lang === 'en' ? 'Meaning' : 'ความหมาย' }))),
                h('tbody', {}, d.scale.rows.map(function (r) { return h('tr' + (r[0] % 2 ? '.scale-anchor' : ''), {}, h('td', { text: String(r[0]) }), h('td', { text: r[1] }), h('td', { text: r[2] })); })))),
              h('p.small.muted', { text: 'ระบบกำหนดสเกลนี้เอง ใช้เหมือนกันทุกเอกสาร' })));
          }
        });
        ui.mount(secs, cards);
      }
      // ---- grade report (docs/DESIGN-grade-report-v2.md, 4): built from d.view, the same rows as Excel and Word ----
      var GRADE_CARDS = { ranking: gradeRanking, structure: gradeStructure, checks: gradeChecks };
      function gradeHead(sec, i) {
        return [h('h2', { text: (i + 1) + '. ' + (sec.title[lang] || sec.title.th) }), h('p.small.muted', { text: 'ระบบคิดจากระดับในเอกสารประเมินแต่ละตำแหน่ง · แก้ระดับที่เอกสารประเมิน แล้วสร้างรายงานใหม่' })];
      }
      function gradeRanking(sec, i) {
        var V = d.view, rows = V.rows, card = h('section.card.doc-sec.gr', { id: 'sec-' + sec.key });
        var deps = []; rows.forEach(function (r) { if (r.department && deps.indexOf(r.department) < 0) deps.push(r.department); });
        var totals = rows.map(function (r) { return r.total; });
        var max = Math.max.apply(null, V.bands.map(function (b) { return b.count; }).concat([1]));
        var bars = h('div.gr-bars', { role: 'group', 'aria-label': 'จำนวนตำแหน่งต่อระดับงาน กดเพื่อกรอง' });
        var count = h('span.small'), tableWrap = h('div.table-wrap.gr-wrap');
        function drawBars() {
          ui.mount(bars, V.bands.map(function (b, k) {
            return h('button.gr-bar' + (gv.g === k ? '.on' : '') + (b.count ? '' : '.empty'), { type: 'button', title: b.grade + ' · ' + b.min + '–' + b.max + ' คะแนน',
              'aria-pressed': gv.g === k ? 'true' : 'false', onclick: function () { gv.g = gv.g === k ? null : k; drawBars(); drawTable(); } },
              h('span.gr-n', { text: String(b.count) }), h('span.gr-col', { style: 'height:' + (b.count ? Math.max(8, Math.round(b.count / max * 72)) : 3) + 'px' }), h('span.gr-g', { text: b.grade }));
          }));
        }
        function val(r, k) { return k.charAt(0) === 'f' ? r.levels[Number(k.slice(1))] : r[k]; }
        function drawTable() {
          var q = gv.q.trim().toLowerCase();
          var list = rows.filter(function (r) {
            return (!q || (r.name + ' ' + r.code).toLowerCase().indexOf(q) >= 0) && (!gv.dep || r.department === gv.dep) && (gv.g === null || r.gi === gv.g);
          }).sort(function (a, b) { var x = val(a, gv.sort), y = val(b, gv.sort); return (x > y ? 1 : x < y ? -1 : 0) * gv.dir || b.total - a.total; });
          var cols = [['name', 'ตำแหน่ง']].concat(deps.length ? [['department', 'หน่วยงาน']] : [])
            .concat(V.factors.map(function (n, j) { return ['f' + j, String(j + 1), n + ' · น้ำหนัก ' + V.weights[j] + '%']; }))
            .concat([['total', 'คะแนน'], ['gi', 'ระดับงาน']]);
          ui.mount(count, gv.g !== null || q || gv.dep ? 'แสดง ' + list.length + ' จาก ' + rows.length + ' ตำแหน่ง' : rows.length + ' ตำแหน่ง');
          ui.mount(tableWrap, h('table.doc-table.gr-table', {},
            h('thead', {}, h('tr', {}, cols.map(function (c2) {
              var on = gv.sort === c2[0];
              return h('th' + (c2[0].charAt(0) === 'f' || c2[0] === 'total' || c2[0] === 'gi' ? '.num' : ''), { title: c2[2] || '', 'aria-sort': on ? (gv.dir > 0 ? 'ascending' : 'descending') : 'none' },
                h('button.gr-sort', { type: 'button', onclick: function () {
                  gv.dir = on ? -gv.dir : (c2[0] === 'name' || c2[0] === 'department' ? 1 : -1); gv.sort = c2[0]; drawTable();
                } }, c2[1] + (on ? (gv.dir > 0 ? ' ▲' : ' ▼') : '')));
            }), h('th', { text: '' }))),
            h('tbody', {}, list.length ? list.map(function (r) {
              return h('tr', {}, h('td', {}, h('strong', { text: r.name }), r.code || r.source ? h('div.small.muted.mono', { text: [r.code, r.source].filter(Boolean).join(' · ') }) : null),
                deps.length ? h('td', { text: r.department || '–' }) : null,
                r.levels.map(function (l, j) { return h('td.num.gr-lv' + (l >= 5 ? '.hi' : ''), { text: String(l), title: V.factors[j] + ' ระดับ ' + l + ' = ' + r.points[j] + ' คะแนน' }); }),
                h('td.num.strong', { text: String(r.total) }), h('td.num.mono.strong', { text: r.grade }),
                h('td', {}, r.near ? h('span.gr-near', { title: 'ห่างเส้นระดับงานไม่เกิน ' + V.near + ' คะแนน ควรดูอีกครั้ง',
                  text: r.up !== '' && r.up <= V.near ? 'ก้ำกึ่ง · อีก ' + r.up + ' ถึง G' + (r.gi + 2) : (r.down ? 'ก้ำกึ่ง · เกินเส้น ' + r.grade + ' มา ' + r.down : 'ก้ำกึ่ง · อยู่บนเส้น ' + r.grade + ' พอดี') }) : null));
            }) : h('tr', {}, h('td', { colspan: String(cols.length + 1), text: 'ไม่พบตำแหน่งที่ตรงกับที่ค้น' })))));
        }
        var search = h('input', { type: 'search', placeholder: 'ค้นชื่อตำแหน่งหรือรหัส', value: gv.q, 'aria-label': 'ค้นชื่อตำแหน่ง', oninput: function (e) { gv.q = e.target.value; drawTable(); } });
        var depSel = deps.length ? h('select', { 'aria-label': 'กรองหน่วยงาน', onchange: function (e) { gv.dep = e.target.value; drawTable(); } },
          [h('option', { value: '', text: 'ทุกหน่วยงาน' })].concat(deps.map(function (x) { var op = h('option', { value: x, text: x }); if (x === gv.dep) op.selected = true; return op; }))) : null;
        var near = rows.filter(function (r) { return r.near; }).length;
        drawBars(); drawTable();
        ui.mount(card, gradeHead(sec, i).concat([
          h('div.gr-sum', {},
            h('div.je-tile.main', {}, h('span.small', { text: 'ตำแหน่ง' }), h('span.je-big', { text: String(rows.length) }), h('span.small', { text: 'ชุดน้ำหนัก ' + (V.method || '-') })),
            h('div.je-tile', {}, h('span.small', { text: 'คะแนนต่ำสุด–สูงสุด' }), h('span.je-big', { text: rows.length ? Math.min.apply(null, totals) + '–' + Math.max.apply(null, totals) : '–' }), h('span.small.muted', { text: 'เต็ม 1,000' })),
            h('div.je-tile', {}, h('span.small', { text: 'ก้ำกึ่ง (ห่างเส้น ≤' + V.near + ')' }), h('span.je-big', { text: String(near) }), h('span.small.muted', { text: near ? 'ควรดูอีกครั้ง' : 'ไม่มี' })),
            h('div.je-tile.gr-chart', {}, h('span.small', { text: 'จำนวนตำแหน่งต่อระดับงาน · กดแท่งเพื่อกรอง' }), bars)),
          h('div.gr-tools', {}, search, depSel, count),
          tableWrap,
          h('p.small.muted', { text: 'ตัวเลข 1–8 = ระดับ 1–6 ของแต่ละปัจจัย: ' + V.factors.map(function (n, j) { return (j + 1) + ' ' + n; }).join(' · ') + ' · ชี้ที่ตัวเลขเพื่อดูคะแนน · กดหัวคอลัมน์เพื่อเรียง' })]));
        return card;
      }
      function gradeStructure(sec, i) {
        var V = d.view, used = V.bands.filter(function (b) { return b.count; }).reverse(), empty = V.bands.filter(function (b) { return !b.count; }).map(function (b) { return b.grade; });
        return h('section.card.doc-sec.gr', { id: 'sec-' + sec.key }, gradeHead(sec, i),
          empty.length ? h('p.small', { text: 'ไม่มีตำแหน่งในระดับ ' + empty.join(', ') }) : null,
          used.map(function (b, k) {
            var rs = V.rows.filter(function (r) { return r.grade === b.grade; });
            var det = h('details.gr-group', {}, h('summary', {}, h('span.gr-gname', { text: b.grade }), h('span', { text: b.min + '–' + b.max + ' · ' + rs.length + ' ตำแหน่ง' }),
              h('span.small.muted', { text: 'มีจริง ' + rs[rs.length - 1].total + '–' + rs[0].total })),
              h('ul.gr-names', {}, rs.map(function (r) { return h('li', {}, r.name + ' ', h('span.muted', { text: '(' + r.total + ')' })); })));
            if (!k || V.rows.length <= 12) det.open = true;
            return det;
          }));
      }
      function gradeChecks(sec, i) {
        var V = d.view, issues = V.rows.filter(function (r) { return r.check === 'check'; }), alone = V.rows.filter(function (r) { return r.check === 'none'; });
        var compared = V.rows.length - alone.length;
        return h('section.card.doc-sec.gr', { id: 'sec-' + sec.key }, h('h2', { text: (i + 1) + '. ' + (sec.title[lang] || sec.title.th) }),
          h('p.small.muted', { text: 'เทียบตำแหน่งกับหัวหน้า (จากช่อง "รายงานต่อ" ใน JD) ที่อยู่ในรายงานนี้ด้วย · ลูกน้องควรต่ำกว่าหัวหน้าอย่างน้อย 1 ระดับงาน' }),
          h('div.gr-status', {},
            h('span' + (issues.length ? '.warn' : '.ok'), {}, h('b', { text: String(issues.length) }), issues.length ? 'จุดที่ควรตรวจ' : 'ไม่พบจุดที่ต้องตรวจ'),
            h('span', {}, h('b', { text: String(compared) }), 'ตำแหน่งที่เทียบกับหัวหน้าได้'),
            h('span', {}, h('b', { text: String(alone.length) }), 'เทียบไม่ได้')),
          issues.length ? h('div.gr-issues', {}, issues.map(function (r) {
            return h('div.gr-issue', {}, h('strong', { text: r.name }), ' (' + r.total + ' · ' + r.grade + ') · ' + r.why + ' ', h('strong', { text: r.boss }), ' (' + r.bossTotal + ' · ' + r.bossGrade + ') · ตรวจระดับของทั้งสองตำแหน่ง');
          })) : null,
          alone.length ? h('details.gr-alone', {}, h('summary', { text: 'ตำแหน่งที่เทียบไม่ได้ ' + alone.length + ' ตำแหน่ง' }),
            h('p.small', { text: 'หัวหน้าตามช่อง "รายงานต่อ" ไม่อยู่ในรายงานนี้ (เช่น ตำแหน่งสูงสุด หรือยังไม่ได้เลือกหัวหน้ามารวม)' }),
            h('ul.gr-names', {}, alone.map(function (r) { return h('li', {}, r.name + ' ', h('span.muted', { text: '· รายงานต่อ: ' + (r.reportsTo || '–') })); }))) : null);
      }

      function sectionCard(sec, i) {
        var title = sec.title[lang] || sec.title.th;
        var card = h('section.card.doc-sec', { id: 'sec-' + sec.key });
        if (editing === sec.key) {
          var ed = mode === 'pick' ? picker(sec, c.sections[sec.key], lang, warnFor(sec))
            : o.kind === 'job_eval' && sec.key === 'factors' && d.criteria ? jobFactorsEditor(c.sections[sec.key]) : editor(sec, c.sections[sec.key], lang);
          app.leaveGuard = function () { return true; };
          var saveBtn = ui.button('primary', 'บันทึกเป็น ' + ui.rev(d.version + 1, lang), function () {
            ui.busy(saveBtn, 'กำลังบันทึก…', function () {
              var ch = {}; ch[sec.key] = ed.value();
              return api.call('output.save', { id: id, version: d.version, sections: ch }).then(function (r) {
                app.leaveGuard = null; editing = null; ui.toast('บันทึกแล้ว เป็น ' + ui.rev(r.version, lang)); render(r);
              });
            }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
          });
          ui.mount(card, [h('h2', { text: (i + 1) + '. ' + title }), ed.el,
            h('div.row.end', {}, ui.button('ghost', 'ยกเลิก', function () { app.leaveGuard = null; editing = null; drawSections(); }), saveBtn)]);
          return card;
        }
        var canPick = sec.schema.type === 'array' && (sec.pickField || sec.total) && (c.sections[sec.key] || []).length;
        var pickTitle = sec.pickField && sec.schema.items && sec.schema.items.properties[sec.pickField] ? (sec.schema.items.properties[sec.pickField].title || {}).th : '';
        var pickLabel = sec.pickField === 'in_form' ? (sec.total ? 'เลือกเข้าแบบฟอร์มและปรับน้ำหนัก' : 'เลือกเข้าแบบฟอร์ม')
          : sec.pickField ? 'เลือก "' + pickTitle + '"' + (sec.total ? ' และปรับน้ำหนัก' : '') : 'ปรับน้ำหนัก';
        var empty = sec.schema.type === 'array' && !(c.sections[sec.key] || []).length;
        ui.mount(card, [
          h('div.row-between', {}, h('h2', { text: (i + 1) + '. ' + title }),
            editable && !editing && !sec.readonly ? h('div.row-tight', {},
              canPick ? ui.button('small-btn.ind-btn', pickLabel, function () { editing = sec.key; mode = 'pick'; drawSections(); }) : null,
              ui.button('ghost.small-btn', sec.total && sec.schema.type === 'object' ? 'ปรับสัดส่วน' : 'แก้', function () { editing = sec.key; mode = 'edit'; drawSections(); }, { icon: 'edit' }),
              sec.aiEdit ? ui.button('ghost.small-btn.ai-btn', 'AI ช่วยแก้', function () { aiEdit(sec); }, { icon: 'ai' }) : null) : null),
          sec.hint ? h('p.small.muted', { text: sec.hint }) : null,
          sec.readonly ? h('p.small.muted', { text: 'ระบบสร้างหมวดนี้เอง' + (o.kind === 'comp_library' ? ' จากเอกสารต้นทางและชื่อที่ยืนยันรวม' : '') }) : null,
          empty && sec.key === 'company_topics' ? h('p.muted.small', { text: 'ยังไม่ได้ใช้ (ปกติไม่ต้องใช้) · กด "แก้" เพื่อเพิ่มหัวข้อ แล้วตั้งสัดส่วนส่วนที่ 3 ในหมวดสัดส่วนคะแนน' }) : o.kind === 'job_eval' && sec.key === 'result' ? jobResult(c.sections[sec.key]) : show(sec, c.sections[sec.key], lang),
          totalLine(sec, c.sections[sec.key])]);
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
                        close(); ui.toast('บันทึกแล้ว เป็น ' + ui.rev(s.version, lang)); render(s);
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
        var b = ui.button('primary', 'ดาวน์โหลด Word', function () {
          ui.busy(b, 'กำลังเตรียมไฟล์…', function () { return (d.sample ? api.call('output.sampleDocx', { kind: sampleKind }) : api.call('output.exportDocx', { id: id, version: d.version })).then(download); })
            .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        }, { icon: 'download' });
        return b;
      }

      // Excel of a report (grade report): free like Word, numbers stay numbers for sorting and pivots
      function xlsxBtn() {
        var b = ui.button('', 'ดาวน์โหลด Excel', function () {
          ui.busy(b, 'กำลังสร้างไฟล์ Excel…', function () {
            return api.call('output.exportXlsx', { id: id, version: d.version }).then(function (x) {
              var bytes = Uint8Array.from(atob(x.base64), function (c) { return c.charCodeAt(0); });
              var url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
              var a = h('a', { href: url, download: x.fileName }); document.body.appendChild(a); a.click(); a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
              ui.toast('ดาวน์โหลดแล้ว');
            });
          }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        }, { icon: 'download' });
        return b;
      }

      function history() {
        modal('ประวัติเวอร์ชัน · ' + o.name, h('div.rev-list', {}, d.versions.map(function (r, i) {
          return h('div.rev-row' + (r.version === d.version ? '.on' : ''), {},
            h('div', {}, h('div.row-tight', {}, h('strong.mono', { text: ui.rev(r.version, r.lang) }),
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
          h('p', { text: 'ได้เป็น ' + ui.rev(d.version + 1, to) + ' ฉบับเดิมยังอยู่ในประวัติ · JD ไม่ถูกแตะ' }),
          h('p', {}, 'ใช้ ', h('strong', { text: d.editCosts.translate + ' เครดิต' }), ' · เหลือ ' + ui.fmtCredits(app.me.credits.balance) + ' เครดิต'));
        ui.confirmBox('เปลี่ยนเป็น' + toName, body, 'เปลี่ยนภาษา · ' + d.editCosts.translate + ' เครดิต').then(function (yes) {
          if (!yes) return;
          var done = waiting('กำลังเขียนเป็น' + toName);
          api.call('output.translate', { id: id, version: d.version, lang: to }).then(function (r) {
            done(); app.refreshMe(); ui.toast('เปลี่ยนเป็น' + toName + 'แล้ว เป็น ' + ui.rev(r.version, to)); render(r);
          }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
        });
      }

      if (d.sample) {
        drawSections();
        var back = function () { if (document.referrer.indexOf(location.host) >= 0 || history.length > 1) history.back(); else app.go('#org'); };
        ui.mount(view, [
          h('div', {}, ui.button('ghost.small-btn.back-btn', 'กลับ', back, { icon: 'back' })),
          ui.pageHead('ตัวอย่าง · ' + o.name, 'ผู้จัดการฝ่ายทรัพยากรบุคคล (HR Manager)', h('div.row.actions', {}, wordBtn(),
            ui.button('', 'สร้างจาก JD ของฉัน', function () { app.go('#org'); }))),
          ui.note('info', 'นี่คือตัวอย่างจริงที่ระบบเขียนจาก JD สมมติ (ผู้จัดการฝ่ายทรัพยากรบุคคล บริษัทผลิตอาหารแช่แข็ง) · ของคุณจะเขียนจาก JD ของคุณเอง และแก้ต่อได้ทุกหมวด'),
          d.hasForm ? ui.note('info', d.formNote || 'ไฟล์ Word มี 2 ส่วน: ส่วน ก คู่มือ · ส่วน ข แบบฟอร์มพร้อมพิมพ์') : null,
          secs]);
        return;
      }
      drawSections();
      ui.mount(view, [
        ui.pageHead((lang === 'en' ? o.name.replace(/^.*\((.*)\)$/, '$1') : o.name) + ' · ' + ui.rev(d.version, lang), o.title, actions),
        o.scope === 'org' ? h('p.muted.small', { text: 'รวมจาก ' + o.sourceCount + ' เอกสาร · เอกสารต้นทางไม่ถูกแก้ไขจากรายงานนี้' }) : null,
        o.scope === 'org' && o.sourcesNewer ? ui.note('info', 'เอกสารต้นทาง ' + o.sourcesNewer + ' ฉบับถูกแก้หลังจากสร้างรายงานนี้ ถ้าต้องการให้ตรงกัน สร้างรายงานใหม่ได้ที่หน้า "ต่อยอดจาก JD" (2 เครดิต) ฉบับนี้ยังอยู่') : null,
        o.scope === 'org' ? null : h('p.muted.small', {}, 'ทำจาก ', h('a', { href: '#jd/' + src.positionId + '/' + (o.sourceTranslation ? src.lang : src.version), text: 'JD ' + ui.rev(src.version, o.sourceLang || src.lang) }),   // a translation: its page (the newest one in that language)
          ' · JD ไม่ถูกแก้ไขจากเอกสารนี้'),
        o.jdNewer ? ui.note('info', 'JD ของตำแหน่งนี้มี Rev. ใหม่กว่าที่ใช้ทำเอกสารนี้แล้ว ถ้าต้องการให้ตรงกับ JD ล่าสุด สร้างเอกสารใหม่ได้จากหน้า JD (1 เครดิต) ฉบับนี้ยังอยู่') : null,
        !d.latest ? ui.note('warn', 'กำลังดู ' + ui.rev(d.version, lang) + ' (ฉบับเก่า อ่านอย่างเดียว)') : null,
        d.hasForm ? ui.note('info', d.formNote || 'ไฟล์ Word มี 2 ส่วน: ส่วน ก คู่มือ (ทุกอย่างในหน้านี้) · ส่วน ข แบบฟอร์มพร้อมพิมพ์ สร้างจากข้อที่ "อยู่ในแบบฟอร์ม" และน้ำหนักในหน้านี้ ไม่ใช้เครดิตเพิ่ม') : null,
        editable ? h('div.edit-help', {}, h('strong', { text: 'แก้ได้ทุกหมวด' }),
          h('span', { text: 'กด "แก้" แล้วพิมพ์ได้เลย (ฟรี) · หรือ "AI ช่วยแก้" ฟรี เหลือ ' + d.freeAiEdits + ' ครั้งในเอกสารนี้ จากนั้นทีละข้อ ' + d.editCosts.item +
            ' / ทั้งหมวด ' + d.editCosts.section + ' เครดิต · ทุกการบันทึกเป็น Rev. ใหม่' })) : null,
        secs]);
    }
  };

  // ---------------- the box on the JD page ----------------
  /** v = jd.get result; resolves to a card, or null when nothing is switched on for this user. */
  /** lang: the language tab the JD page shows (a translation page starts the dialog in that language). */
  window.outputsCard = function (positionId, v, lang) {
    var slot = h('div');
    if (!app.me.outputs) return slot;   // switched off: no extra call on every JD page
    api.call('output.kinds', { positionId: positionId, version: v.version }).then(function (k) {
      if (!k.kinds.length) return;
      if (lang) k.defaultLang = lang;
      ui.mount(slot, h('section.card.out-card', { 'aria-labelledby': 'out-h' },
        h('div', {}, h('span.eyebrow', { text: 'ต่อยอดจาก JD นี้ · ' + ui.rev(k.jdVersion, k.jdLang) }), h('h2', { id: 'out-h', text: 'ใช้ JD นี้ทำเอกสาร HR ต่อ' }),
          h('p.muted.small', {}, 'อ่านจาก JD อย่างเดียว ไม่แก้ JD · เอกสารละ 1 เครดิต แก้ต่อเองได้ฟรี · ', h('a', { href: '#org', text: 'ดูทั้งหมดที่ "ต่อยอดจาก JD" →' }))),
        h('div.out-tiles', {}, k.kinds.map(function (x) {
          var made = x.made && x.made.length;
          return h('div.out-tile' + (x.can ? '' : '.disabled'), {},
            h('strong', { text: x.name }), h('span.small', { text: x.desc }),
            !x.can ? h('span.small.muted', { text: x.reason }) : h('div.row-tight', {},
              made ? h('a.btn.small-btn', { href: '#doc/' + x.made[x.made.length - 1], text: 'เปิด' }) : null,
              ui.button(made ? 'ghost.small-btn' : 'primary.small-btn', (made ? 'สร้างใหม่' : 'สร้าง') + ' · ' + x.credits + ' เครดิต', function () { create(x, k); })));
        }))));
    }, function () { /* the box is optional */ });

    function create(x, k) { window.outputCreate(x, k, positionId); }
    return slot;
  };

  /** The create dialog for kind x of one JD (k = output.kinds of that JD). Used by the JD page box and the "ต่อยอดจาก JD" page. */
  window.outputCreate = function (x, k, positionId) {
    var lang = (k.defaultLang || k.jdLang) === 'en' ? 'en' : 'th';
    var langTh = function (l) { return l === 'en' ? 'ภาษาอังกฤษ' : 'ภาษาไทย'; };
    var reads = h('p');
    /** Which JD the AI reads for a document in `lang`: the source, the translation of this Rev., or the source written in the other language. */
    var drawReads = function () {
      var all = k.jdLangs || [{ lang: k.jdLang, master: true, ready: true }];
      var master = all[0].lang, mine = all.filter(function (l) { return l.lang === lang; })[0];
      var doc = (/^[A-Za-z]/.test(x.name) ? ' ' : '') + x.name;
      if (lang === master) ui.mount(reads, ['AI อ่าน JD ', h('strong.mono', { text: ui.rev(k.jdVersion, master) }), ' (ต้นฉบับ) แล้วเขียน' + doc + ' · JD ไม่ถูกแก้']);
      else if (mine && mine.ready) ui.mount(reads, ['AI อ่าน JD ', h('strong.mono', { text: ui.rev(k.jdVersion, lang) }), ' (ฉบับแปล) แล้วเขียน' + doc + ' · คำและชื่อสมรรถนะตรงกับ JD ฉบับ' + langTh(lang) + ' · JD ไม่ถูกแก้']);
      else ui.mount(reads, ['AI อ่านต้นฉบับ ', h('strong.mono', { text: ui.rev(k.jdVersion, master) }), ' แล้วเขียน' + doc + ' เป็น' + langTh(lang) + ' · ',
        h('span.muted', { text: mine ? 'JD ฉบับ' + langTh(lang) + 'ยังเป็น ' + ui.rev(mine.version, lang) + ' · ถ้าอยากให้คำตรงกับ JD ฉบับ' + langTh(lang) + ' อัปเดตฉบับแปลที่หน้า JD ก่อน'
          : 'ยังไม่มี JD ฉบับ' + langTh(lang) + ' · ถ้าอยากให้คำตรงกัน แปล JD ที่หน้า JD ก่อน' })]);
    };
    var pick = function (val, text) {
      return h('label.option' + (val === lang ? '.on' : ''), {}, h('input', { type: 'radio', name: 'out-lang', value: val, checked: val === lang ? 'checked' : null,
        onchange: function () { lang = val; drawReads(); document.querySelectorAll('[name=out-lang]').forEach(function (r) { r.parentNode.classList.toggle('on', r.checked); }); } }), ' ' + text);
    };
    drawReads();
    var scale = null, scaleBox = null;
    if (x.key === 'comp_dictionary' && k.scale) {
      var cur = k.scale.current;
      scale = cur.mode === 'own' ? 'org' : (cur.preset || 's5');
      var opt = function (val, text, sub) {
        return h('label.option' + (val === scale ? '.on' : ''), {}, h('span', {}, h('input', { type: 'radio', name: 'out-scale', value: val, checked: val === scale ? 'checked' : null,
          onchange: function () { scale = val; document.querySelectorAll('[name=out-scale]').forEach(function (r) { r.closest('.option').classList.toggle('on', r.checked); }); } }), ' ' + text), h('small', { text: sub }));
      };
      scaleBox = h('div', {}, h('span.small', { text: 'สเกลระดับ (Dictionary ที่จะรวมเป็นคลังเดียวกันต้องใช้สเกลเดียวกัน)' }),
        h('div.stack-tight', {}, k.scale.presets.map(function (p) { return opt(p.key, p.label.th + ' (ฟรี)', p.levels.map(function (l) { return l.name; }).join(' · ')); })
          .concat(cur.mode === 'own' || (cur.levels && cur.levels.length) ? [opt('org', 'สเกลของบริษัท', (cur.levels || []).map(function (l) { return l.name; }).join(' · '))] : [])),
        h('a.small', { href: '#org/scale', text: 'ตั้งสเกลของบริษัทเอง (' + k.scale.cost + ' เครดิต) →', onclick: function () { document.querySelectorAll('.modal-back').forEach(function (m) { m.remove(); }); } }));
    }
    var wp = x.key === 'job_eval' && k.weights ? window.jobWeightPicker(k.weights, 'ใช้คิดคะแนนของเอกสารนี้ · รายงานระดับงานองค์กรเลือกชุดน้ำหนักใหม่ได้ตอนรวม') : null;
    var body = h('div.stack', {},
      h('div', {}, h('span.small', { text: 'ภาษาของเอกสาร' }), h('div.row', {}, pick('th', 'ไทย'), pick('en', 'อังกฤษ'))),
      reads,
      scaleBox, wp ? wp.el : null,
      h('p', {}, 'ใช้ ', h('strong', { text: x.credits + ' เครดิต' }), ' · เหลือ ' + ui.fmtCredits(app.me.credits.balance) + ' เครดิต'),
      h('p.muted.small', { text: 'ใช้เวลาราว 1–2 นาที ถ้าระบบขัดข้องจะคืนเครดิตอัตโนมัติ' }));
    ui.confirmBox('สร้าง' + (/^[A-Za-z]/.test(x.name) ? ' ' : '') + x.name, body, 'สร้าง · ' + x.credits + ' เครดิต').then(function (yes) {
      if (!yes) return;
      var done = waiting('กำลังเขียน' + (/^[A-Za-z]/.test(x.name) ? ' ' : '') + x.name);
      api.call('output.generate', { kind: x.key, positionId: positionId, version: k.jdVersion, lang: lang, scale: scale || undefined, weights: wp ? wp.value() : undefined }).then(function (r) {
        done();
        if (r.running) { ui.toast('เอกสารนี้กำลังสร้างอยู่ รอสักครู่แล้วเปิดใหม่'); return; }
        app.refreshMe();
        ui.toast('สร้างแล้ว · ใช้ ' + r.charged + ' เครดิต');
        app.go('#doc/' + r.output.id);
      }, function (e) { done(); ui.toast(ui.errorText(e), 'err'); });
    });
  };

  function closeModals() { document.querySelectorAll('.modal-back').forEach(function (m) { m.remove(); }); }
  /** One sentence that stops "a management job → the management set": a set is the company's way of valuing work, the same for every position. */
  window.JOB_WEIGHT_NOTE = 'ชุดน้ำหนักบอกว่าบริษัทให้คุณค่ากับงานด้านไหนมากกว่ากัน เลือกตามลักษณะธุรกิจ ไม่ใช่ตามประเภทตำแหน่ง ' +
    '(ตำแหน่งบริหารไม่จำเป็นต้องใช้ชุด "บริหาร") · ทุกตำแหน่งในบริษัทควรใช้ชุดเดียวกัน คะแนนและระดับงานจึงเทียบกันได้';

  /** Weight sets of the job evaluation side by side: one row per factor, one column per set, a "ตั้งค่าเอง" column last.
      onPick(key) makes the columns choosable. */
  window.jobWeightTable = function (w, val, onPick) {
    var sets = w.presets.map(function (p) { return { key: p.key, short: p.short || p.label.th, label: p.label.th, desc: p.desc ? p.desc.th : '', weights: p.weights }; });
    var own = w.current.weights ? { key: 'org', short: 'ตั้งค่าเอง', label: 'ตั้งค่าเอง (ของบริษัท รุ่น ' + w.current.version + ')', desc: 'ชุดที่บริษัทตั้งเอง', weights: w.current.weights } : null;
    if (own) sets.push(own);
    var table = h('table.doc-table.wt-table'), about = h('p.small');
    // no company set yet: an empty "ตั้งค่าเอง" column that leads to the page where it is set (paid)
    var setUp = !own && onPick;
    function draw() {
      var sel = sets.filter(function (st) { return st.key === val; })[0];
      ui.mount(about, sel ? [h('strong', { text: sel.label }), ' · ' + sel.desc] : []);
      ui.mount(table, [h('thead', {}, h('tr', {}, h('th', { text: 'ปัจจัย' }), sets.map(function (st) {
        var head = h('span', { text: st.short });
        return h('th' + (st.key === val ? '.on' : ''), {}, onPick ? h('label', {}, h('input', { type: 'radio', name: 'out-weights', value: st.key, checked: st.key === val ? 'checked' : null,
          onchange: function () { val = st.key; onPick(val); draw(); } }), ' ', head) : head);
      }), setUp ? h('th.wt-own', { text: 'ตั้งค่าเอง' }) : null)),
      h('tbody', {},
        h('tr.wt-fit', {}, h('td', { text: 'เหมาะกับธุรกิจ' }), sets.map(function (st) { return h('td' + (st.key === val ? '.on' : ''), { text: st.desc }); }),
          setUp ? h('td.wt-own', { rowspan: String(w.factors.length + 1) }, h('span.small', { text: 'กำหนด % เองทุกปัจจัย ใช้กับทุกตำแหน่ง' }),
            h('a.btn.ghost.small-btn', { href: '#org/weights', text: 'ตั้งค่าเอง · ' + w.cost + ' เครดิต', onclick: closeModals })) : null),
        w.factors.map(function (f) {
          return h('tr', {}, h('td', { text: f.name }), sets.map(function (st) { return h('td.num' + (st.key === val ? '.on' : ''), { text: st.weights[f.key] + '%' }); }));
        }))]);
    }
    draw();
    return h('div.stack-tight', {}, h('div.table-wrap', {}, table), about);
  };
  /** The picker in the create dialogs. → {el, value()} */
  window.jobWeightPicker = function (w, note) {
    var cur = w.current, now = cur.mode === 'own' ? 'org' : (cur.preset || 'balanced'), val = now;
    var nowLabel = now === 'org' ? 'ตั้งค่าเอง' : ((w.presets.filter(function (p) { return p.key === now; })[0] || {}).short || now);
    var warn = h('div');
    function drawWarn() {
      ui.mount(warn, val === now ? null : h('p.small.wt-warn', { text: 'บริษัทใช้ชุด "' + nowLabel + '" อยู่ · ถ้าสร้างด้วยชุดนี้ ชุดนี้จะเป็นชุดของบริษัทสำหรับเอกสารที่สร้างต่อจากนี้ ' +
        'คะแนนของเอกสารเดิมที่ใช้ชุดอื่นจะเทียบตรงๆ ไม่ได้ (รายงานระดับงานองค์กรคิดใหม่ด้วยชุดเดียวให้ตอนรวม)' }));
    }
    var el = h('div.stack-tight', {}, h('span.small', {}, h('strong', { text: 'ชุดน้ำหนักขององค์กร' }), ' · ' + note),
      h('p.small.wt-note', { text: window.JOB_WEIGHT_NOTE }),
      window.jobWeightTable(w, val, function (v) { val = v; drawWarn(); }), warn,
      h('p.small.muted', { text: 'ปัจจัยและเกณฑ์ 6 ระดับเหมือนกันทุกชุด ต่างกันที่น้ำหนัก · ชุดสำเร็จรูปใช้ฟรี' }),
      h('a.small', { href: '#org/weights', text: 'ดูเกณฑ์ทั้งหมด / ตั้งค่าเอง (' + w.cost + ' เครดิต) →', onclick: closeModals }));
    return { el: el, value: function () { return val; } };
  };
})();
