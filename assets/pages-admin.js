/* pages-admin.js – admin pages (admin role only): overview, AI cost, customers and credits, AI settings. */
(function () {
  var h = ui.h;
  window.pages = window.pages || {};
  var TASK_LABEL = {
    full_jd: 'สร้าง JD', ai_edit: 'AI แก้ทีละข้อ / ทั้งหมวด', suggest_chips: 'เสนอตัวเลือก (chips)', org_competency: 'เสนอ Core / Leadership Competency ของบริษัท', quality_check: 'ตรวจคุณภาพ JD ก่อนส่ง', jd_output: 'เอกสารต่อยอดจาก JD', jd_import: 'อ่าน JD เดิม (นำเข้า)'
  };

  function aiSettings(view) {
    // draft = what the admin typed/picked; kept across re-renders so a check never wipes the form.
    var state = { settings: null, provider: 'google', models: [], check: null, busy: false, msg: null, draft: { key: '', model: '', effort: null } };
    var body = h('div.grid-2');
    ui.mount(view, [h('p.muted', { text: 'key เก็บใน Script Properties ไม่อยู่ใน Sheet และไม่ถูกส่งกลับมาที่หน้าเว็บ (เห็นแค่ตัวย่อ)' }), body]);

    api.call('ai.settings.get').then(function (s) {
      state.settings = s;
      if (s.primary) state.provider = s.primary.provider;
      render();
    }, function (e) { ui.mount(body, ui.note('err', ui.errorText(e))); });

    function providerInfo(id) { return state.settings.providers.filter(function (p) { return p.id === id; })[0]; }

    function render() {
      ui.mount(body, [connectionCard(), h('div.stack', {}, currentCard(), routesCard())]);
    }

    function connectionCard() {
      var info = providerInfo(state.provider);
      var radios = state.settings.providers.map(function (p) {
        return h('label.provider', {},
          h('span', {}, h('input', { type: 'radio', name: 'provider', value: p.id, checked: p.id === state.provider, onchange: function () {
            state.provider = p.id; state.models = []; state.check = null; state.msg = null;
            state.draft = { key: '', model: '', effort: null }; render();
          } }), p.label),
          h('small.mono', { text: 'key มักขึ้นต้น ' + p.prefix }));
      });
      var keyInput = h('input.mono', { type: 'password', id: 'api-key', autocomplete: 'off', value: state.draft.key,
        placeholder: info.hasKey ? 'เว้นว่าง = ใช้ key เดิม ' + info.maskedKey : 'วาง API key ของ ' + info.label,
        oninput: function (e) { state.draft.key = e.target.value; } });
      var current = [];
      ['primary', 'fallback'].forEach(function (r) {
        var c = state.settings[r];
        if (c && c.provider === state.provider && current.indexOf(c.model) < 0) current.push(c.model);
      });
      var list = state.models.length ? state.models : (current.length ? current : ['— กดดึงรายชื่อโมเดล —']);
      var isCurrent = function (m) { var c = state.settings.primary; return !!c && c.provider === state.provider && c.model === m; };
      var modelSelect = h('select.mono', { id: 'model', onchange: function (e) { state.draft.model = e.target.value; } },
        list.map(function (m) { return h('option', { value: m, text: m, selected: state.draft.model ? state.draft.model === m : isCurrent(m) }); }));
      var savedEffort = state.settings.primary && state.settings.primary.provider === 'anthropic' ? state.settings.primary.effort : '';
      var effortValue = state.draft.effort === null ? savedEffort : state.draft.effort;
      var effort = state.provider === 'anthropic' ? h('label.field', { for: 'effort' }, 'ระดับการคิด (effort)',
        h('select', { id: 'effort', onchange: function (e) { state.draft.effort = e.target.value; } },
          [['', 'ค่าเริ่มต้นของโมเดล'], ['low', 'low'], ['medium', 'medium'], ['high', 'high']].map(function (o) {
            return h('option', { value: o[0], text: o[1], selected: effortValue === o[0] });
          }))) : null;

      function payload(role) {
        return { provider: state.provider, apiKey: keyInput.value, model: modelSelect.value, effort: effort ? effort.querySelector('select').value : '', role: role };
      }
      function run(btn, fn) {
        ui.busy(btn, 'กำลังตรวจ…', fn).then(render, function (e) { state.msg = { kind: 'err', text: ui.errorText(e) }; render(); });
      }
      var fetchBtn = ui.button('', 'ดึงรายชื่อโมเดล', function () {
        run(fetchBtn, function () {
          return api.call('ai.models.list', { provider: state.provider, apiKey: keyInput.value }).then(function (r) {
            state.models = r.models; state.msg = { kind: 'ok', text: 'ได้รายชื่อ ' + r.models.length + ' โมเดล เลือกตัวที่ต้องการแล้วกดตรวจสอบ' };
          });
        });
      });
      var checkBtn = ui.button('primary', 'ตรวจสอบการเชื่อมต่อ', function () {
        run(checkBtn, function () {
          return api.call('ai.connection.check', payload()).then(function (r) {
            state.check = r; if (r.models && r.models.length) state.models = r.models;
            state.msg = r.ok ? { kind: 'ok', text: 'ผ่าน บันทึกได้' } : { kind: 'err', text: 'ยังบันทึกไม่ได้ แก้ข้อที่ไม่ผ่านก่อน' };
          });
        });
      });
      function saveBtn(role, label) {
        var b = ui.button(role === 'primary' ? 'go' : '', label, function () {
          run(b, function () {
            return api.call('ai.connection.save', payload(role)).then(function (r) {
              state.check = r.check;
              if (r.saved) { state.settings = r.settings; state.draft.key = ''; state.msg = { kind: 'ok', text: role === 'primary' ? 'บันทึกเป็นตัวหลักแล้ว' : 'บันทึกเป็นตัวสำรองแล้ว' }; }
              else state.msg = { kind: 'err', text: 'ไม่ได้บันทึก เพราะการตรวจสอบไม่ผ่าน' };
            });
          });
        });
        return b;
      }
      return h('section.card', { 'aria-labelledby': 'conn-h' },
        h('h2', { id: 'conn-h', text: 'การเชื่อมต่อ' }),
        h('fieldset.providers', {}, h('legend.muted', { text: 'ค่าย AI' }), radios),
        h('label.field', { for: 'api-key' }, 'API key', keyInput),
        h('div.row', {}, h('label.field', { for: 'model', style: 'flex:1 1 220px' }, 'โมเดล', modelSelect), fetchBtn),
        effort,
        h('div.row', {}, checkBtn),
        state.check ? checksList(state.check.checks) : h('p.muted', { text: 'ตรวจ 4 ข้อ: key ตรงค่าย · key ใช้ได้ · โมเดลเปิดให้ key นี้ · ลองสร้าง JSON จริง' }),
        state.msg ? ui.note(state.msg.kind, state.msg.text) : null,
        h('div.row.end', {}, saveBtn('fallback', 'บันทึกเป็นตัวสำรอง'), saveBtn('primary', 'บันทึกเป็นตัวหลัก')));
    }

    function checksList(checks) {
      return h('div.checks', {}, checks.map(function (c) {
        return h('div.check', {},
          h('span.dot.' + c.status, { 'aria-hidden': 'true', text: c.status === 'pass' ? '✓' : c.status === 'warn' ? '?' : '!' }),
          h('div', {}, h('div', { text: c.label }), h('div.muted', { text: c.detail })),
          h('span.status.' + c.status, { text: { pass: 'ผ่าน', warn: 'ตรวจต่อ', fail: 'ไม่ผ่าน' }[c.status] }));
      }));
    }

    function connLine(title, c) {
      return h('div.conn', {}, h('span.muted', { text: title }),
        c ? h('div.row', {}, h('span.pill', { text: providerInfo(c.provider).label }), h('span.mono', { text: c.model + (c.effort ? ' · effort ' + c.effort : '') }))
          : h('span', { text: 'ยังไม่ได้ตั้ง' }));
    }

    function currentCard() {
      return h('section.card', {},
        h('h2', { text: 'ตอนนี้ใช้อะไรอยู่' }),
        connLine('ตัวหลัก', state.settings.primary),
        connLine('ตัวสำรอง (ใช้เมื่อตัวหลักล้มเหลว)', state.settings.fallback),
        h('div.conn', {}, h('span.muted', { text: 'key ที่บันทึกไว้' }),
          h('div.row', {}, state.settings.providers.map(function (p) {
            return h('span.pill' + (p.hasKey ? '' : '.gray'), { text: p.label + ': ' + (p.hasKey ? p.maskedKey : 'ไม่มี') });
          }))));
    }

    function routesCard() {
      var withKey = state.settings.providers.filter(function (p) { return p.hasKey; });
      var rows = state.settings.tasks.map(function (task) {
        var r = state.settings.routes[task] || {};
        var prov = h('select', { 'aria-label': TASK_LABEL[task] + ' ค่าย' },
          [h('option', { value: '', text: 'ใช้ตัวหลัก' })].concat(withKey.map(function (p) { return h('option', { value: p.id, text: p.label, selected: r.provider === p.id }); })));
        var model = h('input.mono', { type: 'text', 'aria-label': TASK_LABEL[task] + ' โมเดล', value: r.model || '', placeholder: 'ชื่อโมเดล' });
        return { task: task, el: h('div.route', {}, h('span', { text: TASK_LABEL[task] }), prov, model), prov: prov, model: model };
      });
      var msg = h('div');
      var save = ui.button('', 'บันทึกการแบ่งงาน', function () {
        var routes = {};
        rows.forEach(function (r) { if (r.prov.value && r.model.value.trim()) routes[r.task] = { provider: r.prov.value, model: r.model.value.trim() }; });
        api.call('ai.routes.save', { routes: routes }).then(function (res) {
          state.settings.routes = res.routes; ui.mount(msg, ui.note('ok', 'บันทึกแล้ว'));
        }, function (e) { ui.mount(msg, ui.note('err', ui.errorText(e))); });
      });
      return h('section.card', {}, h('h2', { text: 'ใช้โมเดลไหนกับงานไหน' }),
        h('p.muted', { text: 'งานเล็กใช้โมเดลถูก งานหลักใช้โมเดลที่เก่งกว่า เว้นว่าง = ใช้ตัวหลัก เลือกได้เฉพาะค่ายที่มี key แล้ว' }),
        rows.map(function (r) { return r.el; }), msg, h('div.row.end', {}, save));
    }
  }

  // ======================= admin home: tabs =======================
  var TABS = [['overview', 'ภาพรวม'], ['cost', 'ค่า AI'], ['journey', 'เส้นทางผู้ใช้'], ['customers', 'ลูกค้าและเครดิต'], ['payments', 'การชำระเงิน'], ['followup', 'ผู้ใช้ใหม่ที่ยังไม่เริ่ม'], ['queue', 'คิวเข้าใช้'], ['inquiries', 'คำขอองค์กร'], ['problems', 'แจ้งปัญหา'], ['feedback', 'ความเห็นผู้ใช้'], ['features', 'สวิตช์ฟีเจอร์'], ['ai', 'ตั้งค่า AI']];
  var KIND_LABEL = { 'new': 'สร้างใหม่', upgrade: 'อัปเกรดจากระดับก่อน', rewrite: 'เขียนใหม่ทั้งฉบับ' };
  var FUNNEL_LABEL = { signup: 'สมัคร', company: 'กรอกข้อมูลบริษัท', firstJd: 'สร้าง JD แรก', paid: 'ซื้อเครดิต' };
  var ACTION_LABEL = { feedback_bonus: 'ขอบคุณที่ตอบแบบสอบถาม', signup_bonus: 'เครดิตฟรีเมื่อสมัคร', company_profile_bonus: 'โบนัสข้อมูลบริษัท', core_competency_bonus: 'โบนัส Core Competency',
    leadership_competency_bonus: 'โบนัส Leadership Competency', admin_grant: 'ผู้ดูแลเพิ่มให้', admin_deduct: 'ผู้ดูแลหักออก', purchase: 'ซื้อเครดิต',
    refund: 'คืนเครดิต', jd_silver: 'สร้าง Role Profile', jd_gold: 'สร้าง Role Blueprint', jd_bronze: 'สร้าง Role Brief', jd_duplicate: 'ทำซ้ำทั้งฉบับ',
    ai_edit_item: 'AI แก้ทีละข้อ', ai_edit_section: 'AI แก้ทั้งหมวด', jd_translate: 'เปลี่ยนภาษา JD', jd_translate_update: 'อัปเดตฉบับแปล JD', out_translate: 'เปลี่ยนภาษาเอกสารต่อยอด', method_comp_scale: 'ตั้งสเกล Competency ของบริษัท', method_job_weights: 'ตั้งน้ำหนักประเมินค่างานของบริษัท', expire: 'เครดิตหมดอายุ', account_deleted: 'ลบบัญชี (ยกเลิกเครดิตที่เหลือ)' };
  var period = 30;

  function baht(n) {
    if (n === null || n === undefined) return '–';
    return Number(n).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ฿';
  }
  function num(n) { return Number(n || 0).toLocaleString('th-TH'); }
  function when(iso) { if (!iso) return '–'; var d = new Date(iso); return isNaN(d) ? '–' : d.toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); }
  function table(head, rows, cls) {
    return h('div.table-wrap' + (cls ? '.' + cls : ''), {}, h('table', {},
      h('thead', {}, h('tr', {}, head.map(function (x) { return h('th', { text: x }); }))),
      h('tbody', {}, rows.length ? rows : [h('tr', {}, h('td.muted', { colspan: String(head.length), text: 'ยังไม่มีข้อมูลในช่วงนี้' }))])));
  }
  /** Big number in Anton; a Thai or ฿ unit after it ("342.18 ฿", "12 ครั้ง") in Chakra Petch, since Anton has no Thai glyphs. */
  function statValue_(value) {
    var m = /^(.*\S)\s+([฿\u0E00-\u0E7F][฿\u0E00-\u0E7F\s]*)$/.exec(String(value === undefined || value === null ? '' : value));
    if (m && !/[\u0E00-\u0E7F]/.test(m[1])) return h('strong.stat-value', {}, m[1], h('span.stat-unit', { text: ' ' + m[2] }));
    return h('strong.stat-value' + (/[\u0E00-\u0E7F]/.test(String(value)) ? '.stat-text' : ''), { text: value });   // a date or words: all Chakra Petch
  }

  function stat(label, value, sub, tone) {
    return h('div.stat' + (tone ? '.' + tone : ''), {}, h('span.stat-label', { text: label }), statValue_(value), sub ? h('span.stat-sub', { text: sub }) : null);
  }
  function periodPicker(onChange) {
    var opts = [[7, '7 วัน'], [30, '30 วัน'], [90, '90 วัน'], ['all', 'ทั้งหมด']];
    return h('div.seg', { role: 'group', 'aria-label': 'ช่วงเวลา' }, opts.map(function (o) {
      return h('button.seg-btn' + (period === o[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(period === o[0]), text: o[1],
        onclick: function () { period = o[0]; onChange(); } });
    }));
  }
  function loading(el) { ui.mount(el, h('p.muted', { text: 'กำลังโหลด…' })); }
  function failed(el, e) { ui.mount(el, ui.note('err', ui.errorText(e))); }

  /**
   * Shows the data loaded last time at once (kept for this browser tab only), then the fresh data when it arrives.
   * Each admin call takes a few seconds on Apps Script; this way the page is never blank after the first visit.
   * fresh = true skips the old copy (right after a change, so a stale list never flashes).
   */
  function swr(action, payload, el, render, fresh) {
    var key = 'ri.admin.' + action + JSON.stringify(payload || {});
    var old = null;
    if (!fresh) { try { old = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) { old = null; } }
    if (old) { render(old); el.classList.add('refreshing'); el.setAttribute('aria-busy', 'true'); } else loading(el);
    return api.call(action, payload).then(function (d) {
      try { sessionStorage.setItem(key, JSON.stringify(d)); } catch (e) { /* storage full or off: fine */ }
      el.classList.remove('refreshing'); el.removeAttribute('aria-busy');
      render(d);
    }, function (e) {
      el.classList.remove('refreshing'); el.removeAttribute('aria-busy');
      if (old) ui.toast('อัปเดตข้อมูลล่าสุดไม่สำเร็จ: ' + ui.errorText(e), 'err'); else failed(el, e);
    });
  }

  // 12 tabs in 4 groups: the group row, then the tabs of the open group (one line each, scrolls sideways on phones)
  var GROUPS = [['ภาพรวม', ['overview', 'cost']], ['ผู้ใช้', ['journey', 'problems', 'queue', 'followup', 'feedback', 'inquiries']],
    ['ลูกค้าและเงิน', ['customers', 'payments']], ['ระบบ', ['features', 'ai']]];
  function adminNav(tab) {
    var name = {}; TABS.forEach(function (t) { name[t[0]] = t[1]; });
    var open = GROUPS.filter(function (g) { return g[1].indexOf(tab) >= 0; })[0] || GROUPS[0];
    return h('div.admin-nav', {},
      h('nav.admin-groups', { 'aria-label': 'กลุ่มของหน้าผู้ดูแล' }, GROUPS.map(function (g) {
        var on = g === open;
        return h('a' + (on ? '.on' : ''), { href: '#admin/' + g[1][0], text: g[0], 'aria-current': on ? 'true' : null });
      })),
      h('nav.admin-tabs', { 'aria-label': 'หน้าในกลุ่ม ' + open[0] }, open[1].map(function (k) {
        return h('a' + (k === tab ? '.on' : ''), { href: '#admin/' + k, text: name[k], 'aria-current': k === tab ? 'page' : null });
      })));
  }

  window.pages.admin = function (view, arg) {
    if (!app.me || app.me.user.role !== 'admin') { ui.mount(view, ui.note('err', 'หน้านี้สำหรับผู้ดูแลระบบเท่านั้น')); return; }
    var tab = TABS.some(function (t) { return t[0] === arg; }) ? arg : 'overview';
    var body = h('div.admin-body');
    ui.mount(view, [
      ui.pageHead('เฉพาะผู้ดูแลระบบ · ลูกค้ามองไม่เห็นหน้านี้', 'ผู้ดูแลระบบ'),
      adminNav(tab),
      body]);
    ({ overview: overviewTab, cost: costTab, journey: journeyTab, customers: customersTab, payments: paymentsTab, followup: followupTab, queue: queueTab, inquiries: inquiriesTab, problems: problemsTab, feedback: feedbackTab, features: featuresTab, ai: aiSettings })[tab](body);
  };
  window.pages['ai-settings'] = function (view) { window.pages.admin(view, 'ai'); };

  // ---------------- ฟีเจอร์ต่อยอดจาก JD: the switch for customers (Outputs.adminGet / adminSave); admins can always use every kind ----------------
  function featuresTab(el) {
    ui.mount(el, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('admin.outputs', {}).then(draw, function (e) { ui.mount(el, ui.note('err', ui.errorText(e))); });
    function draw(d) {
      var enabled = d.enabled, on = {};
      d.kinds.forEach(function (k) { on[k.key] = k.on; });
      var rows = h('div.stack-tight'), state = h('div');
      var TIER = { bronze: 'Role Brief', silver: 'Role Profile', gold: 'Role Blueprint' };
      function paint() {
        ui.mount(state, h('div.pick-status' + (enabled ? '.ok' : '.bad'), {}, h('span', { text: enabled
          ? 'เปิดให้ลูกค้าใช้ ' + d.kinds.filter(function (k) { return on[k.key]; }).length + ' ฟีเจอร์ (ที่ติ๊กไว้)' : 'ปิดอยู่ · ลูกค้าไม่เห็นฟีเจอร์ใดเลย (ผู้ดูแลใช้ได้ทุกฟีเจอร์เสมอ)' })));
        ui.mount(rows, d.kinds.map(function (k) {
          return h('label.pick-row' + (enabled ? '' : '.off'), {},
            h('input.switch', { type: 'checkbox', role: 'switch', 'aria-label': k.name, checked: on[k.key] ? 'checked' : null, onchange: function (e) {
              on[k.key] = e.target.checked;
              if (e.target.checked && k.from) on[k.from] = true;   // a report needs its source documents
              if (!e.target.checked) d.kinds.forEach(function (x) { if (x.from === k.key) on[x.key] = false; });
              paint();
            } }),
            h('span.pick-main', {}, h('strong', { text: k.name }),
              h('small', { text: (k.scope === 'org' ? 'รายงานรวมจาก ' + k.fromName : 'จาก JD ระดับ ' + (TIER[k.minTier] || '-') + ' ขึ้นไป') + ' · ' + k.credits + ' เครดิต · สร้างแล้ว ' + k.made + ' ฉบับ' }),
              h('small.muted', { text: k.desc })));
        }));
      }
      var master = h('label.pick-row.master-switch', {}, h('input.switch', { type: 'checkbox', role: 'switch', 'aria-label': 'เปิดฟีเจอร์ต่อยอดให้ลูกค้า', checked: enabled ? 'checked' : null, onchange: function (e) { enabled = e.target.checked; paint(); } }),
        h('span.pick-main', {}, h('strong', { text: 'เปิดฟีเจอร์ต่อยอดให้ลูกค้า' }), h('small', { text: 'สวิตช์หลัก: ปิด = ลูกค้าไม่เห็นเลย แม้จะติ๊กฟีเจอร์ไว้' })));
      var save = ui.button('primary', 'บันทึก', function () {
        var kinds = d.kinds.filter(function (k) { return on[k.key]; }).map(function (k) { return k.key; });
        var msg = enabled ? 'ลูกค้าทุกบริษัทจะเห็นและใช้ได้ทันที: ' + (kinds.length ? d.kinds.filter(function (k) { return on[k.key]; }).map(function (k) { return k.name; }).join(', ') : '(ไม่มีฟีเจอร์ที่ติ๊ก)') : 'ปิดฟีเจอร์ต่อยอดสำหรับลูกค้าทั้งหมด (เอกสารที่สร้างไปแล้วยังอยู่ แต่ลูกค้าเปิดไม่ได้จนกว่าจะเปิดใหม่)';
        ui.confirmBox('บันทึกสวิตช์ฟีเจอร์ต่อยอด', msg, 'บันทึก').then(function (yes) {
          if (!yes) return;
          ui.busy(save, 'กำลังบันทึก…', function () { return api.call('admin.outputs.save', { enabled: enabled, kinds: kinds }).then(function (r) { ui.toast('บันทึกแล้ว'); draw(r); }); })
            .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      paint();
      var samples = h('section.card.stack', {}, h('p.muted', { text: 'กำลังโหลดตัวอย่าง…' }));
      api.call('admin.outputs.samples', {}).then(drawSamples, function (e) { ui.mount(samples, ui.note('err', ui.errorText(e))); });
      function drawSamples(sd) {
        ui.mount(samples, [h('h2', { text: 'เอกสารตัวอย่าง' }),
          h('p.muted.small', { text: 'ลูกค้ากด "ดูตัวอย่าง" บนการ์ดแล้วเห็นเอกสารจริงที่เขียนจาก JD สมมติ (HR Manager ในระบบ) · สร้างครั้งเดียว ทุกคนเห็นชุดเดียวกัน · ใช้ AI ราว 1 นาทีและ ~1 บาทต่อชนิด ไม่หักเครดิต · สร้างใหม่เมื่อปรับวิธีเขียน' }),
          h('div.stack-tight', {}, sd.kinds.map(function (k) {
            var b = ui.button(k.made ? 'ghost.small-btn' : 'primary.small-btn', k.made ? 'สร้างใหม่' : 'สร้างตัวอย่าง', function () {
              ui.busy(b, 'AI กำลังเขียน… (~1 นาที)', function () { return api.call('admin.outputs.sample.make', { kind: k.key }).then(function (r) { ui.toast('สร้างตัวอย่าง ' + k.name + ' แล้ว'); drawSamples(r); }); })
                .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
            });
            return h('div.row-between', {}, h('span', {}, h('strong', { text: k.name }),
              h('span.small.muted', { text: k.made ? ' · สร้างเมื่อ ' + new Date(k.at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) + (k.current ? '' : ' · วิธีเขียนเปลี่ยนแล้ว ควรสร้างใหม่') : ' · ยังไม่มี' })),
              h('span.row-tight', {}, k.made ? h('a.btn.ghost.small-btn', { href: '#doc/sample:' + k.key, text: 'ดู' }) : null, b));
          }))]);
      }
      ui.mount(el, [newFeaturesCard(), importCard(), h('section.card.stack', {}, h('h2', { text: 'ฟีเจอร์ต่อยอดจาก JD' }),
        h('p.muted.small', { text: 'ใช้คุมว่าลูกค้าเห็นฟีเจอร์ไหน · ผู้ดูแลระบบใช้ได้ทุกฟีเจอร์เสมอเพื่อลองบนของจริง · เปิดรายงานรวมแล้วระบบเปิดเอกสารต้นทางให้ด้วย' }),
        master, state, h('h3', { text: 'ฟีเจอร์ที่เปิดให้ลูกค้า' }), rows, h('div.row.end', {}, save)), samples]);
    }
  }

  // ---------------- ส่งออกรายการ JD / ผังองค์กร: switches for new features (Features.adminGet / adminSave); admins can always use them ----------------
  var NEW_FEATURES = {
    jdExport: { label: 'เปิดการส่งออกรายการ JD ให้ลูกค้า', on: 'ลูกค้าเห็นปุ่ม "ส่งออกรายการ JD" ในหน้า JD ของฉัน ส่งออกเป็น Excel / CSV ได้',
      off: 'ปิดอยู่ · ลูกค้าไม่เห็นปุ่มส่งออก (ผู้ดูแลใช้ได้เสมอ)', hint: 'เลือก JD และช่องข้อมูล แล้วดาวน์โหลด Excel (.xlsx) หรือ CSV · ไม่ใช้เครดิต',
      yes: 'ลูกค้าทุกบริษัทจะเห็นปุ่ม "ส่งออกรายการ JD" และดาวน์โหลดได้ทันที', no: 'ปิดการส่งออกสำหรับลูกค้า (ไฟล์ที่ดาวน์โหลดไปแล้วอยู่ที่เครื่องลูกค้า)',
      stats: function (d) {
        var f = d.formats || {};
        return [[d.exports, 'ส่งออกแล้ว (ครั้ง)'], [d.orgs, 'บริษัทที่ใช้'], [(f.xlsx || 0) + ' / ' + (f.csv || 0), 'Excel / CSV'],
          [(d.topPresets || []).map(function (x) { return x.preset; }).join(', ') || '-', 'ชุดข้อมูลที่ใช้บ่อย']];
      } },
    orgChart: { label: 'เปิดผังองค์กรให้ลูกค้า', on: 'ลูกค้าเห็นเมนู "ผังองค์กร" และ JD Quest มีรายการให้เลือกฝ่ายกับหัวหน้า',
      off: 'ปิดอยู่ · ลูกค้าไม่เห็นเมนูผังองค์กร และ JD Quest ยังเป็นช่องพิมพ์แบบเดิม (ผู้ดูแลใช้ได้เสมอ)', hint: 'ผังจากตำแหน่งงาน: ฝ่าย หัวหน้า จำนวนคน · ดาวน์โหลดฟรีเมื่อมี JD ระดับ Role Profile ขึ้นไป 1 ฉบับ',
      yes: 'ลูกค้าทุกบริษัทจะเห็นเมนูผังองค์กร และ JD Quest จะมีรายการให้เลือกฝ่ายกับหัวหน้าทันที', no: 'ปิดผังองค์กรสำหรับลูกค้า (ข้อมูลที่กรอกในผังยังอยู่ เปิดใหม่แล้วเห็นเหมือนเดิม)',
      stats: function (d) { return [[d.orgsConfirmed, 'บริษัทที่ยืนยันหัวหน้าแล้ว'], [d.planned, 'กล่องตำแหน่งที่ยังไม่มี JD']]; } }
  };
  function newFeaturesCard() {
    var wrap = h('div.stack', {}, h('p.muted', { text: 'กำลังโหลดสวิตช์ส่งออก JD และผังองค์กร…' }));
    api.call('admin.features', {}).then(draw, function (e) { ui.mount(wrap, ui.note('err', ui.errorText(e))); });
    function draw(all) { ui.mount(wrap, Object.keys(NEW_FEATURES).map(function (k) { return one(k, all[k]); })); }
    function one(key, d) {
      var f = NEW_FEATURES[key], enabled = d.enabled, state = h('div');
      function paint() { ui.mount(state, h('div.pick-status' + (enabled ? '.ok' : '.bad'), {}, h('span', { text: enabled ? 'เปิดให้ลูกค้าใช้ · ' + f.on : f.off }))); }
      var sw = h('label.pick-row.master-switch', {}, h('input.switch', { type: 'checkbox', role: 'switch', 'aria-label': f.label,
        checked: enabled ? 'checked' : null, onchange: function (e) { enabled = e.target.checked; paint(); } }),
        h('span.pick-main', {}, h('strong', { text: f.label }), h('small', { text: f.hint })));
      var save = ui.button('primary', 'บันทึก', function () {
        if (enabled === d.enabled) { ui.toast('ไม่มีอะไรเปลี่ยน'); return; }
        ui.confirmBox('บันทึกสวิตช์' + d.name, enabled ? f.yes : f.no, 'บันทึก').then(function (yes) {
          if (!yes) return;
          ui.busy(save, 'กำลังบันทึก…', function () { return api.call('admin.features.save', { key: key, enabled: enabled }).then(function (r) { ui.toast('บันทึกแล้ว'); draw(r); }); })
            .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      paint();
      return h('section.card.stack', {}, h('h2', { text: d.name }), sw, state,
        h('div.import-stats', {}, f.stats(d).map(function (x) { return h('div.stat', {}, h('strong.stat-value', { text: String(x[0]) }), h('span.stat-label', { text: x[1] })); })),
        h('div.row.end', {}, save));
    }
    return wrap;
  }

  // ---------------- นำเข้า JD เดิม: the switch for customers (JdImport.adminGet / adminSave); admins can always use it ----------------
  function importCard() {
    var card = h('section.card.stack', {}, h('p.muted', { text: 'กำลังโหลดสวิตช์นำเข้า JD…' }));
    api.call('admin.import', {}).then(draw, function (e) { ui.mount(card, ui.note('err', ui.errorText(e))); });
    function draw(d) {
      var enabled = d.enabled;
      var state = h('div');
      function paint() {
        ui.mount(state, h('div.pick-status' + (enabled ? '.ok' : '.bad'), {}, h('span', { text: enabled
          ? 'เปิดให้ลูกค้าใช้ · ลูกค้าเห็นการ์ด "มี JD เดิมอยู่แล้ว?" ในหน้าสร้าง JD'
          : 'ปิดอยู่ · ลูกค้าไม่เห็นการ์ดและหน้านำเข้า (ผู้ดูแลใช้ได้เสมอ)' })));
      }
      var sw = h('label.pick-row.master-switch', {}, h('input.switch', { type: 'checkbox', role: 'switch', 'aria-label': 'เปิดการนำเข้า JD เดิมให้ลูกค้า',
        checked: enabled ? 'checked' : null, onchange: function (e) { enabled = e.target.checked; paint(); } }),
        h('span.pick-main', {}, h('strong', { text: 'เปิดการนำเข้า JD เดิมให้ลูกค้า' }),
          h('small', { text: 'ฟรี วันละ ' + d.perDay + ' ครั้งต่อบัญชี · รับข้อความและ Word (.docx) · ลูกค้าต้องทบทวนทุกข้อที่เติมไว้ก่อนสร้าง JD' })));
      var save = ui.button('primary', 'บันทึก', function () {
        if (enabled === d.enabled) { ui.toast('ไม่มีอะไรเปลี่ยน'); return; }
        var msg = enabled ? 'ลูกค้าทุกบริษัทจะเห็นการ์ด "มี JD เดิมของตำแหน่งนี้อยู่แล้ว?" และนำเข้าได้ทันที ตรวจว่าหน้านโยบายความเป็นส่วนตัวพูดถึงการนำเข้า JD แล้ว'
          : 'ปิดการนำเข้าสำหรับลูกค้า (ตำแหน่งที่นำเข้าไปแล้วยังทบทวนและสร้าง JD ต่อได้)';
        ui.confirmBox('บันทึกสวิตช์นำเข้า JD', msg, 'บันทึก').then(function (yes) {
          if (!yes) return;
          ui.busy(save, 'กำลังบันทึก…', function () { return api.call('admin.import.save', { enabled: enabled }).then(function (r) { ui.toast('บันทึกแล้ว'); draw(r); }); })
            .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      var stat = function (n, label) { return h('div.stat', {}, h('strong.stat-value', { text: String(n) }), h('span.stat-label', { text: label })); };
      paint();
      ui.mount(card, [h('h2', { text: 'นำเข้า JD เดิม' }),
        h('p.muted.small', { text: 'ลูกค้าวาง JD หรืออัปโหลด Word → AI เติมคำตอบ JD Quest ให้ → ลูกค้าทบทวนทีละข้อ → สร้าง JD ตามปกติ (docs/DESIGN-jd-import.md)' }),
        sw, state,
        h('div.import-stats', {}, stat(d.imports, 'นำเข้าสำเร็จ (ครั้ง)'), stat(d.generated, 'ตำแหน่งที่นำเข้าแล้วสร้าง JD ต่อ'), stat(d.failed, 'AI อ่านไม่สำเร็จ (ไม่นับโควตา)')),
        h('div.row.end', {}, save)]);
    }
    return card;
  }

  // ---------------- เส้นทางผู้ใช้ (one row per e-mail, from the queue to JDs) ----------------
  var JOURNEY_STEPS = [['joined', 'ลงคิว'], ['admitted', 'ถึงคิว'], ['code', 'ขอรหัส'], ['signup', 'สมัคร'], ['company', 'ข้อมูลบริษัท'],
    ['competency', 'Competency'], ['firstJd', 'JD แรก'], ['word', 'Word'], ['feedback', 'แบบสอบถาม'], ['paid', 'ซื้อแพ็ก']];
  var JOURNEY_GROUPS = [['all', 'ทั้งหมด'], ['notIn', 'ได้คิว ยังไม่เข้า'], ['stuck', 'สมัครแล้ว ยังไม่มี JD'], ['active', 'Active'], ['inactive', 'ไม่ active'], ['waiting', 'รอคิว']];
  var journeyFilter = 'all';
  var journeyQuery = '';

  function journeyTab(el) {
    var out = h('div.stack');
    ui.mount(el, out);
    swr('admin.journey', {}, out, function (d) { drawJourney(out, d); });
  }

  function stepDots(r) {
    return h('span.jsteps', { 'aria-label': 'ผ่านแล้ว ' + r.reached + ' จาก ' + JOURNEY_STEPS.length + ' ขั้น' }, JOURNEY_STEPS.map(function (s) {
      var v = r.steps[s[0]];
      return h('i' + (v ? '.on' : ''), { title: s[1] + (v ? (typeof v === 'string' ? ' · ' + when(v) : ' ✓') : ' · ยังไม่ถึง') });
    }));
  }

  function drawJourney(out, d) {
    var g = d.groups || {};
    var max = Math.max.apply(null, d.funnel.map(function (f) { return f.count; }).concat([1]));
    var list = h('div');
    var search = h('input', { type: 'search', placeholder: 'ค้นอีเมล ชื่อ หรือบริษัท', value: journeyQuery, 'aria-label': 'ค้นหาผู้ใช้',
      oninput: ui.debounce(function () { journeyQuery = search.value.trim().toLowerCase(); drawList(); }, 200) });
    var seg = h('div.seg', { role: 'group', 'aria-label': 'กลุ่มผู้ใช้' });
    function drawSeg() {
      ui.mount(seg, JOURNEY_GROUPS.map(function (x) {
        var n = x[0] === 'all' ? d.rows.length : g[x[0]] || 0;
        return h('button.seg-btn' + (journeyFilter === x[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(journeyFilter === x[0]), text: x[1] + ' ' + n,
          onclick: function () { journeyFilter = x[0]; drawSeg(); drawList(); } });
      }));
    }
    function drawList() {
      var rows = d.rows.filter(function (r) {
        if (journeyFilter !== 'all' && r.group !== journeyFilter) return false;
        return !journeyQuery || [r.email, r.name, r.company].join(' ').toLowerCase().indexOf(journeyQuery) >= 0;
      });
      ui.mount(list, table(['ผู้ใช้', 'ขั้นที่ผ่าน', 'ค้างที่', 'ใช้ล่าสุด', 'JD', ''], rows.slice(0, 300).map(function (r) {
        var tiers = ['bronze', 'silver', 'gold'].filter(function (t) { return r.tiers[t]; });
        return h('tr', {},
          h('td', {}, h('div', { text: r.email }), h('div.small.muted', { text: [r.name, r.company].filter(Boolean).join(' · ') || '–' })),
          h('td', {}, stepDots(r), h('div.small.muted', { text: r.reached + '/' + JOURNEY_STEPS.length })),
          h('td.small', { text: r.stuckAt }),
          h('td.small', { text: r.lastActive ? when(r.lastActive) : '–' }),
          h('td.small', {}, r.jds ? [h('span', { text: r.jds + ' ฉบับ ' }), tiers.map(function (t) { return ui.tierPill(t, true); })] : '–',
            r.rating ? h('div.small.muted', { text: 'แบบสอบถาม ' + r.rating + ' ดาว' }) : null),
          h('td', {}, ui.button('ghost.small-btn', 'ดู', function () { journeyDetail(r); })));
      }), 'customers.journey'));
    }
    drawSeg(); drawList();
    ui.mount(out, [
      h('div.stats', {},
        stat('ได้คิวแล้ว ยังไม่เข้า', num(g.notIn || 0), 'ได้อีเมลแล้วแต่ยังไม่สมัคร'),
        stat('สมัครแล้ว ยังไม่มี JD', num(g.stuck || 0), 'ค้างก่อนถึง JD แรก', (g.stuck || 0) ? 'pink' : ''),
        stat('Active', num(g.active || 0), 'มี JD และใช้งานใน ' + d.activeDays + ' วัน', 'green'),
        stat('ไม่ active', num(g.inactive || 0), 'มี JD แต่ไม่ได้ใช้เกิน ' + d.activeDays + ' วัน'),
        stat('รอคิว', num(g.waiting || 0), '')),
      h('section.card', {},
        h('h2', { text: 'ทุกคนไปถึงขั้นไหน' }),
        h('p.muted', { text: 'นับทุกคนตั้งแต่เปิดระบบ คนที่สมัครก่อนมีคิวจึงไม่มีขั้นลงคิว · ขอรหัส: ระบบเก็บไว้ ' + d.codeDays + ' วัน คนที่ยังไม่สมัครจะเห็นเฉพาะช่วงนั้น' }),
        h('ol.funnel', {}, d.funnel.map(function (f) {
          var pct = Math.round(f.count / max * 100);
          var label = JOURNEY_STEPS.filter(function (s) { return s[0] === f.step; })[0][1];
          return h('li', {}, h('span.funnel-label', { text: label }),
            h('span.funnel-bar', { 'aria-hidden': 'true' }, h('span', { style: 'width:' + pct + '%' })),
            h('span.funnel-num', { text: num(f.count) }));
        }))),
      h('section.card', {},
        h('h2', { text: 'รายคน' }),
        h('p.muted', { text: 'กด "ดู" เพื่อดูไทม์ไลน์ของคนนั้น · ไม่แสดงเนื้อหา JD ของลูกค้า · Word = มีไฟล์แล้ว (ไม่ได้นับจำนวนครั้งที่ดาวน์โหลด)' }),
        h('div.row.journey-tools', {}, seg, search),
        list)]);
  }

  var EVENT_ICON = { queue: '⏳', signin: '🔑', signup: '👋', company: '🏢', competency: '🧩', position: '📝', jd: '📄', edit: '✏️', error: '⚠️', feedback: '💬', pay: '💳', mail: '✉️' };

  function journeyDetail(r) {
    api.call('admin.journey.detail', { email: r.email }).then(function (d) {
      var x = d.row;
      var facts = [
        ['ขั้นที่ผ่าน', x.reached + '/' + JOURNEY_STEPS.length + ' · ' + x.stuckAt],
        ['ใช้ล่าสุด', x.lastActive ? when(x.lastActive) : '–'],
        x.credits === null ? null : ['เครดิตคงเหลือ', ui.fmtCredits(x.credits)],
        !x.steps.signup ? null : ['Competency', (x.core ? 'Core ✓' : 'Core –') + ' · ' + (x.leadership ? 'Leadership ✓' : 'Leadership –')],
        x.paidThb ? ['ซื้อแล้ว', baht(x.paidThb)] : x.payPending ? ['ซื้อ', 'มีคำสั่งซื้อรอตรวจ'] : null
      ].filter(Boolean);
      var body = h('div.stack', {},
        h('p', {}, h('strong', { text: x.email }), h('br'), h('span.muted', { text: [x.name, x.company].filter(Boolean).join(' · ') || '–' })),
        h('div', {}, stepDots(x)),
        h('dl.journey-facts', {}, facts.map(function (f) { return [h('dt', { text: f[0] }), h('dd', { text: f[1] })]; })),
        d.positions.length ? h('div', {}, h('h3', { text: 'ตำแหน่ง ' + d.positions.length }),
          table(['ตำแหน่ง', 'ระดับ', 'Rev.', 'Word'], d.positions.map(function (p) {
            return h('tr', {}, h('td', { text: p.title + (p.deleted ? ' (ลบแล้ว)' : '') }), h('td', {}, p.tier ? ui.tierPill(p.tier, true) : h('span.small.muted', { text: 'ยังไม่มี JD' })),
              h('td.mono', { text: p.revisions || '–' }), h('td', { text: p.word ? '✓' : '–' }));
          }))) : null,
        h('div', {}, h('h3', { text: 'ไทม์ไลน์ (ล่าสุดก่อน)' }),
          d.events.length ? h('ol.journey-events', {}, d.events.map(function (e) {
            return h('li.ev-' + e.kind, {}, h('span.journey-ico', { 'aria-hidden': 'true', text: EVENT_ICON[e.kind] || '•' }),
              h('span.small.muted.journey-at', { text: when(e.at) }), h('span', { text: e.text }));
          })) : h('p.muted', { text: 'ยังไม่มีเหตุการณ์' }),
          h('p.small.muted', { text: 'การขอรหัสเข้าสู่ระบบเก็บไว้ ' + d.codeDays + ' วัน' })));
      ui.confirmBox('เส้นทางผู้ใช้', body, 'ปิด');
    }, function (e) { ui.toast(ui.errorText(e), 'err'); });
  }

  // ---------------- คิวเข้าใช้ (soft launch) ----------------
  function queueTab(el) {
    var out = h('div.stack');
    ui.mount(el, out);
    function draw(d) {
      var isWait = d.mode === 'waitlist';
      var quota = h('input', { type: 'number', min: '0', max: '1000', value: String(d.dailyQuota), 'aria-label': 'จำนวนที่เปิดต่อวัน', style: 'width:110px' });
      var start = h('input', { type: 'date', value: d.startDate || '', 'aria-label': 'วันเริ่มรับเข้าใช้' });
      var hour = h('select', { 'aria-label': 'เวลาปล่อยคิวทุกวัน' }, Array.from({ length: 24 }, function (_, i) {
        return h('option', { value: String(i), text: (i < 10 ? '0' : '') + i + ':00 น.', selected: i === (d.admitHour === undefined ? 9 : d.admitHour) });
      }));
      var save = ui.button('primary.small-btn', 'บันทึก', function () {
        ui.busy(save, 'กำลังบันทึก…', function () { return api.call('admin.waitlist.config', { dailyQuota: Number(quota.value), startDate: start.value, admitHour: Number(hour.value) }).then(draw); })
          .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
      var modeBtn = ui.button(isWait ? 'ghost.small-btn' : 'primary.small-btn', isWait ? 'เปิดให้สมัครได้ทันที (เลิกใช้คิว)' : 'เริ่มใช้คิว (ปิดการสมัครตรง)', function () {
        var next = isWait ? 'open' : 'waitlist';
        ui.confirmBox(isWait ? 'เปิดให้สมัครได้ทันที' : 'เริ่มใช้คิว', isWait ? 'ทุกอีเมลสมัครได้เลยเหมือนเดิม คนที่ยังรอคิวอยู่ก็สมัครได้ทันที' :
          'อีเมลใหม่ต้องลงชื่อรอคิวที่หน้าแรก ระบบปล่อยวันละ ' + d.dailyQuota + ' คนตามลำดับ บัญชีเดิม ผู้ดูแล และฝ่ายบัญชีเข้าได้ตามปกติ', 'ยืนยัน').then(function (y) {
          if (y) api.call('admin.waitlist.config', { mode: next }).then(draw, function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      var waiting = d.rows.filter(function (r) { return r.status === 'waiting'; });
      var admitAll = waiting.length ? ui.button('small-btn', 'ปล่อย 5 คนถัดไปตอนนี้', function () {
        ui.busy(admitAll, 'กำลังปล่อย…', function () { return api.call('admin.waitlist.admit', { ids: waiting.slice().sort(function (a, b) { return a.position - b.position; }).slice(0, 5).map(function (r) { return r.id; }) }).then(draw); })
          .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
      }) : null;
      var rows = d.rows.map(function (r) {
        var act = r.status === 'waiting' ? h('div.row', {},
          ui.button('small-btn', 'ปล่อยเลย', function () { api.call('admin.waitlist.admit', { ids: [r.id] }).then(draw, function (e) { ui.toast(ui.errorText(e), 'err'); }); }),
          ui.button('ghost.small-btn', 'เอาออก', function () {
            ui.confirmBox('เอาออกจากคิว', r.email + ' จะไม่อยู่ในคิวและไม่ได้รับอีเมล', 'เอาออก').then(function (y) { if (y) api.call('admin.waitlist.remove', { id: r.id }).then(draw); });
          })) : h('span.small.muted', { text: r.signedUp ? 'สมัครแล้ว' : 'ยังไม่ได้เข้าใช้' });
        return h('tr', {},
          h('td.mono', { text: r.position ? '#' + r.position : '–' }),
          h('td', {}, h('div', { text: r.email }), r.name || r.company ? h('span.small.muted', { text: [r.name, r.company].filter(Boolean).join(' · ') }) : null),
          h('td', { text: r.status === 'waiting' ? 'รอคิว' : r.admitted_by === 'auto' ? 'ถึงคิวแล้ว' : 'ปล่อยเอง' }),
          h('td.small', { text: when(r.created_at) }), h('td.small', { text: when(r.admitted_at) }), h('td', {}, act));
      });
      ui.mount(out, [
        ui.note(isWait ? 'warn' : 'info', isWait ? 'ตอนนี้ใช้คิวอยู่: อีเมลใหม่ต้องลงชื่อที่หน้าแรก ระบบปล่อยตามลำดับวันละ ' + d.dailyQuota + ' คน (นับตามวันไทย) และส่งอีเมลแจ้ง' :
          'ตอนนี้ใครก็สมัครได้ทันที (ยังไม่ได้ใช้คิว) · หน้าแรกจะแสดงตัวนับและฟอร์มลงชื่อเมื่อเริ่มใช้คิว'),
        h('div.stats', {},
          d.beforeStart ? stat('เริ่มรับเข้าใช้', new Date(d.startDate + 'T00:00:00').toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' }), 'เวลา ' + d.admitHour + ':00 น. · ก่อนวันนั้นลงชื่อได้อย่างเดียว', 'pink') :
            stat('วันนี้เปิด', num(d.dailyQuota) + ' ที่', 'ปล่อยทุกวัน ' + (d.admitHour === undefined ? 9 : d.admitHour) + ':00 น. · หน้าแรกแสดงตัวเลขนี้'),
          d.beforeStart ? stat('เปิดวันละ', num(d.dailyQuota) + ' ที่', 'เริ่มนับตั้งแต่วันเริ่มรับ') :
            stat('เหลือวันนี้', num(d.remainingToday) + ' ที่', 'ปล่อยอัตโนมัติไปแล้ว ' + num(d.admittedToday), d.remainingToday ? 'pink' : null),
          stat('รอคิวอยู่', num(d.waiting) + ' คน', d.dailyQuota ? 'ถ้าไม่เพิ่มโควตา คิวสุดท้ายรอราว ' + num(Math.ceil(d.waiting / d.dailyQuota)) + ' วัน' : 'โควตาเป็น 0: ไม่มีใครได้เข้าอัตโนมัติ'),
          stat('อีเมลที่ระบบส่งวันนี้', num(d.mailSentToday || 0) + ' ฉบับ', 'นับเอง เริ่มใหม่ทุกเที่ยงคืน · Google ยังให้ส่งได้อีกราว ' + num(d.mailQuota) + ' (นับย้อนหลัง 24 ชม. รวมทุกระบบในบัญชีนี้)')),
        h('section.card.stack', {},
          h('h2', { text: 'ตั้งค่า' }),
          h('div.row', {}, h('label', { style: 'display:flex;align-items:center;gap:8px;font-weight:700' }, 'เปิดวันละ', quota, 'คน'),
            h('label', { style: 'display:flex;align-items:center;gap:8px;font-weight:700' }, 'เริ่มรับวันที่', start),
            h('label', { style: 'display:flex;align-items:center;gap:8px;font-weight:700' }, 'ปล่อยคิวทุกวันเวลา', hour)),
          h('div.row', {}, save, modeBtn, admitAll),
          h('p.small.muted', { text: 'ก่อนวันเริ่มรับ คนลงชื่อเข้าคิวได้อย่างเดียว · ตั้งแต่วันนั้น ระบบปล่อยคนตามลำดับทุกวันตามเวลาที่ตั้ง (เวลาไทย) และส่งอีเมล "ถึงคิวคุณแล้ว" พร้อมวิธีเข้าใช้ · เว้นวันว่าง = เริ่มรับแล้ว' }),
          h('p.small.muted', { text: 'การกด "ปล่อยเลย" ไม่นับรวมกับโควตาที่หน้าแรกแสดง · คนที่ปล่อยแล้วสมัครด้วยอีเมลนั้นได้ทันที' })),
        reminderCard(d),
        table(['คิว', 'อีเมล', 'สถานะ', 'ลงชื่อเมื่อ', 'ปล่อยเมื่อ', ''], rows)]);
    }
    /** The one-time reminder to people let in who have not signed up (Waitlist.remindDue_, sent with the morning queue). */
    function reminderCard(d) {
      var r = d.reminder || { enabled: false, due: 0, sent: 0, afterHours: 48, withinDays: 14 };
      var view = h('div');
      var toggle = ui.button(r.enabled ? 'ghost' : 'primary', r.enabled ? 'ปิดอีเมลเตือน' : 'เปิดอีเมลเตือน', function () {
        var msg = r.enabled ? 'หยุดส่งอีเมลเตือน (คนที่ได้รับไปแล้วไม่ได้รับซ้ำอยู่แล้ว)' : 'เช้าพรุ่งนี้ตอนปล่อยคิว ระบบจะส่งอีเมลเตือน 1 ครั้งให้คนที่ได้คิวครบ ' + (r.afterHours / 24) + ' วันแล้วยังไม่สมัคร · ตอนนี้ ' + r.due + ' คน';
        ui.confirmBox(r.enabled ? 'ปิดอีเมลเตือน' : 'เปิดอีเมลเตือน', msg, r.enabled ? 'ปิด' : 'เปิด').then(function (yes) {
          if (!yes) return;
          api.call('admin.waitlist.reminder', { enabled: !r.enabled }).then(function (x) { ui.toast(r.enabled ? 'ปิดแล้ว' : 'เปิดแล้ว'); draw(x); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      });
      function preview(send) {
        api.call('admin.waitlist.reminderPreview', { send: !!send }).then(function (m) {
          ui.mount(view, h('div.stack-tight', {}, h('p.small', {}, h('strong', { text: 'หัวเรื่อง: ' }), m.subject),
            h('iframe', { srcdoc: m.html, sandbox: '', title: 'ตัวอย่างอีเมลเตือน', style: 'width:100%;height:560px;border:1px solid var(--line);border-radius:4px;background:#fff' }),
            m.sentTo ? h('p.small', { text: 'ส่งตัวอย่างไปที่ ' + m.sentTo + ' แล้ว · เปิดดูว่าไปอยู่กล่องจดหมายหลัก Promotions หรือ Spam' }) : null));
        }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      }
      return h('section.card.stack', {}, h('h2', { text: 'อีเมลเตือนคนที่ได้คิวแล้วยังไม่สมัคร' }),
        h('p.small.muted', { text: 'ส่งครั้งเดียวต่อคน ให้คนที่ได้คิว ' + (r.afterHours / 24) + '–' + r.withinDays + ' วันก่อนแล้วยังไม่สมัคร · ส่งพร้อมการปล่อยคิวตอนเช้า · ไม่ส่งซ้ำ' }),
        h('div.pick-status' + (r.enabled ? '.ok' : '.bad'), {}, h('span', { text: (r.enabled ? 'เปิดอยู่' : 'ปิดอยู่') + ' · ถึงเวลาเตือน ' + r.due + ' คน · เตือนไปแล้ว ' + r.sent + ' คน' })),
        h('div.row', {}, toggle, ui.button('ghost', 'ดูข้อความ', function () { preview(false); }), ui.button('ghost', 'ส่งตัวอย่างให้ตัวเอง', function () { preview(true); })),
        view);
    }
    ui.mount(out, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('admin.waitlist').then(draw, function (e) { ui.mount(out, ui.note('err', ui.errorText(e))); });
  }

  // ---------------- คำขอองค์กร ----------------
  function inquiriesTab(el) {
    var out = h('div.stack');
    ui.mount(el, out);
    var LABEL = { 'new': 'ใหม่', contacted: 'ติดต่อแล้ว', closed: 'ปิดแล้ว' };
    function draw(d) {
      var rows = d.rows.map(function (r) {
        var sel = h('select', { 'aria-label': 'สถานะ', onchange: function () { api.call('admin.inquiry.update', { id: r.id, status: sel.value }).then(draw); } },
          Object.keys(LABEL).map(function (k) { return h('option', { value: k, text: LABEL[k], selected: r.status === k }); }));
        return h('tr', {},
          h('td.small', { text: when(r.created_at) }),
          h('td', {}, h('strong', { text: r.company }), h('div.small', { text: r.name })),
          h('td', {}, h('a', { href: 'mailto:' + r.email, text: r.email }), r.phone ? h('div.small', { text: r.phone }) : null),
          h('td.mono', { text: r.positions || '–' }),
          h('td.small', { text: r.message || '–' }),
          h('td', {}, sel, r.note ? h('div.small.muted', { text: r.note }) : null));
      });
      ui.mount(out, [
        ui.note('info', 'คำขอจากฟอร์ม "ส่งคำขอใช้ทั้งองค์กร" ที่หน้าแรก · ระบบส่งอีเมลแจ้งไปที่ ' + d.notify + ' ทุกครั้ง และส่งอีเมลยืนยันให้ผู้ขอ'),
        h('div.stats', {}, stat('คำขอใหม่', num(d.newCount) + ' รายการ', 'ทั้งหมด ' + num(d.rows.length), d.newCount ? 'pink' : null)),
        table(['เมื่อ', 'บริษัท / ผู้ติดต่อ', 'ติดต่อ', 'ตำแหน่ง', 'ข้อความ', 'สถานะ'], rows)]);
    }
    ui.mount(out, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('admin.inquiries').then(draw, function (e) { ui.mount(out, ui.note('err', ui.errorText(e))); });
  }

  // ---------------- แจ้งปัญหา (Problems.js): reports from the app and the error log ----------------
  function problemsTab(el) {
    var out = h('div.stack'), detail = h('div.rp-detail');
    var STATUS = { 'new': 'ใหม่', looking: 'กำลังดู', fixed: 'แก้แล้ว', not_bug: 'ไม่ใช่ปัญหา' };
    var openId = '';
    ui.mount(el, [out, detail]);
    function statusSel(r, after) {
      var sel = h('select', { 'aria-label': 'สถานะของ ' + r.id, onchange: function () {
        api.call('admin.problem.update', { id: r.id, status: sel.value }).then(function (d) { ui.toast('บันทึกแล้ว'); draw(d); if (after) after(); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      } }, Object.keys(STATUS).map(function (k) { return h('option', { value: k, text: STATUS[k], selected: r.status === k }); }));
      return sel;
    }
    function errRow(e) {
      return h('tr', {}, h('td.small', { text: when(e.createdAt) }), h('td.mono.small', { text: e.id }), h('td.mono.small', { text: e.action }),
        h('td.mono.small', { text: e.code }), h('td.small', {}, h('div', { text: e.message }),
          e.detail ? h('details', {}, h('summary.small.muted', { text: 'รายละเอียด' }), h('pre.rp-pre', { text: e.detail })) : null,
          e.ids ? h('div.small.muted.mono', { text: e.ids }) : null),
        h('td.small', { text: e.email || '–' }));
    }
    function draw(d) {
      var rows = d.rows.map(function (r) {
        return h('tr' + (r.id === openId ? '.on' : ''), {},
          h('td.small', { text: when(r.createdAt) }),
          h('td', {}, h('strong.mono', { text: r.id }), h('div.small', { text: r.areaName })),
          h('td', {}, h('a', { href: 'mailto:' + r.email + '?subject=' + encodeURIComponent('เรื่อง ' + r.id + ' · Role Intelligence'), text: r.email }), r.org ? h('div.small.muted', { text: r.org }) : null),
          h('td.small', {}, h('div', { text: r.what || '(ไม่ได้พิมพ์)' }),
            h('div.small.muted', { text: [r.errorRef ? 'รหัส ' + r.errorRef : '', r.failed ? 'คำสั่งไม่สำเร็จ ' + r.failed : '', 'เครดิต: ' + r.chargedName].filter(Boolean).join(' · ') })),
          h('td', {}, statusSel(r), r.note ? h('div.small.muted', { text: r.note }) : null),
          h('td', {}, ui.button('ghost.small-btn', 'ดู', function () { show(r.id); })));
      });
      var e = d.errors;
      ui.mount(out, [
        ui.note('info', 'เรื่องที่ผู้ใช้แจ้งจากปุ่ม "แจ้งปัญหา" ในแอป · ระบบแนบหน้าที่อยู่ เบราว์เซอร์ และคำสั่งล่าสุด (ไม่มีเนื้อหา JD) · อีเมลแจ้งไปที่ ' + d.notify + ' ทุกครั้ง'),
        h('div.stats', {},
          stat('เรื่องใหม่', num(d.newCount) + ' เรื่อง', 'ทั้งหมด ' + num(d.rows.length), d.newCount ? 'pink' : null),
          stat('error ใน 7 วัน', num(e.week) + ' ครั้ง', 'error ที่ระบบให้รหัสอ้างอิง', e.week ? 'pink' : null),
          stat('เกิดบ่อยสุด', e.top.length ? num(e.top[0].count) + ' ครั้ง' : '–', e.top.slice(0, 3).map(function (x) { return x.key + ' (' + x.count + ')'; }).join(' · '))),
        d.rows.length ? table(['เมื่อ', 'เรื่อง', 'ผู้แจ้ง', 'เกิดอะไรขึ้น', 'สถานะ', ''], rows) : h('p.muted', { text: 'ยังไม่มีใครแจ้งปัญหา' }),
        h('h2', { text: 'error ล่าสุด (7 วัน)' }),
        h('p.muted.small', { text: 'error ที่ไม่ใช่ความผิดของผู้ใช้ (บั๊ก, AI ไม่ตอบ, Drive มีปัญหา) ผู้ใช้เห็นรหัสอ้างอิง ERR-… · เก็บ 90 วัน' }),
        table(['เมื่อ', 'รหัส', 'คำสั่ง', 'code', 'ข้อความ', 'ผู้ใช้'], e.latest.map(errRow))]);
    }
    function show(id) {
      openId = id;
      ui.mount(detail, h('p.muted', { text: 'กำลังโหลดรายละเอียด…' }));
      api.call('admin.problem.get', { id: id }).then(function (d) {
        var r = d.report, c = d.context || {};
        var note = h('textarea', { rows: 2, maxlength: 1000, placeholder: 'บันทึกของทีม เช่น สาเหตุ วิธีแก้ คืนเครดิตแล้วหรือยัง' }, r.note || '');
        var save = ui.button('primary.small-btn', 'บันทึกโน้ต', function () {
          ui.busy(save, 'กำลังบันทึก…', function () { return api.call('admin.problem.update', { id: r.id, note: note.value }).then(function (x) { ui.toast('บันทึกแล้ว'); draw(x); }); })
            .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
        var recent = (c.recent || []).slice().reverse().map(function (x) {
          return h('tr', {}, h('td.small', { text: when(x.at) }), h('td.mono.small', { text: x.a }), h('td.small', { text: x.ok ? 'สำเร็จ' : 'ไม่สำเร็จ ' + x.code }),
            h('td.mono.small', { text: x.ref || '' }), h('td.small', { text: (x.ms / 1000).toFixed(1) + ' วิ' }));
        });
        var ai = d.ai.map(function (a) {
          return h('tr', {}, h('td.small', { text: when(a.createdAt) }), h('td.mono.small', { text: a.task }), h('td.small', { text: a.provider + ' · ' + a.model + ' · ครั้งที่ ' + a.attempt }),
            h('td.small', { text: a.status + (a.httpStatus ? ' ' + a.httpStatus : '') }), h('td.small', { text: (a.seconds === '' ? '' : a.seconds + ' วิ') }), h('td.small', { text: a.error || '' }));
        });
        var credits = d.credits.map(function (l) {
          return h('tr', {}, h('td.small', { text: when(l.createdAt) }), h('td.mono.small', { text: l.action }), h('td.mono', { text: (l.amount > 0 ? '+' : '') + l.amount }), h('td.small', { text: l.note || '' }));
        });
        ui.mount(detail, h('section.card.stack', {},
          h('div.row-between', {}, h('h2', {}, 'เรื่อง ', h('span.mono', { text: r.id })), ui.button('ghost.small-btn', 'ปิด', function () { openId = ''; ui.mount(detail, null); })),
          h('p', { text: r.what || '(ไม่ได้พิมพ์)' }),
          h('p.small.muted', { text: [r.areaName, 'แจ้งเมื่อ ' + when(r.createdAt), 'เครดิต: ' + r.chargedName, r.errorRef ? 'รหัส ' + r.errorRef : ''].filter(Boolean).join(' · ') }),
          h('p.small', {}, h('a', { href: 'mailto:' + r.email + '?subject=' + encodeURIComponent('เรื่อง ' + r.id + ' · Role Intelligence'), text: 'ตอบทางอีเมล ' + r.email }), r.org ? ' · ' + r.org : ''),
          d.position ? h('p.small', { text: 'ตำแหน่ง: ' + d.position.title + ' (' + (d.position.code || d.position.id) + ') · ' + (d.position.tier || '-') + ' · ' + d.position.status }) : null,
          h('div.row', {}, statusSel(r, function () { show(r.id); })),
          h('label.field', {}, h('span', { text: 'โน้ตของทีม (ผู้ใช้ไม่เห็น)' }), note), h('div.row.end', {}, save),
          h('h3', { text: 'error ที่เกี่ยวข้อง' }), d.errors.length ? table(['เมื่อ', 'รหัส', 'คำสั่ง', 'code', 'ข้อความ', 'ผู้ใช้'], d.errors.map(errRow)) : h('p.muted.small', { text: 'ไม่พบ error ของผู้ใช้นี้ใน 24 ชั่วโมงก่อนแจ้ง' }),
          h('h3', { text: 'คำสั่งล่าสุดจากเบราว์เซอร์' }), table(['เมื่อ', 'คำสั่ง', 'ผล', 'รหัส', 'เวลา'], recent),
          h('h3', { text: 'การเรียก AI ของตำแหน่งนี้' }), d.ai.length ? table(['เมื่อ', 'งาน', 'โมเดล', 'ผล', 'เวลา', 'error'], ai) : h('p.muted.small', { text: 'ไม่มี' }),
          h('h3', { text: 'เครดิตของบริษัทช่วงนั้น' }), d.credits.length ? table(['เมื่อ', 'รายการ', 'เครดิต', 'หมายเหตุ'], credits) : h('p.muted.small', { text: 'ไม่มีรายการ' }),
          h('details', {}, h('summary.small.muted', { text: 'หน้า เวอร์ชัน และเบราว์เซอร์' }),
            h('pre.rp-pre', { text: ['หน้า: ' + (c.page || '-'), 'เวอร์ชันหน้าเว็บ: ' + (c.app || '-'), 'เบราว์เซอร์: ' + (c.browser || '-'), 'ขนาดจอ: ' + (c.screen || '-'), 'ภาษา: ' + (c.lang || '-'), 'ออนไลน์: ' + (c.online === false ? 'ไม่' : 'ใช่')].join('\n') }))));
        detail.scrollIntoView({ block: 'start' });
      }, function (e) { ui.mount(detail, ui.note('err', ui.errorText(e))); });
    }
    ui.mount(out, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('admin.problems').then(draw, function (e) { ui.mount(out, ui.note('err', ui.errorText(e))); });
  }

  // ---------------- ความเห็นผู้ใช้ (UserFeedback.js) ----------------
  function feedbackTab(el) {
    var out = h('div.stack');
    ui.mount(el, out);
    var SEC = { responsibilities: 'หน้าที่หลัก', outputs: 'ผลงานที่ต้องได้', kpi: 'ตัวชี้วัด', qualifications: 'คุณสมบัติ', competency: 'Competency',
      scope: 'ขอบเขตงานและอำนาจ', purpose: 'วัตถุประสงค์', other: 'หมวดอื่น', none: 'ไม่ต้องแก้' };
    var USE = { none: 'ไม่ให้ใช้', anon: 'ใช้ได้ ไม่ระบุชื่อ', named: 'ใช้ได้ พร้อมชื่อบริษัท' };
    function draw(d) {
      var secs = Object.keys(d.sections).sort(function (a, b) { return d.sections[b] - d.sections[a]; });
      var rows = d.rows.map(function (r) {
        return h('tr', {},
          h('td.small', { text: when(r.created_at) }),
          h('td', {}, h('div', { text: r.email }), r.org ? h('div.small.muted', { text: r.org }) : null, h('div.small.muted', { text: r.position })),
          h('td', {}, h('strong', { text: '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating) }), h('div.small', { text: 'แนะนำ ' + r.nps + '/10' })),
          h('td.small', { text: r.sections.map(function (k) { return SEC[k] || k; }).join(', ') }),
          h('td.small', { text: r.comment }),
          h('td.small', { text: USE[r.use] || r.use }));
      });
      ui.mount(out, [
        ui.note('info', 'แบบสอบถามหลัง Role Profile / Blueprint ฉบับแรก ถามครั้งเดียวต่อบริษัท ตอบแล้วได้ 2 เครดิต (1 ครั้งต่อเลขผู้เสียภาษี) · ให้ 1–2 ดาว ระบบส่งอีเมลแจ้งคุณทันที'),
        h('div.stats', {},
          stat('ตอบแล้ว', num(d.answered) + ' บริษัท', 'กดไม่ตอบ ' + num(d.dismissed)),
          stat('คะแนนเฉลี่ย', d.avgRating === null ? '–' : d.avgRating + ' / 5', 'ใช้งานได้จริงแค่ไหน', d.avgRating !== null && d.avgRating < 3 ? 'pink' : null),
          stat('NPS', d.nps === null ? '–' : String(d.nps), '% แนะนำ (9–10) ลบ % ไม่แนะนำ (0–6)'),
          stat('หมวดที่ต้องแก้บ่อย', secs.length ? (SEC[secs[0]] || secs[0]) : '–', secs.slice(0, 4).map(function (k) { return (SEC[k] || k) + ' ' + d.sections[k]; }).join(' · '))),
        d.rows.length ? table(['เมื่อ', 'ผู้ใช้ / ตำแหน่ง', 'คะแนน', 'ต้องแก้', 'อยากให้ปรับ', 'ใช้ประชาสัมพันธ์'], rows) : h('p.muted', { text: 'ยังไม่มีคนตอบ' })]);
    }
    ui.mount(out, h('p.muted', { text: 'กำลังโหลด…' }));
    api.call('admin.feedback').then(draw, function (e) { ui.mount(out, ui.note('err', ui.errorText(e))); });
  }

  // ---------------- ภาพรวม ----------------
  function overviewTab(el) {
    var out = h('div.stack');
    ui.mount(el, [h('div.row-between', {}, h('p.muted', { text: 'ตัวเลขคำนวณจากข้อมูลจริงทุกครั้งที่เปิด' }), periodPicker(function () { overviewTab(el); })), out]);
    swr('admin.overview', { days: period }, out, function (o) {
      var max = Math.max(1, o.funnel[0].count);
      ui.mount(out, [
        o.unpricedModels.length ? ui.note('warn', 'ยังไม่มีราคาของโมเดล ' + o.unpricedModels.join(', ') + ' ค่า AI จึงยังไม่รวมโมเดลนี้ ใส่ราคาได้ที่แท็บค่า AI') : null,
        h('div.stats', {},
          stat('ผู้ใช้ทั้งหมด', num(o.users.total), 'ใหม่วันนี้ ' + num(o.users.today) + ' · 7 วัน ' + num(o.users.week) + ' · 30 วัน ' + num(o.users.month)),
          stat('เข้าใช้ใน 7 วัน', num(o.users.active), o.users.suspended ? 'ถูกระงับ ' + num(o.users.suspended) + ' บัญชี' : 'บริษัททั้งหมด ' + num(o.orgs)),
          stat('JD ที่สร้าง', num(o.jds.total), 'Brief ' + o.jds.byTier.bronze + ' · Profile ' + o.jds.byTier.silver + ' · Blueprint ' + o.jds.byTier.gold),
          stat('ตำแหน่งที่เริ่มทำ', num(o.positions), 'รวมที่ยังไม่ได้สร้าง JD'),
          o.mailLeft === null || o.mailLeft === undefined ? null : stat('อีเมลที่ส่งได้อีกวันนี้', num(o.mailLeft), 'รหัสเข้าสู่ระบบ แจ้งชำระเงิน และอีเมลเตือน ใช้โควตาเดียวกัน เริ่มนับใหม่ทุกวัน', o.mailLeft < 100 ? 'pink' : '')),
        h('div.stats', {},
          stat('รายได้', baht(o.revenue), o.revenue ? 'จากการซื้อเครดิตที่ชำระแล้ว' : 'ยังไม่มีคำสั่งซื้อที่ยืนยันรับเงิน', 'green'),
          stat('ค่า AI', baht(o.aiCost), 'ค่าที่จ่ายให้ผู้ให้บริการ AI', 'pink'),
          stat('กำไรขั้นต้น', baht(o.margin), 'รายได้ − ค่า AI (ยังไม่รวมค่าอื่น)'),
          stat('เครดิตที่ลูกค้าถืออยู่', ui.fmtCredits(o.credits.outstanding), 'แจกฟรี ' + ui.fmtCredits(o.credits.given) + ' · ขาย ' + ui.fmtCredits(o.credits.bought) + ' · ใช้ไป ' + ui.fmtCredits(o.credits.used) +
            (o.credits.expired ? ' · หมดอายุ ' + ui.fmtCredits(o.credits.expired) : '') + (o.credits.cancelled ? ' · ยกเลิกจากการลบบัญชี ' + ui.fmtCredits(o.credits.cancelled) : ''))),
        maintenanceNote(o.maintenance),
        h('section.card', {},
          h('h2', { text: 'ลูกค้าใหม่ไปถึงขั้นไหน' }),
          h('p.muted', { text: 'นับเฉพาะคนที่สมัครในช่วงเวลาที่เลือก ช่วยให้เห็นว่าคนหลุดตรงไหน' }),
          h('ol.funnel', {}, o.funnel.map(function (f, i) {
            var pct = Math.round(f.count / max * 100);
            return h('li', {},
              h('span.funnel-label', { text: FUNNEL_LABEL[f.step] }),
              h('span.funnel-bar', { 'aria-hidden': 'true' }, h('span', { style: 'width:' + pct + '%' })),
              h('span.funnel-num', { text: num(f.count) + (i ? ' · ' + pct + '%' : '') }));
          })))
      ]);
    });
  }

  /** One line on the automatic clean-up (Maintenance.js): when it last ran and what it removed. */
  function maintenanceNote(m) {
    if (!m) return null;
    var btn = ui.button('ghost.small-btn', 'สำรองตอนนี้', function () {
      ui.busy(btn, 'กำลังสำรอง…', function () { return api.call('admin.backup.run').then(function (s) { ui.toast('สำรองแล้ว ' + when(s.backupAt)); }); })
        .catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
    });
    var backup = h('p.small.muted.row', { style: 'align-items:center;gap:10px' },
      h('span', { text: m.backupError ? 'สำรองฐานข้อมูลครั้งล่าสุดไม่สำเร็จ: ' + m.backupError :
        m.backupAt ? 'สำรองฐานข้อมูลอัตโนมัติทุก 7 วัน ล่าสุด ' + when(m.backupAt) + ' · เก็บไว้ ' + num(m.backups) + ' ชุดในโฟลเดอร์ Drive "Role Intelligence · สำรองฐานข้อมูล"' :
        'ยังไม่เคยสำรองฐานข้อมูล (ระบบจะสำรองเองภายในวันนี้)' }), btn);
    if (!m.cleanedAt) return backup;
    var c = m.cleaned || {};
    var r = m.retention || {};
    var removed = (c.sessions || 0) + (c.login_codes || 0) + (c.ai_calls || 0) + (c.audit_log || 0);
    var clean = h('p.small.muted', { text: 'ล้างข้อมูลเก่าอัตโนมัติเดือนละครั้ง ล่าสุด ' + when(m.cleanedAt) + ' ลบ ' + num(removed) + ' แถว' +
      ' (บันทึกการเรียก AI เก็บ ' + num(r.AI_CALLS_DAYS) + ' วัน · บันทึกการใช้งาน ' + num(r.AUDIT_LOG_DAYS) + ' วัน · รหัสเข้าสู่ระบบและ session ที่หมดอายุ)' +
      (m.expired && m.expired.credits ? ' · วันนี้เครดิตหมดอายุ ' + ui.fmtCredits(m.expired.credits) + ' เครดิต จาก ' + num(m.expired.orgs) + ' บริษัท' : '') });
    return h('div', {}, clean, backup);
  }

  // ---------------- ค่า AI ----------------
  function costTab(el) {
    var out = h('div.stack');
    ui.mount(el, [h('div.row-between', {}, h('p.muted', { text: 'คิดจากจำนวน token ที่บันทึกทุกครั้งที่เรียก AI × ราคาโมเดลด้านล่าง' }), periodPicker(function () { costTab(el); })), out]);
    swr('admin.aiCost', { days: period }, out, function (r) { renderCost(out, r, el); });
  }

  function renderCost(out, r, el) {
    var rate = r.bahtPerCredit;
    var perJd = h('section.card', {},
      h('h2', { text: 'ต้นทุน AI ต่อ JD หนึ่งฉบับ' }),
      h('p.muted', { text: 'ตัวเลือกคำตอบ (เฉลี่ยต่อตำแหน่ง) + เขียน JD ครั้งแรกที่ระดับนั้น เทียบกับรายได้จากเครดิต (คิดราคาต่อเครดิตต่ำสุด ' + baht(rate.value) + ' จากแพ็ก ' + rate.pack + ' ไม่รวม VAT)' }),
      table(['ระดับ', 'ตัวเลือกคำตอบ', 'เขียน JD', 'รวมต่อ JD', 'เครดิต', 'รายได้', 'เหลือหลังหักค่า AI'], r.perJd.map(function (x) {
        var left = x.total === null ? null : x.revenue - x.total;
        return h('tr', {}, h('td', {}, ui.tierPill(x.tier)), h('td', { text: baht(x.chips) }), h('td', { text: x.write === null ? 'ยังไม่มีข้อมูล' : baht(x.write) }),
          h('td', {}, h('strong', { text: x.total === null ? '–' : baht(x.total) })), h('td', { text: x.credits ? ui.fmtCredits(x.credits) : 'ฟรี' }),
          h('td', { text: baht(x.revenue) }), h('td' + (left !== null && left < 0 ? '.neg' : ''), { text: left === null ? '–' : baht(left) }));
      })),
      h('p.small.muted', { text: 'ตัวเลือกคำตอบเฉลี่ย ' + baht(r.chipsPerPosition) + ' ต่อตำแหน่ง (' + num(r.positions) + ' ตำแหน่งในช่วงนี้) · Role Brief ฟรีจึงเป็นต้นทุนทั้งหมด' }));

    var gens = h('section.card', {},
      h('h2', { text: 'การสร้าง JD แยกระดับและแบบ' }),
      table(['ระดับ', 'แบบ', 'ครั้ง', 'ค่า AI เฉลี่ย', 'เวลาเฉลี่ย', 'เครดิตเฉลี่ย', 'เหลือต่อครั้ง'], r.generations.map(function (g) {
        return h('tr', {}, h('td', {}, ui.tierPill(g.tier)), h('td', { text: KIND_LABEL[g.kind] || g.kind }), h('td', { text: num(g.count) }),
          h('td', { text: baht(g.avgCost) }), h('td', { text: g.avgSeconds + ' วิ' }), h('td', { text: ui.fmtCredits(g.avgCredits) }),
          h('td' + (g.margin < 0 ? '.neg' : ''), { text: baht(g.margin) }));
      })),
      h('p.small.muted', { text: 'เขียนใหม่ทั้งฉบับ 2 ครั้งแรกของแต่ละระดับไม่คิดเครดิต จึงอาจติดลบได้' }));

    var tasks = h('section.card', {},
      h('h2', { text: 'แยกตามงาน' }),
      table(['งาน', 'ครั้ง', 'ล้มเหลว', 'ค่า AI รวม', 'ต่อครั้ง', 'เวลาเฉลี่ย', 'token เข้า / ออก'], r.tasks.map(function (t) {
        return h('tr', {}, h('td', { text: TASK_LABEL[t.task] || t.task }), h('td', { text: num(t.calls) }), h('td' + (t.failed ? '.neg' : ''), { text: num(t.failed) }),
          h('td', { text: baht(t.cost) }), h('td', { text: baht(t.perCall) }), h('td', { text: t.avgSeconds + ' วิ' }),
          h('td.mono', { text: num(t.inTokens) + ' / ' + num(t.outTokens) }));
      })));

    var maxDay = Math.max.apply(null, [0.01].concat(r.daily.map(function (d) { return d.cost; })));
    var daily = h('section.card', {},
      h('div.row-between', {}, h('h2', { text: 'ค่า AI รายวัน' }), h('strong', { text: 'รวม ' + baht(r.total) })),
      r.daily.length ? h('div.daybars', { role: 'img', 'aria-label': 'กราฟค่า AI รายวัน' }, r.daily.map(function (d) {
        return h('div.daybar', { title: d.day + ' · ' + baht(d.cost) },
          h('span.daybar-fill', { style: 'height:' + Math.max(2, Math.round(d.cost / maxDay * 100)) + '%' }),
          h('span.daybar-label', { text: d.day.slice(8) + '/' + d.day.slice(5, 7) }));
      })) : h('p.muted', { text: 'ยังไม่มีการเรียก AI ในช่วงนี้' }),
      h('p.small.muted', { text: 'เรียก AI ' + num(r.calls) + ' ครั้ง ล้มเหลว ' + num(r.failed) + ' ครั้ง (ครั้งที่ล้มเหลวมักไม่มีค่าใช้จ่าย)' }));

    ui.mount(out, [
      r.unpricedModels.length ? ui.note('warn', 'ยังไม่มีราคาของ ' + r.unpricedModels.join(', ') + ' ตัวเลขด้านล่างจึงยังไม่รวมโมเดลนี้') : null,
      perJd, daily, gens, tasks, pricesCard(r, el)]);
  }

  var PROV_LABEL = { anthropic: 'Anthropic Claude', openai: 'OpenAI', google: 'Google Gemini' };
  var SOURCE_LABEL = { litellm: 'ราคาตรงจากผู้ให้บริการ', openrouter: 'ราคาผ่าน OpenRouter (อาจต่างจากราคาตรง)', 'default': 'ค่าเริ่มต้นในระบบ' };

  function pricesCard(r, el) {
    var P = r.prices;
    var inUse = {};
    r.modelsSeen.forEach(function (m) { inUse[m] = true; });
    var groups = {};
    Object.keys(P.models).forEach(function (m) {
      var x = P.models[m];
      var prov = x.provider || 'other';
      var isNew = Object.keys(P.featured || {}).some(function (k) { return (P.featured[k] || []).indexOf(m) >= 0; });
      if (!isNew && !inUse[m]) return; // only what is newest or what this system uses
      (groups[prov] = groups[prov] || []).push(m);
    });
    r.unpricedModels.forEach(function (m) { (groups.other = groups.other || []).push(m); });
    var rows = [];
    ['anthropic', 'openai', 'google', 'other'].forEach(function (prov) {
      if (!groups[prov]) return;
      rows.push(h('tr.group-row', {}, h('td', { colspan: '4' }, h('strong', { text: PROV_LABEL[prov] || 'อื่น ๆ' }))));
      groups[prov].sort().forEach(function (m) {
        var x = P.models[m];
        rows.push(h('tr', {},
          h('td', {}, h('span.mono', { text: m }), inUse[m] ? h('span.pill', { text: 'ใช้อยู่' }) : null),
          h('td.mono', { text: x ? '$' + x['in'] : '–' }),
          h('td.mono', { text: x ? '$' + x.out : '–' }),
          h('td.small', { text: x ? (SOURCE_LABEL[x.source] || x.source) : 'ยังหาราคาไม่ได้' })));
      });
    });
    var refresh = ui.button('small-btn', 'อัปเดตราคาตอนนี้', function () {
      ui.busy(refresh, 'กำลังดึงราคา…', function () {
        return api.call('admin.prices.refresh', { days: period }).then(function (res) {
          renderCost(el.querySelector('.stack'), res, el);
          ui.toast(res.prices.errors && res.prices.errors.length ? 'ดึงได้บางส่วน: ' + res.prices.errors.join(', ') : 'อัปเดตราคาแล้ว คำนวณใหม่ให้แล้ว');
        });
      }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
    }, { icon: 'history' });
    return h('section.card', {},
      h('div.row-between', {}, h('h2', { text: 'ราคาโมเดล' }), refresh),
      h('p.muted', { text: 'ระบบดึงราคาเองทุก 7 วัน: ทุกระดับราคาที่แต่ละค่ายออกในช่วง 6 เดือนล่าสุด (รวมรุ่นเล็กราคาถูก) และทุกรุ่นที่ระบบนี้ใช้อยู่ · ราคาเป็น USD ต่อ 1 ล้าน token' }),
      h('div.stats', {},
        stat('อัตราแลกเปลี่ยน', '1 $ = ' + Number(P.usdThb).toLocaleString('th-TH', { maximumFractionDigits: 2 }) + ' ฿', P.fx ? 'จาก ' + P.fx.source : 'ค่าเริ่มต้น (ยังดึงไม่ได้)'),
        stat('ดึงราคาล่าสุด', P.fetched_at ? new Date(P.fetched_at).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : 'ยังไม่เคย',
          (P.fetched_at ? 'เวลา ' + new Date(P.fetched_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น. · ' : '') +
          (P.errors && P.errors.length ? 'ไม่สำเร็จบางแหล่ง: ' + P.errors.join(', ') : 'ราคาตรงจากรายการราคา LiteLLM · รุ่นใหม่จาก OpenRouter'))),
      table(['โมเดล', 'input', 'output', 'ที่มาของราคา'], rows, 'prices'));
  }

  // ---------------- ลูกค้าและเครดิต ----------------
  function customersTab(el) {
    var list = h('div.stack');
    var q = h('input', { type: 'search', placeholder: 'ค้นหาด้วยอีเมล ชื่อบริษัท หรือเลขผู้เสียภาษี', 'aria-label': 'ค้นหาลูกค้า' });
    var search = ui.debounce(function () { load(); }, 350);
    q.addEventListener('input', search);
    ui.mount(el, [h('div.row', {}, q), list]);
    function load() {
      swr('admin.orgs', { q: q.value }, list, function (r) {
        ui.mount(list, [
          h('p.muted', { text: 'พบ ' + num(r.total) + ' บริษัท' + (r.total > r.rows.length ? ' แสดง ' + r.rows.length + ' รายการล่าสุด' : '') + ' · ไม่แสดงเนื้อหา JD ของลูกค้า' }),
          table(['บริษัท', 'ผู้ใช้', 'เครดิต', 'ตำแหน่ง / JD', 'ใช้ล่าสุด', ''], r.rows.map(row), 'customers')]);
      }, !!q.value);
    }
    function row(o) {
      var users = h('div.stack-tight', {}, o.users.map(function (u) {
        var off = u.status !== 'active';
        var who = [u.name && u.name !== u.email.split('@')[0] ? u.name : '', u.job_title, u.phone].filter(Boolean).join(' · ');
        return h('div.user-line', {},
          h('span' + (off ? '.struck' : ''), { text: u.email }),
          who ? h('span.small.muted.block', { text: who }) : null,
          u.deleteRequestedAt ? h('span.pill.del-pill', { text: 'ขอลบบัญชี ' + new Date(u.deleteRequestedAt).toLocaleDateString('th-TH'), title: u.deleteReason || '' }) : null,
          u.role === 'admin' ? h('span.pill', { text: 'admin' }) : null,
          off ? h('span.pill.gray', { text: 'ถูกระงับ' }) : null,
          u.role === 'admin' ? null : h('div.row-tight', {},
            ui.button('small-btn' + (off ? '' : '.danger'), off ? 'เปิดใช้บัญชี' : 'ระงับบัญชี', function () { toggleUser(u, off); }, { icon: off ? 'check' : 'lock' }),
            ui.button('small-btn.danger', 'ลบบัญชี', function () { removeUser(u); }, { icon: 'trash' })));
      }));
      return h('tr', {},
        h('td', {}, h('strong', { text: o.name || '(ยังไม่ตั้งชื่อ)' }), o.business_type ? h('div.small.muted', { text: o.business_type }) : null, taxLine(o)),
        h('td', {}, users),
        h('td', {}, h('strong.credit-cell', { text: ui.fmtCredits(o.balance) }),
          o.briefExtra ? h('div.small.muted', { text: '+ Role Brief ฟรี ' + o.briefExtra }) : null),
        h('td', { text: num(o.positions) + ' / ' + num(o.jds) }),
        h('td.small', { text: when(o.last_login_at) }),
        h('td', {}, h('div.row-tight', {},
          ui.button('small-btn', 'ปรับเครดิต', function () { adjust(o); }, { icon: 'credits' }),
          ui.button('ghost.small-btn', 'เพิ่ม Role Brief', function () { grantBriefs(o); }, { icon: 'plus' }),
          ui.button('ghost.small-btn', 'ประวัติ', function () { ledger(o); }, { icon: 'history' }),
          o.jds ? ui.button('ghost.small-btn', 'ใช้เป็น JD ตัวอย่าง', function () { pickSample(o); }, { icon: 'jds' }) : null)));
    }
    // taxpayer id: company bonuses are given once per id; the number can be checked by hand at DBD (copy, then search there)
    function taxLine(o) {
      if (!o.taxId) return h('div.small.muted', { text: 'ยังไม่กรอกเลขผู้เสียภาษี' });
      return h('div.tax-line', {},
        o.legalName ? h('div.small', { text: o.legalName + (o.taxType === 'person' ? ' (บุคคลธรรมดา)' : '') }) : null,
        h('div.row-tight', {},
          h('span.mono.small', { text: o.taxId }),
          o.taxDuplicate ? h('span.pill.del-pill', { text: 'เลขซ้ำ ไม่ได้โบนัส', title: 'เลขนี้มีบริษัทอื่นใช้ก่อน' })
            : o.taxShared ? h('span.pill', { text: 'มีบัญชีอื่นใช้เลขนี้' }) : null,
          ui.button('ghost.small-btn', 'ค้นที่ DBD', function () {
            var done = function () { ui.toast('คัดลอกเลขแล้ว วางในช่องค้นหาของ DBD'); };
            try { navigator.clipboard.writeText(o.taxId).then(done, done); } catch (e) { done(); }
            window.open('https://datawarehouse.dbd.go.th/', '_blank', 'noopener');
          }, { icon: 'copy' })));
    }
    function adjust(o) {
      var amount = h('input.mono', { type: 'number', step: '0.5', id: 'adj-amount', placeholder: 'เช่น 10 หรือ -2' });
      var reason = h('input', { type: 'text', id: 'adj-reason', maxlength: '200', placeholder: 'เช่น ให้ลองใช้งาน, ชดเชยระบบขัดข้อง' });
      var body = h('div.stack', {},
        h('p', { text: (o.name || o.users.map(function (u) { return u.email; }).join(', ')) + ' · ตอนนี้มี ' + ui.fmtCredits(o.balance) + ' เครดิต' }),
        h('label.field', { for: 'adj-amount' }, 'จำนวน (ใส่ลบเพื่อหัก)', amount),
        h('label.field', { for: 'adj-reason' }, 'เหตุผล (บันทึกไว้ในประวัติ แก้ทีหลังไม่ได้)', reason));
      ui.confirmBox('ปรับเครดิต', body, 'บันทึก').then(function (yes) {
        if (!yes) return;
        api.call('admin.credits.adjust', { orgId: o.id, amount: Number(amount.value), reason: reason.value }).then(function (r) {
          ui.toast('บันทึกแล้ว เหลือ ' + ui.fmtCredits(r.balance) + ' เครดิต');
          if (app.me.org.id === o.id) app.refreshMe();
          load();
        }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
    // extra free Role Briefs, once, never expire; used after the month's free ones (owner 2026-12-12)
    function grantBriefs(o) {
      var amount = h('input.mono', { type: 'number', step: '1', min: '1', max: '100', id: 'gb-amount', value: '10' });
      var reason = h('input', { type: 'text', id: 'gb-reason', maxlength: '200', placeholder: 'เช่น ให้ทดลองใช้งาน' });
      var body = h('div.stack', {},
        h('p', { text: (o.name || o.users.map(function (u) { return u.email; }).join(', ')) + (o.briefExtra ? ' · มีสิทธิ์พิเศษเหลือ ' + o.briefExtra + ' ครั้ง' : '') }),
        h('p.small.muted', { text: 'ให้ครั้งเดียว ไม่หมดอายุ ใช้ต่อจากสิทธิ์ฟรีเดือนละ ' + ((app.me.credits && app.me.credits.pricing || {}).freeBriefPerMonth || 3) + ' ครั้งที่ทุกบริษัทได้ (ไม่หักเครดิต)' }),
        h('label.field', { for: 'gb-amount' }, 'จำนวน Role Brief (1–100)', amount),
        h('label.field', { for: 'gb-reason' }, 'เหตุผล (บันทึกไว้ แก้ทีหลังไม่ได้)', reason));
      ui.confirmBox('เพิ่มสิทธิ์ Role Brief ฟรี', body, 'เพิ่มสิทธิ์').then(function (yes) {
        if (!yes) return;
        api.call('admin.briefs.grant', { orgId: o.id, amount: Number(amount.value), reason: reason.value }).then(function (r) {
          ui.toast('เพิ่มแล้ว ตอนนี้สร้าง Role Brief ฟรีได้อีก ' + r.briefLeft + ' ครั้ง');
          if (app.me.org.id === o.id) app.refreshMe();
          load();
        }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
    function ledger(o) {
      api.call('admin.org.ledger', { orgId: o.id }).then(function (rows) {
        var body = table(['วันที่', 'รายการ', 'เครดิต', 'หมายเหตุ'], rows.map(function (r) {
          return h('tr', {}, h('td.small', { text: when(r.created_at) }), h('td', { text: ACTION_LABEL[r.action] || (/^out_/.test(r.action) ? 'สร้างเอกสารต่อยอดจาก JD' : r.action) }),
            h('td.mono' + (r.amount < 0 ? '.neg' : '.pos'), { text: (r.amount > 0 ? '+' : '') + ui.fmtCredits(r.amount) }), h('td.small', { text: r.note || '' }));
        }), 'ledger');
        ui.confirmBox('ประวัติเครดิต · ' + (o.name || o.users[0] && o.users[0].email || ''), body, 'ปิด');
      }, function (e) { ui.toast(ui.errorText(e), 'err'); });
    }
    function pickSample(o) {
      api.call('admin.org.positions', { orgId: o.id }).then(function (list) {
        var chosen = null;
        var body = h('div.stack', {},
          h('p', { text: 'เลือก JD ที่จะแสดงเป็นตัวอย่างให้ผู้ใช้ทุกคน ระบบจะคัดลอกฉบับล่าสุดไปเก็บไว้ (ถ้าเจ้าของแก้ภายหลัง ตัวอย่างไม่เปลี่ยน) และเอาชื่อบริษัทออก' }),
          h('div.stack-tight', {}, list.map(function (x) {
            return h('label.provider', {}, h('span', {}, h('input', { type: 'radio', name: 'sample-pick', value: x.id, onchange: function () { chosen = x; } }),
              ' ' + (x.code ? x.code + (x.refNo && x.refNo !== x.code ? ' (' + x.refNo + ')' : '') + ' · ' : '') + x.title), h('small', {}, ui.tierPill(x.tier), ' ' + ui.rev(x.version, x.lang)));
          })),
          h('p.small.muted', { text: 'ควรขออนุญาตเจ้าของ JD ก่อน ถ้าไม่ใช่บัญชีของคุณเอง' }));
        ui.confirmBox('ใช้เป็น JD ตัวอย่าง · ' + (o.name || o.users[0].email), body, 'ใช้ JD นี้').then(function (yes) {
          if (!yes) return;
          if (!chosen) { ui.toast('ยังไม่ได้เลือก JD', 'err'); return; }
          api.call('admin.sample.set', { positionId: chosen.id }).then(function () {
            ui.toast('ตั้งเป็นตัวอย่างแล้ว ผู้ใช้ทุกคนเห็นได้ที่ "ดูตัวอย่าง JD"');
            app.me.hasSample = true;
          }, function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      }, function (e) { ui.toast(ui.errorText(e), 'err'); });
    }
    /** Two steps: the server lists what goes and what stays, then the admin types the e-mail to confirm. */
    function removeUser(u) {
      api.call('admin.user.deletePreview', { userId: u.id }).then(function (pv) {
        var typed = h('input', { type: 'email', id: 'del-confirm', autocomplete: 'off', placeholder: pv.email });
        var li = function (t) { return h('li', { text: t }); };
        var gone = pv.wholeOrg ? [
          'บัญชีผู้ใช้ ' + pv.email + ' และการเข้าสู่ระบบทั้งหมด',
          'ข้อมูลบริษัท' + (pv.orgName ? ' "' + pv.orgName + '"' : '') + (pv.competencies ? ' และ Competency ของบริษัท' : ''),
          'ตำแหน่ง ' + num(pv.positions) + ' ตำแหน่ง พร้อมคำตอบ และ JD ทุกฉบับ (' + num(pv.versions) + ' Rev.)',
          pv.docs ? 'ไฟล์ JD ใน Google Drive ' + num(pv.docs) + ' ไฟล์ (ย้ายไปถังขยะ Google ลบถาวรใน 30 วัน)' : null,
          pv.ordersRemoved ? 'คำสั่งซื้อที่ยังไม่ได้ชำระ/ยกเลิก ' + num(pv.ordersRemoved) + ' รายการ พร้อมสลิป' : null,
          pv.balance > 0 ? 'เครดิตที่เหลือ ' + ui.fmtCredits(pv.balance) + ' เครดิต ถูกยกเลิก (ไม่คืนเงิน)' : null
        ] : ['บัญชีผู้ใช้ ' + pv.email + ' และการเข้าสู่ระบบทั้งหมด (บริษัทนี้ยังมีผู้ใช้อื่น ' + num(pv.otherUsers) + ' คน ข้อมูลบริษัทและ JD จึงยังอยู่)'];
        var kept = ['ประวัติเครดิต (ไม่มีข้อมูลส่วนตัว) และตัวเลขค่า AI',
          pv.paidKept ? 'คำสั่งซื้อที่ชำระแล้ว ' + num(pv.paidKept) + ' รายการ พร้อมข้อมูลใบกำกับภาษีและสลิป (กฎหมายบัญชีและภาษี 5 ปี)' : null,
          'บันทึกการใช้งาน โดยเอาอีเมลออก'];
        var body = h('div.stack', {},
          pv.deleteRequestedAt ? ui.note('info', 'ผู้ใช้ขอลบเมื่อ ' + when(pv.deleteRequestedAt) + (pv.deleteReason ? ' · เหตุผล: ' + pv.deleteReason : '') + ' · นโยบายสัญญาว่าลบภายใน 30 วัน')
            : ui.note('warn', 'ผู้ใช้ยังไม่ได้ส่งคำขอลบบัญชีจากในแอป ตรวจให้แน่ใจว่าเจ้าของบัญชีขอจริง'),
          h('strong', { text: 'สิ่งที่จะถูกลบ (กู้คืนจากในแอปไม่ได้)' }), h('ul', {}, gone.filter(Boolean).map(li)),
          h('strong', { text: 'สิ่งที่เก็บไว้' }), h('ul', {}, kept.filter(Boolean).map(li)),
          h('p.small.muted', { text: 'ระบบส่งอีเมลแจ้งผู้ใช้ว่าลบแล้ว' }),
          h('label.field', { for: 'del-confirm' }, 'พิมพ์อีเมล ' + pv.email + ' เพื่อยืนยัน', typed));
        ui.confirmBox('ลบบัญชีถาวร?', body, 'ลบบัญชีถาวร').then(function (yes) {
          if (!yes) return;
          if (typed.value.trim().toLowerCase() !== String(pv.email).toLowerCase()) { ui.toast('อีเมลที่พิมพ์ไม่ตรง ยังไม่ได้ลบ', 'err'); return; }
          api.call('admin.user.delete', { userId: u.id, confirmEmail: typed.value }).then(function (r) {
            ui.toast('ลบบัญชีแล้ว' + (r.filesFailed ? ' (ย้ายไฟล์ลงถังขยะไม่ได้ ' + r.filesFailed + ' ไฟล์ อาจถูกลบไปก่อนแล้ว)' : '') + (r.mailed === false ? ' · ส่งอีเมลแจ้งผู้ใช้ไม่สำเร็จ' : ''));
            load();
          }, function (e) { ui.toast(ui.errorText(e), 'err'); });
        });
      }, function (e) { ui.toast(ui.errorText(e), 'err'); });
    }
    function toggleUser(u, isOff) {
      var title = isOff ? 'เปิดใช้บัญชีนี้อีกครั้ง?' : 'ระงับบัญชีนี้?';
      var text = isOff ? u.email + ' จะเข้าระบบได้ตามปกติ' : u.email + ' จะถูกออกจากระบบทันทีและเข้าระบบไม่ได้ ข้อมูลและเครดิตยังอยู่ครบ เปิดใช้ใหม่ได้ภายหลัง';
      ui.confirmBox(title, text, isOff ? 'เปิดใช้' : 'ระงับบัญชี').then(function (yes) {
        if (!yes) return;
        api.call('admin.user.status', { userId: u.id, suspend: !isOff }).then(function () { ui.toast(isOff ? 'เปิดใช้แล้ว' : 'ระงับแล้ว'); load(); },
          function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
    load();
  }

  // ---------------- ผู้ใช้ใหม่ที่ยังไม่เริ่ม ----------------
  var STAGE_LABEL = { company: 'ยังไม่กรอกข้อมูลบริษัท', firstJd: 'กรอกบริษัทแล้ว ยังไม่เริ่ม JD', answering: 'ตอบคำถามค้างไว้ ยังไม่กดสร้าง' };
  var REMIND_LABEL = { r1: 'ฉบับ 1', r2: 'ฉบับ 2', r3: 'ฉบับ 3' };

  function followupTab(el) {
    var out = h('div.stack');
    ui.mount(el, out);
    loading(out);
    api.call('admin.dormant').then(function (d) { renderFollowup(out, d); }, function (e) { failed(out, e); });
  }

  function renderFollowup(out, d) {
    var toggle = ui.button(d.enabled ? '' : 'go', d.enabled ? 'ปิดอีเมลเตือน' : 'เปิดอีเมลเตือนอัตโนมัติ', function () {
      var on = !d.enabled;
      ui.confirmBox(on ? 'เปิดอีเมลเตือนอัตโนมัติ?' : 'ปิดอีเมลเตือน?',
        on ? 'ระบบจะส่งอีเมลถึงผู้ใช้จริงที่สมัครแล้วยังไม่ได้สร้าง JD วันละรอบ (ตอนมีคนเข้าใช้ระบบครั้งแรกของวัน) คนละไม่เกิน 3 ฉบับ ตอนนี้มีคนที่ถึงกำหนด ' + d.dueNow + ' คน'
          : 'จะไม่มีอีเมลเตือนออกไปอีกจนกว่าจะเปิดใหม่', on ? 'เปิดและเริ่มส่ง' : 'ปิด').then(function (yes) {
        if (!yes) return;
        api.call('admin.reminders.set', { enabled: on }).then(function (nd) { renderFollowup(out, nd); ui.toast(on ? 'เปิดแล้ว' : 'ปิดแล้ว'); },
          function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }, { icon: d.enabled ? 'lock' : 'check' });
    var runBtn = d.enabled && d.dueNow ? ui.button('small-btn', 'ส่งรอบนี้เลย (' + d.dueNow + ' คน)', function () {
      ui.busy(runBtn, 'กำลังส่ง…', function () {
        return api.call('admin.reminders.run').then(function (nd) { renderFollowup(out, nd); ui.toast('ส่งแล้ว ' + nd.justSent.sent + ' ฉบับ'); });
      }).catch(function (e) { ui.toast(ui.errorText(e), 'err'); });
    }) : null;

    var status = h('section.card', {},
      h('div.row-between', {}, h('div', {}, h('h2', { text: 'อีเมลเตือนอัตโนมัติ' }),
        h('span.pill' + (d.enabled ? '' : '.gray'), { text: d.enabled ? 'เปิดอยู่' : 'ปิดอยู่' })), h('div.row', {}, runBtn, toggle)),
      h('p.muted', { text: 'ส่งเฉพาะคนที่สมัครแล้วยังไม่มี JD: ฉบับ 1 วันที่ 1 · ฉบับ 2 วันที่ 3 · ฉบับ 3 วันที่ 7 (ห่างกันอย่างน้อย 2 วัน) หยุดทันทีเมื่อเขาสร้าง JD หรือกดเลิกรับ ไม่ส่งถึงคนที่สมัครเกิน 30 วัน ผู้รับตอบกลับได้ อีเมลตอบกลับจะเข้ากล่องของบัญชีที่ระบบใช้ส่ง' }),
      d.lastRun ? h('p.small.muted', { text: 'ส่งรอบล่าสุด ' + when(d.lastRun) + ' · ' + (d.lastResult ? d.lastResult.sent + ' ฉบับ' + (d.lastResult.errors ? ' · ส่งไม่สำเร็จ ' + d.lastResult.errors : '') : '') }) : null,
      h('details.mail-preview', {}, h('summary', { text: 'ดูข้อความทั้ง 3 ฉบับ' }),
        h('div.stack', {}, d.templates.map(function (t) {
          // a sandboxed frame, so even a template that one day carries a customer's name cannot run in the admin page (5.4)
          var frame = h('iframe.mail-body', { srcdoc: t.html, sandbox: '', title: t.subject, style: 'width:100%;height:420px;border:1px solid var(--line);border-radius:4px;background:#fff' });
          return h('div.mail-card', {}, h('div.small.muted', { text: REMIND_LABEL[t.key] + ' · วันที่ ' + t.days }), h('strong', { text: t.subject }), frame);
        }))));

    var rows = d.rows.map(function (r) {
      return h('tr', {},
        h('td', {}, h('span' + (r.status !== 'active' ? '.struck' : ''), { text: r.email })),
        h('td.small', { text: when(r.created_at) + ' · ' + r.days + ' วันก่อน' }),
        h('td', { text: STAGE_LABEL[r.stage] || r.stage }),
        h('td.small', { text: r.sent.length ? r.sent.map(function (x) { return REMIND_LABEL[x.key]; }).join(', ') : '–' }),
        h('td.small', { text: r.unsubscribed ? 'เลิกรับแล้ว' : r.status !== 'active' ? 'ถูกระงับ' : !r.next ? 'ครบแล้ว' : r.next.due ? 'ถึงกำหนด ' + REMIND_LABEL[r.next.key] : 'รอ ' + REMIND_LABEL[r.next.key] }));
    });
    var counts = {};
    d.rows.forEach(function (r) { counts[r.stage] = (counts[r.stage] || 0) + 1; });

    var sample = h('section.card', {},
      h('h2', { text: 'JD ตัวอย่างที่ผู้ใช้เห็น' }),
      d.sample && d.sample.builtIn ? h('p', {}, 'ตอนนี้ใช้ตัวอย่างมาตรฐานของระบบ: ', h('strong', { text: d.sample.title }), ' ', ui.tierPill(d.sample.tier),
        ' (บริษัทสมมติ เปลี่ยนเป็น JD ของลูกค้าได้จากแท็บลูกค้าและเครดิต ปุ่ม "ใช้เป็น JD ตัวอย่าง")') :
      d.sample ? h('p', {}, 'ตอนนี้ใช้ ', h('strong', { text: (d.sample.from.code ? d.sample.from.code + ' · ' : '') + d.sample.title }), ' ', ui.tierPill(d.sample.tier),
        ' ' + ui.rev(d.sample.from.version, d.sample.from.lang) + ' (ตั้งเมื่อ ' + when(d.sample.set_at) + ')') : h('p.muted', { text: 'ยังไม่ได้ตั้ง เลือกได้จากแท็บลูกค้าและเครดิต ปุ่ม "ใช้เป็น JD ตัวอย่าง"' }),
      h('p.small.muted', { text: 'ผู้ใช้เห็นปุ่ม "ดูตัวอย่าง JD" ในหน้าต้อนรับ หน้าสร้าง JD และหน้า JD ของฉันตอนที่ยังไม่มี JD' }),
      d.sample ? h('div.row', {}, h('a.btn.small-btn', { href: '#sample', target: '_blank', text: 'เปิดดูตัวอย่าง' }),
        d.sample.builtIn ? null : ui.button('ghost.small-btn.danger', 'กลับไปใช้ตัวอย่างมาตรฐาน', function () {
          ui.confirmBox('กลับไปใช้ตัวอย่างมาตรฐาน?', 'ผู้ใช้จะเห็น JD ตัวอย่างมาตรฐานของระบบ (HR Manager) แทนตัวอย่างนี้', 'เปลี่ยนกลับ').then(function (yes) {
            if (!yes) return;
            api.call('admin.sample.clear').then(function () { followupTab(out.parentNode); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
          });
        })) : null);

    ui.mount(out, [
      h('div.stats', {},
        stat('สมัครแล้วยังไม่มี JD', num(d.rows.length), ''),
        stat('ยังไม่กรอกบริษัท', num(counts.company || 0), ''),
        stat('กรอกบริษัทแล้ว ยังไม่เริ่ม', num(counts.firstJd || 0), ''),
        stat('ตอบค้างไว้', num(counts.answering || 0), '')),
      status,
      h('section.card', {}, h('h2', { text: 'รายชื่อ' }),
        h('p.muted', { text: 'คนที่ค้างนาน ลองโทรหรือทักไปถามตรง ๆ ได้ผลกว่าอีเมล และได้รู้ว่าติดตรงไหน' }),
        table(['อีเมล', 'สมัครเมื่อ', 'ค้างที่', 'อีเมลที่ส่งแล้ว', 'ฉบับถัดไป'], rows, 'customers')),
      sample]);
  }

  /** A list of e-mails: one per row with a remove button, and a box to add one. → {el, value()} */
  function emailList(id, initial, max, emptyText) {
    var list = (initial || []).slice();
    var rows = h('ul.email-list');
    var input = h('input', { type: 'email', id: id, placeholder: 'name@company.com', autocomplete: 'off',
      onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } } });
    var msg = h('span.small.email-msg', { 'aria-live': 'polite' });
    var addBtn = ui.button('small-btn', 'เพิ่ม', function () { add(); }, { icon: 'plus' });
    function draw() {
      ui.mount(rows, list.length ? list.map(function (e, i) {
        return h('li', {}, h('span', { text: e }),
          ui.button('ghost.icon-btn.danger', '', function () { list.splice(i, 1); draw(); }, { icon: 'trash', 'aria-label': 'ลบ ' + e, title: 'ลบ' }));
      }) : h('li.muted.small', { text: emptyText }));
      var full = list.length >= max;
      input.disabled = full; addBtn.disabled = full;
      input.placeholder = full ? 'ครบ ' + max + ' อีเมลแล้ว' : 'name@company.com';
    }
    function add() {
      var v = input.value.replace(/[;,\s]+/g, '').toLowerCase();   // a pasted "name@x.co;" must not keep the ;
      msg.textContent = '';
      if (!v) return;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { msg.textContent = 'รูปแบบอีเมลไม่ถูกต้อง'; return; }
      if (list.indexOf(v) >= 0) { msg.textContent = 'มีอีเมลนี้แล้ว'; return; }
      if (list.length >= max) { msg.textContent = 'ใส่ได้สูงสุด ' + max + ' อีเมล'; return; }
      list.push(v); input.value = ''; draw(); input.focus();
    }
    draw();
    return { el: h('div.email-box', {}, rows, h('div.row', {}, input, addBtn), msg),
      // An address typed but not added yet still counts when saving.
      value: function () { var v = input.value.trim().toLowerCase(); return v && list.indexOf(v) < 0 ? list.concat([v]) : list.slice(); } };
  }

  // ---------------- การชำระเงิน ----------------
  /** financeOnly: the finance staff's page (#finance) — the order list without the bank/notification settings. */
  function paymentsTab(el, financeOnly) {
    var settingsBox = h('div');
    var listBox = h('div.stack');
    ui.mount(el, [listBox, financeOnly ? null : settingsBox]);
    if (!financeOnly) api.call('admin.pay.settings').then(function (s) { drawSettings(s); }, function (e) { failed(settingsBox, e); });
    loadList();

    function drawSettings(s) {
      var b = s.bank || {};
      var f = {
        bankName: h('input', { type: 'text', id: 'ps-bank', value: b.bankName || '', placeholder: 'ธนาคารไทยพาณิชย์' }),
        branch: h('input', { type: 'text', id: 'ps-branch', value: b.branch || '', placeholder: 'สาขา' }),
        accountName: h('input', { type: 'text', id: 'ps-name', value: b.accountName || '', placeholder: 'บริษัท … จำกัด' }),
        accountNo: h('input', { type: 'text', id: 'ps-no', value: b.accountNo || '', placeholder: '000-000000-0', inputmode: 'numeric' }),
        promptpay: h('input', { type: 'text', id: 'ps-pp', value: s.promptpayId || '', placeholder: 'ไม่บังคับ: เลขผู้เสียภาษีหรือเบอร์ที่ผูก PromptPay' }),
        notify: emailList('ps-notify', s.notifyEmails, 5, 'ยังไม่ได้ใส่ ระบบส่งถึงอีเมลผู้ดูแลระบบ'),
        finance: emailList('ps-finance', s.financeEmails, 5, 'ยังไม่มีฝ่ายบัญชี')
      };
      var enabled = h('input', { type: 'checkbox', id: 'ps-on', checked: !!s.enabled });
      var whtOn = h('input', { type: 'checkbox', id: 'ps-wht', checked: !!s.whtEnabled });
      var msg = h('div');
      var save = ui.button('primary', 'บันทึก', function () {
        var payload = { enabled: enabled.checked, whtEnabled: whtOn.checked, promptpayId: f.promptpay.value,
          notifyEmails: f.notify.value(),
          financeEmails: f.finance.value(),
          bank: { bankName: f.bankName.value, branch: f.branch.value, accountName: f.accountName.value, accountNo: f.accountNo.value } };
        var run = function () {
          ui.busy(save, 'กำลังบันทึก…', function () {
            return api.call('admin.pay.settings.save', payload).then(function (ns) { ui.toast('บันทึกแล้ว'); drawSettings(ns); });
          }).catch(function (e) { ui.mount(msg, ui.note('err', ui.errorText(e))); });
        };
        if (payload.enabled && !s.enabled) {
          ui.confirmBox('เปิดรับชำระเงิน?', 'ลูกค้าจะเห็นปุ่ม "ซื้อแพ็กนี้" และเลขบัญชี ' + payload.bank.accountNo + ' ทันที ตรวจเลขบัญชีให้ถูกก่อน', 'เปิดรับชำระเงิน').then(function (yes) { if (yes) run(); });
        } else run();
      });
      ui.mount(settingsBox, h('section.card', { 'aria-labelledby': 'ps-h' },
        h('div.row-between', {}, h('h2', { id: 'ps-h', text: 'บัญชีรับเงินและการตั้งค่า' }), h('span.pill' + (s.enabled ? '' : '.gray'), { text: s.enabled ? 'เปิดรับชำระเงินอยู่' : 'ยังไม่เปิด' })),
        h('p.muted', { text: 'ข้อมูลนี้เก็บในการตั้งค่าของระบบ ลูกค้าเห็นเลขบัญชีเฉพาะตอนสั่งซื้อ' }),
        h('div.form-grid', {},
          h('label.field', { for: 'ps-bank' }, 'ธนาคาร', f.bankName), h('label.field', { for: 'ps-branch' }, 'สาขา', f.branch),
          h('label.field', { for: 'ps-name' }, 'ชื่อบัญชี', f.accountName), h('label.field', { for: 'ps-no' }, 'เลขที่บัญชี', f.accountNo),
          h('label.field', { for: 'ps-pp' }, 'PromptPay (ไม่บังคับ)', f.promptpay)),
        h('div.email-sets', {},
          h('div.field', {}, h('label', { for: 'ps-finance', text: 'ฝ่ายบัญชี (ตรวจเงินเข้า)' }),
            h('span.small.muted', { text: 'เข้าสู่ระบบด้วยอีเมลนี้แล้วเห็นเฉพาะหน้า "การชำระเงิน": ดูสลิป ยืนยันรับเงิน หรือตีกลับ ตั้งค่าอะไรไม่ได้ ได้อีเมลทุกครั้งที่มีสลิปใหม่' }),
            f.finance.el),
          h('div.field', {}, h('label', { for: 'ps-notify', text: 'แจ้งเตือนสลิปใหม่เพิ่มเติม (ไม่บังคับ)' }),
            h('span.small.muted', { text: 'คนที่อยากรู้เมื่อมีสลิปใหม่ แต่ไม่ได้เข้าระบบ เช่น เจ้าของบริษัท ถ้าเว้นว่าง ระบบส่งถึงผู้ดูแลระบบ' }),
            f.notify.el)),
        h('label.check-line', { for: 'ps-wht' }, whtOn, h('span', {}, h('strong', { text: 'ให้ลูกค้านิติบุคคลเลือกหักภาษี ณ ที่จ่าย 3% ได้' }),
          h('span.small.muted.block', { text: 'ลูกค้าโอนยอดหลังหัก และต้องแนบ 50 ทวิ · ปิดได้ถ้าผู้ทำบัญชีบอกว่าไม่ต้องหัก' }))),
        h('label.check-line', { for: 'ps-on' }, enabled, h('span', {}, h('strong', { text: 'เปิดรับชำระเงิน' }),
          h('span.small.muted.block', { text: 'ลูกค้าเห็นปุ่มซื้อในหน้าเครดิต' }))),
        msg, h('div.row.end', {}, save)));
    }

    function loadList(fresh) {
      swr('admin.payments', {}, listBox, function (r) {
        var rows = r.rows.map(function (o) {
          var b = o.billing || {};
          return h('tr', {},
            h('td', {}, h('strong.mono', { text: o.ref }), h('div.small.muted', { text: when(o.created_at) })),
            h('td', {}, h('div', { text: o.email }), h('div.small.muted', { text: b.type === 'personal'
              ? 'ซื้อเอง (ส่วนตัว) · ' + (b.name || '') + (b.fullInvoice ? ' · ขอใบกำกับภาษีเต็มรูป · ' + (b.address || '') : '') + (b.email ? ' · ' + b.email : '')
              : (b.name || '') + (b.taxId ? ' · ' + b.taxId : '') + (b.branch ? ' · ' + b.branch : '') })),
            h('td', {}, h('div', { text: o.credits + (o.bonusCredits ? ' + ' + o.bonusCredits : '') + ' เครดิต' }),
              h('div.small.muted', { text: 'รวม ' + baht(o.total) + (o.whtThb ? ' · หัก ณ ที่จ่าย ' + baht(o.whtThb) : '') })),
            h('td', {}, h('strong', { text: baht(o.amountDue) })),
            h('td', {}, window.pay.statusTag(o.status), o.note ? h('div.small.muted', { text: o.note }) : null),
            h('td', {}, h('div.row-tight', {},
              o.hasSlip ? ui.button('ghost.small-btn', 'ดูสลิป', function () { showFile(o, 'slip'); }) : null,
              o.hasWhtCert ? ui.button('ghost.small-btn', 'ดู 50 ทวิ', function () { showFile(o, 'whtCert'); }) : null,
              o.status === 'awaiting_review' || o.status === 'awaiting_transfer' ? ui.button('small-btn.go', 'ยืนยันรับเงิน', function () { confirmPay(o); }) : null,
              o.status === 'awaiting_review' || o.status === 'awaiting_transfer' ? ui.button('ghost.small-btn.danger', 'ไม่ผ่าน', function () { rejectPay(o); }) : null,
              !financeOnly && (o.status === 'rejected' || o.status === 'cancelled') ? ui.button('ghost.small-btn.danger', 'ลบ', function () { removePay(o); }, { icon: 'trash' }) : null)));
        });
        ui.mount(listBox, [
          r.waiting ? ui.note('info', 'มีสลิปรอตรวจ ' + r.waiting + ' รายการ') : null,
          h('section.card', {}, h('h2', { text: 'คำสั่งซื้อ' }),
            table(['เลขอ้างอิง', 'ผู้ซื้อ / ออกใบกำกับในนาม', 'แพ็ก', 'ยอดโอน', 'สถานะ', ''], rows, 'customers'),
            h('p.small.muted', { text: 'ตรวจยอดในบัญชีธนาคารให้ตรงก่อนกดยืนยัน เครดิตเข้าทันทีและยกเลิกเองไม่ได้ (ปรับคืนได้ที่แท็บลูกค้าและเครดิต)' }))]);
      }, fresh);
    }

    function showFile(o, which) {
      api.call('admin.payment.file', { id: o.id, which: which }).then(function (f) {
        var src = 'data:' + f.mimeType + ';base64,' + f.base64;
        var body = f.mimeType === 'application/pdf' ? h('iframe.file-view', { src: src, title: 'ไฟล์แนบ' }) : h('img.file-view', { src: src, alt: which === 'slip' ? 'สลิปการโอน' : 'หนังสือรับรองการหักภาษี' });
        ui.confirmBox((which === 'slip' ? 'สลิป ' : '50 ทวิ ') + o.ref + ' · ยอดที่ต้องได้ ' + baht(o.amountDue), body, 'ปิด');
      }, function (e) { ui.toast(ui.errorText(e), 'err'); });
    }
    function confirmPay(o) {
      ui.confirmBox('ยืนยันรับเงิน ' + o.ref + '?', 'ตรวจแล้วว่าได้รับ ' + baht(o.amountDue) + ' เข้าบัญชีบริษัท ระบบจะเพิ่ม ' + (o.credits + o.bonusCredits) + ' เครดิตให้ ' + o.email + ' และส่งอีเมลแจ้ง', 'ยืนยันรับเงิน').then(function (yes) {
        if (!yes) return;
        api.call('admin.payment.confirm', { id: o.id }).then(function () { ui.toast('เพิ่มเครดิตแล้ว'); loadList(true); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
    function removePay(o) {
      ui.confirmBox('ลบคำสั่งซื้อ ' + o.ref + '?', 'ลบรายการนี้ออกจากระบบ และย้ายไฟล์สลิปไปถังขยะของ Drive (กู้คืนได้ภายใน 30 วัน) · ลบได้เฉพาะรายการที่ไม่ผ่านหรือยกเลิก ไม่กระทบรายได้หรือเครดิต · ระบบบันทึกไว้ว่าใครลบ', 'ลบ').then(function (yes) {
        if (!yes) return;
        api.call('admin.payment.remove', { id: o.id }).then(function () { ui.toast('ลบแล้ว'); loadList(true); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
    function rejectPay(o) {
      var reason = h('input', { type: 'text', id: 'rej-reason', maxlength: '300', placeholder: 'เช่น ยอดโอนไม่ตรง, สลิปไม่ชัด' });
      ui.confirmBox('ตรวจไม่ผ่าน ' + o.ref, h('label.field', { for: 'rej-reason' }, 'เหตุผล (ลูกค้าเห็นในอีเมล)', reason), 'บันทึก').then(function (yes) {
        if (!yes) return;
        api.call('admin.payment.reject', { id: o.id, reason: reason.value }).then(function () { ui.toast('บันทึกแล้ว'); loadList(true); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }
  }

  // ---------------- finance staff: payments only ----------------
  window.pages.finance = function (view) {
    var body = h('div.stack');
    ui.mount(view, [ui.pageHead('ฝ่ายบัญชี', 'การชำระเงิน'),
      ui.note('info', 'ตรวจยอดในบัญชีธนาคารให้ตรงกับคำสั่งซื้อ แล้วกด "ยืนยันรับเงิน" เครดิตจะเข้าบัญชีลูกค้าทันที และลูกค้าได้อีเมลแจ้งว่าเข้าใช้งานได้'),
      body]);
    paymentsTab(body, true);
  };
})();
