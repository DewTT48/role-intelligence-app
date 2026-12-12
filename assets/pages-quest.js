/* pages-quest.js – JD Quest: one question at a time, AI chips, live 19-section preview, autosave, generate.
   The Quest can be answered in Thai or English (answer language), and the JD can be written in Thai or English (JD language). */
(function () {
  var h = ui.h;
  window.pages = window.pages || {};

  /** How each backend question (JD_QUESTIONS id) is asked on screen, per answer language. */
  // Questions: formal; the "hint" under each one helps people think of an answer (owner 2026-12-12, DESIGN-quest-questions.md 3).
  var QUI = {
    th: {
      first: { ask: 'ข้อมูลตำแหน่ง', hint: 'ชื่อตำแหน่ง หน่วยงานที่สังกัด และตำแหน่งที่รายงานตรง (ไม่บังคับ)', kind: 'first',
        fields: [['position_title', 'ชื่อตำแหน่ง', 'เช่น Store Supervisor'], ['department', 'หน่วยงานที่สังกัด', 'เช่น ปฏิบัติการสาขา'], ['reports_to', 'รายงานตรงต่อตำแหน่ง (ไม่บังคับ)', 'เช่น Area Manager']] },
      title: { ask: 'ชื่อตำแหน่ง', kind: 'text', field: 'position_title', placeholder: 'เช่น Store Supervisor' },
      department: { ask: 'หน่วยงานที่สังกัด และตำแหน่งที่รายงานตรง', kind: 'pair', fields: [['department', 'หน่วยงานที่สังกัด', 'เช่น ปฏิบัติการสาขา'], ['reports_to', 'รายงานตรงต่อตำแหน่ง (ไม่บังคับ)', 'เช่น Area Manager']] },
      people: { ask: 'ตำแหน่งนี้มีผู้ใต้บังคับบัญชาหรือไม่', hint: 'เลือกแบบที่ตรงที่สุด หากมีผู้ใต้บังคับบัญชาโดยตรง ระบุจำนวนด้วย', kind: 'people' },
      purpose: { ask: 'หากไม่มีตำแหน่งนี้ จะส่งผลกระทบต่องานใดบ้าง', hint: 'ลองนึกถึงช่วงที่ผู้ดำรงตำแหน่งลาพัก งานใดหยุดชะงัก ใครได้รับผลกระทบ', kind: 'chips', field: 'role_purpose_input' },
      responsibilities: { ask: 'งานหลักที่ปฏิบัติเป็นประจำมีอะไรบ้าง', hint: 'ไล่ตามงานรายวัน รายสัปดาห์ และรายเดือน', kind: 'chips', field: 'key_responsibilities_input' },
      outputs: { ask: 'ผลงานที่ต้องส่งมอบมีอะไรบ้าง', hint: 'สิ่งที่ส่งต่อให้ผู้อื่นใช้งาน เช่น รายงานยอดขาย ตารางกะ สินค้าพร้อมขายบนชั้นวาง', kind: 'chips', field: 'expected_outputs_input' },
      kpi: { ask: 'ใช้ตัวชี้วัดใดประเมินว่าปฏิบัติงานได้ดี', hint: 'ตัวเลขที่ผู้บังคับบัญชาติดตาม ยังไม่ต้องระบุค่าเป้าหมาย', kind: 'chips', field: 'success_indicators_input' },
      qualifications: { ask: 'คุณสมบัติที่จำเป็นสำหรับตำแหน่งนี้', hint: 'วุฒิการศึกษา ประสบการณ์ ทักษะ โปรแกรมที่ใช้ ภาษา ใบอนุญาต', kind: 'chips', field: 'qualification_input' },
      scope: { ask: 'ตำแหน่งนี้ดูแลรับผิดชอบงานในขอบเขตใดบ้าง', hint: 'ระบุขนาดด้วย เช่น ดูแล 1 สาขา พนักงาน 12 คน งบประมาณ 50,000 บาท/เดือน ระบบ POS', kind: 'chips', field: 'scope_of_responsibility_input' },
      decision: { ask: 'เรื่องใดตัดสินใจได้เอง และเรื่องใดต้องขออนุมัติ', hint: 'เช่น การลดราคา การรับคืนสินค้า การสั่งซื้อ การจัดกะ', kind: 'decision' },
      relationships: { ask: 'ต้องประสานงานกับใครบ้าง ทั้งภายในและภายนอก', hint: 'เช่น ฝ่ายจัดซื้อ ฝ่ายบัญชี ลูกค้า ผู้ขาย (ภายนอกไม่บังคับ)', kind: 'chips', field: 'internal_working_relationship', extra: ['external_working_relationship', 'ผู้ที่ต้องประสานงานภายนอกบริษัท (ไม่บังคับ)', 'เช่น ลูกค้า ผู้ขาย หน่วยงานราชการ'] },
      conditions: { ask: 'สภาพการทำงานเป็นอย่างไร', hint: 'สถานที่ ช่วงเวลา ลักษณะงาน เช่น หน้าร้าน ทำงานเป็นกะ ยืนเป็นเวลานาน', kind: 'chips', field: 'working_conditions_input' },
      complexity: { ask: 'ปัญหาที่ท้าทายหรือพบบ่อยในงานนี้มีอะไรบ้าง', hint: 'เช่น ลูกค้าร้องเรียน สินค้าขาด พนักงานลาออกกะทันหัน', kind: 'chips', field: 'problem_complexity_input' },
      risk: { ask: 'หากเกิดความผิดพลาด จะเกิดความเสียหายด้านใด', hint: 'การเงิน สินค้า ความปลอดภัย กฎหมาย ชื่อเสียง', kind: 'chips', field: 'risk_compliance_consequence_input' }
    },
    en: {
      first: { ask: 'Position details', hint: 'Job title, department, and the position it reports to (optional)', kind: 'first',
        fields: [['position_title', 'Job title', 'e.g. Store Supervisor'], ['department', 'Department', 'e.g. Branch Operations'], ['reports_to', 'Reports to (optional)', 'e.g. Area Manager']] },
      title: { ask: 'Job title', kind: 'text', field: 'position_title', placeholder: 'e.g. Store Supervisor' },
      department: { ask: 'Department and reporting line', kind: 'pair', fields: [['department', 'Department', 'e.g. Branch Operations'], ['reports_to', 'Reports to (optional)', 'e.g. Area Manager']] },
      people: { ask: 'Does this position have subordinates?', hint: 'Choose the closest option. If it has direct reports, give the number.', kind: 'people' },
      purpose: { ask: 'Without this position, which work would be affected?', hint: 'Think of a time the job holder was on leave: what stopped, and who was affected?', kind: 'chips', field: 'role_purpose_input' },
      responsibilities: { ask: 'What are the main duties performed regularly?', hint: 'Go through daily, weekly and monthly work.', kind: 'chips', field: 'key_responsibilities_input' },
      outputs: { ask: 'What outputs must this position deliver?', hint: 'Things handed to others to use, e.g. sales reports, shift schedules, stocked shelves.', kind: 'chips', field: 'expected_outputs_input' },
      kpi: { ask: 'Which indicators show that the work is done well?', hint: 'Numbers the manager follows. No targets needed yet.', kind: 'chips', field: 'success_indicators_input' },
      qualifications: { ask: 'What qualifications does this position require?', hint: 'Education, experience, skills, software, languages, licences.', kind: 'chips', field: 'qualification_input' },
      scope: { ask: 'What is the scope of this position\'s responsibility?', hint: 'Give the size, e.g. 1 branch, 12 staff, a budget of 50,000 baht a month, the POS system.', kind: 'chips', field: 'scope_of_responsibility_input' },
      decision: { ask: 'What can it decide alone, and what needs approval?', hint: 'e.g. discounts, returns, purchasing, shift planning.', kind: 'decision' },
      relationships: { ask: 'Whom must it coordinate with, inside and outside the company?', hint: 'e.g. purchasing, accounting, customers, suppliers (outside is optional).', kind: 'chips', field: 'internal_working_relationship', extra: ['external_working_relationship', 'Contacts outside the company (optional)', 'e.g. customers, suppliers, government offices'] },
      conditions: { ask: 'What are the working conditions?', hint: 'Place, hours and type of work, e.g. on the shop floor, shift work, standing for long periods.', kind: 'chips', field: 'working_conditions_input' },
      complexity: { ask: 'What challenging or frequent problems come up in this job?', hint: 'e.g. customer complaints, stock-outs, staff leaving at short notice.', kind: 'chips', field: 'problem_complexity_input' },
      risk: { ask: 'If a mistake is made, what kind of damage could result?', hint: 'Financial, stock, safety, legal, reputation.', kind: 'chips', field: 'risk_compliance_consequence_input' }
    }
  };
  var APPROVAL = { th: 'ขออนุมัติ: ', en: 'Approval: ' };
  var APPROVAL_RE = /^(ขออนุมัติ|approval)\s*:\s*/i;

  /** Screen text of the Quest in both answer languages. Functions take the values they show. */
  var T = {
    th: {
      autosave: 'บันทึกอัตโนมัติ', newAutosave: 'ตำแหน่งใหม่ · บันทึกอัตโนมัติ', createJd: 'สร้าง JD', loading: 'กำลังโหลด…',
      saving: 'กำลังบันทึก…', saved: 'บันทึกแล้ว', saveFailed: 'บันทึกไม่สำเร็จ: ', previewLabel: 'ตัวอย่าง JD ที่กำลังสร้าง',
      meter: function (a, b) { return 'JD ' + a + ' / ' + b + ' หมวด'; },
      livePreview: 'JOB DESCRIPTION · ตัวอย่างสด', titlePh: 'ชื่อตำแหน่ง', deptPh: 'หน่วยงาน', reportsTo: 'รายงานตรงต่อ ',
      pickDept: 'เลือกฝ่ายที่มีอยู่ หรือพิมพ์ชื่อใหม่ ระบบเพิ่มฝ่ายให้เอง', pickBoss: 'เลือกตำแหน่งในบริษัท หรือพิมพ์เอง', plannedBox: 'ยังไม่มี JD',
      bossLinked: function (b) { return 'ผูกกับ ' + b + ' ในผังองค์กรแล้ว'; }, bossGuess: function (b) { return 'ผูกกับ ' + b + ' ในผังองค์กร ใช่ไหม'; }, bossYes: 'ใช่',
      bossNone: function (x) { return 'ยังไม่มีตำแหน่ง "' + x + '" ในบริษัท'; }, bossAdd: 'เพิ่มไว้ในผัง (ยังไม่มี JD)', bossLater: 'ไว้ทีหลัง',
      bossMany: function (x) { return 'มีหลายตำแหน่งที่ชื่อคล้าย "' + x + '" เลือกจากรายการเพื่อผูกในผัง'; },
      bossAdded: function (x, n) { return 'เพิ่ม "' + x + '" ไว้ในผังแล้ว' + (n ? ' และผูกอีก ' + n + ' ตำแหน่งที่รายงานต่อชื่อนี้' : ''); },
      ready: 'พร้อมเขียน', skipped: 'ข้ามไว้ หมวดนี้จะไม่อยู่ในเอกสาร', company: 'เพิ่มข้อมูลบริษัทเพื่อปลดล็อก', needGold: 'ตอบคำถามระดับ Blueprint อย่างน้อย 4 ข้อ',
      unlockBy: function (l) { return 'ตอบ "' + l + '" เพื่อปลดล็อก'; }, needRequired: 'ตอบคำถามที่จำเป็นให้ครบก่อน',
      sketch: 'เส้นประ = หมวดที่ยังรอข้อมูล · ตัวหมึก = หมวดที่เขียนได้แล้ว',
      stop: 'ถึงจุดพักแล้ว', readyToCreate: function (t) { return t + ' พร้อมสร้างแล้ว'; },
      // milestone wording (owner 2026-12-12): what each level is for, not how many sections
      enoughBrief: function (left, next) { return 'ข้อมูลตอนนี้พอสำหรับ Role Brief ดูบนจอ (ฟรี) สร้างตอนนี้ได้เลย หรือตอบต่ออีก ' + left + ' ข้อเพื่อได้ ' + next + ' JD สำหรับงานสรรหาและพัฒนา ที่สามารถแก้และดาวน์โหลด Word ได้'; },
      enoughProfile: function (left, next) { return 'ข้อมูลตอนนี้พอสำหรับ Role Profile JD สำหรับงานสรรหาและพัฒนา สร้างตอนนี้ได้เลย หรือตอบต่ออีก ' + left + ' ข้อเพื่อได้ ' + next + ' JD ครบ 19 หมวด พร้อมข้อมูลสำหรับประเมินค่างาน'; },
      create: 'สร้าง ', credits: ' เครดิต', free: 'ฟรี', answerMore: function (n, next) { return 'ตอบต่ออีก ' + n + ' ข้อ → ' + next; },
      allAnswered: 'ตอบครบทุกข้อแล้ว', fullReady: 'ข้อมูลครบสำหรับ JD ฉบับเต็ม หรือเลือกระดับอื่นด้านล่างก็ได้', goBack: 'ย้อนกลับไปแก้คำตอบ',
      qOf: function (a, b) { return 'ข้อ ' + a + ' จาก ' + b; }, toTier: function (n, l) { return n > 1 ? 'อีก ' + n + ' ข้อ ได้ ' + l : 'ข้อสุดท้ายของ ' + l; }, required: 'จำเป็น', back: 'ย้อนกลับ', skip: 'ไม่แน่ใจ ข้ามไปก่อน', next: 'ถัดไป', done: 'เสร็จ',
      requiredToast: 'ข้อนี้จำเป็น ตอบก่อนไปต่อ', basic: 'ข้อมูลพื้นฐานที่ทุกระดับต้องใช้', unlocks: function (s) { return 'ตอบข้อนี้ ปลดล็อกหมวด ' + s; },
      people: [['NONE', 'ไม่มีผู้ใต้บังคับบัญชา', 'รับผิดชอบผลงานของตนเอง'], ['PROJECT_OR_FUNCTIONAL_LEAD', 'นำทีมงานหรือโครงการ', 'ไม่มีผู้ใต้บังคับบัญชาโดยตรง'], ['DIRECT_REPORTS', 'มีผู้ใต้บังคับบัญชาโดยตรง', 'มอบหมาย ติดตาม และพัฒนาทีม']],
      peopleAria: 'ผู้ใต้บังคับบัญชา', reportCount: 'จำนวนผู้ใต้บังคับบัญชาโดยตรง', reportCountPh: 'เช่น 5 หรือ 6-10 คน', howTeam: 'ดูแลทีมอย่างไร', howLead: 'นำทีมหรือโครงการอย่างไร',
      teamPh: 'เช่น จัดตารางกะ มอบหมายงาน สอนงานพนักงานใหม่',
      typeBelow: 'พิมพ์คำตอบของคุณด้านล่าง', titleFirst: 'ใส่ชื่อตำแหน่งก่อน ระบบจะเสนอตัวเลือกให้',
      aiThinking: 'AI กำลังคิดตัวเลือกให้ ราว 5–15 วินาที', noWait: 'ไม่ต้องรอก็ได้ พิมพ์คำตอบเองในช่องด้านล่างได้เลย ตัวเลือกจาก AI จะขึ้นมาให้เลือกเพิ่มเมื่อพร้อม',
      typeNow: 'พิมพ์เองเลย', ownDecision: 'พิมพ์เอง (ขึ้นต้นด้วย "ขออนุมัติ:" ถ้าต้องขออนุมัติ)', ownPh: 'พิมพ์เพิ่มเอง แล้วกด Enter', ownLabel: 'เพิ่มคำตอบเอง', add: 'เพิ่ม',
      fromTitle: 'AI เสนอจากชื่อตำแหน่ง', fromAnswers: 'AI เสนอต่อยอดจากคำตอบก่อนหน้าของคุณ', pickReal: ' · เลือกเฉพาะที่ตรงกับงานจริง',
      preparingTitle: 'AI กำลังเตรียมตัวเลือกสำหรับตำแหน่งนี้…', preparingAnswers: 'AI กำลังเตรียมตัวเลือกจากคำตอบของคุณ…',
      genHead: 'สร้าง JD', genAny: 'สร้างได้ทุกเมื่อ ไม่ต้องตอบครบ หมวดที่ข้อมูลไม่พอจะไม่อยู่ในเอกสาร', genNeed: 'ตอบคำถามที่จำเป็น 4 ข้อแรกให้ครบก่อน',
      sample: 'ดูตัวอย่าง JD ที่ระบบสร้าง', regenerate: 'สร้างใหม่', savingWait: 'กำลังบันทึก ลองอีกครั้งใน 1 วินาที',
      upgradeNote: function (had, t) { return 'อัปเกรดจาก ' + had + ': หมวดเดิมทุกหมวดคงไว้ตามเดิม รวมส่วนที่คุณแก้ไว้ AI เขียนเฉพาะหมวดใหม่ของ ' + t; },
      rewriteNote: 'สร้างใหม่ทั้งฉบับ: AI จะเขียนทุกหมวดใหม่ รวมหมวดที่คุณแก้ไว้ ฉบับเดิมยังเปิดดูและกลับไปใช้ได้ในประวัติเวอร์ชัน',
      use: 'ใช้ ', noCredit: 'ไม่เสียเครดิต', left: function (n) { return ' · เหลือ ' + n + ' เครดิต'; }, about1min: 'ใช้เวลาราว 1 นาที ถ้าระบบขัดข้องจะคืนเครดิตอัตโนมัติ',
      upgradeTo: function (t) { return 'อัปเกรดเป็น ' + t; }, rewriteTitle: function (t) { return 'สร้าง ' + t + ' ใหม่ทั้งฉบับ'; },
      upgradeNow: 'อัปเกรดเลย', rewriteNow: 'เขียนใหม่ทั้งฉบับ', createNow: 'สร้างเลย', cancel: 'ยกเลิก',
      created: function (what, n) { return what + (/[A-Za-z]$/.test(what) ? ' แล้ว' : 'แล้ว') + (n ? ' ใช้ ' + n + ' เครดิต' : ''); },
      noCredits: 'เครดิตไม่พอ', toCredits: 'ไปหน้าเครดิต',
      steps: function (n) { return ['อ่านคำตอบของคุณ', 'วางโครง ' + n + ' หมวด', 'AI กำลังเขียน', 'ตรวจความครบถ้วน', 'จัดหน้าเอกสาร']; },
      creating: function (t) { return 'กำลังสร้าง ' + t; }, upgrading: function (t) { return 'กำลังอัปเกรดเป็น ' + t; }, rewriting: function (t) { return 'กำลังสร้าง ' + t + ' ใหม่ทั้งฉบับ'; },
      dontClose: 'อย่าเพิ่งปิดหน้านี้',
      tierName: { bronze: 'สรุปตำแหน่ง', silver: 'พร้อมสรรหา', gold: 'ฉบับเต็ม' },
      answerIn: 'ภาษาที่ใช้ตอบ', jdIn: 'ภาษาของ JD', th: 'ไทย', en: 'English',
      jdLocked: function (l) { return 'JD นี้เป็นภาษา' + l + ' เปลี่ยนภาษาได้ที่หน้า JD (1 เครดิต)'; },
      langHint: 'ตอบภาษาไหนก็ได้ AI เขียน JD เป็นภาษาที่เลือกให้',
      checking: 'กำลังเช็กเครดิต…', savingFirst: 'กำลังบันทึกคำตอบ…', saveStuck: 'บันทึกคำตอบไม่สำเร็จ ยังไม่ได้สร้าง JD และไม่เสียเครดิต ลองกดอีกครั้ง',
      moreShort: 'กำลังหา…',
      keptPicks: 'คำตอบที่เลือกไว้ยังอยู่ครบ ตัวเลือกใหม่จะขึ้นต่อจากนี้ หรือพิมพ์เองในช่องด้านล่างได้เลย',
      more: 'ขอตัวเลือกเพิ่ม', moreBusy: 'AI กำลังหาตัวเลือกเพิ่ม ราว 5–15 วินาที…', moreAdded: function (n) { return 'เพิ่ม ' + n + ' ตัวเลือกใหม่ต่อท้าย อันที่เลือกไว้ยังอยู่ครบ'; },
      moreNone: 'AI ไม่มีตัวเลือกใหม่ให้แล้ว พิมพ์เองได้เลย', moreLimit: 'วันนี้ขอตัวเลือกจาก AI ครบโควตาแล้ว พิมพ์เองได้เลย', moreFail: 'ขอตัวเลือกเพิ่มไม่สำเร็จ ลองใหม่อีกครั้ง',
      editChip: function (x) { return 'แก้ข้อความ: ' + x; }, saveEdit: 'บันทึกที่แก้ (Enter)', cancelEdit: 'ยกเลิก (Esc)'
    },
    en: {
      autosave: 'Saved automatically', newAutosave: 'New position · saved automatically', createJd: 'Create JD', loading: 'Loading…',
      saving: 'Saving…', saved: 'Saved', saveFailed: 'Could not save: ', previewLabel: 'Preview of the JD being written',
      meter: function (a, b) { return 'JD ' + a + ' / ' + b + ' sections'; },
      livePreview: 'JOB DESCRIPTION · LIVE PREVIEW', titlePh: 'Job title', deptPh: 'Department', reportsTo: 'Reports to ',
      pickDept: 'Pick a department or type a new one; it is added for you', pickBoss: 'Pick a position in your company, or type one', plannedBox: 'no JD yet',
      bossLinked: function (b) { return 'Linked to ' + b + ' in the org chart'; }, bossGuess: function (b) { return 'Link to ' + b + ' in the org chart?'; }, bossYes: 'Yes',
      bossNone: function (x) { return 'No position "' + x + '" in your company yet'; }, bossAdd: 'Add to the chart (no JD yet)', bossLater: 'Later',
      bossMany: function (x) { return 'Several positions are named like "' + x + '". Pick one from the list to link it'; },
      bossAdded: function (x, n) { return '"' + x + '" added to the chart' + (n ? ', and ' + n + ' more positions that report to it were linked' : ''); },
      ready: 'Ready to write', skipped: 'Skipped: this section will not be in the document', company: 'Add company information to unlock', needGold: 'Answer at least 4 Blueprint questions',
      unlockBy: function (l) { return 'Answer "' + l + '" to unlock'; }, needRequired: 'Answer the required questions first',
      sketch: 'Dashed = waiting for information · Solid = ready to write',
      stop: 'Checkpoint', readyToCreate: function (t) { return t + ' is ready'; },
      enoughBrief: function (left, next) { return 'You have enough for a Role Brief to view on screen (free). Create it now, or answer ' + left + ' more questions for ' + next + ', a JD for recruiting and development that you can edit and download as Word.'; },
      enoughProfile: function (left, next) { return 'You have enough for a Role Profile, a JD for recruiting and development. Create it now, or answer ' + left + ' more questions for ' + next + ': all 19 sections, with the information needed for job evaluation.'; },
      create: 'Create ', credits: ' credits', free: 'free', answerMore: function (n, next) { return 'Answer ' + n + ' more → ' + next; },
      allAnswered: 'All questions answered', fullReady: 'You have everything for the full JD, or choose another level below.', goBack: 'Go back and edit answers',
      qOf: function (a, b) { return 'Question ' + a + ' of ' + b; }, toTier: function (n, l) { return n > 1 ? n + ' more to ' + l : 'Last question for ' + l; }, required: 'Required', back: 'Back', skip: 'Not sure, skip for now', next: 'Next', done: 'Done',
      requiredToast: 'This question is required', basic: 'Basic information every level needs', unlocks: function (s) { return 'Unlocks section ' + s; },
      people: [['NONE', 'No people management', 'Responsible for own work'], ['PROJECT_OR_FUNCTIONAL_LEAD', 'Leads a team or project', 'No direct reports'], ['DIRECT_REPORTS', 'Has direct reports', 'Assigns, follows up and develops the team']],
      peopleAria: 'People management', reportCount: 'Number of direct reports', reportCountPh: 'e.g. 5 or 6-10 people', howTeam: 'How does it manage the team?', howLead: 'How does it lead the team or project?',
      teamPh: 'e.g. plans shifts, assigns work, trains new staff',
      typeBelow: 'Type your answer below', titleFirst: 'Enter the job title first and AI will suggest options',
      aiThinking: 'AI is preparing options, about 5–15 seconds', noWait: 'No need to wait: type your own answer below. AI options will appear when ready.',
      typeNow: 'Type my own', ownDecision: 'Type your own (start with "Approval:" if it needs approval)', ownPh: 'Type your own, then press Enter', ownLabel: 'Add your own answer', add: 'Add',
      fromTitle: 'AI suggestions from the job title', fromAnswers: 'AI suggestions based on your earlier answers', pickReal: ' · pick only what fits the real job',
      preparingTitle: 'AI is preparing options for this position…', preparingAnswers: 'AI is preparing options from your answers…',
      genHead: 'Create JD', genAny: 'You can create it any time; sections without enough information are left out.', genNeed: 'Answer the first 4 required questions first',
      sample: 'See a sample JD', regenerate: 'Rewrite', savingWait: 'Saving, try again in a second',
      upgradeNote: function (had, t) { return 'Upgrade from ' + had + ': every existing section stays as it is, including your edits. AI writes only the new sections of ' + t + '.'; },
      rewriteNote: 'Rewrite: AI writes every section again, including the ones you edited. The old version stays in the version history.',
      use: 'Uses ', noCredit: 'no credits', left: function (n) { return ' · ' + n + ' credits left'; }, about1min: 'Takes about 1 minute. Credits are returned automatically if something fails.',
      upgradeTo: function (t) { return 'Upgrade to ' + t; }, rewriteTitle: function (t) { return 'Rewrite ' + t; },
      upgradeNow: 'Upgrade', rewriteNow: 'Rewrite', createNow: 'Create', cancel: 'Cancel',
      created: function (what, n) { return what + ': done' + (n ? ', ' + n + ' credits used' : ''); },
      noCredits: 'Not enough credits', toCredits: 'Go to credits',
      steps: function (n) { return ['Reading your answers', 'Planning ' + n + ' sections', 'AI is writing', 'Checking completeness', 'Laying out the document']; },
      creating: function (t) { return 'Creating ' + t; }, upgrading: function (t) { return 'Upgrading to ' + t; }, rewriting: function (t) { return 'Rewriting ' + t; },
      dontClose: 'Please keep this page open.',
      tierName: { bronze: 'Role summary', silver: 'Ready for recruiting', gold: 'Full version' },
      answerIn: 'Answer in', jdIn: 'JD language', th: 'ไทย', en: 'English',
      jdLocked: function (l) { return 'This JD is in ' + l + '. Change its language on the JD page (1 credit).'; },
      langHint: 'Answer in either language; AI writes the JD in the language you choose.',
      checking: 'Checking credits…', savingFirst: 'Saving your answers…', saveStuck: 'Your answers could not be saved. No JD was made and no credits were used. Please try again.',
      moreShort: 'Finding…',
      keptPicks: 'Your picks stay. New options will appear here, or type your own below.',
      more: 'More options', moreBusy: 'AI is finding more options, about 5–15 seconds…', moreAdded: function (n) { return n + ' new options added at the end; your picks stay as they are'; },
      moreNone: 'AI has no new options; type your own', moreLimit: 'Today\'s AI options limit is reached; type your own', moreFail: 'Could not get more options, try again',
      editChip: function (x) { return 'Edit: ' + x; }, saveEdit: 'Save edit (Enter)', cancelEdit: 'Cancel (Esc)'
    }
  };

  /** A button whose price is a credit chip (docs/UI-STANDARD.md 1); 0 credits shows a "free" tag. */
  function priceButton(cls, label, credits, onclick, freeText, unit) {
    var b = ui.button(cls, label, onclick);
    b.classList.add('q-pricebtn');
    b.appendChild(credits ? ui.price(credits, unit) : ui.tag('done', freeText));
    return b;
  }

  function filled(v) {
    if (Array.isArray(v)) return v.some(function (x) { return String(x || '').trim(); });
    return v !== undefined && v !== null && String(v).trim() !== '';
  }

  /**
   * One question per page, except page 1: job title + department + reports to (owner 2026-12-12,
   * docs/DESIGN-quest-questions.md 3). The questions, their ids and fields stay as they are; only the screen groups them.
   */
  var FIRST_PAGE = ['title', 'department'];
  var PAGE_ORDER = ['title', 'department', 'people', 'purpose', 'responsibilities', 'outputs', 'kpi', 'qualifications',
    'scope', 'decision', 'relationships', 'conditions', 'complexity', 'risk'];
  function orderQs_(list) {
    var rank = function (q) { var i = PAGE_ORDER.indexOf(q.id); return i < 0 ? 99 : i; };
    return list.map(function (q, i) { return { q: q, i: i }; })
      .sort(function (a, b) { return (rank(a.q) - rank(b.q)) || (a.i - b.i); }).map(function (x) { return x.q; });
  }
  function pagesOf_(list) {
    var out = [];
    list.forEach(function (q) {
      if (FIRST_PAGE.indexOf(q.id) >= 0 && out.length && FIRST_PAGE.indexOf(out[0][0].id) >= 0 && out.length === 1) out[0].push(q);
      else out.push([q]);
    });
    return out;
  }

  window.pages.quest = function (view, positionId) {
    var meta, qs, pages, st = { pos: null, idx: 0, chips: {}, loadingChips: false, saving: '', dirty: false };
    ui.mount(view, [ui.pageHead(positionId ? T.th.autosave : T.th.newAutosave, positionId ? ' ' : T.th.createJd), h('p.muted', { text: T.th.loading })]);

    app.loadQuestions().then(function (m) {
      meta = m;
      qs = orderQs_(m.questions);
      pages = pagesOf_(qs);
      if (positionId) return api.call('positions.get', { id: positionId }).then(function (p) { st.pos = p; });
      st.pos = { id: '', answers: {}, skipped: [], paidTier: '', jdLang: (app.me.org && app.me.org.jd_lang) || 'th', answerLang: 'th' };
    }).then(function () {
      st.pos.jdLang = st.pos.jdLang || 'th';
      st.pos.answerLang = st.pos.answerLang || 'th';
      st.idx = imp() ? reviewFrontier() : firstOpen();
      render();
    }, function (e) { ui.mount(view, ui.note('err', ui.errorText(e))); });

    var A = function () { return st.pos.answers; };
    var L = function () { return st.pos.answerLang === 'en' ? 'en' : 'th'; };
    var t = function () { return T[L()]; };
    var en = function () { return L() === 'en'; };
    var secTitle = function (s) { return en() ? (s.title_en || s.title) : s.title; };
    var qLabel = function (q) { return en() ? (q.label_en || q.label) : q.label; };
    var tierName = function (tier) { return t().tierName[tier]; };

    function answered(q) {
      if (q.id === 'people') {
        var ty = A().people_management_type;
        if (!ty) return false;
        if (ty === 'NONE') return true;
        if (ty === 'DIRECT_REPORTS' && !filled(A().direct_report_count)) return false;
        return filled(A().people_management_input);
      }
      return filled(A()[q.fields[0]]) || (q.id === 'decision' && filled(A().decision_making_requires_approval)) ||
        (q.id === 'relationships' && filled(A().external_working_relationship));
    }
    function skipped(q) { return st.pos.skipped.indexOf(q.id) >= 0; }
    function firstOpen() {
      for (var i = 0; i < pages.length; i++) if (pages[i].some(function (q) { return !answered(q) && !skipped(q); })) return i;
      return pages.length;
    }
    function curPage() { return pages[st.idx] || []; }
    function onPage(q) { return curPage().indexOf(q) >= 0; }
    // ---------- a position made from an old JD (pages-import.js): every filled-in answer is reviewed in order ----------
    st.pendingImport = {};
    function imp() { return st.pos && st.pos.imported; }
    function item(q) { var I = imp(); return I ? I.items[q.id] : null; }
    function prefilled(q) { var it = item(q); return !!it && it.status !== 'miss'; }
    function needsReview(q) { var it = item(q); return !!it && it.status !== 'miss' && !it.reviewed; }
    function waitingReview() { return imp() ? qs.filter(needsReview) : []; }
    /** The first question not passed yet: a filled-in answer not reviewed, or an open question. */
    function reviewFrontier() {
      for (var i = 0; i < pages.length; i++) if (pages[i].some(function (q) { return needsReview(q) || (!answered(q) && !skipped(q)); })) return i;
      return pages.length;
    }
    function markReviewed(q) {
      var it = item(q);
      if (!it || it.reviewed) return;
      it.reviewed = true;
      st.pendingImport[q.id] = 'reviewed';
    }
    /** An optional question filled from the old JD that the user does not want: clear it, skip it, count it as reviewed. */
    function dropImported(q) {
      q.fields.forEach(function (f) { delete A()[f]; });
      markReviewed(q);
      if (st.pos.skipped.indexOf(q.id) < 0) st.pos.skipped.push(q.id);
      advance(st.idx);
    }

    function reviewNote(q) {
      var it = item(q);
      if (!it) return null;
      var box = it.status === 'ok' ? h('div.note.ok.review-note', {}, h('strong', { text: 'เติมจาก JD เดิม' }), it.quote ? ' · “' + it.quote + '”' : '')
        : it.status === 'check' ? h('div.note.review-note.guess', {}, h('strong', { text: 'ระบบสรุปจาก JD เดิม ดูให้ดี' }), it.note ? ' · ' + it.note : '')
        : h('div.note.info.review-note', {}, h('strong', { text: 'JD เดิมไม่มีข้อนี้' }), it.note ? ' · ' + it.note : '', ' · ตอบเพิ่มหรือข้ามได้');
      var tip = q.id === 'purpose' && it.status !== 'miss'
        ? h('div.note.review-note', { text: 'JD เดิมมักเขียนเป็นวัตถุประสงค์ของงาน คำถามนี้ถามอีกมุม: ถ้าพรุ่งนี้ไม่มีคนทำตำแหน่งนี้ งานไหนจะสะดุดก่อน ลองเพิ่มจากตัวเลือกด้านล่าง' }) : null;
      return [box, tip];
    }
    function renderReview() {
      if (!els.review) return;
      var I = imp();
      if (!I) { ui.mount(els.review, null); return; }
      var all = qs.filter(prefilled).length, left = waitingReview().length;
      ui.mount(els.review, h('div.note.' + (left ? 'warn' : 'ok'), { role: 'status' },
        h('strong', { text: left ? 'ทบทวนคำตอบจาก JD เดิม: ผ่านแล้ว ' + (all - left) + ' จาก ' + all + ' ข้อ' : 'ทบทวนคำตอบจาก JD เดิมครบแล้ว' }),
        ' · ' + (left ? 'ตอบตามลำดับทีละข้อ ข้อที่เติมไว้กด "ใช้คำตอบนี้ ถัดไป" หรือแก้ก่อนก็ได้ ' : 'สร้าง JD ได้แล้ว '),
        h('a', { href: '#import/' + st.pos.id, text: 'ดูสรุปผลการอ่าน' })));
    }

    function requiredDone() { return qs.every(function (q) { return !q.required || answered(q); }); }
    function goldAnswered() { return qs.filter(function (q) { return q.tier === 'gold' && answered(q); }).length; }
    function tierRank(x) { return ui.TIERS.indexOf(x); }

    /** Mirrors the backend unlock rules for the preview. */
    function sectionState(s) {
      if (!s.question && !requiredDone()) return 'locked';
      if (s.key === 'business_context_fit') {
        var o = app.me.org;
        return (o.business_type || o.main_goal) ? 'ready' : 'company';
      }
      if (s.key === 'job_evaluation_information_summary') return goldAnswered() >= 4 ? 'ready' : 'need-gold';
      if (s.question) {
        var q = qs.filter(function (x) { return x.id === s.question; })[0];
        return answered(q) ? 'ready' : skipped(q) ? 'skipped' : 'locked';
      }
      return requiredDone() ? 'ready' : 'locked';
    }

    // One save at a time: a save requested while another is running waits for it, so the first save's
    // new position id is reused (otherwise a slow first save made a second, duplicate position).
    var saving = false, saveAgain = false, saveQueued = false, idle = [], lastSaveOk = true;
    function saveNow() {
      saveQueued = false;
      if (saving) { saveAgain = true; return; }
      saving = true;
      st.saving = t().saving; renderStatus();
      var sent = st.pendingImport;
      st.pendingImport = {};
      api.call('positions.save', { id: st.pos.id || undefined, answers: st.pos.answers, skipped: st.pos.skipped,
        jdLang: st.pos.jdLang, answerLang: st.pos.answerLang, import: Object.keys(sent).length ? sent : undefined,
        departmentId: pickedId('department'), reportsToId: pickedId('reports_to') || yesBoss() }).then(function (p) {
        var isNew = !st.pos.id;
        st.pos.id = p.id;
        st.pos.code = p.code;
        st.pos.paidTier = p.paidTier;
        st.pos.boss = p.boss;
        drawBoss();
        st.saving = t().saved;
        lastSaveOk = true;
        if (isNew) history.replaceState(null, '', '#quest/' + p.id);
        renderStatus();
      }, function (e) {
        Object.keys(sent).forEach(function (k) { st.pendingImport[k] = sent[k]; });   // try again with the next save
        st.saving = t().saveFailed + ui.errorText(e); renderStatus();
        lastSaveOk = false;
      }).then(function () {
        saving = false;
        if (saveAgain) { saveAgain = false; saveNow(); return; }
        var w = idle; idle = [];
        w.forEach(function (f) { f(); });
      });
    }
    var saveSoon = ui.debounce(function () { if (saveQueued) saveNow(); }, 700);
    function save() { saveQueued = true; saveSoon(); }
    /**
     * Resolves once every answer typed so far is on the server (true), or false when that failed or took over 25 s.
     * Fix 2026-12-11: generate used to ask for a new save every 0.8 s while one was running, so a save always followed
     * the last one and the create button never got past "checking credits" until the page was reloaded.
     */
    function flushSaves() {
      if (!saving && !saveQueued && !Object.keys(st.pendingImport).length) return Promise.resolve(true);
      saveNow();
      return new Promise(function (res) {
        var timer = setTimeout(function () { res(false); }, 25000);
        idle.push(function () { clearTimeout(timer); res(lastSaveOk && !Object.keys(st.pendingImport).length); });
      });
    }

    function change() { save(); renderPreview(); renderMeter(); }

    // ---------- department and "reports to" pickers (docs/DESIGN-org-structure.md 6; only with the orgChart switch) ----------
    // The answer stays free text (the prompt reads it as before); a text that is exactly one item of the list also sends its id.
    var orgOpts = null;
    function pickers() { return !!(app.me && app.me.features && app.me.features.orgChart); }
    function pickList(field) {
      if (!orgOpts) return [];
      return field === 'department' ? orgOpts.departments.map(function (d) { return { id: d.id, value: d.name, label: '' }; })
        : orgOpts.positions.map(function (x) { return { id: x.id, value: x.title, label: [x.code, x.planned ? t().plannedBox : ''].filter(Boolean).join(' · ') }; });
    }
    function pickedId(field) {
      var text = String(A()[field] || '').trim();
      var hits = text ? pickList(field).filter(function (o) { return o.value === text; }) : [];
      return hits.length === 1 ? hits[0].id : undefined;
    }
    function fillLists() {
      ['department', 'reports_to'].forEach(function (f) {
        var dl = document.getElementById('dl-' + f);
        if (!dl) return;
        var seen = {};
        ui.mount(dl, pickList(f).filter(function (o) { if (seen[o.value]) return false; seen[o.value] = true; return true; })
          .map(function (o) { return h('option', { value: o.value, label: o.label || null }); }));
      });
    }
    function loadPickers() {
      if (orgOpts || !pickers()) return;
      orgOpts = { departments: [], positions: [] };
      api.call('org.options', { positionId: st.pos.id || undefined }).then(function (r) { orgOpts = r; fillLists(); }, function () { /* the plain text box still works */ });
    }
    function pairField(f) {
      var input = textField(f[0], f[2], 'q-' + f[0]);
      if (!pickers() || (f[0] !== 'department' && f[0] !== 'reports_to')) return h('label.field', { for: 'q-' + f[0] }, f[1], input);
      loadPickers();
      input.setAttribute('list', 'dl-' + f[0]);
      input.setAttribute('autocomplete', 'off');
      var out = h('label.field', { for: 'q-' + f[0] }, f[1], input, h('datalist', { id: 'dl-' + f[0] }),
        h('small.muted', { text: f[0] === 'department' ? t().pickDept : t().pickBoss }));
      setTimeout(fillLists, 0);
      if (f[0] !== 'reports_to') return out;
      // what the chart does with this answer (owner 2026-12-12): shown after each save; hidden while the name is being typed
      els.bossNote = h('div.boss-note', { role: 'status', 'aria-live': 'polite' });
      input.addEventListener('input', function () { ui.mount(els.bossNote, []); });
      setTimeout(drawBoss, 0);
      return h('div', {}, out, els.bossNote);
    }

    // ---------- the boss line under "reports to" (docs/DESIGN-quest-questions.md 4.2 ข) ----------
    var forcedBoss = null, laterText = '';
    /** "Yes" on a guessed boss: sent with the saves while the typed name stays the same. */
    function yesBoss() { return forcedBoss && forcedBoss.text === String(A().reports_to || '').trim() ? forcedBoss.id : undefined; }
    function bossName(b) { return b.title + (b.code ? ' · ' + b.code : '') + (b.planned ? ' (' + t().plannedBox + ')' : ''); }
    function drawBoss() {
      var box = els.bossNote;
      if (!box || !box.isConnected || !pickers()) return;
      var b = st.pos.boss, text = String(A().reports_to || '').trim();
      if (!b || !text || b.status === 'top' || !b.status) { ui.mount(box, []); return; }
      if (b.status === 'confirmed') { ui.mount(box, [h('p.boss-ok', {}, ui.icon('check'), h('span', { text: t().bossLinked(bossName(b)) }))]); return; }
      if (b.status === 'guess') {
        ui.mount(box, [h('p.boss-ask', {}, h('span', { text: t().bossGuess(bossName(b)) }),
          ui.button('small-btn', t().bossYes, function () { forcedBoss = { id: b.id, text: text }; saveNow(); }))]);
        return;
      }
      if (b.status === 'many') { ui.mount(box, [h('p.boss-ask', {}, h('span', { text: t().bossMany(text) }))]); return; }
      if (laterText === text) { ui.mount(box, []); return; }
      var add = ui.button('small-btn', t().bossAdd, function () {
        add.disabled = true;
        flushSaves().then(function () {
          return api.call('org.planned.add', { positionId: st.pos.id });
        }).then(function (r) {
          st.pos.boss = r.boss;
          ui.toast(t().bossAdded(r.box.title, r.linked));
          orgOpts = null; loadPickers();
          drawBoss();
        }, function (e) { add.disabled = false; ui.toast(ui.errorText(e), 'err'); });
      }, { icon: 'plus' });
      ui.mount(box, [h('p.boss-ask', {}, h('span', { text: t().bossNone(text) }), add,
        ui.button('ghost.small-btn', t().bossLater, function () { laterText = text; drawBoss(); }))]);
    }

    // ---------- layout ----------
    var els = {};
    function render() {
      els.meter = h('div.meter-wrap');
      els.status = h('span.muted.small', { 'aria-live': 'polite' });
      els.langs = h('section.card.lang-bar');
      els.card = h('section.card.quest-card', { 'aria-live': 'polite' });
      els.preview = h('article.card.preview', { 'aria-label': t().previewLabel });
      els.generate = h('section.card');
      els.review = h('div');
      ui.mount(view, [
        ui.pageHead(st.pos.id ? t().autosave : t().newAutosave, A().position_title || t().createJd, els.status),
        importCta(),
        els.review,
        els.meter,
        en() ? null : (onboard.checklist() || competencyNudge()),
        h('div.s-sec.alt.q-band', {}, h('div.quest-grid', {}, h('div.stack', {}, els.langs, els.card, els.generate), els.preview))
      ]);
      renderLangs(); renderMeter(); renderCard(); renderPreview(); renderGenerate(); renderStatus(); renderReview();
    }

    /** A new, empty position: offer to start from an old JD instead (when the feature is open to this user). */
    function importCta() {
      if (st.pos.id || !app.me.jdImport || en()) return null;
      if (Object.keys(A()).some(function (k) { return filled(A()[k]); })) return null;
      return h('section.s-card.quiet.imp-cta', {},
        h('span.s-ico.soft', {}, ui.icon('jds')),
        h('div', {}, h('h2', {}, 'มี JD เดิมของตำแหน่งนี้อยู่แล้ว? ', ui.tag('done', 'ฟรี')),
          h('p.muted.small', { text: 'วางข้อความหรืออัปโหลดไฟล์ Word ระบบเติมคำตอบให้ แล้วคุณทบทวนทีละข้อ ได้ตรวจ JD เดิมไปในตัว' })),
        ui.button('', 'นำเข้า JD เดิม', function () { app.go('#import'); }));
    }

    /** Answer language (this screen) and JD language (the document), chosen separately. */
    function renderLangs() {
      var locked = !!st.pos.latestVersion;
      var seg = function (label, value, onPick, disabled) {
        return h('div.lang-seg', { role: 'radiogroup', 'aria-label': label },
          h('span.lang-label', { text: label }),
          ['th', 'en'].map(function (l) {
            var on = value === l;
            return h('button.lang-opt' + (on ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(on), disabled: disabled && !on,
              text: T.th[l], onclick: function () { if (!on && !disabled) onPick(l); } });
          }));
      };
      ui.mount(els.langs, [
        h('div.lang-row', {},
          seg(t().answerIn, L(), function (l) {
            st.pos.answerLang = l;
            st.chips = {}; st.stageSig = {}; st.stageLoading = {};
            save(); render();
          }),
          seg(t().jdIn, st.pos.jdLang, function (l) { st.pos.jdLang = l; save(); renderLangs(); }, locked)),
        h('p.muted.small', { text: locked ? t().jdLocked(st.pos.jdLang === 'en' ? (en() ? 'English' : 'อังกฤษ') : (en() ? 'Thai' : 'ไทย')) : t().langHint })
      ]);
    }

    function competencyNudge() {
      var o = app.me.org;
      var missing = [];
      if (!(o.core || []).length) missing.push('Core');
      if (!(o.leadership || []).length) missing.push('Leadership');
      if (!missing.length) return null;
      return h('div.note.info.core-nudge', { role: 'status' },
        h('span', { text: 'บริษัทยังไม่ได้กำหนด ' + missing.join(' และ ') + ' Competency · JD จะใช้ชุดที่ระบบคิดให้ไปก่อน' }),
        (function () {
          var btn = ui.button('small-btn', 'กำหนดตอนนี้', function () { app.go('#company/' + (missing[0] === 'Core' ? 'core' : 'leadership')); });
          if (!(app.me.org.bonus || {}).duplicate) { btn.classList.add('q-pricebtn'); btn.appendChild(h('span.s-price', {}, h('b', { text: '+1' }), 'เครดิต/ชุด')); }
          return btn;
        })());
    }

    function renderStatus() { if (els.status) els.status.textContent = st.saving; }

    function renderMeter() {
      var ready = meta.sections.filter(function (s) { return sectionState(s) === 'ready'; }).length;
      ui.mount(els.meter, [
        h('div.row-between', {}, h('span.meter-label', { text: t().meter(ready, meta.sections.length) }),
          h('div.steps', { 'aria-hidden': 'true' }, pages.map(function (pg, i) {
            var rev = pg.filter(needsReview)[0];
            return h('i.' + (i === st.idx ? 'now' : rev ? (item(rev).status === 'check' ? 'chk' : 'pre') : pg.every(answered) ? 'done' : pg.some(skipped) ? 'skip' : 'todo'));
          }))),
        h('div.meter', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(meta.sections.length), 'aria-valuenow': String(ready) },
          h('span', { style: 'width:' + Math.round(ready / meta.sections.length * 100) + '%' }))
      ]);
    }

    function renderPreview() {
      ui.mount(els.preview, [
        en() ? null : onboard.tip('quest-preview', 'นี่คือ JD ที่กำลังเขียน: หมวดเส้นประคือหมวดที่ยังรอข้อมูล พอตอบครบจะกลายเป็นตัวหมึก ป้ายขวามือบอกว่าหมวดนั้นอยู่ในระดับไหน'),
        h('div.preview-head', {}, h('span.eyebrow', { text: t().livePreview }),
          h('strong.preview-title', { text: A().position_title || t().titlePh }),
          h('span.muted.small', { text: [A().department, A().reports_to ? t().reportsTo + A().reports_to : ''].filter(Boolean).join(' · ') || t().deptPh })),
        meta.sections.map(function (s) {
          var state = sectionState(s);
          var q = s.question ? qs.filter(function (x) { return x.id === s.question; })[0] : null;
          var why = state === 'ready' ? t().ready : state === 'skipped' ? t().skipped
            : state === 'company' ? t().company : state === 'need-gold' ? t().needGold
            : q ? t().unlockBy(qLabel(q)) : t().needRequired;
          return h('div.sec.' + state, {},
            h('span.sec-no', { text: '§' + ('0' + s.no).slice(-2) }),
            h('div', {}, h('div.sec-title', { text: secTitle(s) }), h('div.sec-why', { text: why })),
            ui.tierPill(s.tier, true));
        }),
        h('p.sketch-note', { text: t().sketch })
      ]);
    }

    // ---------- staged AI chips: each stage builds on what the user already chose ----------
    var STAGE_OF = { purpose: 1, responsibilities: 1, outputs: 2, kpi: 2, qualifications: 2,
      scope: 3, decision: 3, relationships: 3, complexity: 3, conditions: 3, risk: 3 };
    var STAGE_FIELDS = {
      1: ['position_title', 'department', 'people_management_type', 'direct_report_count'],
      2: ['role_purpose_input', 'key_responsibilities_input'],
      3: ['expected_outputs_input', 'success_indicators_input', 'qualification_input']
    };
    st.stageSig = {};
    st.stageLoading = {};
    function stageOf(q) { return STAGE_OF[q.id] || 0; }
    function stageFields(stage) {
      var f = [];
      for (var s = 1; s <= stage; s++) f = f.concat(STAGE_FIELDS[s]);
      return f;
    }
    function stageSig(stage) {
      return L() + JSON.stringify(stageFields(stage).map(function (k) { return A()[k] || ''; }));
    }
    /** Loads chips for a stage once per distinct set of earlier answers (and answer language). Never rejects. */
    function ensureChips(stage) {
      var sig = stageSig(stage);
      if (st.stageSig[stage] === sig) return Promise.resolve();
      if (st.stageLoading[stage] && st.stageLoading[stage].sig === sig) return st.stageLoading[stage].p;
      var answers = {};
      stageFields(stage).forEach(function (k) { if (A()[k] !== undefined) answers[k] = A()[k]; });
      var p = api.call('quest.suggestStage', { stage: stage, answers: answers, lang: L() }).then(function (r) {
        if (stageSig(stage) !== sig) return;   // the answer language changed meanwhile
        Object.keys(r.chips || {}).forEach(function (k) { st.chips[k] = r.chips[k]; });
        st.stageSig[stage] = sig;
      }, function () { /* chips are optional; the user can still type */ }).then(function () { delete st.stageLoading[stage]; });
      st.stageLoading[stage] = { sig: sig, p: p };
      return p;
    }

    /** Moves on; when the user finishes the last question of a level, stop and offer to create that level. */
    function advance(from) {
      var next = from + 1;
      var finishedTier = pages[from][0].tier;
      var crossing = next >= pages.length || pages[next][0].tier !== finishedTier;
      st.idx = next;
      st.milestone = crossing && requiredDone() && next < pages.length && !waitingReview().length ? finishedTier : '';
      // Prepare the next stage's chips while the user reads the level stop.
      if (next < pages.length && stageOf(pages[next][0]) && A().position_title) ensureChips(stageOf(pages[next][0]));
      change(); renderCard(); renderGenerate(); renderReview();
    }

    function milestoneCard(tier) {
      var nextTier = ui.TIERS[ui.TIERS.indexOf(tier) + 1];
      var left = pages.filter(function (pg) { return pg[0].tier === nextTier; }).length;
      var credits = meta.tierCredits[tier];
      ui.mount(els.card, [
        h('div.stamp-row', {}, h('span.stamp', {}, h('span.stamp-top', { text: 'READY' }), h('span.stamp-main', { text: ui.TIER[tier].label })),
          h('span.muted', { text: t().stop })),
        h('h2.ask', { text: t().readyToCreate(ui.TIER[tier].label) }),
        en() ? null : onboard.tip('quest-milestone', 'สร้างตอนนี้เลยก็ได้ หรือตอบต่อก็ได้ ถ้าสร้างแล้วอยากได้ระดับสูงขึ้น อัปเกรดทีหลังได้ จ่ายเฉพาะส่วนต่าง และหมวดที่สร้างแล้วไม่เปลี่ยน'),
        h('p', { text: tier === 'bronze' ? t().enoughBrief(left, ui.TIER[nextTier].label) : t().enoughProfile(left, ui.TIER[nextTier].label) }),
        h('div.milestone-actions', {},
          priceButton('primary', t().create + ui.TIER[tier].label, credits, function (e) { generate(tier, e.currentTarget); }, t().free, t().credits.trim()),
          ui.button('', t().answerMore(left, ui.TIER[nextTier].label), function () { st.milestone = ''; renderCard(); renderMeter(); }))
      ]);
    }

    function renderCard() {
      if (st.milestone) { milestoneCard(st.milestone); return; }
      if (st.idx >= pages.length) {
        ui.mount(els.card, [
          h('div.stamp-row', {}, h('span.stamp', {}, h('span.stamp-top', { text: 'READY' }), h('span.stamp-main', { text: 'Role Blueprint' })),
            h('span.muted', { text: t().allAnswered })),
          h('h2.ask', { text: t().readyToCreate('Role Blueprint') }),
          h('p', { text: t().fullReady }),
          h('div.milestone-actions', {},
            priceButton('primary', t().create + 'Role Blueprint', meta.tierCredits.gold, function (e) { generate('gold', e.currentTarget); }, t().free, t().credits.trim()),
            ui.button('ghost', t().goBack, function () { st.idx = pages.length - 1; renderCard(); renderMeter(); }))
        ]);
        return;
      }
      var pg = curPage();
      var q = pg[0];
      var ux = pg.length > 1 ? QUI[L()].first : QUI[L()][q.id];
      var body;
      if (pg.length > 1) body = h('div.stack', {}, ux.fields.map(pairField));
      else if (ux.kind === 'text') body = textField(ux.field, ux.placeholder, 'q-' + q.id);
      else if (ux.kind === 'pair') body = h('div.stack', {}, ux.fields.map(pairField));
      else if (ux.kind === 'people') body = peopleField();
      else if (ux.kind === 'decision') body = chipsField(q, 'decision_making_own_authority', true);
      else body = chipsField(q, ux.field, false, ux.extra);

      var isLast = st.idx === pages.length - 1;
      var pageRequired = pg.some(function (x) { return x.required; });
      var tierLeft = pages.filter(function (x, i) { return i >= st.idx && x[0].tier === q.tier; }).length;
      ui.mount(els.card, [
        h('div.qmeta', {},
          ui.tierPill(q.tier),
          h('span', { text: t().qOf(st.idx + 1, pages.length) }),
          pageRequired ? ui.tag('', t().required) : null,
          h('span.muted.small.q-left', { text: t().toTier(tierLeft, ui.TIER[q.tier].label) })),
        en() ? null : onboard.tip('quest-how', 'ตอบทีละข้อ: กดเลือกตัวเลือกได้หลายข้อ หรือพิมพ์เองก็ได้ ข้อไหนไม่แน่ใจกด "ข้ามไปก่อน" ระบบบันทึกให้อัตโนมัติ กลับมาแก้ทีหลังได้'),
        h('div.q-ask', {}, h('span.q-no', { 'aria-hidden': 'true', text: String(st.idx + 1) }), h('h2.ask', { text: ux.ask })),
        ux.hint ? h('p.q-hint', { text: ux.hint }) : null,
        pg.map(reviewNote),
        body,
        unlockHint(q),
        h('div.row', {},
          st.idx > 0 ? ui.button('ghost', t().back, function () { st.idx--; st.milestone = ''; renderCard(); renderMeter(); }) : null,
          pageRequired ? null : prefilled(q) ? ui.button('', 'ไม่ใช้คำตอบนี้ ข้ามไป', function () { dropImported(q); }) : ui.button('', t().skip, function () {
            if (st.pos.skipped.indexOf(q.id) < 0) st.pos.skipped.push(q.id);
            advance(st.idx);
          }),
          h('span.spacer'),
          ui.button('primary', pg.some(needsReview) ? 'ใช้คำตอบนี้ ถัดไป' : isLast ? t().done : t().next, function () {
            if (!pageRequired && prefilled(q) && !answered(q)) { dropImported(q); return; }   // cleared it: same as not using it
            if (pg.some(function (x) { return x.required && !answered(x); })) { ui.toast(t().requiredToast, 'err'); return; }
            pg.forEach(markReviewed);
            st.pos.skipped = st.pos.skipped.filter(function (id) { return !pg.some(function (x) { return id === x.id && answered(x); }); });
            advance(st.idx);
          }))
      ]);
      var first = els.card.querySelector('input, textarea');
      if (first && ux.kind !== 'chips' && ux.kind !== 'decision') first.focus({ preventScroll: true });
    }

    function unlockHint(q) {
      var secs = meta.sections.filter(function (s) { return s.question === q.id; }).map(function (s) { return s.no + ' ' + secTitle(s); });
      if (!secs.length) return q.required ? h('div.hint', { text: t().basic }) : null;
      return h('div.hint', { text: t().unlocks(secs.join(', ')) });
    }

    function textField(field, placeholder, id) {
      return h('input', { type: 'text', id: id, value: A()[field] || '', placeholder: placeholder,
        oninput: function (e) { A()[field] = e.target.value; change(); if (field === 'position_title') document.querySelector('.page-head h1').textContent = e.target.value || t().createJd; } });
    }

    function peopleField() {
      var opts = t().people;
      var ty = A().people_management_type;
      return h('div.stack', {},
        h('div.options', { role: 'radiogroup', 'aria-label': t().peopleAria }, opts.map(function (o) {
          return h('button.option' + (ty === o[0] ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(ty === o[0]),
            onclick: function () { A().people_management_type = o[0]; change(); renderCard(); } },
            h('strong', { text: o[1] }), h('small', { text: o[2] }));
        })),
        ty === 'DIRECT_REPORTS' ? h('label.field', { for: 'q-count' }, t().reportCount, textField('direct_report_count', t().reportCountPh, 'q-count')) : null,
        ty && ty !== 'NONE' ? h('label.field', { for: 'q-pm' }, ty === 'DIRECT_REPORTS' ? t().howTeam : t().howLead,
          h('textarea', { id: 'q-pm', rows: '3', placeholder: t().teamPh,
            oninput: function (e) { A().people_management_input = e.target.value; change(); } }, A().people_management_input || '')) : null);
    }

    /** Multi-select chips from AI suggestions + own entries. decision=true routes "approval" items to the approval field. */
    function chipsField(q, field, decision, extra) {
      var PREFIX = APPROVAL[L()];
      var selected = function () {
        var own = [].concat(A()[field] || []);
        if (decision) own = own.concat([].concat(A().decision_making_requires_approval || []).map(function (x) { return PREFIX + x; }));
        return own;
      };
      var setSelected = function (list) {
        if (!decision) { A()[field] = list; return; }
        A().decision_making_own_authority = list.filter(function (x) { return !APPROVAL_RE.test(x); });
        A().decision_making_requires_approval = list.filter(function (x) { return APPROVAL_RE.test(x); }).map(function (x) { return x.replace(APPROVAL_RE, ''); });
      };
      var wrap = h('div.chips');
      var status = h('span.ai-tag');
      var stage = stageOf(q);
      function drawChips() {
        var sel = selected();
        // A new set is on its way (new position, or earlier answers changed): the old AI options are hidden until it
        // comes, so nobody picks options made for other answers; what the user picked stays (owner 2026-12-12).
        var waitSet = st.loadingChips;
        // AI chips may use either prefix; show them with this screen's prefix so they match the selected ones.
        var ai = waitSet ? [] : (st.chips[q.id] || []).map(function (x) { return decision && APPROVAL_RE.test(x) ? PREFIX + x.replace(APPROVAL_RE, '') : x; });
        var all = ai.concat(sel).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
        ui.mount(wrap, all.map(function (x) {
          var on = sel.indexOf(x) >= 0;
          if (editing === x) return inlineEditor(x);
          // the chip toggles; the pencil turns the chip itself into a text box (owner 2026-12-12: edit in place)
          return h('span.chip-item' + (fresh.indexOf(x) >= 0 ? '.chip-new' : ''), {},
            h('button.chip' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(on), text: x, onclick: function () {
              var cur = selected();
              setSelected(on ? cur.filter(function (y) { return y !== x; }) : cur.concat([x]));
              change(); drawChips();
            } }),
            h('button.chip-edit', { type: 'button', title: t().editChip(x), 'aria-label': t().editChip(x), onclick: function () { startEdit(x); } }, ui.icon('edit')));
        }));
        if (!all.length && !waitSet) wrap.appendChild(h('span.muted.small', { text: A().position_title ? t().typeBelow : t().titleFirst }));
        if (waitSet) {
          wrap.appendChild(h('div.chip-wait', { role: 'status' },
            h('p.chip-wait-head', {}, h('span.mini-spin', { 'aria-hidden': 'true' }), h('strong', { text: t().aiThinking })),
            h('div.chip-ghosts', { 'aria-hidden': 'true' }, [70, 110, 90, 130, 80].map(function (w) { return h('span', { style: 'width:' + w + 'px' }); })),
            h('p.small', { text: sel.length ? t().keptPicks : t().noWait }),
            h('div', {}, ui.button('ghost.small-btn', t().typeNow, function () { own.focus(); }, { icon: 'edit' }))));
        }
        // "More options": the new ones come at the end of the list; until then a waiting row sits where they will appear
        if (moreLoading) {
          wrap.appendChild(h('div.chip-wait.chip-wait-more', { role: 'status' },
            h('p.chip-wait-head', {}, h('span.mini-spin', { 'aria-hidden': 'true' }), h('strong', { text: t().moreBusy })),
            h('div.chip-ghosts', { 'aria-hidden': 'true' }, [90, 120, 80].map(function (w) { return h('span', { style: 'width:' + w + 'px' }); }))));
        }
      }
      var fresh = [];          // options just added by "more options": marked until the user leaves this question
      var moreLoading = false;
      var editing = '';    // the chip being edited in place
      var editVal = '';    // what is typed in it (kept if the list is drawn again meanwhile)
      /** The chip as a text box, with save and cancel next to it: Enter saves, Esc cancels. */
      function inlineEditor(x) {
        var box = h('input.chip-edit-input', { type: 'text', value: editVal, 'aria-label': t().editChip(x),
          size: String(Math.min(60, Math.max(16, editVal.length + 2))),
          oninput: function (e) { editVal = e.target.value; e.target.size = Math.min(60, Math.max(16, editVal.length + 2)); },
          onkeydown: function (e) {
            if (e.key === 'Enter') { e.preventDefault(); saveEdit(); }
            if (e.key === 'Escape') { e.preventDefault(); stopEdit(); }
          } });
        return h('span.chip-item.chip-editing', {}, box,
          h('button.chip-edit.chip-edit-ok', { type: 'button', title: t().saveEdit, 'aria-label': t().saveEdit, onclick: saveEdit }, ui.icon('check')),
          h('button.chip-edit.chip-edit-no', { type: 'button', title: t().cancelEdit, 'aria-label': t().cancelEdit, onclick: stopEdit, text: '×' }));
      }
      function startEdit(x) {
        editing = x; editVal = x;
        drawChips();
        var box = wrap.querySelector('.chip-edit-input');
        if (box) { box.focus(); try { box.setSelectionRange(x.length, x.length); } catch (e) { /* some inputs refuse */ } }
      }
      function stopEdit() {
        var was = editing;
        editing = ''; editVal = '';
        drawChips();
        var back = Array.from(wrap.querySelectorAll('.chip')).filter(function (c) { return c.textContent === was; })[0];
        if (back) back.focus({ preventScroll: true });
      }
      /** The edited text takes the original's place: among the picks (picked from then on), and in the AI list. */
      function saveEdit() {
        var v = editVal.trim();
        var old = editing;
        if (!v || v === old) { stopEdit(); return; }
        if (decision && APPROVAL_RE.test(v)) v = PREFIX + v.replace(APPROVAL_RE, '');
        var norm = function (y) { return decision && APPROVAL_RE.test(y) ? PREFIX + y.replace(APPROVAL_RE, '') : y; };
        var list = st.chips[q.id] || [];
        var ai = list.map(norm).indexOf(old);
        if (ai >= 0) { list = list.slice(); list[ai] = v; st.chips[q.id] = list.filter(function (y, i, a) { return a.indexOf(y) === i; }); }
        var cur = selected();
        var at = cur.indexOf(old);
        if (at >= 0) cur[at] = v; else cur.push(v);
        setSelected(cur.filter(function (y, i, a) { return a.indexOf(y) === i; }));
        editing = ''; editVal = '';
        change(); drawChips();
      }
      var own = h('input', { type: 'text', id: 'q-own', placeholder: decision ? t().ownDecision : t().ownPh,
        onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } } });
      var addBtn = ui.button('', t().add, function () { addOwn(); });
      /** Adds the typed answer as a pick. */
      function addOwn() {
        var v = own.value.trim();
        if (!v) return;
        if (decision && APPROVAL_RE.test(v)) v = PREFIX + v.replace(APPROVAL_RE, '');
        setSelected(selected().concat([v]).filter(function (x, i, a) { return a.indexOf(x) === i; }));
        own.value = '';
        change(); drawChips();
      }
      // "More options": new AI options for this question only; what is picked stays (owner 2026-12-10)
      var moreNote = h('span.small.muted', { role: 'status' });
      var moreBtn = ui.button('ghost.small-btn', t().more, function () {
        var answers = {};
        stageFields(stage).forEach(function (k) { if (A()[k] !== undefined) answers[k] = A()[k]; });
        var shown = (st.chips[q.id] || []).concat(selected());
        moreNote.textContent = '';
        moreLoading = true; drawChips();
        ui.busy(moreBtn, t().moreShort, function () {
          return api.call('quest.suggestMore', { question: q.id, answers: answers, shown: shown, lang: L() });
        }).then(function (r) {
          var add = (r.items || []).filter(function (x) { return (st.chips[q.id] || []).indexOf(x) < 0 && selected().indexOf(x) < 0; });
          st.chips[q.id] = (st.chips[q.id] || []).concat(add);   // after the ones already there
          fresh = fresh.concat(add);
          moreLoading = false;
          moreNote.textContent = r.limited ? t().moreLimit : add.length ? t().moreAdded(add.length) : t().moreNone;
          if (onPage(q)) drawChips();
        }, function () { moreLoading = false; moreNote.textContent = t().moreFail; if (onPage(q)) drawChips(); });
      }, { icon: 'ai' });
      drawChips();
      var label = stage === 1 ? t().fromTitle : t().fromAnswers;
      if (stage && A().position_title) {
        if (!(st.chips[q.id] || []).length || st.stageSig[stage] !== stageSig(stage)) {
          st.loadingChips = true;
          status.textContent = stage === 1 ? t().preparingTitle : t().preparingAnswers;
          drawChips();
        }
        ensureChips(stage).then(function () {
          st.loadingChips = false;
          status.textContent = (st.chips[q.id] || []).length ? label + t().pickReal : '';
          if (onPage(q) && !st.milestone) drawChips();
        });
      }
      var canMore = stage && A().position_title;
      return h('div.stack', {}, status, wrap,
        canMore ? h('div.row-tight.chip-more', {}, moreBtn, moreNote) : null,
        h('div.row', {}, h('label.sr-only', { for: 'q-own', text: t().ownLabel }), own, addBtn),
        extra ? h('label.field', { for: 'q-extra' }, extra[1], h('input', { type: 'text', id: 'q-extra', placeholder: extra[2], value: [].concat(A()[extra[0]] || []).join(', '),
          oninput: function (e) { A()[extra[0]] = e.target.value; change(); } })) : null);
    }

    // ---------- generate ----------
    function renderGenerate() {
      var waitN = waitingReview().length;
      var can = requiredDone() && !waitN;
      var paid = st.pos.paidTier;
      ui.mount(els.generate, [
        h('h2', { text: t().genHead }),
        h('p.muted', { text: waitN ? 'ทบทวนคำตอบที่เติมจาก JD เดิมให้ครบก่อน เหลือ ' + waitN + ' ข้อ' : can ? t().genAny : t().genNeed }),
        app.me.hasSample ? h('div', {}, ui.button('ghost.small-btn', t().sample, function () { window.open('#sample', '_blank'); }, { icon: 'jds' })) : null,
        h('div.gen-buttons', {}, ui.TIERS.map(function (tier) {
          var credits = meta.tierCredits[tier];
          var paidCredits = paid ? meta.tierCredits[paid] : 0;
          var again = paid && tierRank(paid) >= tierRank(tier);
          var cost = tier === 'bronze' ? ui.tag('done', t().free) : again ? ui.tag('', t().regenerate)
            : paid ? h('span.s-price', {}, h('b', { text: '+' + ui.fmtCredits(credits - paidCredits) }), t().credits.trim()) : ui.price(credits, t().credits.trim());
          var mine = st.genBusy === tier;
          return h('button.s-card.band.q-gen' + (mine ? '.busy' : ''), { type: 'button', disabled: !can || !!st.genBusy, 'aria-busy': String(mine),
            onclick: function () { generate(tier); } },
            ui.tierPill(tier),
            h('small.muted', { text: tierName(tier) }),
            h('span.q-gen-cost', {}, mine ? h('span.q-gen-wait', {}, h('span.mini-spin', { 'aria-hidden': 'true' }), st.genStage === 'saving' ? t().savingFirst : t().checking) : cost));
        }))
      ]);
    }

    /** One create at a time: every level button stays locked from the click until the dialog is cancelled,
     *  something fails, or the JD is done (owner 2026-12-10: no feedback made people click again and again). */
    function generate(tier, btn) {
      if (st.genBusy) return;
      if (!st.pos.id) { ui.toast(t().savingWait, 'err'); save(); return; }
      st.genBtn = btn && !btn.classList.contains('q-gen') ? { el: btn, html: btn.innerHTML } : null;   // a checkpoint-card button
      setGenBusy(tier);
      startGenerate(tier);
    }
    function setGenBusy(tier) {
      st.genBusy = tier || '';
      var b = st.genBtn;
      if (b) {
        b.el.disabled = !!tier;
        if (tier) ui.mount(b.el, [h('span.mini-spin', { 'aria-hidden': 'true' }), h('span.btn-label', { text: st.genStage === 'saving' ? t().savingFirst : t().checking })]);
        else { b.el.innerHTML = b.html; st.genBtn = null; }
      }
      if (els.generate.isConnected) renderGenerate();
    }
    function startGenerate(tier) {
      // answers or reviews not on the server yet: save them once, wait for that save, then ask for the price
      if (saving || saveQueued || Object.keys(st.pendingImport).length) {
        st.genStage = 'saving'; setGenBusy(tier);
        flushSaves().then(function (ok) {
          st.genStage = '';
          if (!ok) { setGenBusy(''); ui.toast(t().saveStuck, 'err'); return; }
          setGenBusy(tier);
          startGenerate(tier);
        });
        return;
      }
      api.call('jd.quote', { positionId: st.pos.id, tier: tier }).then(function (qt) {
        var R = { bronze: 0, silver: 1, gold: 2 };
        var had = st.pos.latestVersion ? st.pos.latestTier : '';
        var upgrade = had && R[tier] > R[had];
        var rewrite = had && !upgrade;
        var body = h('div.stack', {},
          en() ? null : h('p', { text: qt.reason }),
          upgrade ? ui.note('ok', t().upgradeNote(ui.TIER[had].label, ui.TIER[tier].label)) : null,
          rewrite ? ui.note('err', t().rewriteNote) : null,
          h('p.q-use', {}, t().use, qt.credits ? ui.price(qt.credits, t().credits.trim()) : ui.tag('done', t().noCredit), t().left(ui.fmtCredits(app.me.credits.balance))),
          h('p.muted.small', { text: t().about1min }));
        if (qt.blocked) { ui.toast(qt.reason, 'err'); return null; }
        setGenBusy('');   // the dialog itself now stops a second click
        return ui.confirmBox(actionTitle(tier), body,
          upgrade ? t().upgradeNow : rewrite ? t().rewriteNow : t().createNow, t().cancel);
      }).then(function (yes) {
        if (!yes) { setGenBusy(''); return; }
        setGenBusy(tier);
        var doneTitle = actionTitle(tier);   // read before the JD is saved (the level changes then)
        var wait = waiting(tier);
        var hadVersion = st.pos.latestVersion || 0;
        var tries = 0;
        function attempt() {
          return api.call('jd.generate', { positionId: st.pos.id, tier: tier }).then(function (r) {
            var cov = (r.jd && r.jd.meta && r.jd.meta.coverage) || null;
            var miss = cov ? (cov.missing || []).length : 0;
            var check = !cov || !cov.items ? { state: 'done', label: Lx('ตรวจ JD แล้ว', 'JD checked') }
              : miss ? { state: 'warn', label: Lx('คำตอบอยู่ใน JD ' + (cov.items - miss) + '/' + cov.items + ' ข้อ · อีก ' + miss + ' ข้อ ระบบใส่ไว้ในหมายเหตุตรวจทาน', (cov.items - miss) + '/' + cov.items + ' answers are in the JD · ' + miss + ' listed in Points to Validate') }
              : { state: 'done', label: Lx('คำตอบของคุณอยู่ใน JD ครบ ' + cov.items + '/' + cov.items + ' ข้อ' + (cov.filled ? ' (ระบบเติมที่ขาดให้แล้ว)' : ''), 'All ' + cov.items + ' of your answers are in the JD' + (cov.filled ? ' (missing ones were added)' : '')) };
            wait.finish([
              { i: 1, state: 'done', label: Lx('AI เขียนเสร็จแล้ว', 'AI finished writing') },
              Object.assign({ i: 2 }, check),
              { i: 3, state: 'done', label: Lx('บันทึก ' + ui.TIER[tier].label + ' แล้ว', ui.TIER[tier].label + ' saved') + (r.charged ? Lx(' · ใช้ ' + r.charged + ' เครดิต', ' · ' + r.charged + ' credits used') : '') }
            ], function () {
              app.refreshMe();
              ui.toast(t().created(doneTitle, r.charged));
              app.go('#jd/' + st.pos.id);
            }, miss ? 3200 : 1800);
          }, function (e) {
            // Too many JDs at once: nothing was charged; wait in line and try again (about 2 minutes at most)
            if (e.code === 'BUSY' && tries < 12) {
              tries++;
              wait.queued(Lx('รอคิว: มีคนสร้าง JD พร้อมกันหลายคน ระบบจะลองใหม่เองใน 10 วินาที (ครั้งที่ ' + tries + ')', 'In line: many JDs are being written right now. Trying again in 10 seconds (' + tries + ')'));
              return new Promise(function (res) { setTimeout(res, 10000); }).then(function () { wait.resume(); return attempt(); });
            }
            // No readable answer: the JD may still have been made (or may still be running). Look before saying it failed.
            if (e.code === 'SERVER_BUSY' || e.code === 'NETWORK') {
              return api.call('positions.get', { id: st.pos.id }).then(function (p) {
                if ((p.latestVersion || 0) > hadVersion) {
                  wait.finish([{ i: 1, state: 'done' }, { i: 2, state: 'done' }, { i: 3, state: 'done', label: Lx('บันทึก JD แล้ว', 'JD saved') }], function () { app.refreshMe(); app.go('#jd/' + st.pos.id); });
                  return;
                }
                wait.done();
                throw Object.assign(new Error(Lx('ยังไม่ได้รับ JD จากระบบ ถ้าระบบหักเครดิตไปแล้วและสร้างไม่สำเร็จ ระบบจะคืนเครดิตให้เอง ลองเปิดหน้ารายการ JD อีกครั้งในอีกสักครู่',
                  'The JD did not come back. If credits were taken and it was not made, they are returned automatically. Open the JD list again in a moment.')), { code: e.code });
              }, function () { wait.done(); throw e; });
            }
            wait.done();
            throw e;
          });
        }
        return attempt();
      }).catch(function (e) {
        setGenBusy('');
        if (e.code === 'NOT_ENOUGH_CREDITS') {
          ui.confirmBox(t().noCredits, ui.errorText(e), t().toCredits, t().cancel).then(function (y) { if (y) app.go('#credits'); });
        } else ui.toast(ui.errorText(e), 'err');
      });
    }

    function Lx(th, enText) { return en() ? enText : th; }
    /** create | upgrade | rewrite, from the level this position already has (one name per action everywhere, owner 2026-12-12). */
    function actionOf(tier) {
      var R = { bronze: 0, silver: 1, gold: 2 };
      var had = st.pos.latestVersion ? st.pos.latestTier : '';
      return !had ? 'create' : R[tier] > R[had] ? 'upgrade' : 'rewrite';
    }
    function actionTitle(tier) { var l = ui.TIER[tier].label, a = actionOf(tier); return a === 'upgrade' ? t().upgradeTo(l) : a === 'rewrite' ? t().rewriteTitle(l) : t().create + l; }
    /** Full-screen wait while the AI writes: a bar and one line naming the level and the position (owner 2026-12-12). */
    function waiting(tier) {
      var R = { bronze: 0, silver: 1, gold: 2 };
      var had = st.pos.latestVersion ? st.pos.latestTier : '';
      // measured 2026-12-11 (reportAiSpeed, from click to saved): p90 + ~4 s for the requests themselves (upgrades: median x1.25)
      var expect = (had && R[tier] > R[had] ? { silver: 49, gold: 50 } : { bronze: 36, silver: 54, gold: 44 })[tier] || 50;
      var label = ui.TIER[tier].label;
      var title = String(A().position_title || st.pos.title || '').trim();
      var act = actionOf(tier);
      return ui.progressWait({ title: act === 'upgrade' ? t().upgrading(label) : act === 'rewrite' ? t().rewriting(label) : t().creating(label), expect: expect, lang: en() ? 'en' : 'th', active: 1,
        status: Lx('AI กำลังเขียน ' + label + (title ? ' ของ ' + title : ''), 'AI is writing the ' + label + (title ? ' for ' + title : '')),
        steps: [Lx('ส่งคำตอบให้ระบบแล้ว', 'Answers sent'), Lx('AI กำลังเขียน ' + label, 'AI is writing the ' + label),
          Lx('ตรวจว่าคำตอบของคุณอยู่ใน JD ครบ', 'Check that every answer is in the JD'), Lx('บันทึก JD', 'Save the JD')],
        note: t().dontClose });
    }
  };
})();
