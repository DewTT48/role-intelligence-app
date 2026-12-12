/* pages-account.js – sign-in, company profile (3 questions), credits. */
(function () {
  var h = ui.h;
  window.pages = window.pages || {};

  // ---------------- sign-in ----------------
  window.pages.signin = function (view) {
    var state = { step: 'email', email: '', msg: null };
    render();

    function render() {
      var email = h('input', { type: 'email', id: 'signin-email', autocomplete: 'email', inputmode: 'email', placeholder: 'name@company.com', value: state.email });
      var code = h('input.mono.code-input', { type: 'text', id: 'signin-code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '______' });
      var msg = state.msg ? (state.msg.waitlist
        ? h('div.note.info.core-nudge', { role: 'status' }, h('span', { text: state.msg.text }), h('a.btn.primary.small-btn', { href: '../#join', text: 'ลงชื่อรอคิว' }))
        : ui.note(state.msg.kind, state.msg.text)) : null;

      var form = state.step === 'email'
        ? h('form.stack', { onsubmit: function (e) { e.preventDefault(); sendCode(e.submitter || form.querySelector('button')); } },
          h('label.field', { for: 'signin-email' }, 'อีเมลที่ใช้ทำงาน', email),
          msg,
          h('button.btn.primary.wide', { type: 'submit', text: 'รับรหัสเข้าสู่ระบบ' }),
          h('p.muted.small', {}, 'เมื่อเข้าสู่ระบบ ถือว่าคุณยอมรับ ',
            h('a', { href: '../terms.html', target: '_blank', rel: 'noopener', text: 'ข้อตกลงการใช้งาน' }), ' และรับทราบ ',
            h('a', { href: '../privacy.html', target: '_blank', rel: 'noopener', text: 'นโยบายความเป็นส่วนตัว' })))
        : h('form.stack', { onsubmit: function (e) { e.preventDefault(); verify(e.submitter || form.querySelector('button.primary')); } },
          h('p', {}, 'ส่งรหัส 6 หลักไปที่ ', h('strong', { text: state.email }), ' แล้ว (ใช้ได้ 10 นาที)'),
          h('label.field', { for: 'signin-code' }, 'รหัสจากอีเมล', code),
          msg,
          h('button.btn.primary.wide', { type: 'submit', text: 'เข้าสู่ระบบ' }),
          h('div.row', {}, ui.button('ghost', 'เปลี่ยนอีเมล', function () { state.step = 'email'; state.msg = null; render(); }),
            ui.button('ghost', 'ส่งรหัสอีกครั้ง', function (e) { sendCode(e.target); })));

      // Left: what this is (Persone-style poster). Right: the form.
      ui.mount(view, h('div.signin', {},
        h('section.signin-hero', { 'aria-label': 'Role Intelligence' },
          h('div.brand.big', {}, h('span.wordmark', { 'aria-hidden': 'true' }, 'RI', h('span.wm-dot')),
            h('span.brand-text', {}, h('strong', { text: 'Role Intelligence' }))),
          h('p.hero-words', { 'aria-label': 'Blueprint your roles' },
            h('span', { text: 'Blueprint' }), h('span.dark', { text: 'Your' }), h('span', {}, 'Roles', h('span.wm-dot'))),
          h('p.hero-lead', {}, h('span', { text: 'เขียน JD ภาษาไทยที่ใช้งานได้จริง ตอบทีละข้อ' }), h('span', { text: 'AI เสนอตัวเลือกให้กดเลือก แล้วระบบเขียนให้' })),
          h('ul.hero-points', {},
            h('li', { text: 'สมัครฟรี ใช้อีเมลอย่างเดียว ไม่ต้องตั้งรหัสผ่าน' }),
            h('li', { text: 'ร่าง Role Brief ได้ฟรีทุกเดือน' }),
            h('li', { text: 'กรอกข้อมูลบริษัทครบ ได้เครดิตพอทำ Role Blueprint ฉบับเต็ม 1 ฉบับ' }))),
        h('section.signin-form', {},
          h('div.signin-card', {},
            h('span.eyebrow', { text: state.step === 'email' ? 'เข้าสู่ระบบ / สมัครใหม่' : 'ขั้นที่ 2 จาก 2' }),
            h('h1', { text: state.step === 'email' ? 'เริ่มด้วยอีเมลของคุณ' : 'กรอกรหัสจากอีเมล' }),
            h('p.muted', { text: state.step === 'email' ? 'ถ้ายังไม่มีบัญชี ระบบสร้างให้อัตโนมัติ เราส่งรหัส 6 หลักไปทางอีเมล' : 'ไม่เห็นอีเมล ลองดูในโฟลเดอร์สแปมหรือโปรโมชัน' }),
            form,
            api.demo ? h('p.muted.small', { text: 'โหมดตัวอย่าง: ใช้รหัส 123456' }) : null))));
      (state.step === 'email' ? email : code).focus();

      function sendCode(btn) {
        state.email = (email.value || state.email).trim();
        ui.busy(btn, 'กำลังส่ง…', function () {
          return api.call('auth.requestCode', { email: state.email }).then(function () {
            state.step = 'code'; state.msg = null; render();
          });
        }).catch(function (e) { state.msg = { kind: 'err', text: ui.errorText(e), waitlist: e.code === 'WAITLIST' }; render(); });
      }
      function verify(btn) {
        ui.busy(btn, 'กำลังตรวจ…', function () {
          return api.call('auth.verifyCode', { email: state.email, code: code.value }).then(function (r) {
            api.setToken(r.token);
            app.setMe(r.me);
            var o = r.me.onboarding;
            app.go(o && !o.prefs.welcomeSeen ? '#welcome' : r.me.org.complete ? '#quest' : '#company');
          });
        }).catch(function (e) { state.msg = { kind: 'err', text: ui.errorText(e) }; render(); });
      }
    }
  };

  // ---------------- company profile ----------------
  window.pages.company = function (view) {
    var org = app.me.org;
    var name = h('input', { type: 'text', id: 'org-name', value: org.name || '', placeholder: 'เช่น บริษัท ตัวอย่าง จำกัด' });
    // up to ORG_TEXT_MAX characters each (backend Accounts.updateOrg keeps the same cap; it was 300 until 2026-12-11)
    var ORG_TEXT_MAX = 2000;
    var type = h('textarea', { id: 'org-type', rows: '5', maxlength: ORG_TEXT_MAX, value: org.business_type || '', placeholder: 'เช่น ค้าปลีกสินค้าอุปโภคบริโภค 25 สาขา ลูกค้าหลักเป็นครอบครัวในต่างจังหวัด' });
    var goal = h('textarea', { id: 'org-goal', rows: '5', maxlength: ORG_TEXT_MAX, value: org.main_goal || '', placeholder: 'เช่น ขยายเป็น 40 สาขา และลดสินค้าขาดชั้น' });
    var jdLang = h('select', { id: 'org-lang' },
      h('option', { value: 'th', text: 'ภาษาไทย', selected: org.jd_lang !== 'en' }),
      h('option', { value: 'en', text: 'ภาษาอังกฤษ (English)', selected: org.jd_lang === 'en' }));
    var msg = h('div');
    // tax-invoice details: part of section 1, optional (owner 2026-12-02): +1 credit once per taxpayer id, also when typed at a
    // purchase in the company's name. The 3 questions and the competencies give their +1 at once, without a taxpayer id.
    var B = org.bonus || {};
    var bill = window.pay ? window.pay.billingForm(org.billing || null) : null;
    var billBox = h('div.stack');
    var editingBill = !org.billing;
    function drawBill() {
      if (!bill) return;
      if (editingBill) { ui.mount(billBox, bill.el); return; }
      ui.mount(billBox, [window.pay.billingSummary(org.billing),
        h('div.row', {}, ui.button('ghost.small-btn', 'แก้ไขข้อมูล', function () { editingBill = true; drawBill(); }, { icon: 'edit' }))]);
    }
    drawBill();
    function billFilled() {
      if (!bill || !editingBill) return false;
      var v = bill.value();
      return [v.name, v.taxId, v.address].some(function (x) { return String(x || '').trim(); });
    }
    function dupNote() {
      return h('div.note.warn', { role: 'status' },
        h('span', { text: 'เลขผู้เสียภาษีนี้มีบัญชีในระบบแล้ว คุณใช้งานได้ตามปกติ แต่ไม่ได้รับ +1 เครดิตจากข้อมูลใบกำกับภาษี · ถ้าต้องการใช้งานร่วมกันทั้งองค์กร ' }),
        h('a', { href: '../#org-request', target: '_blank', rel: 'noopener', text: 'ติดต่อเรา' }));
    }
    function bonusNote() { return null; }   // credits are explained in the box at the top of the page (drawWhy)
    var topNote = h('div', {}, B.duplicate ? dupNote() : bonusNote());
    function compBonus(kind) {
      var b = app.me.org.bonus || {};
      return b.paid && b.paid[kind] ? '' : ' รับ +1 เครดิตทันที';
    }
    var sets = {
      core: { box: h('section.s-card.s-big.core-card', { id: 'core' }), no: '2', title: 'Core Competency ของบริษัท',
        intro: 'พฤติกรรมที่พนักงานทุกคนต้องมี ไม่ว่าจะทำตำแหน่งไหน ระบบใส่ให้ทุก JD ในหมวด Competency',
        empty: 'ยังไม่ได้กำหนด ตอนนี้ JD ใช้ Core กลาง 3 ข้อไปก่อน',
        hint: 'เช่น บริการลูกค้าเป็นเลิศ ซื่อสัตย์ ทำงานเร็ว', example: 'ใส่ใจลูกค้า (Customer Focus)' },
      leadership: { box: h('section.s-card.s-big.core-card', { id: 'leadership' }), no: '3', title: 'Leadership Competency ของบริษัท',
        intro: 'พฤติกรรมที่หัวหน้าทุกคนต้องมี ระบบใส่ให้ JD ของตำแหน่งที่มีลูกน้อง แทนที่ AI คิดใหม่ทุกตำแหน่ง หัวหน้าทุกแผนกจึงใช้มาตรฐานเดียวกัน',
        empty: 'ยังไม่ได้กำหนด ตอนนี้ AI คิด Leadership ให้แต่ละตำแหน่งแยกกัน',
        hint: 'เช่น สอนงานลูกน้อง ตัดสินใจเร็ว เป็นตัวอย่างที่ดี', example: 'พัฒนาทีม (Developing People)' }
    };
    // Section 1 has its own save; typing in it without saving shows "ยังไม่ได้บันทึก", and the last card saves it before moving on.
    var dirty = false;
    var unsaved = h('span.unsaved', { hidden: true, text: 'ยังไม่ได้บันทึก' });
    function markDirty() { if (dirty) return; dirty = true; unsaved.hidden = false; drawFinish(); }
    /** Saves section 1. → promise of true (saved), false (stay here: a duplicate taxpayer id to read). Errors show in msg. */
    function saveCompany() {
      var payload = { name: name.value, business_type: type.value, main_goal: goal.value, jd_lang: jdLang.value };
      if (billFilled()) payload.billing = bill.value();
      var before = { b: String(app.me.org.business_type || '').trim(), g: String(app.me.org.main_goal || '').trim() };
      return api.call('org.update', payload).then(function (r) {
        var o2 = r.me.org;
        var changed = String(o2.business_type || '').trim() !== before.b || String(o2.main_goal || '').trim() !== before.g;
        app.setMe(r.me);
        dirty = false; unsaved.hidden = true;
        if (r.bonus) ui.toast('ได้ +' + r.bonus + ' เครดิต ขอบคุณที่กรอกข้อมูลบริษัท');
        else ui.toast('บันทึกแล้ว');
        if (r.me.org.billing) { org = r.me.org; editingBill = false; drawBill(); }
        ui.mount(msg, null);
        drawSet('core'); drawSet('leadership');   // their "+1 credit" notes depend on the taxpayer id just saved
        drawFinish();
        if (r.me.org.bonus && r.me.org.bonus.duplicate && !B.duplicate) {   // just found out: say so here instead of moving on
          B = r.me.org.bonus; ui.mount(topNote, dupNote()); drawSet('core'); drawSet('leadership');
          topNote.scrollIntoView({ behavior: 'smooth', block: 'center' }); return false;
        }
        B = r.me.org.bonus || B; if (!B.duplicate) ui.mount(topNote, bonusNote());
        if (changed && askReviewComps()) return false;   // the question takes over; stay on this page
        return true;
      }, function (e) {
        ui.mount(msg, ui.note('err', ui.errorText(e)));
        companyCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        throw e;
      });
    }
    /**
     * The business or goal just changed and the company already has competencies set from the old text: ask whether to
     * review them. Yes opens the editor of each saved set with AI options from the new text (kept items stay until
     * unlocked). → true when the question was shown.
     */
    function askReviewComps() {
      var o = app.me.org;
      var kinds = ['core', 'leadership'].filter(function (k) { return (o[k] || []).length; });
      if (!kinds.length) return false;
      var names = kinds.map(function (k) { return (k === 'core' ? 'Core' : 'Leadership') + ' Competency (' + o[k].length + ' ข้อ)'; });
      ui.confirmBox('ข้อมูลบริษัทเปลี่ยนแล้ว ปรับ Competency ด้วยไหม?', h('div.stack', {},
        h('p', { text: names.join(' และ ') + ' ตั้งไว้จากข้อมูลบริษัทชุดเดิม อาจไม่ตรงกับธุรกิจหรือเป้าหมายใหม่' }),
        h('p.small.muted', { text: 'ถ้าปรับ: AI เสนอข้อใหม่จากข้อมูลล่าสุด ข้อเดิมยังอยู่จนกว่าคุณจะเลือกเอาออก แล้วกดบันทึก · ฟรี' })),
        'ให้ AI เสนอใหม่', 'ใช้ชุดเดิม').then(function (yes) {
        if (!yes) { goNext('company'); return; }
        kinds.forEach(function (k) { openEditor(k, o[k], true); });
        sets[kinds[0]].box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return true;
    }
    var save = ui.button('primary', 'บันทึก', function () {
      ui.busy(save, 'กำลังบันทึก…', function () {
        return saveCompany().then(function (ok) { if (ok) goNext('company'); });
      }).catch(function () { /* shown in msg */ });
    });
    var billPart = bill ? h('details.s-card.quiet.s-bill', {},
      h('summary', {}, h('strong', { text: 'ข้อมูลสำหรับออกใบกำกับภาษี (ไม่บังคับ)' }), h('span.small.muted', { text: ' · +1 เครดิต ครั้งเดียวต่อเลขผู้เสียภาษี' })),
      h('p.small.muted', { text: 'ใช้ออกใบกำกับภาษีเมื่อซื้อเครดิตในนามบริษัท ไม่ต้องกรอกซ้ำ · ไม่ถูกส่งให้ AI' }), billBox) : null;
    var companyHead = h('div');
    var companyCard = h('section.s-card.s-big', { id: 'company-info', oninput: markDirty, onchange: markDirty },
      companyHead,
      topNote,
      h('div.s-form', {},
        h('label.field', { for: 'org-name' }, 'ชื่อบริษัท', h('small.muted', { text: 'แสดงบนเอกสาร ไม่ถูกส่งให้ AI' }), name),
        h('label.field', { for: 'org-lang' }, 'ภาษาเริ่มต้นของ JD ใหม่', h('small.muted', { text: 'เปลี่ยนได้ทีละตำแหน่งในหน้าสร้าง JD' }), jdLang),
        h('label.field.full', { for: 'org-type' }, 'ธุรกิจทำอะไร', h('small.muted', { text: 'สินค้าหรือบริการ ขนาด ลูกค้าหลัก · ยิ่งละเอียด JD ยิ่งตรง' }), type),
        h('label.field.full', { for: 'org-goal' }, 'เป้าหมายหลักปีนี้', h('small.muted', { text: 'AI ใช้เชื่อมงานของแต่ละตำแหน่งกับเป้าหมายนี้' }), goal)),
      billPart,
      msg,
      h('div.row.end', {}, unsaved, save));

    // ---------------- 4. start making JDs: what is done, one button to move on ----------------
    var finish = h('section.s-finish', { id: 'start-jd' });
    function stepDone(k) {
      var o = app.me.org;
      if (k === 'company') return !dirty && !!o.complete;   // the tax-invoice details are optional
      return (o[k] || []).length > 0;
    }
    function stepBonus(k) {
      var b = app.me.org.bonus || {};
      var paid = b.paid || {};
      if (k === 'company') return (paid.business ? 0 : 1) + (paid.taxInfo || b.duplicate ? 0 : 1);
      return paid[k] ? 0 : 1;
    }
    var STEPS = [{ k: 'company', label: 'ข้อมูลบริษัท' }, { k: 'core', label: 'Core Competency' }, { k: 'leadership', label: 'Leadership Competency' }];
    function boxOf(k) { return k === 'company' ? companyCard : k === 'core' ? sets.core.box : sets.leadership.box; }
    /** After saving step k: scroll to the next step not done yet, or to the last card. */
    function goNext(k) {
      var i = STEPS.map(function (s) { return s.k; }).indexOf(k);
      var next = STEPS.slice(i + 1).concat(STEPS.slice(0, i)).filter(function (s) { return !stepDone(s.k); })[0];
      (next ? boxOf(next.k) : finish).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function drawFinish() {
      var left = STEPS.filter(function (s) { return !stepDone(s.k); });
      var credits = STEPS.reduce(function (n, s) { return n + stepBonus(s.k); }, 0);
      var go = ui.button('primary', app.me.onboarding && app.me.onboarding.steps && app.me.onboarding.steps.firstJd ? 'สร้าง JD ใหม่' : 'สร้าง JD แรก', function () {
        if (!dirty) { app.go('#quest'); return; }
        ui.busy(go, 'กำลังบันทึกข้อมูลบริษัท…', function () {
          return saveCompany().then(function (ok) { if (ok) app.go('#quest'); });
        }).catch(function () { /* shown in section 1 */ });
      });
      ui.mount(finish, [h('div', { style: 'flex:1;min-width:260px' },
        h('h2', { text: 'เริ่มสร้าง JD' }),
        h('ul.finish-list', {}, STEPS.map(function (s) {
          var done = stepDone(s.k), b = stepBonus(s.k);
          var label = s.k === 'company' && dirty ? s.label + ' (ยังไม่ได้บันทึก)' : s.label;
          return h(done ? 'li.done' : 'li', {}, h('span.tick', { text: done ? '✓' : '○' }),
            done ? h('span', { text: label })
              : h('a', { href: '#company', text: label, onclick: function (e) { e.preventDefault(); boxOf(s.k).scrollIntoView({ behavior: 'smooth', block: 'start' }); } }),
            !done && b ? h('span.small.muted', { text: ' +' + b + ' เครดิต' }) : null,
            done && b ? h('span.small.muted', { text: ' · ข้อมูลใบกำกับภาษี +' + b + ' เครดิต (ไม่บังคับ)' }) : null);
        })),
        left.length
          ? h('p.small.muted', { text: 'ข้อที่ยังไม่ทำ ข้ามไปก่อนได้ กลับมาทำทีหลังก็' + (credits ? 'ยังได้เครดิต ' + credits + ' เครดิตเหมือนเดิม' : 'ได้') +
              (dirty ? ' · ข้อมูลบริษัทที่กรอกไว้ ระบบจะบันทึกให้ก่อนไปต่อ' : '') })
          : h('p.small.muted', { text: 'ครบแล้ว JD ทุกฉบับจะใช้ข้อมูลและ Competency ชุดนี้' })), go
      ]);
      drawWhy(credits);
    }
    /** Right side of a card head: "+n เครดิต" still to get, or done. */
    function reward(k) {
      var b = stepBonus(k);
      if (b && !(k === 'company' && stepDone(k))) return h('span.s-price', {}, h('b', { text: '+' + b }), 'เครดิต');
      if (stepDone(k)) return ui.tag('done', k === 'company' ? '✓ ครบแล้ว' + (b ? ' · ใบกำกับภาษี +' + b + ' เครดิต' : '') : '✓ ' + (app.me.org[k] || []).length + ' ข้อ');
      return ui.tag('todo', 'ยังไม่ทำ');
    }
    // the box at the top: why this page matters and what each card gives
    var why = h('section.s-card.info.s-why');
    function drawWhy(credits) {
      var paid = (app.me.org.bonus || {}).paid || {};
      var ROWS = [
        { k: 'company', t: 'ข้อมูลบริษัท', d: 'AI ใช้เขียนหมวด "ความเชื่อมโยงกับธุรกิจ" ของทุก JD ให้ตรงกับธุรกิจและเป้าหมายจริง ไม่ใช่ข้อความกลาง ๆ',
          c: [paid.business ? null : 'ตอบครบ 3 ข้อ +1 เครดิต', paid.taxInfo || B.duplicate ? null : 'ข้อมูลใบกำกับภาษี +1 เครดิต (ไม่บังคับ หรือได้อัตโนมัติตอนซื้อเครดิตในนามบริษัท)'] },
        { k: 'core', t: 'Core Competency', d: 'ใส่ให้ทุก JD เหมือนกัน พนักงานทุกตำแหน่งจึงถูกวัดด้วยค่านิยมชุดเดียวกัน', c: [paid.core ? null : 'บันทึก 3–5 ข้อ +1 เครดิต'] },
        { k: 'leadership', t: 'Leadership Competency', d: 'ใส่ให้ JD ที่มีลูกน้อง หัวหน้าทุกแผนกใช้มาตรฐานเดียวกัน แทนที่ AI คิดใหม่ทุกตำแหน่ง', c: [paid.leadership ? null : 'บันทึก 3–5 ข้อ +1 เครดิต'] }];
      ui.mount(why, [
        h('div.s-why-head', {}, h('div', {}, h('h2', { text: 'ทำไมต้องกรอกหน้านี้' }),
          h('p', { text: 'กรอกครั้งเดียว ทุก JD ของบริษัทใช้ชุดนี้ JD ออกมาตรงกับบริษัทและเป็นมาตรฐานเดียวกันทุกตำแหน่ง · ใช้เวลาราว 5 นาที เปลี่ยนเมื่อไรก็ได้ ฟรี' })),
          credits ? h('div.s-why-total', {}, h('small', { text: 'ยังรับได้อีก' }), h('span.s-price', {}, h('b', { text: '+' + credits }), 'เครดิต')) : ui.tag('done', '✓ รับเครดิตครบแล้ว')),
        h('ol.s-why-list', {}, ROWS.map(function (r, i) {
          var done = stepDone(r.k), c = r.c.filter(Boolean);
          return h('li', {}, h('button', { type: 'button', onclick: function () { boxOf(r.k).scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
            h('span.s-n' + (done ? '.ok' : ''), { text: done ? '✓' : String(i + 1) }),
            h('span', {}, h('strong', { text: r.t }), h('small', { text: r.d }),
              c.length ? h('em', { text: c.join(' · ') }) : h('em', { text: 'รับเครดิตแล้ว' }))));
        })),
        h('p.s-why-lock', {}, ui.icon('lock'), h('span', { text: 'AI ไม่เห็นชื่อบริษัทและข้อมูลใบกำกับภาษี · ข้ามไปก่อนได้ กลับมากรอกทีหลังก็ยังได้เครดิต' }))]);
      ui.mount(companyHead, ui.secHead(1, 'ข้อมูลบริษัท', null, reward('company')));
    }
    ui.mount(view, h('div.s-page', {},
      ui.pageHead('ใช้กับทุก JD ของบริษัท', 'ข้อมูลบริษัท'),
      why,
      h('div.s-sec', {}, companyCard),
      h('div.s-sec.alt', {}, sets.core.box),
      h('div.s-sec', {}, sets.leadership.box),
      finish));
    // leaving the page (closing the tab) with section 1 unsaved
    window.onbeforeunload = function (e) { if (dirty && document.body.contains(companyCard)) { e.preventDefault(); e.returnValue = ''; return ''; } };
    drawFinish();
    drawSet('core');
    drawSet('leadership');
    var target = location.hash.indexOf('leadership') >= 0 ? sets.leadership.box : location.hash.indexOf('core') >= 0 ? sets.core.box : null;
    if (target) target.scrollIntoView({ block: 'start' });
    else name.focus();

    // ---------------- company competency sets (can be added or changed any time) ----------------
    function lim(kind) {
      var l = (app.me.org.competencyLimits || {})[kind];
      return l || { min: 3, max: 5, total: 10, other: 3, otherSaved: false };
    }
    function limitText(kind) { var l = lim(kind); return l.min + '–' + l.max + ' ข้อ'; }

    function head(S, right) {
      var kind = S === sets.core ? 'core' : 'leadership';
      return [ui.secHead(S.no, S.title.replace(' ของบริษัท', ''), null, [reward(kind)].concat(right || [])), h('p.s-lead', { text: S.intro, style: 'margin:-6px 0 14px' })];
    }

    function drawSet(kind) {
      var S = sets[kind];
      var items = app.me.org[kind] || [];
      if (!items.length) {
        ui.mount(S.box, head(S).concat([
          h('div.s-card.dash', {}, h('p', { text: S.empty }), h('p.muted.small', { text: 'กำหนดของบริษัทเอง ' + limitText(kind) + compBonus(kind) }),
            h('div.row', {}, ui.button('ai-go', 'ให้ AI เสนอ', function () { openEditor(kind, [], true); }),
              ui.button('', 'พิมพ์เอง', function () { openEditor(kind, [], false); })))]));
        return;
      }
      ui.mount(S.box, head(S, [ui.button('', 'แก้ไข', function () { openEditor(kind, items, false); }, { icon: 'edit' })]).concat([
        h('ol.s-comps', {}, items.map(function (c, n) {
          return h('li.s-comp', {}, h('div.s-top', {}, h('span.s-k', { text: (n < 9 ? '0' : '') + (n + 1) }), h('h4', { text: c.competency })),
            c.definition ? h('p', { text: c.definition }) : null,
            c.behavioral_indicators ? h('span.pre', { text: c.behavioral_indicators }) : null);
        })),
        h('p.muted.small', { text: 'เปลี่ยนเมื่อไรก็ได้ ฟรี · JD ที่สร้างไว้ก่อนจะขึ้นปุ่มให้อัปเดตในหน้า JD (ฟรี)', style: 'margin-top:12px' })]));
    }

    function openEditor(kind, current, askAi) {
      var S = sets[kind];
      var box = S.box;
      var blank = function () { return { competency: '', definition: '', behavioral_indicators: '', why_it_matters: '' }; };
      // locked = kept by the user (saved, and never touched by "AI เสนอเพิ่ม"); unlocked rows are AI options.
      var rows = current.map(function (c) { return { c: copy(c), locked: true }; });
      var left = null;
      var hint = h('input', { type: 'text', id: kind + '-hint', placeholder: S.hint });
      var aiMsg = h('div');
      var list = h('div.core-rows');
      var count = h('p.small');
      var saveMsg = h('div');
      var leftLine = h('p.muted.small');
      var aiBtn = ui.button('ai-go', rows.length ? 'AI เสนอเพิ่ม' : 'ให้ AI เสนอ', function () { suggest(); });
      var saveBtn = ui.button('primary', 'บันทึก', function () { saveSet(); });
      ui.mount(box, [
        ui.secHead(S.no, S.title.replace(' ของบริษัท', ''), 'กำลังแก้ไข'),
        h('p', { text: 'กดปุ่มกุญแจ "เก็บข้อนี้" กับข้อที่ใช่ ' + limitText(kind) + ' ข้อที่เก็บแล้ว AI จะไม่แตะ ส่วนข้อที่ไม่ได้เก็บ จะถูกแทนเมื่อกด "AI เสนอเพิ่ม"' }),
        h('label.field', { for: kind + '-hint' }, 'บริษัทให้ความสำคัญกับอะไร (ไม่บังคับ ช่วยให้ AI เสนอได้ตรงขึ้น)', hint),
        h('div.row', {}, aiBtn, ui.button('', 'พิมพ์เอง', function () { rows.push({ c: blank(), locked: true }); draw(); }, { icon: 'plus' })),
        leftLine, aiMsg, list, count, saveMsg,
        h('div.row.end', {}, ui.button('ghost', 'ยกเลิก', function () { drawSet(kind); }), saveBtn)
      ]);
      draw();
      if (askAi) suggest();
      else if (!rows.length) { rows.push({ c: blank(), locked: true }); draw(); }

      function copy(c) { return { competency: c.competency || '', definition: c.definition || '', behavioral_indicators: c.behavioral_indicators || '', why_it_matters: c.why_it_matters || '' }; }
      function kept() { return rows.filter(function (r) { return r.locked && r.c.competency.trim(); }); }
      function setLeft(n) {
        if (n !== undefined && n !== null) left = n;
        leftLine.textContent = 'ใช้ AI ช่วยได้ฟรีวันละ 5 ครั้งต่อชุด (เสนอเพิ่ม + เขียนทีละข้อ)' + (left === null ? '' : ' · วันนี้เหลือ ' + left + ' ครั้ง');
      }
      setLeft();
      function updateCount() {
        var n = kept().length;
        var L = lim(kind);
        var other = kind === 'core' ? 'Leadership' : 'Core';
        count.textContent = 'เก็บแล้ว ' + n + ' ข้อ' + (n < L.min ? ' · ต้องเก็บอย่างน้อย ' + L.min + ' ข้อ'
          : n > L.max ? ' · ชุดนี้เก็บได้ไม่เกิน ' + L.max + ' ข้อ เอาออก ' + (n - L.max) + ' ข้อก่อนบันทึก' : ' · พร้อมบันทึก') +
          ' · Core + Leadership รวมไม่เกิน ' + L.total + ' ข้อ (' + other + (L.otherSaved ? ' ใช้ไป ' + L.other : ' เผื่อไว้ ' + L.other) + ' ข้อ)';
        count.className = 'small ' + (n >= L.min && n <= L.max ? 'ok-text' : 'muted');
        saveBtn.disabled = n < L.min || n > L.max;
        ui.setLabel(aiBtn, rows.length ? 'AI เสนอเพิ่ม' : 'ให้ AI เสนอ');
      }
      function draw() {
        ui.mount(list, rows.map(function (r) { return rowEl(r); }));
        updateCount();
      }
      function rowEl(r) {
        var row, lockBtn, compare = h('div');
        var touch = function () { if (!r.locked) { r.locked = true; paintLock(); updateCount(); } };
        function paintLock() {
          row.classList.toggle('off', !r.locked);
          ui.setLabel(lockBtn, r.locked ? 'เก็บแล้ว' : 'เก็บข้อนี้');
          lockBtn.setAttribute('aria-pressed', r.locked ? 'true' : 'false');
          lockBtn.className = 'btn small-btn has-icon' + (r.locked ? ' lock-on' : '');
        }
        lockBtn = ui.button('small-btn', '', function () { r.locked = !r.locked; paintLock(); updateCount(); }, { icon: 'lock' });
        var field = function (label, el) { return h('label.mini-field', {}, h('span.muted.small', { text: label }), el); };
        var nameIn = h('input', { type: 'text', value: r.c.competency, placeholder: 'เช่น ' + S.example, oninput: function (e) { r.c.competency = e.target.value; touch(); updateCount(); } });
        var defIn = h('textarea', { rows: '2', oninput: function (e) { r.c.definition = e.target.value; touch(); } }, r.c.definition);
        var behIn = h('textarea', { rows: '4', placeholder: '• ตอบลูกค้าภายในวันเดียวกัน', oninput: function (e) { r.c.behavioral_indicators = e.target.value; touch(); } }, r.c.behavioral_indicators);
        var whyIn = h('input', { type: 'text', value: r.c.why_it_matters, oninput: function (e) { r.c.why_it_matters = e.target.value; touch(); } });
        var writeBtn = ui.button('small-btn.ai-btn', 'AI ช่วยเขียนข้อนี้', function () { write(); });
        row = h('div.core-row', {},
          h('div.row-between', {}, lockBtn, h('div.row', {}, writeBtn,
            ui.button('ghost.small-btn', 'ลบ', function () { rows.splice(rows.indexOf(r), 1); draw(); }))),
          field('ชื่อ', nameIn), field('คำนิยาม', defIn), field('ตัวอย่างพฤติกรรม (บรรทัดละ 1 ข้อ)', behIn),
          field('สำคัญกับบริษัทอย่างไร (ไม่บังคับ)', whyIn), compare);
        paintLock();
        return row;

        function apply(item) {
          r.c.definition = item.definition; r.c.behavioral_indicators = item.behavioral_indicators; r.c.why_it_matters = item.why_it_matters;
          if (item.competency) r.c.competency = item.competency;
          r.locked = true;
          draw();
        }
        function write() {
          if (!r.c.competency.trim()) { ui.mount(compare, ui.note('err', 'ใส่ชื่อก่อน แล้วให้ AI ช่วยเขียน')); return; }
          var hadText = !!(r.c.definition.trim() || r.c.behavioral_indicators.trim());
          ui.mount(compare, h('p.muted.small', {}, h('span.spinner'), ' AI กำลังเขียน…'));
          ui.busy(writeBtn, 'กำลังเขียน…', function () {
            var others = rows.filter(function (x) { return x !== r && x.locked && x.c.competency.trim(); }).map(function (x) { return x.c.competency; });
            return api.call('org.competency.write', { kind: kind, competency: r.c.competency, definition: r.c.definition, others: others }).then(function (res) {
              setLeft(res.left);
              if (!hadText) { apply(res.item); ui.toast('AI เขียนให้แล้ว แก้ต่อได้'); return; }
              ui.mount(compare, h('div.compare-box', {},
                h('strong', { text: 'ข้อความใหม่จาก AI' }),
                h('p.small', { text: res.item.definition }), h('p.small.pre', { text: res.item.behavioral_indicators }),
                h('div.row', {}, ui.button('primary.small-btn', 'ใช้ข้อความใหม่', function () { apply(res.item); }),
                  ui.button('ghost.small-btn', 'เก็บของเดิม', function () { ui.mount(compare, null); }))));
            });
          }).catch(function (e) { ui.mount(compare, ui.note('err', ui.errorText(e))); });
        }
      }
      function suggest() {
        ui.mount(aiMsg, h('p.muted.small', {}, h('span.spinner'), ' AI กำลังคิดจากธุรกิจและเป้าหมายของบริษัท…'));
        ui.busy(aiBtn, 'กำลังเสนอ…', function () {
          var locked = kept().map(function (r) { return { competency: r.c.competency, definition: r.c.definition }; });
          return api.call('org.competency.suggest', { kind: kind, hint: hint.value, locked: locked }).then(function (res) {
            setLeft(res.left);
            // Unlocked options are replaced by the new ones; kept rows stay as they are.
            rows = rows.filter(function (x) { return x.locked && (x.c.competency.trim() || x.c.definition.trim()); });
            var have = rows.map(function (x) { return x.c.competency.trim().toLowerCase(); });
            var added = 0;
            res.items.forEach(function (c) {
              if (have.indexOf(c.competency.trim().toLowerCase()) >= 0) return;
              rows.push({ c: copy(c), locked: false });
              added++;
            });
            ui.mount(aiMsg, ui.note('ok', 'AI เสนอมา ' + added + ' ข้อ' + (locked.length ? ' ที่ไม่ซ้ำกับ ' + locked.length + ' ข้อที่เก็บไว้' : '') + ' กดเก็บข้อที่ใช่'));
            draw();
          });
        }).catch(function (e) { ui.mount(aiMsg, ui.note('err', ui.errorText(e))); });
      }
      function saveSet() {
        var items = kept().map(function (r) { return r.c; });
        ui.busy(saveBtn, 'กำลังบันทึก…', function () {
          return api.call('org.competency.save', { kind: kind, items: items, source: 'user' }).then(function (res) {
            app.setMe(res.me);
            ui.toast(res.bonus ? 'บันทึกแล้ว ได้ +' + res.bonus + ' เครดิต' : 'บันทึกแล้ว');
            drawSet(kind);
            drawFinish();
            goNext(kind);
          });
        }).catch(function (e) { ui.mount(saveMsg, ui.note('err', ui.errorText(e))); });
      }
    }
  };

  // ---------------- credits ----------------
  var ACTION_LABEL = { feedback_bonus: 'ขอบคุณที่ตอบแบบสอบถาม',
    signup_bonus: 'เครดิตฟรีเมื่อสมัคร', company_profile_bonus: 'โบนัสข้อมูลบริษัท', core_competency_bonus: 'โบนัส Core Competency', jd_translate: 'เปลี่ยนภาษา JD', jd_translate_update: 'อัปเดตฉบับแปล JD', out_translate: 'เปลี่ยนภาษาเอกสารต่อยอด', method_comp_scale: 'ตั้งสเกล Competency ของบริษัท', method_job_weights: 'ตั้งน้ำหนักประเมินค่างานของบริษัท', jd_duplicate: 'คัดลอก JD ทั้งฉบับ', ai_edit_item: 'AI แก้ทีละข้อ', ai_edit_section: 'AI แก้ทั้งหมวด', leadership_competency_bonus: 'โบนัส Leadership Competency', admin_grant: 'เครดิตจากผู้ดูแลระบบ', admin_deduct: 'ผู้ดูแลปรับลด', purchase: 'ซื้อเครดิต', jd_silver: 'สร้าง Role Profile',
    jd_gold: 'สร้าง Role Blueprint', refund: 'คืนเครดิต', topup: 'เติมเครดิต', launch_bonus: 'โบนัสเปิดตัว', test: 'ปรับเครดิต', expire: 'เครดิตหมดอายุ'
  };

  window.pages.credits = function (view) {
    var c = app.me.credits;
    var pr = c.pricing || { pricesIncludeVat: true, validMonths: 12, launchBonusPct: 20, launchBonusCustomers: 30, freeBriefPerMonth: 10, freeRegenerations: 2 };
    var hist = h('div.stack', {}, h('p.muted', { text: 'กำลังโหลด…' }));
    var buyBtns = {};
    // The launch bonus only applies to a company's first purchase while places are left: shown once pay.config says so.
    var bonusSlots = {};
    var launchBox = h('div');
    var payNote = h('div', {}, ui.note('info', 'กำลังโหลดช่องทางชำระเงิน…'));
    var ordersBox = h('div');
    api.call('pay.config').then(function (cfg) {
      var bonusOf = {};
      (cfg.packs || []).forEach(function (q) { bonusOf[q.packId] = Number(q.bonusCredits) || 0; });
      Object.keys(bonusSlots).forEach(function (id) {
        ui.mount(bonusSlots[id], bonusOf[id] ? ui.tag('done', '+ แถม ' + bonusOf[id] + ' เครดิต ช่วงเปิดตัว') : null);
      });
      var anyBonus = Object.keys(bonusOf).some(function (id) { return bonusOf[id]; });
      ui.mount(launchBox, anyBonus && pr.launchBonusPct ? h('div.s-card.info.s-launch', {}, h('div.s-top', {}, h('span.s-ico.on-info', {}, ui.icon('ai')),
        h('div', {}, h('h3', { text: 'โปรเปิดตัว แถมเครดิต +' + pr.launchBonusPct + '% สำหรับการซื้อครั้งแรก' }),
          h('p.muted', { text: 'สำหรับลูกค้า ' + pr.launchBonusCustomers + ' รายแรก เช่น ซื้อ Team 30 เครดิต ได้ ' + Math.round(30 * (1 + pr.launchBonusPct / 100)) + ' เครดิต' })))) : null);
      Object.keys(buyBtns).forEach(function (id) {
        var on = cfg.enabled;
        ui.mount(buyBtns[id], on ? ui.button(buyBtns[id].dataset.rec ? 'primary' : '', 'ซื้อแพ็กนี้', function () { app.go('#buy/' + id); })
          : h('button.btn', { type: 'button', disabled: true, text: 'ยังไม่เปิดรับชำระเงิน' }));
      });
      ui.mount(payNote, cfg.enabled ? ui.note('info', 'ชำระโดยโอนเข้าบัญชีบริษัท แล้วแนบสลิป เครดิตเข้าหลังผู้ดูแลตรวจ · ออกใบกำกับภาษีเต็มรูปได้ (กรอกข้อมูลครั้งแรกครั้งเดียว)')
        : ui.note('info', 'ช่วงนี้ติดต่อเติมเครดิตกับผู้ดูแลระบบได้โดยตรง'));
      ui.mount(ordersBox, window.pay.ordersCard(cfg.orders));
    }, function () { ui.mount(payNote, null); });
    /** Enterprise: a short form to the admin (Inquiries.fromApp → the "คำขอองค์กร" tab + e-mail). */
    function quoteForm() {
      var me = app.me, f = {};
      function field(label, el) { return h('label.field', {}, h('span', { text: label }), el); }
      f.name = h('input', { type: 'text', value: me.user.display_name || '', maxlength: 80, autocomplete: 'name' });
      f.company = h('input', { type: 'text', value: (me.org && me.org.name) || '', maxlength: 120, autocomplete: 'organization' });
      f.phone = h('input', { type: 'tel', maxlength: 30, autocomplete: 'tel' });
      f.positions = h('select', {}, ['', 'ไม่เกิน 50', '50–100', '100–300', '300 ขึ้นไป'].map(function (o) { return h('option', { value: o, text: o || 'เลือก' }); }));
      f.workshop = h('input', { type: 'checkbox' });
      f.message = h('textarea', { rows: 3, maxlength: 2000, placeholder: 'เช่น ต้องการทำ JD ทุกตำแหน่งในฝ่ายขาย ภายในไตรมาสหน้า' });
      var body = h('div.stack', {},
        h('p.muted.small', { text: 'ทีมงานจะติดต่อกลับทางอีเมล ' + me.user.email + ' หรือโทรศัพท์ เพื่อคุยเรื่องขอบเขตและราคา' }),
        field('ชื่อผู้ติดต่อ', f.name), field('บริษัท', f.company), field('เบอร์โทร (ไม่บังคับ)', f.phone), field('จำนวนตำแหน่งโดยประมาณ', f.positions),
        h('label.row-tight', {}, f.workshop, h('span', { text: 'สนใจ workshop และการทำ Competency ขององค์กร' })), field('รายละเอียดเพิ่มเติม (ไม่บังคับ)', f.message));
      ui.confirmBox('ขอใบเสนอราคา Enterprise', body, 'ส่งคำขอ').then(function (yes) {
        if (!yes) return;
        api.call('inquiry.fromApp', { name: f.name.value, company: f.company.value, phone: f.phone.value, positions: f.positions.value, workshop: f.workshop.checked, message: f.message.value })
          .then(function () { ui.toast('ส่งคำขอแล้ว ทีมงานจะติดต่อกลับโดยเร็ว'); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
      });
    }

    var gold = c.costs.gold || 1;
    function packCard(p) {
      return h('div.s-card.band.s-pack' + (p.recommended ? '.lift' : ''), {},
        h('div.row-between', {}, h('h3', { text: p.name || p.id }), p.recommended ? ui.tag('new', 'คุ้มที่สุดสำหรับทีม') : null),
        h('span.s-price.s-price-big', {}, h('b', { text: String(p.credits) }), 'เครดิต'),
        (bonusSlots[p.id] = h('div.bonus-slot')),
        h('div.s-baht', {}, h('b', { text: p.priceThb.toLocaleString('th-TH') }), ' ฿', pr.pricesIncludeVat ? null : h('small', { text: ' + VAT' })),
        h('p.muted.small', { text: (pr.pricesIncludeVat ? 'รวม VAT แล้ว · ' : '') + '~' + Math.round(p.priceThb / p.credits) + ' ฿ ต่อเครดิต · Role Blueprint ' + Math.floor(p.credits / gold) + ' ฉบับ' }),
        h('div.s-foot', {}, (buyBtns[p.id] = h('div.buy-slot', { 'data-rec': p.recommended ? '1' : '' }, h('button.btn', { type: 'button', disabled: true, text: 'กำลังโหลด…' })))));
    }
    var enterprise = h('div.s-card.quiet.s-pack', {},
      h('h3', { text: 'Enterprise / ที่ปรึกษา' }),
      h('div.s-baht', {}, h('b.s-text', { text: 'ตกลงราคา' })),
      h('p.muted.small', { text: 'ทำ JD ทั้งองค์กร 300 ตำแหน่งขึ้นไป พร้อม workshop และ Competency ขององค์กร' }),
      h('div.s-foot', {}, ui.button('', 'ขอใบเสนอราคา', quoteForm)));
    ui.mount(view, [
      ui.pageHead('ซื้อเมื่อหมด ไม่มีรายเดือน · เครดิตอายุ ' + pr.validMonths + ' เดือน', 'เครดิต'),
      ui.stats([{ n: ui.fmtCredits(c.balance), label: 'เครดิตคงเหลือ', kind: 'credit' },
        { n: Math.floor(c.balance / gold), label: 'Role Blueprint ที่สร้างได้' },
        c.freeBronzeLeft !== undefined ? { n: c.freeBronzeLeft, label: c.freeBriefExtra ? 'Role Brief ฟรี เหลือ (รวมสิทธิ์พิเศษ ' + c.freeBriefExtra + ')' : 'Role Brief ฟรี เหลือเดือนนี้' } : null,
        c.expiring ? { n: ui.fmtCredits(c.expiring.credits), label: 'เครดิตใกล้หมดอายุ' } : null]),
      c.expiring ? ui.note('warn', ui.fmtCredits(c.expiring.credits) + ' เครดิตจะหมดอายุวันที่ ' +
        new Date(c.expiring.date).toLocaleDateString('th-TH', { dateStyle: 'long' }) + ' ใช้ก่อนวันนั้นได้เลย ระบบหักเครดิตที่ใกล้หมดอายุก่อนเสมอ') : null,
      ui.section(1, 'เติมเครดิต', 'จ่ายครั้งเดียว ไม่มีรายเดือน', [launchBox, h('div.s-grid.s-packs', {}, c.packs.map(packCard).concat([enterprise])), payNote, ordersBox]),
      ui.section(2, 'ใช้เครดิตกับอะไร', 'สร้างไม่สำเร็จเพราะระบบขัดข้อง ระบบคืนเครดิตอัตโนมัติ', h('div.s-card', {},
        priceRow('Role Brief · สรุปตำแหน่งดูบนจอ', 'ฟรี ' + pr.freeBriefPerMonth + ' ครั้ง/เดือน'),
        priceRow('Role Profile · พร้อมสรรหา + ไฟล์ Word', c.costs.silver),
        priceRow('Role Blueprint · ฉบับเต็ม 19 หมวด', c.costs.gold),
        priceRow('อัปเกรด Profile เป็น Blueprint', c.costs.gold - c.costs.silver, '+'),
        priceRow('สร้างระดับเดิมใหม่', 'ฟรี ' + pr.freeRegenerations + ' ครั้ง'),
        h('p.muted.small', { text: 'ซื้อแล้วไม่คืนเงิน' })), { alt: true }),
      ui.section(3, 'ประวัติเครดิต', 'ล่าสุดอยู่บน', h('div.s-card', {}, hist))
    ]);
    api.call('credits.history').then(function (rows) {
      ui.mount(hist, rows.length ? rows.map(function (r) {
        return h('div.price-row', {},
          h('span', {}, ACTION_LABEL[r.action] || (/^out_/.test(r.action) ? 'สร้างเอกสารต่อยอดจาก JD' : r.action), h('small.muted.block', { text: (r.note || '') + ' · ' + new Date(r.created_at).toLocaleString('th-TH') })),
          h('strong.' + (r.amount >= 0 ? 'plus' : 'minus'), { text: (r.amount > 0 ? '+' : '') + ui.fmtCredits(r.amount) }));
      }) : h('p.muted', { text: 'ยังไม่มีรายการ' }));
    }, function (e) { ui.mount(hist, ui.note('err', ui.errorText(e))); });

    function priceRow(label, cost, sign) {
      return h('div.price-row', {}, h('span', { text: label }),
        typeof cost === 'number' ? h('span.s-price', {}, h('b', { text: (sign || '') + cost }), 'เครดิต') : ui.tag('done', cost));
    }
  };
})();

/* "บัญชีของฉัน": name, job title, optional phone, email setting, deletion request. Only what the app uses. */
(function () {
  var h = ui.h;
  window.pages.account = function (view) {
    var u = app.me.user;
    var msg = h('div');
    var name = h('input', { type: 'text', id: 'acc-name', maxlength: '60', value: u.display_name || '', autocomplete: 'name' });
    var job = h('input', { type: 'text', id: 'acc-job', maxlength: '80', value: u.job_title || '', placeholder: 'เช่น HR Manager, เจ้าของกิจการ' });
    var phone = h('input', { type: 'tel', id: 'acc-phone', maxlength: '20', value: u.phone || '', placeholder: 'เช่น 081-234-5678', autocomplete: 'tel', inputmode: 'tel' });
    /**
     * The business or goal just changed and the company already has competencies set from the old text: ask whether to
     * review them. Yes opens the editor of each saved set with AI options from the new text (kept items stay until
     * unlocked). → true when the question was shown.
     */
    function askReviewComps() {
      var o = app.me.org;
      var kinds = ['core', 'leadership'].filter(function (k) { return (o[k] || []).length; });
      if (!kinds.length) return false;
      var names = kinds.map(function (k) { return (k === 'core' ? 'Core' : 'Leadership') + ' Competency (' + o[k].length + ' ข้อ)'; });
      ui.confirmBox('ข้อมูลบริษัทเปลี่ยนแล้ว ปรับ Competency ด้วยไหม?', h('div.stack', {},
        h('p', { text: names.join(' และ ') + ' ตั้งไว้จากข้อมูลบริษัทชุดเดิม อาจไม่ตรงกับธุรกิจหรือเป้าหมายใหม่' }),
        h('p.small.muted', { text: 'ถ้าปรับ: AI เสนอข้อใหม่จากข้อมูลล่าสุด ข้อเดิมยังอยู่จนกว่าคุณจะเลือกเอาออก แล้วกดบันทึก · ฟรี' })),
        'ให้ AI เสนอใหม่', 'ใช้ชุดเดิม').then(function (yes) {
        if (!yes) { goNext('company'); return; }
        kinds.forEach(function (k) { openEditor(k, o[k], true); });
        sets[kinds[0]].box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return true;
    }
    var save = ui.button('primary', 'บันทึก', function () {
      ui.busy(save, 'กำลังบันทึก…', function () {
        return api.call('user.profile', { display_name: name.value, job_title: job.value, phone: phone.value }).then(function (me) {
          app.setMe(me); ui.mount(msg, null); ui.toast('บันทึกแล้ว');
        });
      }).catch(function (e) { ui.mount(msg, ui.note('err', ui.errorText(e))); });
    });

    var remind = h('input', { type: 'checkbox', id: 'acc-remind', checked: !u.remindersOff, onchange: function () {
      api.call('user.profile', { remindersOff: !remind.checked }).then(function (me) {
        app.setMe(me); ui.toast(remind.checked ? 'จะได้รับอีเมลแนะนำการใช้งาน' : 'ปิดอีเมลแนะนำการใช้งานแล้ว');
      }, function (e) { remind.checked = !remind.checked; ui.toast(ui.errorText(e), 'err'); });
    } });

    function deletionCard() {
      var box = h('section.card.danger-zone', { 'aria-labelledby': 'acc-del-h' });
      function draw() {
        var at = app.me.user.deleteRequestedAt;
        ui.mount(box, [
          h('h2', { id: 'acc-del-h', text: 'ลบบัญชี' }),
          at ? ui.note('warn', 'ส่งคำขอลบบัญชีแล้วเมื่อ ' + new Date(at).toLocaleString('th-TH') + ' ผู้ดูแลจะลบข้อมูลของคุณและแจ้งกลับทางอีเมล') :
            h('p.muted', { text: 'ส่งคำขอให้ผู้ดูแลลบบัญชีและข้อมูลของคุณ (JD ข้อมูลบริษัท และเครดิตที่เหลือ) ระบบยังไม่ลบทันที เพื่อกันการกดพลาด' }),
          h('div.row', {}, at ? ui.button('', 'ยกเลิกคำขอ', function () {
            api.call('user.deleteCancel').then(function (me) { app.setMe(me); draw(); ui.toast('ยกเลิกคำขอแล้ว'); }, function (e) { ui.toast(ui.errorText(e), 'err'); });
          }) : ui.button('danger', 'ขอลบบัญชี', function () {
            var reason = h('textarea', { id: 'acc-del-reason', rows: '3', maxlength: '300', placeholder: 'ไม่บังคับ' });
            ui.confirmBox('ขอลบบัญชี?', h('div.stack', {},
              h('p', { text: 'ผู้ดูแลจะลบบัญชี ' + app.me.user.email + ' และข้อมูลทั้งหมด รวมถึงเครดิตที่เหลือ ลบแล้วกู้คืนไม่ได้' }),
              h('label.field', { for: 'acc-del-reason' }, 'บอกเหตุผลได้ (ช่วยให้เราปรับปรุง)', reason)), 'ส่งคำขอ').then(function (yes) {
              if (!yes) return;
              api.call('user.deleteRequest', { reason: reason.value }).then(function (r) {
                app.me.user.deleteRequestedAt = r.requestedAt; app.me.user.remindersOff = true; remind.checked = false; draw();
                ui.toast('ส่งคำขอแล้ว');
              }, function (e) { ui.toast(ui.errorText(e), 'err'); });
            });
          }))
        ]);
      }
      draw();
      return box;
    }

    ui.mount(view, [
      ui.pageHead('ข้อมูลของคุณเอง ไม่ใช่ของบริษัท', 'บัญชีของฉัน'),
      h('div.grid-2', {},
        h('section.card', { 'aria-labelledby': 'acc-h' },
          h('h2', { id: 'acc-h', text: 'ข้อมูลผู้ใช้' }),
          h('div.field-static', {}, h('span.muted', { text: 'อีเมลที่ใช้เข้าระบบ' }), h('strong', { text: u.email })),
          h('label.field', { for: 'acc-name' }, 'ชื่อที่ใช้แสดง', name),
          h('label.field', { for: 'acc-job' }, 'ตำแหน่งของคุณ (ไม่บังคับ)', job),
          h('label.field', { for: 'acc-phone' }, 'เบอร์โทร (ไม่บังคับ)', phone),
          h('p.small.muted', { text: 'เบอร์โทรใช้ติดต่อเรื่องการใช้งานระบบเท่านั้น ไม่ส่งต่อให้ใคร ลบออกได้ทุกเมื่อ' }),
          msg, h('div.row.end', {}, save)),
        h('div.stack', {},
          h('section.card', { 'aria-labelledby': 'acc-mail-h' },
            h('h2', { id: 'acc-mail-h', text: 'อีเมลจากระบบ' }),
            h('label.check-line', { for: 'acc-remind' }, remind, h('span', {}, h('strong', { text: 'อีเมลแนะนำการใช้งาน' }),
              h('span.small.muted.block', { text: 'คำแนะนำช่วงเริ่มต้น ไม่เกิน 3 ฉบับ' }))),
            h('p.small.muted', { text: 'อีเมลรหัสเข้าสู่ระบบส่งทุกครั้งที่คุณขอ ปิดไม่ได้' })),
          deletionCard()))
    ]);
  };
})();
