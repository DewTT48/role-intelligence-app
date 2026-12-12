/**
 * api.js – the only file that knows where the backend lives.
 * api.call(action, payload) -> Promise<data>; rejects with Error{code, message, ...}.
 * Demo mode (no apiUrl in config.js, or ?demo=1) answers from an in-browser fake backend (demo-data.js).
 */
(function () {
  var cfg = window.RI_CONFIG || {};
  var demo = !cfg.apiUrl || /[?&]demo=1/.test(location.search);
  var TOKEN_KEY = demo ? 'ri.demo.token' : 'ri.token';

  function store(kind) {
    try { return kind === 'session' ? sessionStorage : localStorage; } catch (e) { return null; }
  }
  function getToken() { try { return (store('local') || {}).getItem ? store('local').getItem(TOKEN_KEY) || '' : ''; } catch (e) { return ''; } }
  function setToken(t) { try { if (t) store('local').setItem(TOKEN_KEY, t); else store('local').removeItem(TOKEN_KEY); } catch (e) { /* private mode */ } }

  function fail(code, message, extra) {
    var e = new Error(message);
    e.code = code;
    Object.keys(extra || {}).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }

  function remote(action, payload) {
    return fetch(cfg.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // avoids a CORS preflight on Apps Script
      body: JSON.stringify({ action: action, payload: payload || {}, token: getToken() })
    }).then(function (r) {
      // Apps Script answers with an HTML page when it turns a request away (too many at once) or cuts it off (6 minutes)
      return r.json().catch(function () {
        throw fail('SERVER_BUSY', 'ระบบยังตอบกลับไม่ได้ในตอนนี้ อาจมีผู้ใช้งานพร้อมกันมาก รอสักครู่แล้วลองใหม่');
      });
    }, function () {
      throw fail('NETWORK', 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
    }).then(function (res) {
      if (!res.ok) throw fail(res.error.code, res.error.message, res.error);
      return res.data;
    });
  }

  // ======================= demo backend =======================
  var D = window.RI_DEMO || {};
  var db = (function () {
    try { var s = sessionStorage.getItem('ri.demo.db'); if (s) return JSON.parse(s); } catch (e) { /* ignore */ }
    return { user: null, org: { id: 'org_demo', name: '', business_type: '', main_goal: '' }, ledger: [], positions: [], versions: [], gens: [],
      ai: { keys: { google: 'demo-key-not-real-0000' }, primary: { provider: 'google', model: 'gemini-3.8-flash', effort: '' }, fallback: null, routes: {} } };
  })();
  function persist() { try { sessionStorage.setItem('ri.demo.db', JSON.stringify(db)); } catch (e) { /* ignore */ } }
  var RANK = { bronze: 0, silver: 1, gold: 2 };
  var TNAME = { bronze: 'Role Brief', silver: 'Role Profile', gold: 'Role Blueprint' };
  var APPEND_KEYS = ['review_checklist', 'hr_usage_guidance', 'human_validation_points'];
  var FREE = (D.pricing || {}).freeBriefPerMonth || 3;
  var CREDITS = { bronze: 0, silver: 2, gold: 4 };
  function now() { return new Date().toISOString(); }
  function balance() { return Math.round(db.ledger.reduce(function (s, r) { return s + r.amount; }, 0) * 10) / 10; }
  function bronzeUsed() { var m = now().slice(0, 7); return db.gens.filter(function (g) { return g.tier === 'bronze' && g.at.slice(0, 7) === m; }).length; }
  /** Same rule as Credits.freeBriefs: the month's free ones, then extra ones an admin gave (never expire). */
  function freeBriefs() {
    var per = {}, used = 0, granted = db.briefGranted || 0;
    db.gens.filter(function (g) { return g.tier === 'bronze'; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }).forEach(function (g) {
      var k = g.at.slice(0, 7); per[k] = (per[k] || 0) + 1;
      if (per[k] > FREE && db.briefGrantAt && g.at >= db.briefGrantAt) used++;
    });
    var extra = Math.max(0, granted - used), month = Math.max(0, FREE - bronzeUsed());
    return { left: month + extra, extra: extra };
  }
  function complete() { return !!(db.org.name && db.org.business_type && db.org.main_goal); }
  var DEMO_SETS = {
    core: [
      ['ใส่ใจลูกค้า (Customer Focus)', 'ฟังความต้องการของลูกค้า แก้ปัญหาให้จบ และคิดถึงประสบการณ์ลูกค้าก่อนตัดสินใจ', '• ตอบคำถามลูกค้าภายในวันเดียวกัน\n• ตามเรื่องที่ลูกค้าร้องเรียนจนปิดได้\n• เสนอวิธีที่ลูกค้าสะดวกขึ้นเมื่อเห็นปัญหาซ้ำ', 'ธุรกิจค้าปลีกอยู่ได้เพราะลูกค้ากลับมาซื้อซ้ำ'],
      ['ซื่อสัตย์และรับผิดชอบ (Integrity & Ownership)', 'ทำตามที่รับปาก ดูแลเงิน สินค้า และข้อมูลของบริษัทเหมือนเป็นของตัวเอง', '• ส่งงานตามที่รับปาก หรือแจ้งล่วงหน้าเมื่อทำไม่ทัน\n• รายงานความผิดพลาดของตัวเองทันที\n• นับและบันทึกเงินและสินค้าถูกต้องทุกครั้ง', 'งานหลายสาขาต้องไว้ใจกันได้โดยไม่ต้องตรวจทุกขั้น'],
      ['ทำงานเป็นทีมข้ามสาขา (Cross-team Collaboration)', 'แบ่งปันข้อมูลและช่วยสาขาหรือแผนกอื่นให้เป้าหมายรวมสำเร็จ', '• แจ้งข้อมูลสต็อกหรือปัญหาที่สาขาอื่นควรรู้\n• ช่วยสาขาข้างเคียงเมื่อขาดคน\n• รับฟังข้อเสนอจากแผนกอื่นก่อนตัดสินใจ', 'การขยายสาขาต้องอาศัยหลายทีมทำงานไปทางเดียวกัน'],
      ['ปรับปรุงงานอย่างต่อเนื่อง (Continuous Improvement)', 'มองหาจุดที่ทำให้งานเร็วขึ้น ถูกต้องขึ้น หรือประหยัดขึ้น แล้วลงมือทำ', '• เสนอวิธีลดขั้นตอนที่ซ้ำซ้อน\n• ทดลองวิธีใหม่ในขอบเขตเล็กก่อนขยาย\n• วัดผลก่อนและหลังปรับปรุง', 'ลดของขาดชั้นและต้นทุนต่อสาขาได้ทุกวัน'],
      ['ยึดมาตรฐานเดียวกัน (Standard Discipline)', 'ทำตามมาตรฐานและขั้นตอนของบริษัทอย่างสม่ำเสมอทุกสาขา', '• ทำตามขั้นตอนมาตรฐานแม้ไม่มีคนตรวจ\n• ใช้แบบฟอร์มและระบบที่บริษัทกำหนด\n• บอกทีมเมื่อเห็นการทำนอกมาตรฐาน', 'ลูกค้าได้ประสบการณ์เดียวกันไม่ว่าจะเข้าสาขาไหน'],
      ['เรียนรู้และปรับตัวเร็ว (Learning Agility)', 'เรียนรู้เครื่องมือและวิธีทำงานใหม่ และปรับตัวเมื่อสถานการณ์เปลี่ยน', '• ลองใช้ระบบใหม่ภายในสัปดาห์แรกที่เปิดใช้\n• ขอคำติชมแล้วนำไปปรับงาน\n• สรุปบทเรียนหลังงานที่ผิดพลาด', 'ตลาดค้าปลีกเปลี่ยนเร็ว ทีมที่ปรับตัวได้จะโตได้']
    ],
    leadership: [
      ['พัฒนาทีม (Developing People)', 'สอนงาน ให้คำติชม และสร้างโอกาสให้ลูกน้องเติบโต', '• สอนงานลูกน้องใหม่จนทำเองได้\n• ให้คำติชมที่เจาะจงอย่างน้อยเดือนละครั้ง\n• มอบงานท้าทายให้คนที่พร้อม', 'การขยายสาขาต้องมีหัวหน้ารุ่นใหม่พร้อมขึ้น'],
      ['กำหนดทิศทางและเป้าหมาย (Setting Direction)', 'แปลงเป้าหมายบริษัทเป็นเป้าหมายทีมที่ชัดและวัดได้', '• ตั้งเป้าหมายทีมรายเดือนที่วัดผลได้\n• อธิบายเหตุผลของเป้าหมายให้ทีมเข้าใจ\n• ทบทวนความคืบหน้ากับทีมทุกสัปดาห์', 'ทุกสาขาต้องเดินไปทางเดียวกับเป้าหมายบริษัท'],
      ['ตัดสินใจหน้างาน (Decisive Judgment)', 'ตัดสินใจทันเวลาจากข้อมูลที่มี และรับผิดชอบผลการตัดสินใจ', '• ตัดสินใจปัญหาหน้างานภายในวันเดียวกัน\n• ใช้ข้อมูลยอดขายและสต็อกประกอบการตัดสินใจ\n• ยอมรับและแก้ไขเมื่อการตัดสินใจผิดพลาด', 'งานค้าปลีกรอไม่ได้ ช้าแล้วเสียยอดขาย'],
      ['สร้างทีมที่ไว้ใจกัน (Building Trust)', 'สื่อสารเปิดเผย ปฏิบัติต่อทุกคนอย่างเป็นธรรม และรับฟังทีม', '• แจ้งข่าวสำคัญกับทีมก่อนที่จะรู้จากที่อื่น\n• ใช้เกณฑ์เดียวกันกับทุกคน\n• ถามความเห็นทีมก่อนเปลี่ยนวิธีทำงาน', 'ทีมที่ไว้ใจกันลาออกน้อยและทำงานได้เร็วกว่า'],
      ['บริหารผลงาน (Managing Performance)', 'ติดตามผลงาน ชมเมื่อดี และแก้ไขเมื่อไม่ถึงเกณฑ์อย่างตรงไปตรงมา', '• คุยผลงานรายบุคคลทุกเดือน\n• ชมผลงานดีต่อหน้าทีม\n• ทำแผนปรับปรุงเมื่อผลงานต่ำกว่าเกณฑ์', 'ผลงานของสาขาขึ้นกับผลงานของทุกคนในทีม'],
      ['บริหารการเปลี่ยนแปลง (Leading Change)', 'พาทีมผ่านการเปลี่ยนแปลงโดยอธิบายเหตุผลและช่วยให้ปรับตัวได้', '• อธิบายเหตุผลของการเปลี่ยนก่อนเริ่ม\n• ช่วยคนที่ปรับตัวช้าเป็นรายคน\n• ติดตามผลหลังเปลี่ยนและปรับแผน', 'บริษัทกำลังขยายตัว ระบบและวิธีทำงานเปลี่ยนบ่อย']
    ]
  };
  function demoLimits(kind) {
    var saved = db.org[kind === 'core' ? 'leadership' : 'core'] || [];
    var other = saved.length || 3;
    return { min: 3, max: Math.max(3, 10 - other), other: other, otherSaved: !!saved.length, total: 10 };
  }
  function useAi(kind) {
    var day = now().slice(0, 10);
    db.aiUse = db.aiUse && db.aiUse.day === day ? db.aiUse : { day: day, core: 0, leadership: 0 };
    if (db.aiUse[kind] >= 5) throw fail('LIMITED', 'วันนี้ใช้ AI ช่วยชุดนี้ครบ 5 ครั้งแล้ว แก้ถ้อยคำหรือพิมพ์เองได้ หรือใช้ AI ใหม่พรุ่งนี้');
    db.aiUse[kind]++;
    return 5 - db.aiUse[kind];
  }
  function demoSet(kind) { return DEMO_SETS[kind].map(function (x) { return { competency: x[0], definition: x[1], behavioral_indicators: x[2], why_it_matters: x[3] }; }); }
  var SET_TYPE = { core: 'Core', leadership: 'Leadership' };
  function coreNames(items) { return (items || []).map(function (c) { return c.competency; }).sort().join('|'); }
  function competencyStatus(jd) {
    var comps = jd.sections.required_competencies;
    var core = db.org.core || [], lead = db.org.leadership || [];
    var out = { core: core.length ? 'current' : 'none', leadership: 'n/a' };
    if (!comps) return out;
    var of = function (t) { return comps.filter(function (c) { return c.type === t; }); };
    if (core.length && coreNames(of('Core')) !== coreNames(core)) out.core = 'outdated';
    if (of('Leadership').length) out.leadership = !lead.length ? 'none' : coreNames(of('Leadership')) === coreNames(lead) ? 'current' : 'outdated';
    return out;
  }
  function withCompanySets(comps) {
    var core = db.org.core || [], lead = db.org.leadership || [];
    var hasMan = comps.some(function (c) { return c.type === 'Leadership'; });
    var keep = comps.filter(function (c) { return c.type === 'Core' ? !core.length : c.type === 'Leadership' ? !(lead.length && hasMan) : true; });
    return core.concat(lead.length && hasMan ? lead : []).concat(keep).sort(function (a, b) { var o = { Core: 1, Leadership: 2, Functional: 3 }; return o[a.type] - o[b.type]; });
  }
  function onboarding() {
    db.prefs = db.prefs || { welcomeSeen: false, checklistHidden: false, tips: [] };
    return { steps: { company: complete(), core: !!(db.org.core || []).length, leadership: !!(db.org.leadership || []).length,
      firstJd: db.versions.length > 0, firstWord: !!db.wordDone }, prefs: JSON.parse(JSON.stringify(db.prefs)) };
  }
  // Company bonuses once per taxpayer id (backend CompanyBonus.js). In demo mode 0000000000019 counts as "already used by another company"
  // (made up on purpose: valid check digit, not a real company).
  var DEMO_TAKEN_TAX_ID = '0000000000019';
  // Rules since 2026-12-02: business +1, competencies +1 each, feedback +2 at once; tax-invoice details +1 once per taxpayer id.
  function bonusStatus() {
    var has = function (a) { return db.ledger.some(function (r) { return r.action === a; }); };
    var old = has('company_profile_bonus');
    var paid = { business: old || has('business_bonus'), taxInfo: old || has('tax_info_bonus'), core: has('core_competency_bonus'), leadership: has('leadership_competency_bonus') };
    paid.company = paid.business && paid.taxInfo;
    var dup = !!db.billing && db.billing.taxId === DEMO_TAKEN_TAX_ID;
    return { hasTaxId: !!db.billing, duplicate: dup, paid: paid,
      left: (paid.business ? 0 : 1) + (paid.taxInfo || dup ? 0 : 1) + (paid.core ? 0 : 1) + (paid.leadership ? 0 : 1) };
  }
  function grantDemo() {
    var st = bonusStatus(), total = 0, old = db.ledger.some(function (r) { return r.action === 'company_profile_bonus'; });
    [['business_bonus', 1, 'โบนัสกรอกข้อมูลธุรกิจของบริษัท', !old && complete()],
     ['tax_info_bonus', 1, 'โบนัสข้อมูลออกใบกำกับภาษีของบริษัท', !old && !!db.billing && db.billing.type !== 'person' && !st.duplicate],
     ['core_competency_bonus', 1, 'โบนัสกำหนด Core Competency ของบริษัท', !!(db.org.core || []).length],
     ['leadership_competency_bonus', 1, 'โบนัสกำหนด Leadership Competency ของบริษัท', !!(db.org.leadership || []).length]].forEach(function (x) {
      if (!x[3] || db.ledger.some(function (r) { return r.action === x[0]; })) return;
      db.ledger.push({ action: x[0], amount: x[1], note: x[2], at: now() }); total += x[1];
    });
    return total;
  }
  function me() {
    var paidTier = db.versions.some(function (v) { return v.tier === 'silver' || v.tier === 'gold'; });
    return { user: db.user, org: Object.assign({ complete: complete(), bonus: bonusStatus(), billing: db.billing || null, feedback: { ask: paidTier && !db.feedback, done: !!(db.feedback && !db.feedback.dismissed), positionId: paidTier && !db.feedback ? db.versions.filter(function (v) { return v.tier === 'silver' || v.tier === 'gold'; }).slice(-1)[0].positionId : undefined }, core: [], leadership: [], competencyLimits: { core: demoLimits('core'), leadership: demoLimits('leadership') } }, db.org),
      credits: { balance: balance(), freeBronzeLeft: freeBriefs().left, freeBriefExtra: freeBriefs().extra, costs: D.costs, packs: D.packs, pricing: D.pricing },
      onboarding: onboarding(), hasSample: !!db.sample, outputs: true, outputsOrg: true, outputsNew: true, jdImport: true, features: { jdExport: !!(db.featuresOn || {}).jdExport, orgChart: !!(db.featuresOn || {}).orgChart },
      isFinance: ((db.paySet || {}).financeEmails || []).indexOf(db.user && db.user.email) >= 0 };
  }
  // [key, Thai header, English header, group, tier, JD section key] for the demo export
  var DEMO_EXPORT = [['code', 'รหัส JD', 'JD Code', 'id', 'bronze'], ['rev', 'Rev.', 'Revision', 'id', 'bronze'], ['title', 'ชื่อตำแหน่ง', 'Job Title', 'id', 'bronze'], ['department', 'หน่วยงาน', 'Department', 'id', 'bronze'],
    ['reports_to', 'รายงานต่อ', 'Reports To', 'id', 'bronze'], ['tier', 'ระดับ JD', 'JD Tier', 'id', 'bronze'],
    ['purpose', 'วัตถุประสงค์ของตำแหน่ง', 'Job Purpose', 'core', 'bronze', 'job_purpose'], ['responsibilities', 'หน้าที่หลัก', 'Key Responsibilities', 'core', 'bronze', 'key_responsibilities'],
    ['kpi', 'ตัวชี้วัดความสำเร็จ (KPI)', 'Key Performance Indicators', 'profile', 'silver', 'key_indicators'], ['qualifications', 'คุณสมบัติที่จำเป็น', 'Qualifications', 'profile', 'silver', 'qualifications'],
    ['scope', 'ขอบเขตความรับผิดชอบ', 'Scope of Responsibility', 'blueprint', 'gold', 'scope_of_responsibility'], ['decision', 'อำนาจการตัดสินใจ', 'Decision-Making Authority', 'blueprint', 'gold', 'decision_making_authority']];
  // Demo copy of JdImport.js: whatever is pasted, the reading is a made-up purchasing officer JD.
  var DEMO_IMPORT = {
    answers: { position_title: 'เจ้าหน้าที่จัดซื้อ', department: 'ฝ่ายจัดซื้อ', reports_to: 'ผู้จัดการฝ่ายจัดซื้อ', people_management_type: 'NONE',
      role_purpose_input: 'จัดหาวัตถุดิบและของที่ฝ่ายผลิตต้องใช้ ให้ได้ราคาเหมาะสม คุณภาพตามที่กำหนด และส่งทันเวลา',
      key_responsibilities_input: ['จัดทำใบขอซื้อและใบสั่งซื้อตามความต้องการของฝ่ายผลิต', 'หาผู้ขายรายใหม่ เปรียบเทียบราคาอย่างน้อย 3 ราย', 'ติดตามการส่งของให้ตรงเวลา ประสานงานกับคลังสินค้า', 'ดูแลทะเบียนผู้ขาย และประเมินผู้ขายปีละครั้ง'],
      qualification_input: ['ปริญญาตรี บริหารธุรกิจหรือที่เกี่ยวข้อง', 'ประสบการณ์งานจัดซื้อ 2 ปีขึ้นไป', 'ใช้ Excel และ ERP ได้'],
      internal_working_relationship: ['ฝ่ายผลิต', 'คลังสินค้า'], external_working_relationship: ['ผู้ขาย'] },
    items: {
      title: { status: 'ok', quote: 'ตำแหน่ง: เจ้าหน้าที่จัดซื้อ', note: '' },
      department: { status: 'ok', quote: 'ฝ่าย: จัดซื้อ รายงานต่อ: ผู้จัดการฝ่ายจัดซื้อ', note: '' },
      people: { status: 'check', quote: '', note: 'JD เดิมไม่ได้เขียนไว้ ระบบเดาจากชื่อตำแหน่ง' },
      purpose: { status: 'check', quote: '', note: 'JD เดิมไม่มีหัวข้อนี้ ระบบสรุปจากงานหลัก' },
      responsibilities: { status: 'ok', quote: 'จัดทำใบขอซื้อและใบสั่งซื้อตามความต้องการของฝ่ายผลิต', note: 'ตัดงานอื่นที่ได้รับมอบหมายออก' },
      outputs: { status: 'miss', quote: '', note: 'JD เดิมไม่ได้บอกว่าต้องส่งมอบอะไร' },
      kpi: { status: 'miss', quote: '', note: 'JD เดิมไม่มีตัวชี้วัด' },
      qualifications: { status: 'ok', quote: 'ประสบการณ์งานจัดซื้อ 2 ปีขึ้นไป', note: '' },
      scope: { status: 'miss', quote: '', note: 'JD เดิมไม่ได้บอกขอบเขต เช่น ซื้ออะไร วงเงินเท่าไร' },
      decision: { status: 'miss', quote: '', note: 'JD เดิมไม่ได้บอกว่าตัดสินใจเองได้แค่ไหน' },
      relationships: { status: 'check', quote: '', note: 'รวบรวมจากงานหลัก อาจยังไม่ครบ' },
      complexity: { status: 'miss', quote: '', note: 'JD เดิมไม่มีข้อมูลนี้' },
      conditions: { status: 'miss', quote: '', note: 'JD เดิมไม่มีข้อมูลนี้' },
      risk: { status: 'miss', quote: '', note: 'JD เดิมไม่มีข้อมูลนี้' }
    },
    competencies: [{ group: 'ทักษะ', name: 'การเจรจาต่อรอง (Negotiation)' }, { group: 'ทักษะ', name: 'Excel' }], traits: ['ซื่อสัตย์', 'ละเอียดรอบคอบ']
  };
  var IMPORT_ORDER = ['title', 'department', 'people', 'purpose', 'responsibilities', 'outputs', 'kpi', 'qualifications', 'scope', 'decision', 'relationships', 'complexity', 'conditions', 'risk'];
  var IMPORT_LABEL = { title: 'ชื่อตำแหน่ง', department: 'หน่วยงาน', people: 'การดูแลคน', purpose: 'เหตุผลของตำแหน่ง', responsibilities: 'งานหลัก', outputs: 'ผลลัพธ์ที่ต้องส่งมอบ', kpi: 'ตัวชี้วัด',
    qualifications: 'คุณสมบัติ', scope: 'ขอบเขตงาน', decision: 'อำนาจตัดสินใจ', relationships: 'ผู้ที่ทำงานด้วย', complexity: 'ความซับซ้อนของงาน', conditions: 'สภาพการทำงาน', risk: 'ความเสี่ยงและผลกระทบ' };
  function unreviewed(p) {
    if (!p.imported) return [];
    return IMPORT_ORDER.filter(function (k) { var it = p.imported.items[k]; return it && it.status !== 'miss' && !it.reviewed; }).map(function (k) { return IMPORT_LABEL[k]; });
  }
  function pos(id) { var p = db.positions.filter(function (x) { return x.id === id; })[0]; if (!p) throw fail('NOT_FOUND', 'ไม่พบตำแหน่งนี้'); return p; }
  function view(p) {
    var vs = db.versions.filter(function (v) { return v.positionId === p.id; });
    var last = vs[vs.length - 1];
    var imported = p.imported ? Object.assign({}, p.imported, { unconfirmed: unreviewed(p) }) : null;
    return Object.assign({}, p, { imported: imported, latestVersion: last ? last.version : 0, latestTier: last ? last.tier : '',
      jdLang: last ? (last.jd.lang || 'th') : (p.jdLang || db.org.jd_lang || 'th'), answerLang: p.answerLang || 'th', languages: trLanguages(p.id) });
  }
  // ---- demo copy of OrgStructure linking (patchFor_, linkWaiting_, bossView_, addPlanned) ----
  function okey(t) { return String(t || '').replace(/\([^)]*\)/g, ' ').trim().toLowerCase().replace(/[^\u0E00-\u0E7Fa-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function names(rt, title) { var r = okey(rt), k = okey(title); return !!r && !!k && (k === r || k.indexOf(r) >= 0 || r.indexOf(k) >= 0); }
  function rtOf(x) { return String((x.answers || {}).reports_to || '').trim(); }
  function loops(selfId, bossId) {
    var seen = {}, id = bossId, all = orgRows();
    while (id && !seen[id]) { if (id === selfId) return true; seen[id] = true; var b = all.filter(function (y) { return y.id === id; })[0]; id = b ? b.parentId : ''; }
    return false;
  }
  function linkBoss(row, reportsToId) {
    var all = orgRows(), others = all.filter(function (y) { return y.id !== row.id; });
    var picked = reportsToId ? others.filter(function (y) { return y.id === reportsToId; })[0] : null;
    if (picked && !loops(row.id, picked.id)) { row.parentId = picked.id; row.parentStatus = 'confirmed'; }
    else if (row.parentStatus !== 'confirmed' && row.parentStatus !== 'top') {
      var rt = rtOf(row), hits = rt ? others.filter(function (y) { return names(rt, y.title); }) : [];
      var one = hits.length === 1 && !loops(row.id, hits[0].id) ? hits[0] : null;
      row.parentId = one ? one.id : ''; row.parentStatus = one ? 'guess' : '';
    }
  }
  function linkWaiting(boss) {
    var all = orgRows(), n = 0;
    db.positions.forEach(function (x) {
      if (x.id === boss.id) return;
      var rt = rtOf(x), hit = rt && names(rt, boss.title);
      if (x.parentStatus === 'guess' && x.parentId === boss.id) { if (!hit) { x.parentId = ''; x.parentStatus = ''; } return; }
      if (x.parentStatus || !hit) return;
      var hits = all.filter(function (y) { return y.id !== x.id && names(rt, y.title); });
      if (hits.length !== 1 || hits[0].id !== boss.id || loops(x.id, boss.id)) return;
      x.parentId = boss.id; x.parentStatus = 'guess'; n++;
    });
    return n;
  }
  function bossView(x) {
    if (x.parentStatus === 'top') return { status: 'top' };
    var b = x.parentId ? orgRows().filter(function (y) { return y.id === x.parentId; })[0] : null;
    if (b && (x.parentStatus === 'confirmed' || x.parentStatus === 'guess')) return { status: x.parentStatus, id: b.id, title: b.title, code: b.code || '', planned: db.positions.indexOf(b) < 0 };
    var rt = rtOf(x);
    if (!rt) return { status: '' };
    var n = orgRows().filter(function (y) { return y.id !== x.id && names(rt, y.title); }).length;
    return { status: n > 1 ? 'many' : 'none', text: rt };
  }
  // Demo mode copy of Positions.js: a fixed system number JD-#### per position (never reused) + the code the customer may change.
  function nextNum() {
    var max = 0;
    db.positions.forEach(function (x) { [x.refNo, x.code].forEach(function (c) { var m = /^JD-(\d+)$/i.exec(String(c || '')); if (m) max = Math.max(max, Number(m[1])); }); });
    return max + 1;
  }
  function newIds(row) { var n = ('000' + nextNum()).slice(-4); row.refNo = 'JD-' + n; row.code = (db.org.code_prefix || 'JD-') + n; return row; }
  // ---- org chart helpers (demo) ----
  var ORG_COLORS = ['indigo', 'pink', 'green', 'amber', 'teal', 'violet', 'orange', 'slate'];
  function orgKey(t) { return String(t || '').replace(/^(ฝ่าย|แผนก|หน่วยงาน|ส่วน)\s*/, '').replace(/\s+/g, '').toLowerCase(); }
  function orgRows() {
    if (!db.planned) db.planned = [{ id: 'pos_planned_md', title: 'กรรมการผู้จัดการ', parentStatus: 'top', parentId: '', headcount: 1, level: 'ผู้บริหาร', departmentId: '' }];
    return db.positions.filter(function (x) { return x.title; }).concat(db.planned);
  }
  /** Departments from what customers typed; spellings that differ only by ฝ่าย/แผนก/spaces become one department to confirm. */
  function orgDepts() {
    db.departments = db.departments || [];
    db.positions.forEach(function (x) {
      var t = String(x.department || (x.answers || {}).department || '').trim();
      if (!t || x.departmentId) return;
      var d = db.departments.filter(function (y) { return orgKey(y.name) === orgKey(t) || y.aliases.some(function (a) { return orgKey(a) === orgKey(t); }); })[0];
      if (!d) { d = { id: 'dep_' + db.departments.length + '_' + Date.now(), name: t, color: ORG_COLORS[db.departments.length % ORG_COLORS.length], aliases: [], confirmed: true }; db.departments.push(d); }
      else if (d.name !== t && d.aliases.indexOf(t) < 0) { d.aliases.push(t); d.confirmed = false; }
      x.departmentId = d.id;
    });
  }
  function orgStructure() {
    orgDepts();
    var rows = orgRows();
    var byTitle = {}; rows.forEach(function (x) { byTitle[String(x.title).trim()] = x; });
    var out = rows.map(function (x) {
      var planned = db.positions.indexOf(x) < 0;
      var said = planned ? '' : String((x.answers || {}).reports_to || '').trim();
      if (!planned && x.parentStatus === undefined) {   // first look: match "รายงานต่อ" to a title
        var hit = byTitle[said] || rows.filter(function (y) { return y !== x && said && (said.indexOf(y.title) >= 0 || String(y.title).indexOf(said) >= 0); })[0];
        x.parentId = hit && hit !== x ? hit.id : ''; x.parentStatus = x.parentId ? (byTitle[said] ? 'confirmed' : 'guess') : '';
      }
      var vs = planned ? [] : vers(x.id), last = vs[vs.length - 1];
      return { id: x.id, title: x.title, titleEn: '', code: planned ? '' : x.code || '', status: planned ? 'planned' : x.status || 'draft', hasJd: !!last,
        tier: last ? last.tier : '', version: last ? last.version : 0, lang: last ? (last.jd.lang || 'th') : (x.jdLang || 'th'), departmentId: x.departmentId || '',
        departmentText: planned ? '' : String(x.department || ''), parentId: x.parentId || '', parentStatus: x.parentStatus || '', headcount: x.headcount === undefined ? '' : x.headcount,
        level: x.level || '', reportsToText: said, directReports: 0, hidden: !!x.chartHidden };
    });
    var ids = {}; out.forEach(function (x) { ids[x.id] = x; });
    out.forEach(function (x) { if (x.parentId && !ids[x.parentId]) { x.parentId = ''; x.parentStatus = ''; } });
    // checks and downloads look at the boxes in the chart only (left-out ones and their links are skipped)
    var shown = out.filter(function (x) { return !x.hidden; }).map(function (x) { return x.parentId && ids[x.parentId].hidden ? Object.assign({}, x, { parentId: '' }) : x; });
    var sid = {}; shown.forEach(function (x) { sid[x.id] = x; });
    shown.forEach(function (x) { if (x.parentId) sid[x.parentId].directReports++; });
    var checks = [];
    shown.forEach(function (x) {
      var boss = sid[x.parentId];
      if (boss && x.reportsToText && x.parentStatus !== 'guess' && x.reportsToText !== boss.title) checks.push({ id: x.id, kind: 'text', text: 'JD เขียนว่ารายงานต่อ "' + x.reportsToText + '" แต่ในผังเป็น ' + boss.title + ' · แก้ข้อความใน JD ได้ตอนทำฉบับถัดไป' });
      if (x.directReports > 12) checks.push({ id: x.id, kind: 'wide', text: 'ลูกน้องโดยตรง ' + x.directReports + ' ตำแหน่ง มากกว่า 12' });
      if (!x.parentId && x.parentStatus !== 'top' && shown.length > 1) checks.push({ id: x.id, kind: 'noBoss', text: 'ยังไม่ได้ระบุว่ารายงานต่อใคร' });
    });
    var tops = shown.filter(function (x) { return x.parentStatus === 'top'; });
    var pl = shown.filter(function (x) { return x.status === 'planned'; });
    if (pl.length) checks.push({ id: '', kind: 'planned', text: pl.length + ' ตำแหน่งยังไม่มี JD: ' + pl.map(function (x) { return x.title; }).join(', ') });
    if (tops.length > 1) checks.push({ id: '', kind: 'manyTops', text: 'มีตำแหน่งบนสุด ' + tops.length + ' ตำแหน่ง ปกติผังมีบนสุดตำแหน่งเดียว' });
    return { org: { name: db.org.name || '' }, departments: JSON.parse(JSON.stringify(db.departments)), positions: out, checks: checks,
      canDownload: shown.some(function (x) { return x.tier === 'silver' || x.tier === 'gold'; }), spanWide: 12, colors: ORG_COLORS };
  }
  function vers(id) { return db.versions.filter(function (v) { return v.positionId === id; }); }
  function addVersion(id, tier, jd, noBump) {
    var n = vers(id).reduce(function (m, v) { return Math.max(m, v.version); }, 0) + 1;   // max + 1, like nextJdVersion_
    var row = { positionId: id, version: n, tier: tier, jd: jd, created_at: now() };
    db.versions.push(row);
    if (!noBump) trBump(id, row);
    return n;
  }

  // ---- translations tied to a source Rev. (demo copy of backend/JdTranslations.js) ----
  // The demo does not call AI: a translation keeps the source text and only changes the language labels.
  function trAll() { return db.translations || (db.translations = []); }
  function trRows(id, lang) { return trAll().filter(function (t) { return t.positionId === id && t.lang === lang; }); }
  function trCur(id, lang) { var r = trRows(id, lang); return r[r.length - 1] || null; }
  function masterLang(id) { var l = vers(id).slice(-1)[0]; return l ? (l.jd.lang || 'th') : 'th'; }
  function units(jd) {
    var o = {};
    (jd.order || []).forEach(function (k) { if (k !== 'disclaimer_text' && jd.sections[k] !== undefined) o[k] = JSON.stringify(jd.sections[k]); });
    o.header = JSON.stringify([jd.title || '', jd.department || '', jd.reports_to || '']);
    return o;
  }
  function trChanged(from, to) { var a = units(from), b = units(to); return Object.keys(b).filter(function (k) { return a[k] !== b[k]; }); }
  function trSource(t) { return vers(t.positionId).filter(function (v) { return v.version === t.version; })[0] || null; }
  function trLanguages(id) {
    var last = vers(id).slice(-1)[0];
    if (!last) return [];
    var m = last.jd.lang || 'th';
    var out = [{ lang: m, master: true, version: last.version, stale: false }];
    ['th', 'en'].forEach(function (l) { var t = l !== m && trCur(id, l); if (t) out.push({ lang: l, master: false, version: t.version, stale: t.version < last.version }); });
    return out;
  }
  function trMake(id, lang, src, jd, keys, charged, note) {
    var row = { positionId: id, lang: lang, version: src.version, jd: jd, sections: keys, charged: charged, note: note, created_at: now() };
    trAll().push(row);
    return row;
  }
  function trJd(src, lang) {
    var jd = JSON.parse(JSON.stringify(src.jd));
    jd.lang = lang;
    jd.meta = Object.assign({}, jd.meta, { translation_of: src.version });
    delete jd.meta.edit_note; delete jd.meta.restored_from;
    return jd;
  }
  function trQuote(id, lang) {
    var last = vers(id).slice(-1)[0];
    if (!last) throw fail('NOT_FOUND', 'ยังไม่มี JD ของตำแหน่งนี้');
    if (lang === (last.jd.lang || 'th')) throw fail('SAME_LANG', 'ภาษานี้เป็นต้นฉบับของ JD นี้อยู่แล้ว');
    var label = ui.rev(last.version, lang);
    var t = trCur(id, lang);
    if (!t) return { lang: lang, version: last.version, mode: 'new', sections: Object.keys(units(last.jd)), credits: 1, reason: 'แปลทั้งฉบับเป็น ' + label };
    if (t.version === last.version) return { lang: lang, version: last.version, mode: 'current', sections: [], credits: 0, reason: label + ' ตรงกับต้นฉบับแล้ว' };
    var src = trSource(t);
    var keys = src ? trChanged(src.jd, last.jd) : Object.keys(units(last.jd));
    var n = keys.filter(function (k) { return k !== 'header'; }).length || (keys.length ? 1 : 0);
    return { lang: lang, version: last.version, mode: keys.length ? 'update' : 'bump', from: t.version, sections: keys, credits: keys.length ? Math.min(1, Math.round(n * 2) / 10) : 0,
      reason: keys.length ? 'แปลเฉพาะ ' + n + ' หมวดที่เปลี่ยน ' + ui.rev(t.version, lang) + ' → ' + label : 'ไม่มีหมวดที่ต้องแปลเปลี่ยน เลื่อนเป็น ' + label + ' ฟรี' };
  }
  function trBump(id, row) {
    var m = row.jd.lang || 'th';
    ['th', 'en'].forEach(function (l) {
      var t = l !== m && trCur(id, l);
      if (!t || t.version >= row.version) return;
      var src = trSource(t);
      if (!src || trChanged(src.jd, row.jd).length) return;
      var jd = JSON.parse(JSON.stringify(t.jd)); jd.tier = row.jd.tier || row.tier;
      trMake(id, l, row, jd, [], 0, 'เลื่อนตาม ' + ui.rev(row.version, m) + ' ไม่มีหมวดเปลี่ยน');
    });
  }
  function filled(v) { return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== ''; }
  function price(p, tier) {
    if (tier === 'bronze') {
      var fb = freeBriefs(), left = fb.left;
      return { tier: tier, credits: 0, blocked: !left, reason: !left ? 'ใช้สิทธิ์ Role Brief ฟรีครบแล้วเดือนนี้'
        : fb.extra ? 'Role Brief ฟรี เหลือ ' + left + ' ครั้ง (รวมสิทธิ์พิเศษ ' + fb.extra + ' ครั้ง)' : 'Role Brief ฟรี เหลือ ' + left + ' ครั้งเดือนนี้' };
    }
    var paid = p.paidTier;
    var diff = Math.max(0, CREDITS[tier] - (paid ? CREDITS[paid] : 0));
    var NAME = { bronze: 'Role Brief', silver: 'Role Profile', gold: 'Role Blueprint' };
    var LABEL = { silver: 'Role Profile (พร้อมสรรหา + ไฟล์ Word)', gold: 'Role Blueprint (ฉบับเต็ม 19 หมวด + ไฟล์ Word)' };
    if (diff) return { tier: tier, credits: diff, reason: paid ? 'อัปเกรดจาก ' + NAME[paid] + ' เป็น ' + LABEL[tier] + ' จ่ายเฉพาะส่วนต่าง' : 'สร้าง ' + LABEL[tier] };
    var regens = db.gens.filter(function (g) { return g.positionId === p.id && g.tier === tier && g.charged === 0; }).length;
    return regens < 2 ? { tier: tier, credits: 0, reason: 'สร้างใหม่ฟรี เหลือ ' + (2 - regens) + ' ครั้งสำหรับระดับนี้' } : { tier: tier, credits: CREDITS[tier], reason: 'ใช้สิทธิ์สร้างใหม่ฟรีครบแล้ว' };
  }
  function buildJd(p, tier) {
    var q = D.questions;
    var a = p.answers;
    var answered = function (id) { var qq = q.questions.filter(function (x) { return x.id === id; })[0]; return qq.fields.some(function (f) { return filled(a[f]); }); };
    var goldCount = q.questions.filter(function (x) { return x.tier === 'gold' && answered(x.id); }).length;
    var order = [], omitted = [];
    q.sections.forEach(function (s) {
      if (RANK[s.tier] > RANK[tier]) return;
      var ok = s.key === 'business_context_fit' ? !!(db.org.business_type || db.org.main_goal)
        : s.key === 'job_evaluation_information_summary' ? goldCount >= 4 : s.question ? answered(s.question) : true;
      if (ok) order.push(s.key); else omitted.push({ key: s.key, title: s.title, reason: 'ข้อมูลยังไม่พอ' });
    });
    var sections = {};
    order.forEach(function (k) { sections[k] = D.sections[k]; });
    if (sections.required_competencies) {
      var comps = sections.required_competencies;
      if (a.people_management_type !== 'DIRECT_REPORTS') comps = comps.filter(function (c) { return c.type !== 'Leadership'; });
      sections.required_competencies = withCompanySets(comps);
    }
    var out = { tier: tier, title: a.position_title || '', department: a.department || '', reports_to: a.reports_to || '', sections: sections, order: order, omitted: omitted, meta: { provider: 'demo', model: 'demo' } };
    if (tier === 'bronze') out.brief = { purpose: firstSentences(sections.job_purpose), people: peopleLine(a) };
    return out;
  }
  // Role Brief as the backend sends it (backend/JdBrief.js, owner 2026-12-12): a read-only summary.
  var BRIEF_DISCLAIMER = {   // = JdBrief.DISCLAIMER
    th: 'เอกสารนี้เป็นสรุปตำแหน่งที่ระบบ AI สร้างจากข้อมูลที่ผู้ใช้กรอกและข้อมูลบริษัทที่ตั้งไว้ ใช้ดูภาพรวมของตำแหน่งเท่านั้น ' +
      'ไม่ใช่ JD สำหรับใช้งานจริง ผู้ใช้ต้องตรวจสอบความถูกต้องและรับผิดชอบการนำไปใช้ หากต้องการ JD ที่แก้ไขและนำไปใช้ในงาน HR ได้ ให้อัปเกรดเป็น Role Profile',
    en: 'This document is a role summary generated by AI from the information entered by the user and the company profile. It gives an overview of the role only ' +
      'and is not a working JD. The user must check it and take responsibility for its use. For a JD you can edit and use in HR work, upgrade to a Role Profile.'
  };
  var BRIEF_SHOWN = ['job_purpose', 'key_accountabilities', 'key_responsibilities', 'people_management_responsibility', 'disclaimer_text'];
  function firstSentences(t) { var parts = String(t || '').split(/\s+/); return parts.length > 2 ? parts.slice(0, Math.ceil(parts.length / 2)).join(' ') : String(t || ''); }
  function peopleLine(a) {
    a = a || {};
    if (a.people_management_type === 'DIRECT_REPORTS') { var n = String(a.direct_report_count || '').trim().replace(/\s*คน\s*$/, ''); return n ? 'มีผู้ใต้บังคับบัญชาโดยตรง ' + n + ' คน' : 'มีผู้ใต้บังคับบัญชาโดยตรง'; }
    if (a.people_management_type === 'PROJECT_OR_FUNCTIONAL_LEAD') return 'นำทีมงานหรือโครงการ ไม่มีผู้ใต้บังคับบัญชาโดยตรง';
    if (a.people_management_type === 'NONE') return 'ไม่มีหน้าที่ดูแลผู้ใต้บังคับบัญชา รับผิดชอบผลงานของตนเอง';
    return '';
  }
  function briefView(jd, tier, answers) {
    if (!jd || (tier || jd.tier) !== 'bronze') return jd;
    var s = jd.sections || {}, b = jd.brief || {}, out = {};
    if (s.job_purpose !== undefined) out.job_purpose = b.purpose || s.job_purpose;
    if (s.key_accountabilities !== undefined) out.key_accountabilities = s.key_accountabilities;
    if (Array.isArray(s.key_responsibilities)) out.key_responsibilities = s.key_responsibilities.map(function (x) { return { responsibility: x.responsibility }; }).filter(function (x) { return x.responsibility; });
    var people = b.people || peopleLine(answers);
    if (s.people_management_responsibility !== undefined || people) out.people_management_responsibility = people || s.people_management_responsibility;
    if (s.disclaimer_text !== undefined) out.disclaimer_text = jd.lang === 'en' ? BRIEF_DISCLAIMER.en : BRIEF_DISCLAIMER.th;
    var notes = (jd.meta || {}).system_notes || [];
    return { tier: jd.tier, lang: jd.lang, title: jd.title, department: jd.department, reports_to: jd.reports_to, sections: out,
      order: BRIEF_SHOWN.filter(function (k) { return out[k] !== undefined; }), omitted: [], meta: { system_notes: notes, brief_view: true, restored_from: (jd.meta || {}).restored_from } };
  }
  function briefLocked(what) { return fail('BRIEF_LOCKED', 'Role Brief ' + what + 'ไม่ได้ อัปเกรดเป็น Role Profile ก่อน (คำตอบเดิมใช้ต่อได้)'); }
  function lastTier(positionId) { var l = vers(positionId).slice(-1)[0]; return l ? l.tier : ''; }
  function demoKind(key) { var k = (window.RI_DEMO.outputs || []).filter(function (x) { return x.key === key; })[0]; if (!k) throw fail('BAD_KIND', 'ไม่รู้จักเอกสารชนิดนี้'); return k; }
  function demoKindName(k) { return k.name.th === k.name.en ? k.name.th : k.name.th + ' (' + k.name.en + ')'; }
  function demoOut(id) { var o = (db.outputs || []).filter(function (x) { return x.id === id; })[0]; if (!o) throw fail('NOT_FOUND', 'ไม่พบเอกสารนี้'); return o; }
  function demoOutput(o, version) {
    var k = demoKind(o.kind);
    var v = version ? o.versions.filter(function (x) { return x.version === Number(version); })[0] : o.versions[o.versions.length - 1];
    if (!v) throw fail('NOT_FOUND', 'ไม่พบเอกสาร Rev. นี้');
    var latestJd = o.source.positionId ? vers(o.source.positionId).slice(-1)[0] : null;
    var last = o.versions[o.versions.length - 1];
    return { hasXlsx: o.kind === 'grade_report', view: (v.content.meta || {}).view || null, output: { id: o.id, kind: o.kind, name: demoKindName(k), title: o.title, status: 'success', version: last.version, lang: last.lang, source: o.source,
        scope: k.scope || 'jd', sourceCount: o.count || 1, sourcesNewer: 0,
        sourceTranslation: !!(o.source.positionId && o.source.lang && (vers(o.source.positionId).filter(function (v) { return v.version === o.source.version; })[0] || { jd: {} }).jd.lang !== o.source.lang),
        jdNewer: !!(latestJd && latestJd.version > o.source.version), created_at: o.created_at, updated_at: last.created_at },
      version: v.version, latest: v === last, content: v.content, sections: k.sections, freeAiEdits: Math.max(0, 3 - o.aiUsed),
      scale: k.scaleAfter ? { after: k.scaleAfter, rows: (window.RI_DEMO.outputScale || {})[v.content.lang === 'en' ? 'en' : 'th'] || [] } : null, hasForm: !!k.hasForm, formNote: k.formNote || '',
      criteria: o.kind === 'job_eval' && o.method ? demoCriteria(v.content, o.method) : null,
      editCosts: { item: 0.2, section: 0.5, translate: 1 },
      versions: o.versions.map(function (x) { return { version: x.version, lang: x.lang, note: x.note, created_at: x.created_at, by: 'คุณ (โหมดตัวอย่าง)' }; }).reverse() };
  }
  function demoMethodGet(lang) {
    var P = (window.RI_DEMO.methodPresets || {}).comp_scale || {};
    var cur = db.scale || { mode: 'preset', preset: 's5', levels: null, version: 0 };
    return { presets: Object.keys(P).map(function (key) { return { key: key, label: P[key].label, levels: P[key].levels[lang === 'en' ? 'en' : 'th'].map(function (l, i) { return { level: i + 1, name: l[0], desc: l[1] }; }) }; }),
      current: cur, cost: 1 };
  }
  // job evaluation weights (demo copy of Methods 'job_weights' and jobScore_)
  function demoWeightsGet() {
    var P = window.RI_DEMO.methodPresets.job_weights, F = window.RI_DEMO.jobFactors;
    var cur = db.weights || { mode: 'preset', preset: 'balanced', weights: null, grades: null, version: 0 };
    return { presets: Object.keys(P).map(function (key) { return { key: key, label: P[key].label, short: P[key].short, desc: P[key].desc, weights: P[key].weights }; }),
      current: cur, cost: 1, factors: F, grades: window.RI_DEMO.jobGradeMins.slice() };
  }
  function demoWeightsResolve(choice) {
    var P = window.RI_DEMO.methodPresets.job_weights, cur = db.weights || { mode: 'preset', preset: 'balanced' };
    var pick = choice || (cur.mode === 'own' ? 'org' : cur.preset) || 'balanced';
    if (pick === 'org' && cur.weights) return { key: 'org', label: { th: 'น้ำหนักของบริษัท', en: 'Company weights' }, version: cur.version, factorVersion: 'f1', weights: cur.weights, grades: cur.grades || window.RI_DEMO.jobGradeMins };
    if (!P[pick]) pick = 'balanced';
    return { key: pick, label: P[pick].label, version: 0, factorVersion: 'f1', weights: P[pick].weights, grades: window.RI_DEMO.jobGradeMins };
  }
  function demoJobScore(levels, m) {
    var total = 0;
    window.RI_DEMO.jobFactors.forEach(function (f) { total += Math.round((m.weights[f.key] || 0) * 10 * (levels[f.key] || 1) / 6 / 5) * 5; });
    var g = m.grades, grade = 'G1';
    g.forEach(function (min, i) { if (total >= min) grade = 'G' + (i + 1); });
    return { total: total, grade: grade };
  }
  /** The grade report view (same shape as gradeView_ in the backend), from the chosen evaluations. */
  function demoGradeView(items, m) {
    var F = window.RI_DEMO.jobFactors, short = ['ความรู้', 'แก้ปัญหา', 'รับผิดชอบ', 'ตัดสินใจ', 'บริหารคน', 'สื่อสาร', 'ความเสี่ยง', 'สภาพงาน'];
    var bands = m.grades.map(function (min, i) { return { grade: 'G' + (i + 1), min: min, max: i === m.grades.length - 1 ? 1000 : m.grades[i + 1] - 1, count: 0 }; });
    var rows = items.map(function (o) {
      var lv = demoJobLevels(o.versions[o.versions.length - 1].content.sections.factors || []), r = demoJobScore(lv, m), gi = Number(r.grade.slice(1)) - 1;
      var p = (db.positions || []).filter(function (x) { return x.id === (o.source || {}).positionId; })[0] || { answers: {} }, a = p.answers || {};
      var up = gi < bands.length - 1 ? bands[gi + 1].min - r.total : '', down = r.total - bands[gi].min;
      bands[gi].count++;
      return { name: p.title || o.title, code: p.code || '', department: a.department || '', reportsTo: a.reports_to || '',
        levels: F.map(function (f) { return lv[f.key]; }), points: F.map(function (f) { return Math.round((m.weights[f.key] || 0) * 10 * lv[f.key] / 6 / 5) * 5; }),
        total: r.total, grade: r.grade, gi: gi, up: up, down: down, near: (up !== '' && up <= 10) || (gi > 0 && down < 10), source: 'ประเมินค่างาน Rev.01_TH', outputId: o.id };
    }).sort(function (a, b) { return b.total - a.total; });
    rows.forEach(function (r) {
      var b = rows.filter(function (x) { return x !== r && r.reportsTo && x.name === r.reportsTo; })[0];
      r.check = !b ? 'none' : r.total >= b.total || r.grade === b.grade ? 'check' : 'ok';
      r.why = !b ? 'หัวหน้าตาม "รายงานต่อ" ไม่อยู่ในรายงานนี้' : r.total >= b.total ? 'คะแนนเท่าหรือสูงกว่าหัวหน้า' : r.grade === b.grade ? 'ระดับงานเดียวกับหัวหน้า' : 'ระดับงานต่ำกว่าหัวหน้า';
      r.boss = b ? b.name : ''; r.bossTotal = b ? b.total : ''; r.bossGrade = b ? b.grade : '';
    });
    return { factors: short, weights: F.map(function (f) { return m.weights[f.key] || 0; }), method: m.label.th, near: 10, bands: bands, rows: rows };
  }
  function demoPos(o) { var pid = (o.source || {}).positionId; return pid ? (db.positions || []).filter(function (x) { return x.id === pid; })[0] : null; }
  function demoJobLevels(factors) { var o = {}; window.RI_DEMO.jobFactors.forEach(function (f, i) { o[f.key] = Number((factors[i] || {}).level) || 1; }); return o; }
  function demoJobResult(factors, m) {
    var F = window.RI_DEMO.jobFactors, lv = demoJobLevels(factors), r = demoJobScore(lv, m), i = Number(r.grade.slice(1)) - 1;
    return { total: r.total, grade: r.grade, range: m.grades[i] + '–' + (i === m.grades.length - 1 ? 1000 : m.grades[i + 1] - 1),
      weight_set: m.label.th + (m.key === 'org' ? ' รุ่น ' + m.version : ''),
      points: F.map(function (f) { return f.name + ' · ระดับ ' + lv[f.key] + ' · ' + m.weights[f.key] + '% → ' + Math.round(m.weights[f.key] * 10 * lv[f.key] / 6 / 5) * 5; }).join('\n') };
  }
  function demoOutputsAdmin() {
    var sw = db.outputsSwitch || { enabled: false, kinds: [] };
    return { enabled: sw.enabled, kinds: (window.RI_DEMO.outputs || []).map(function (k) {
      var from = k.from ? demoKind(k.from) : null;
      return { key: k.key, name: demoKindName(k), desc: k.desc, scope: k.scope, from: k.from, fromName: from ? demoKindName(from) : '', minTier: k.minTier || '', credits: k.credits,
        on: sw.kinds.indexOf(k.key) >= 0, made: (db.outputs || []).filter(function (o) { return o.kind === k.key; }).length };
    }) };
  }
  function demoCriteria(content, m) {
    var f = content.sections.factors || [];
    return { after: 'factors', formula: 'คะแนนของระดับ = น้ำหนัก % × 10 × ระดับ ÷ 6 ปัดทีละ 5 · รวมเต็ม 1,000',
      factors: window.RI_DEMO.jobFactors.map(function (x, i) {
        return { name: x.name, weight: m.weights[x.key], level: Number((f[i] || {}).level) || 1,
          levels: x.levels.map(function (t, j) { return { level: j + 1, text: t, points: Math.round(m.weights[x.key] * 10 * (j + 1) / 6 / 5) * 5 }; }) };
      }),
      grades: m.grades.map(function (min, i) { return { grade: 'G' + (i + 1), min: min, max: i === m.grades.length - 1 ? 1000 : m.grades[i + 1] - 1 }; }) };
  }
  function demoResolve(choice, lang) {
    var cur = db.scale || { mode: 'preset', preset: 's5' };
    var pick = choice || (cur.mode === 'own' ? 'org' : cur.preset) || 's5';
    if (pick === 'org') return { key: 'org', label: { th: 'สเกลของบริษัท', en: 'Company scale' }, version: cur.version || 1, levels: (cur.levels || []).map(function (l, i) { return { level: i + 1, name: l.name, desc: l.desc || '' }; }) };
    if (choice) db.scale = { mode: 'preset', preset: pick, levels: cur.levels || null, version: cur.version || 0 };
    var P = window.RI_DEMO.methodPresets.comp_scale[pick];
    return { key: pick, label: P.label, version: 0, levels: P.levels[lang === 'en' ? 'en' : 'th'].map(function (l, i) { return { level: i + 1, name: l[0], desc: l[1] }; }) };
  }
  /** A report over several documents (demo): the library lists every competency of the chosen dictionaries. */
  function demoOrgGenerate(k, p) {
    var ids = p.outputIds || [];
    if (ids.length < 2) throw fail('NEED_INPUT', 'เลือกเอกสารอย่างน้อย 2 ฉบับ');
    if (balance() < k.credits) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: k.credits, balance: balance() });
    var items = ids.map(demoOut), seenPos = {}, dup = [];
    items.forEach(function (o) { var pid = (o.source || {}).positionId; if (pid && seenPos[pid]) dup.push(o.title); seenPos[pid] = true; });
    if (dup.length) throw fail('DUPLICATE_POSITION', 'เลือกได้ตำแหน่งละ 1 ฉบับ: ' + dup.join(', ') + ' ถูกเลือกมากกว่า 1 ฉบับ');
    db.ledger.push({ action: 'out_' + k.key, amount: -k.credits, note: demoKindName(k), at: now() });
    var c = JSON.parse(JSON.stringify(k.sample));
    if (k.key === 'grade_report') {
      var m = demoWeightsResolve(p.weights);
      c.ranking = items.map(function (o) {
        var f = o.versions[o.versions.length - 1].content.sections.factors || [], lv = demoJobLevels(f), r = demoJobScore(lv, m);
        return { position: o.title, levels: window.RI_DEMO.jobFactors.map(function (x) { return lv[x.key]; }).join(' · '), points: r.total, grade: r.grade };
      }).sort(function (a, b) { return b.points - a.points; });
      c.structure = m.grades.map(function (min, i) {
        var g = 'G' + (i + 1), ps = c.ranking.filter(function (r) { return r.grade === g; });
        return { grade: g, range: min + '–' + (i === m.grades.length - 1 ? 1000 : m.grades[i + 1] - 1), positions: ps.length ? ps.map(function (r) { return r.position + ' (' + r.points + ')'; }).join('\n') : '–' };
      }).reverse();
      c.checks = [];
      var view = demoGradeView(items, m);
    }
    c.library = k.key === 'comp_library' ? [] : c.library;
    items.forEach(function (o) {
      var last = o.versions[o.versions.length - 1].content;
      (last.sections.competencies || []).forEach(function (x) { c.library.push({ competency: x.competency, type: x.type, definition: x.definition, levels: x.levels, positions: o.title + ' · ระดับ ' + x.required_level }); });
    });
    (c.merge_suggestions || []).forEach(function (s) { s.accepted = false; });
    var o = { id: 'out' + (db.outputs.length + 1), kind: k.key, title: 'ภาพรวมองค์กร · ' + items.length + ' ตำแหน่ง', source: {}, scope: 'org', count: items.length,
      versions: [{ version: 1, lang: 'th', note: 'รวมจาก ' + items.length + ' เอกสาร', created_at: now(), content: { lang: 'th', order: k.sections.map(function (x) { return x.key; }), sections: c, meta: view ? { view: view } : {} } }],
      aiUsed: 0, created_at: now() };
    db.outputs.push(o);
    return Object.assign(demoOutput(o), { charged: k.credits });
  }
  function demoQueueState() {
    var rows = [], t = Date.now();
    ['nok@example.com', 'pim@example.co.th', 'somchai@example.org', 'aom@example.net', 'ben@example.com', 'kae@example.co.th', 'mint@example.org'].forEach(function (e, i) {
      rows.push({ id: 'wl' + i, email: e, name: '', company: '', status: i < 4 ? 'admitted' : 'waiting', admitted_by: i < 4 ? 'auto' : '',
        created_at: new Date(t - (8 - i) * 3600000).toISOString(), admitted_at: i < 4 ? new Date(t - (6 - i) * 3600000).toISOString() : '', signedUp: i < 2 });
    });
    return { mode: 'waitlist', dailyQuota: 4, rows: rows };
  }
  function demoQueue() {
    var q = db.queue || (db.queue = demoQueueState());
    var waiting = q.rows.filter(function (r) { return r.status === 'waiting'; });
    var auto = q.rows.filter(function (r) { return r.admitted_by === 'auto'; }).length;
    var today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    return { mode: q.mode, dailyQuota: q.dailyQuota, admittedToday: auto, remainingToday: Math.max(0, q.dailyQuota - auto), waiting: waiting.length, mailQuota: 1480, mailSentToday: 12,
      startDate: q.startDate || '', admitHour: q.admitHour === undefined ? 9 : q.admitHour, beforeStart: !!(q.startDate && today < q.startDate),
      reminder: { enabled: !!db.reminderOn, due: q.rows.filter(function (r) { return r.status === 'admitted' && !r.signedUp; }).length, sent: 0, afterHours: 48, withinDays: 14 },
      rows: q.rows.map(function (r) { return Object.assign({}, r, { position: r.status === 'waiting' ? waiting.indexOf(r) + 1 : null }); }).reverse() };
  }
  function demoInquiries() {
    db.inquiries = db.inquiries || [{ id: 'iq1', created_at: now(), company: 'บริษัท ตัวอย่างอุตสาหกรรม จำกัด', name: 'คุณสมศรี', email: 'hrd@example.co.th', phone: '02-000-0000', positions: '450', message: 'อยากทำ JD ทั้งโรงงานพร้อม workshop', status: 'new' }];
    return { rows: db.inquiries, notify: 'อีเมลเจ้าของ (ตั้งในระบบจริง)', newCount: db.inquiries.filter(function (r) { return r.status === 'new'; }).length };
  }
  function demoAiSettings() {
    var L = { google: 'Google Gemini', openai: 'OpenAI', anthropic: 'Anthropic Claude' };
    var P = { google: 'AIza', openai: 'sk-', anthropic: 'sk-ant-' };
    return { providers: Object.keys(L).map(function (id) { var k = db.ai.keys[id]; return { id: id, label: L[id], prefix: P[id], hasKey: !!k, maskedKey: k ? k.slice(0, 6) + '••••' + k.slice(-4) : '' }; }),
      primary: db.ai.primary, fallback: db.ai.fallback, routes: db.ai.routes, tasks: ['full_jd', 'ai_edit', 'suggest_chips', 'org_competency', 'quality_check'] };
  }
  function demoCheck(p) {
    var key = (p.apiKey || '').trim() || db.ai.keys[p.provider] || '';
    var checks = [{ id: 'format', label: 'รูปแบบ key ตรงกับค่ายที่เลือก', status: key ? 'pass' : 'fail', detail: key ? 'โหมดตัวอย่าง' : 'ยังไม่ได้ใส่ API key' }];
    if (!key) return { ok: false, checks: checks, models: [] };
    var models = { google: ['gemini-3.8-flash', 'gemini-3.8-flash-lite'], openai: ['[รายชื่อจาก API]'], anthropic: ['claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5'] }[p.provider];
    checks.push({ id: 'key', label: 'key ใช้งานได้', status: 'pass', detail: 'ตัวอย่าง' });
    checks.push({ id: 'model', label: 'โมเดลนี้เปิดให้ key นี้ใช้', status: models.indexOf(p.model) >= 0 ? 'pass' : 'fail', detail: p.model || '-' });
    var ok = models.indexOf(p.model) >= 0;
    if (ok) checks.push({ id: 'generate', label: 'ทดลองสร้าง JSON ตามโครง', status: 'pass', detail: 'ตัวอย่าง' });
    return { ok: ok, checks: checks, models: models };
  }

  var handlers = {
    'auth.requestCode': function (p) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email || '')) throw fail('BAD_EMAIL', 'กรอกอีเมลให้ถูกต้อง'); return { sent: true }; },
    'auth.verifyCode': function (p) {
      if (String(p.code).trim() !== '123456') throw fail('CODE_WRONG', 'รหัสไม่ถูกต้อง (โหมดตัวอย่างใช้ 123456)');
      var isNew = !db.user;
      if (isNew) { db.user = { id: 'usr_demo', email: p.email, display_name: p.email.split('@')[0], role: 'admin' }; db.ledger.push({ action: 'signup_bonus', amount: 2, note: 'เครดิตฟรีเมื่อสมัคร', at: now() }); }
      return { token: 'demo-token', isNew: isNew, me: me() };
    },
    // ---- payments (demo) ----
    'pay.config': function () { return demoPayConfig(); },
    'billing.save': function (p) { db.billing = demoBilling(p); var out = JSON.parse(JSON.stringify(db.billing)); out.bonus = grantDemo(); out.duplicate = bonusStatus().duplicate; return out; },
    'pay.order': function (p) {
      var s = db.paySet || {};
      if (!s.enabled) throw fail('PAY_OFF', 'ยังไม่เปิดรับชำระเงิน ติดต่อผู้ดูแลระบบ');
      var buyer;
      if (p.buyer === 'personal') {
        var pp = p.personal || {};
        buyer = { type: 'personal', name: String(pp.name || '').trim(), email: String(pp.email || '').trim() || db.user.email, fullInvoice: !!pp.fullInvoice, address: pp.fullInvoice ? String(pp.address || '').trim() : '' };
        if (!buyer.name) throw fail('BAD_VALUE', 'ใส่ชื่อผู้ซื้อ');
        if (buyer.fullInvoice && buyer.address.length < 10) throw fail('BAD_VALUE', 'ใส่ที่อยู่สำหรับใบกำกับภาษีให้ครบ');
      } else {
        if (p.billing) { db.billing = demoBilling(p.billing); grantDemo(); }
        if (!db.billing) throw fail('NEED_BILLING', 'กรอกข้อมูลสำหรับออกใบกำกับภาษีก่อน');
        buyer = db.billing;
      }
      var q = demoQuote(p.packId, false);
      var o = { id: 'pay_' + Date.now(), ref: 'RI' + now().slice(2, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000), packId: q.packId, credits: q.credits, bonusCredits: q.bonusCredits,
        total: q.total, whtThb: q.whtThb, amountDue: q.amountDue, status: 'awaiting_transfer', hasSlip: false, hasWhtCert: false, note: '', created_at: now(), paid_at: '', billing: buyer, email: db.user.email };
      db.orders = [o].concat(db.orders || []);
      return o;
    },
    'pay.mine': function () { return db.orders || []; },
    'pay.attach': function (p) {
      var o = (db.orders || []).filter(function (x) { return x.id === p.id; })[0];
      if (!o) throw fail('NOT_FOUND', 'ไม่พบคำสั่งซื้อนี้');
      if (!p.slip && !o.hasSlip) throw fail('BAD_FILE', 'แนบสลิปการโอนก่อน');
      if (o.whtThb && !p.whtCert && !o.hasWhtCert) throw fail('BAD_FILE', 'แนบหนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) ด้วย');
      if (p.slip) { o.hasSlip = true; db.files = db.files || {}; db.files[o.id + 'slip'] = p.slip; }
      if (p.whtCert) { o.hasWhtCert = true; db.files = db.files || {}; db.files[o.id + 'whtCert'] = p.whtCert; }
      o.status = 'awaiting_review';
      return o;
    },
    'pay.cancel': function (p) { var o = (db.orders || []).filter(function (x) { return x.id === p.id; })[0]; o.status = 'cancelled'; return o; },
    'admin.pay.settings': function () { var s = db.paySet || {}; return { enabled: !!s.enabled, whtEnabled: !!s.whtEnabled, bank: s.bank || {}, promptpayId: s.promptpayId || '', notifyEmails: s.notifyEmails || [], financeEmails: s.financeEmails || [] }; },
    'admin.pay.settings.save': function (p) {
      var b = p.bank || {};
      if (p.enabled && (!b.bankName || !b.accountName || !/^[0-9][0-9 -]{6,25}$/.test(b.accountNo || ''))) throw fail('BAD_VALUE', 'ใส่ธนาคาร ชื่อบัญชี และเลขที่บัญชีให้ครบก่อนเปิดรับชำระเงิน');
      db.paySet = { enabled: !!p.enabled, whtEnabled: !!p.whtEnabled, bank: b, promptpayId: p.promptpayId || '', notifyEmails: p.notifyEmails || [], financeEmails: p.financeEmails || [] };
      return handlers['admin.pay.settings']();
    },
    'admin.payments': function () {
      var rows = (db.orders || []).slice();
      return { rows: rows, waiting: rows.filter(function (o) { return o.status === 'awaiting_review'; }).length };
    },
    'admin.payment.file': function (p) { var f = (db.files || {})[p.id + (p.which === 'whtCert' ? 'whtCert' : 'slip')]; if (!f) throw fail('NOT_FOUND', 'ไม่มีไฟล์'); return f; },
    'admin.payment.confirm': function (p) {
      var o = (db.orders || []).filter(function (x) { return x.id === p.id; })[0];
      if (o.status === 'paid') throw fail('ALREADY_PAID', 'ยืนยันคำสั่งซื้อนี้ไปแล้ว');
      o.status = 'paid'; o.paid_at = now(); db.paidOnce = true;
      db.ledger.push({ action: 'purchase', amount: o.credits + o.bonusCredits, note: 'ซื้อแพ็ก · ' + o.ref, at: now() });
      return o;
    },
    'admin.payment.reject': function (p) {
      if (String(p.reason || '').trim().length < 3) throw fail('BAD_VALUE', 'ใส่เหตุผลให้ลูกค้าเห็น');
      var o = (db.orders || []).filter(function (x) { return x.id === p.id; })[0]; o.status = 'rejected'; o.note = p.reason; return o;
    },
    'feedback.submit': function (p) {
      if (!(p.rating >= 1 && p.rating <= 5)) throw fail('BAD_VALUE', 'ให้คะแนน 1–5 ดาว');
      if (!(p.sections || []).length) throw fail('BAD_VALUE', 'เลือกหมวดที่ต้องแก้มากที่สุด (หรือ "ไม่ต้องแก้")');
      if (!(p.nps >= 0 && p.nps <= 10) || p.nps === null) throw fail('BAD_VALUE', 'เลือกคะแนน 0–10 ว่าจะแนะนำให้คนอื่นใช้ไหม');
      if (String(p.comment || '').trim().length < 10) throw fail('BAD_VALUE', 'ช่วยเขียนสิ่งที่อยากให้ปรับสักหนึ่งประโยค');
      db.feedback = Object.assign({ at: now() }, p); var bonus = 0;
      if (!db.ledger.some(function (r) { return r.action === 'feedback_bonus'; })) { db.ledger.push({ action: 'feedback_bonus', amount: 2, note: 'ขอบคุณที่ตอบแบบสอบถาม', at: now() }); bonus = 2; }
      return { bonus: bonus, pending: false, me: me() };
    },
    // ---- แจ้งปัญหา (backend Problems.js) ----
    'demo.boom': function () { throw fail('ERROR', 'เกิดข้อผิดพลาดในระบบ', { ref: 'ERR-DEMO42' }); },
    'problem.submit': function (p) {
      if (!String(p.what || '').trim() && !p.errorRef) throw fail('NEED_INPUT', 'เล่าสั้นๆ ว่าเกิดอะไรขึ้น');
      var id = 'RP-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      (db.problems = db.problems || []).unshift({ id: id, email: (db.user || {}).email || 'demo@example.com', org: db.org.name || 'บริษัทตัวอย่าง', area: p.area,
        what: String(p.what || ''), charged: p.charged || '', errorRef: p.errorRef || '', context: p.context || {}, status: 'new', note: '', createdAt: now() });
      return { id: id, email: (db.user || {}).email || 'demo@example.com' };
    },
    'admin.problems': function () { return demoProblems(); },
    'admin.problem.get': function (p) {
      var r = (db.problems || []).filter(function (x) { return x.id === p.id; })[0];
      if (!r) throw fail('NOT_FOUND', 'ไม่พบเรื่องนี้');
      var errs = r.errorRef ? [{ id: r.errorRef, action: 'jd.generate', code: 'AI_FAILED', message: 'สร้างด้วย AI ไม่สำเร็จ ลองใหม่อีกครั้ง', detail: 'AI_HTTP 503 overloaded', ids: r.context.positionId || '', email: r.email, createdAt: r.createdAt }] : [];
      return { report: problemView(r), context: r.context, errors: errs,
        ai: r.errorRef ? [{ task: 'full_jd', provider: 'google', model: 'gemini-3.8-flash', attempt: 1, status: 'failed', httpStatus: 503, seconds: 31.2, error: 'AI_HTTP overloaded', referenceId: r.context.positionId || '', createdAt: r.createdAt }] : [],
        credits: [], position: null };
    },
    'admin.problem.update': function (p) {
      (db.problems || []).forEach(function (x) { if (x.id === p.id) { if (p.status) x.status = p.status; if (p.note !== undefined) x.note = p.note; x.updatedAt = now(); } });
      return demoProblems();
    },
    'feedback.dismiss': function () { db.feedback = { dismissed: true }; return { me: me() }; },
    'admin.feedback': function () {
      var f = db.feedback && !db.feedback.dismissed ? [{ id: 'fb1', created_at: db.feedback.at, email: (db.user || {}).email || '', org: db.org.name || '', position: 'JD-0001 · ตัวอย่าง', tier: 'silver', rating: db.feedback.rating, nps: db.feedback.nps, sections: db.feedback.sections, comment: db.feedback.comment, use: db.feedback.use }] : [];
      var sec = {}; f.forEach(function (r) { r.sections.forEach(function (k) { sec[k] = (sec[k] || 0) + 1; }); });
      return { rows: f, answered: f.length, dismissed: db.feedback && db.feedback.dismissed ? 1 : 0, avgRating: f.length ? f[0].rating : null, nps: f.length ? (f[0].nps >= 9 ? 100 : f[0].nps <= 6 ? -100 : 0) : null, sections: sec };
    },
    'admin.payment.remove': function (p) {
      var o = (db.orders || []).filter(function (x) { return x.id === p.id; })[0];
      if (!o || (o.status !== 'rejected' && o.status !== 'cancelled')) throw fail('NOT_REMOVABLE', 'ลบได้เฉพาะคำสั่งซื้อที่ไม่ผ่านหรือยกเลิกแล้ว');
      db.orders = db.orders.filter(function (x) { return x.id !== p.id; }); return { rows: db.orders };
    },
    'user.profile': function (p) {
      if (p.display_name !== undefined) { if (!String(p.display_name).trim()) throw fail('BAD_VALUE', 'ใส่ชื่อที่ใช้แสดง'); db.user.display_name = String(p.display_name).trim().slice(0, 60); }
      if (p.job_title !== undefined) db.user.job_title = String(p.job_title).trim().slice(0, 80);
      if (p.phone !== undefined) { var ph = String(p.phone).trim(); if (ph && !/^[+0-9][0-9 \-]{7,18}$/.test(ph)) throw fail('BAD_VALUE', 'เบอร์โทรไม่ถูกต้อง ใช้ตัวเลข เว้นวรรค หรือ - ได้'); db.user.phone = ph; }
      if (p.remindersOff !== undefined) db.user.remindersOff = !!p.remindersOff;
      return me();
    },
    'user.deleteRequest': function (p) { if (db.user.deleteRequestedAt) return { requestedAt: db.user.deleteRequestedAt, already: true }; db.user.deleteRequestedAt = now(); db.user.remindersOff = true; return { requestedAt: db.user.deleteRequestedAt, already: false }; },
    'user.deleteCancel': function () { db.user.deleteRequestedAt = ''; return me(); },
    'auth.me': function () { if (!db.user) throw fail('SIGNED_OUT', 'กรุณาเข้าสู่ระบบอีกครั้ง'); return me(); },
    'auth.logout': function () { return { loggedOut: true }; },
    'user.prefs': function (p) {
      var o = onboarding();
      if (p.welcomeSeen !== undefined) db.prefs.welcomeSeen = !!p.welcomeSeen;
      if (p.checklistHidden !== undefined) db.prefs.checklistHidden = !!p.checklistHidden;
      if (p.tip && db.prefs.tips.indexOf(p.tip) < 0) db.prefs.tips.push(p.tip);
      return onboarding();
    },
    'org.update': function (p) {
      ['name', 'business_type', 'main_goal', 'code_prefix', 'jd_lang'].forEach(function (k) { if (p[k] !== undefined) db.org[k] = String(p[k]).trim(); });
      var b = p.billing;
      if (b && [b.name, b.taxId, b.address].some(function (x) { return String(x || '').trim(); })) db.billing = demoBilling(b);
      return { bonus: grantDemo(), me: me() };
    },
    'org.competency.suggest': function (p) {
      if (!db.org.business_type) throw fail('NEED_INPUT', 'กรอก "ธุรกิจทำอะไร" ก่อน AI จึงช่วยให้ตรงกับบริษัทได้');
      var kind = p.kind === 'leadership' ? 'leadership' : 'core';
      var left = useAi(kind);
      var kept = (p.locked || []).map(function (c) { return String(c.competency).trim().toLowerCase(); });
      var want = Math.max(3, 6 - kept.length);
      var items = demoSet(kind).filter(function (c) { return kept.indexOf(c.competency.toLowerCase()) < 0; }).slice(0, want);
      return { items: items, cached: false, left: left };
    },
    'org.competency.write': function (p) {
      var name = String(p.competency || '').trim();
      if (!name) throw fail('NEED_INPUT', 'ใส่ชื่อ Competency ก่อน แล้วให้ AI ช่วยเขียน');
      if (!db.org.business_type) throw fail('NEED_INPUT', 'กรอก "ธุรกิจทำอะไร" ก่อน AI จึงช่วยให้ตรงกับบริษัทได้');
      var left = useAi(p.kind === 'leadership' ? 'leadership' : 'core');
      return { left: left, item: { competency: name, definition: 'แสดงออกเรื่อง "' + name + '" ในงานประจำวันอย่างสม่ำเสมอ จนทีมและลูกค้าเห็นได้ชัด (ข้อความตัวอย่าง)',
        behavioral_indicators: '• ตัวอย่างพฤติกรรมที่ 1 ของ ' + name + '\n• ตัวอย่างพฤติกรรมที่ 2\n• ตัวอย่างพฤติกรรมที่ 3', why_it_matters: 'ช่วยให้บริษัทไปถึงเป้าหมายปีนี้ (ข้อความตัวอย่าง)' } };
    },
    'org.competency.save': function (p) {
      var kind = p.kind === 'leadership' ? 'leadership' : 'core';
      var items = (p.items || []).filter(function (c) { return String(c.competency || '').trim(); }).map(function (c) {
        var beh = String(c.behavioral_indicators || '').split(/\n|•/).map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { return '• ' + x; }).join('\n');
        return { competency: String(c.competency).trim(), type: SET_TYPE[kind], definition: String(c.definition || '').trim(), behavioral_indicators: beh, why_it_matters: String(c.why_it_matters || '').trim() };
      });
      var L = demoLimits(kind);
      if (items.length < 3 || items.length > L.max) throw fail('BAD_VALUE', 'เลือก 3–' + L.max + ' ข้อ (ตอนนี้ ' + items.length + ' ข้อ) · Core และ Leadership รวมกันได้ไม่เกิน 10 ข้อ');
      var bad = items.filter(function (c) { return !c.definition || !c.behavioral_indicators; })[0];
      if (bad) throw fail('BAD_VALUE', 'ใส่คำนิยามและตัวอย่างพฤติกรรมของ "' + bad.competency + '" ด้วย');
      db.org[kind] = items;
      var bonus = grantDemo();
      return { bonus: bonus, items: items, me: me() };
    },
    'jd.competency.apply': function (p) {
      var vs = db.versions.filter(function (v) { return v.positionId === p.positionId; });
      var last = vs[vs.length - 1];
      if (Number(p.version) !== last.version) throw fail('STALE_VERSION', 'มีการแก้ JD นี้จากที่อื่นแล้ว กรุณาโหลดหน้าใหม่');
      var jd = JSON.parse(JSON.stringify(last.jd));
      jd.sections.required_competencies = withCompanySets(jd.sections.required_competencies);
      return { version: addVersion(p.positionId, last.tier, jd), jd: jd };
    },
    'quest.questions': function () { return D.questions; },
    'quest.suggest': function (p) { return { items: (D.chips || {})[p.question] || [], cached: true }; },
    'quest.suggestAll': function () { return { chips: D.chips || {}, cached: true }; },
    'quest.suggestStage': function (p) {
      var qsByStage = { 1: ['purpose', 'responsibilities'], 2: ['outputs', 'kpi', 'qualifications'], 3: ['scope', 'decision', 'relationships', 'complexity', 'conditions', 'risk'] };
      var out = {};
      (qsByStage[p.stage] || []).forEach(function (q) { out[q] = (D.chips || {})[q] || []; });
      return { stage: p.stage, chips: out, cached: true };
    },
    'quest.suggestMore': function (p) {
      var shown = p.shown || [];
      var n = shown.length;
      var items = ['มุมมองเพิ่มเติม ' + (n + 1), 'มุมมองเพิ่มเติม ' + (n + 2), 'ตัวเลือกแบบกว้างสำหรับงานนี้ ' + (n + 3), 'ตัวเลือกเฉพาะงานนี้ ' + (n + 4)]
        .map(function (x) { return x + ' (โหมดตัวอย่าง)'; }).filter(function (x) { return shown.indexOf(x) < 0; });
      return { question: p.question, items: items };
    },
    'positions.list': function () {
      db.positions.forEach(function (x) { if (!x.code) newIds(x); else if (!x.refNo) x.refNo = /^JD-\d+$/i.test(x.code) ? x.code : 'JD-' + ('000' + nextNum()).slice(-4); });
      return db.positions.map(view).reverse();
    },
    'positions.setCode': function (p) {
      var row = pos(p.id);
      row.refNo = row.refNo || row.code;
      var code = String(p.code || '').trim() || row.refNo;
      if (db.positions.some(function (x) { return x !== row && String(x.refNo || '').toLowerCase() === code.toLowerCase(); })) throw fail('CODE_TAKEN', code + ' เป็นเลขระบบของตำแหน่งอื่น ใช้รหัสอื่นแทน');
      if (!/^[A-Za-z0-9ก-๙._\-\/]{1,30}$/.test(code)) throw fail('BAD_VALUE', 'รหัสใช้ได้ 1–30 ตัว: ตัวอักษร ตัวเลข และ - _ . /');
      if (db.positions.some(function (x) { return x !== row && String(x.code).toLowerCase() === code.toLowerCase(); })) throw fail('CODE_TAKEN', 'รหัส ' + code + ' มีตำแหน่งอื่นใช้แล้ว');
      row.code = code;
      return view(row);
    },
    'positions.duplicate': function (p) {
      var src = pos(p.id);
      var full = p.mode === 'full';
      var last = vers(src.id).slice(-1)[0];
      if (full && !last) throw fail('NOT_FOUND', 'ตำแหน่งนี้ยังไม่มี JD ให้คัดลอก ใช้แบบคัดลอกคำตอบแทน');
      if (full && last.tier === 'bronze') throw briefLocked('คัดลอกทั้งฉบับ');
      if (full && balance() < 1) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: 1, balance: balance() });
      var title = String(p.title || '').trim() || src.title + ' (สำเนา)';
      var row = { id: 'pos_' + Date.now(), status: 'draft', paidTier: '', answers: Object.assign({}, src.answers, { position_title: title }),
        skipped: (src.skipped || []).slice(), title: title, department: src.department, updated_at: now() };
      newIds(row);
      db.positions.push(row);
      if (full) {
        db.ledger.push({ action: 'jd_duplicate', amount: -1, note: src.code + ' → ' + row.code, at: now() });
        var jd = JSON.parse(JSON.stringify(last.jd));
        jd.title = title;
        jd.meta = Object.assign({}, jd.meta, { copied_from: src.code + ' ' + ui.rev(last.version, last.jd.lang) });
        delete jd.meta.edit_note;
        addVersion(row.id, last.tier, jd);
        row.paidTier = last.tier === 'bronze' ? '' : last.tier;
      }
      return { position: view(row), charged: full ? 1 : 0, credits: me().credits };
    },
    'jd.versions': function (p) {
      return vers(p.positionId).map(function (v, i) {
        var m = v.jd.meta || {};
        var note = m.edit_note || (m.master_from ? 'ตั้งภาษา' + (v.jd.lang === 'en' ? 'อังกฤษ' : 'ไทย') + 'เป็นต้นฉบับ (เดิม ' + ui.rev(m.master_from.version, m.master_from.lang) + ')' : m.translated_from ? 'เปลี่ยนภาษาเป็น' + (v.jd.lang === 'en' ? 'อังกฤษ' : 'ไทย') : m.restored_from ? 'กลับไปใช้ ' + ui.rev(m.restored_from, v.jd.lang) : m.copied_from ? 'คัดลอกจาก ' + m.copied_from
          : m.upgraded_from ? 'อัปเกรดเป็น ' + TNAME[v.tier] + ' (เพิ่มหมวดใหม่ หมวดเดิมไม่เปลี่ยน)' : (i ? 'สร้างใหม่ทั้งฉบับ ' : 'สร้าง ') + TNAME[v.tier]);
        var langs = trAll().filter(function (t) { return t.positionId === p.positionId && t.version === v.version && t.lang !== (v.jd.lang || 'th'); })
          .map(function (t) { return t.lang; }).filter(function (l, j, a) { return a.indexOf(l) === j; });
        return { version: v.version, tier: v.tier, lang: v.jd.lang || 'th', note: note, created_at: v.created_at, by: db.user ? db.user.email : '', translations: langs, oldVersion: 0 };
      }).reverse();
    },
    'jd.restore': function (p) {
      var list = vers(p.positionId);
      var old = list.filter(function (v) { return v.version === Number(p.version); })[0];
      if (!old) throw fail('NOT_FOUND', 'ไม่พบเวอร์ชันนี้');
      if (old === list[list.length - 1]) throw fail('ALREADY_LATEST', 'นี่คือฉบับล่าสุดอยู่แล้ว');
      var jd = JSON.parse(JSON.stringify(old.jd));
      jd.meta = Object.assign({}, jd.meta, { restored_from: old.version });
      delete jd.meta.edit_note;
      return { version: addVersion(p.positionId, old.tier, jd), tier: old.tier, jd: briefView(jd, old.tier, pos(p.positionId).answers) };
    },
    'positions.get': function (p) { var x = pos(p.id); return Object.assign(view(x), { boss: bossView(x) }); },
    'admin.import': function () {
      var made = db.positions.filter(function (x) { return x.imported; });
      return { enabled: !!db.importOn, perDay: 5, imports: made.length, failed: 0, generated: made.filter(function (x) { return vers(x.id).length; }).length };
    },
    'admin.import.save': function (p) { db.importOn = !!p.enabled; return handlers['admin.import'](); },
    'admin.features': function () {
      var on = db.featuresOn || {};
      return { jdExport: { key: 'jdExport', name: 'ส่งออกรายการ JD', enabled: !!on.jdExport, exports: 0, orgs: 0, formats: {}, topPresets: [] },
        orgChart: { key: 'orgChart', name: 'ผังองค์กร', enabled: !!on.orgChart, orgsConfirmed: 0, planned: 0 } };
    },
    'admin.features.save': function (p) { db.featuresOn = db.featuresOn || {}; db.featuresOn[p.key] = !!p.enabled; return handlers['admin.features'](); },
    'jd.import.quota': function () { return { enabled: true, perDay: 5, left: Math.max(0, 5 - (db.importsToday || 0)), maxChars: 15000 }; },
    'jd.import.read': function (p) {
      if (String(p.text || '').replace(/\s/g, '').length < 40) throw fail('BAD_VALUE', 'ข้อความสั้นเกินไป วาง JD ทั้งฉบับ หรือเลือกไฟล์ Word อีกครั้ง');
      if ((db.importsToday || 0) >= 5) throw fail('LIMITED', 'วันนี้นำเข้า JD ครบ 5 ครั้งแล้ว ตอบคำถามเองได้เลย หรือนำเข้าใหม่พรุ่งนี้');
      db.importsToday = (db.importsToday || 0) + 1;
      var row = newIds({ id: 'pos_' + Date.now(), status: 'draft', paidTier: '' });
      row.answers = JSON.parse(JSON.stringify(DEMO_IMPORT.answers)); row.skipped = [];
      row.title = row.answers.position_title; row.department = row.answers.department; row.updated_at = now(); row.answerLang = 'th';
      if (p.jdLang) row.jdLang = p.jdLang;
      row.imported = { at: now(), source: p.source, fileName: p.fileName || '', cut: false, items: JSON.parse(JSON.stringify(DEMO_IMPORT.items)),
        competencies: DEMO_IMPORT.competencies, traits: DEMO_IMPORT.traits };
      db.positions.push(row);
      return { position: view(row), counts: { ok: 4, check: 3, miss: 7 }, left: 5 - db.importsToday, cut: false };
    },
    'positions.save': function (p) {
      var row = p.id ? pos(p.id) : null;
      if (!row) { row = newIds({ id: 'pos_' + Date.now(), status: 'draft', paidTier: '' }); db.positions.push(row); }
      row.answers = p.answers || {}; row.skipped = p.skipped || [];
      if (p.import && row.imported) Object.keys(p.import).forEach(function (k) { var it = row.imported.items[k]; if (it && p.import[k] === 'reviewed') it.reviewed = now(); });
      if (p.jdLang) row.jdLang = p.jdLang;
      if (p.answerLang) row.answerLang = p.answerLang;
      var oldTitle = row.title;
      row.title = row.answers.position_title || ''; row.department = row.answers.department || ''; row.updated_at = now();
      {
        linkBoss(row, p.reportsToId);
        if (row.title && okey(oldTitle) !== okey(row.title)) linkWaiting(row);
      }
      return Object.assign(view(row), { boss: bossView(row) });
    },
    // Demo copy of JdExport.js (fewer fields; same shapes)
    'jd.export.options': function () {
      var briefCount = db.positions.filter(function (x) { return lastTier(x.id) === 'bronze'; }).length;
      return { max: 300, briefCount: briefCount, jds: db.positions.filter(function (x) { return vers(x.id).length && lastTier(x.id) !== 'bronze'; }).map(function (x) {
        var v = vers(x.id).slice(-1)[0];
        return { id: x.id, code: x.code || '', title: x.title, department: x.department || '', tier: v.tier, version: v.version, updated: String(v.created_at).slice(0, 10), lang: (v.jd && v.jd.lang) === 'en' ? 'en' : 'th',
          languages: trLanguages(x.id) };
      }), groups: [{ id: 'id', name: 'ข้อมูลประจำตำแหน่ง' }, { id: 'core', name: 'เนื้อหาหลัก' }, { id: 'profile', name: 'ผลงานและคุณสมบัติ' }, { id: 'blueprint', name: 'ขอบเขตและการประเมินค่างาน' }],
      fields: DEMO_EXPORT.map(function (f) { return { key: f[0], label: f[1], label_en: f[2], group: f[3], tier: f[4] }; }),
      presets: [{ id: 'register', name: 'ทะเบียนตำแหน่ง', desc: 'รหัส ชื่อ หน่วยงาน รายงานต่อ', fields: ['code', 'title', 'department', 'reports_to', 'tier'] },
        { id: 'recruit', name: 'สำหรับสรรหา', desc: 'วัตถุประสงค์ หน้าที่ คุณสมบัติ', fields: ['code', 'title', 'department', 'purpose', 'responsibilities', 'qualifications'] },
        { id: 'evaluation', name: 'ประเมินค่างาน / โครงสร้างเงินเดือน', desc: 'ขอบเขต อำนาจตัดสินใจ', fields: ['code', 'title', 'scope', 'decision'] },
        { id: 'all', name: 'ทั้งหมด', desc: 'ทุกข้อมูลที่มี', fields: DEMO_EXPORT.map(function (f) { return f[0]; }) }] };
    },
    'jd.export.preview': function (p) {
      var F = {}; DEMO_EXPORT.forEach(function (f) { F[f[0]] = f; });
      var rank = { bronze: 0, silver: 1, gold: 2 }, en = p.lang === 'en';
      var text = function (v) {
        if (Array.isArray(v)) return v.map(function (x) { return '• ' + (typeof x === 'string' ? x : Object.keys(x).map(function (k) { return x[k]; }).filter(Boolean)[0] || ''); }).join('\n');
        if (v && typeof v === 'object') return Object.keys(v).map(function (k) { return k + ': ' + [].concat(v[k]).join(', '); }).join('\n');
        return v ? String(v) : '';
      };
      var rows = p.positionIds.map(function (id) {   // the translation in the report language when it matches the newest Rev.
        var x = pos(id), v = vers(id).slice(-1)[0], L = en ? 'en' : 'th', t = (v.jd.lang || 'th') !== L ? trCur(id, L) : null;
        if (t && t.version === v.version) v = Object.assign({}, v, { jd: t.jd, translated: true });
        return { p: x, v: v, stale: !!t && !v.translated };
      });
      var main = { name: en ? 'JD List' : 'รายการ JD', header: p.fields.map(function (k) { return F[k][en ? 2 : 1]; }), rows: rows.map(function (r) {
        return p.fields.map(function (k) {
          var f = F[k];
          if (rank[r.v.tier] < rank[f[4]]) return null;
          if (f[5]) return text((r.v.jd.sections || {})[f[5]]);
          return { code: r.p.code || '', rev: ui.rev(r.v.version, r.v.jd.lang), title: r.v.translated ? r.v.jd.title || r.p.title : r.p.title, department: r.p.department || '', reports_to: (r.p.answers || {}).reports_to || '', tier: { bronze: 'Role Brief', silver: 'Role Profile', gold: 'Role Blueprint' }[r.v.tier] }[k];
        });
      }) };
      var sheets = [main];
      if (p.sheets && p.sheets.kpi) sheets.push({ name: 'KPI', header: ['รหัส JD', 'ตำแหน่ง', 'ตัวชี้วัด', 'เป้าหมาย'], rows: [].concat.apply([], rows.filter(function (r) { return rank[r.v.tier] >= 1; }).map(function (r) {
        return ((r.v.jd.sections || {}).key_indicators || []).map(function (k) { return [r.p.code || '', r.p.title, k.indicator || '', k.suggested_target || '']; }); })) });
      if (p.sheets && p.sheets.structure) sheets.push({ name: 'โครงสร้าง', header: ['รหัส JD', 'ตำแหน่ง', 'หน่วยงาน', 'รายงานต่อ', 'สถานะ'], rows: rows.map(function (r) { return [r.p.code || '', r.p.title, r.p.department || '', (r.p.answers || {}).reports_to || '', 'มี JD']; })
        .concat([['', 'กรรมการผู้จัดการ', '', '', 'ยังไม่มี JD']]) });
      return { sheets: sheets, locked: main.rows.reduce(function (n, r) { return n + r.filter(function (c) { return c === null; }).length; }, 0), lockedText: en ? 'Upgrade to view' : 'อัปเกรดเพื่อดู',
        fileName: 'รายการ-JD_' + new Date().toISOString().slice(0, 10), jdCount: rows.length,
        notes: rows.map(function (r, i) {   // same shape as JdExport.notes_
          var locked = [], empty = [], jl = (r.v.jd && r.v.jd.lang) === 'en' ? 'en' : 'th';
          p.fields.forEach(function (k, j) { var c = main.rows[i][j]; if (c === null) locked.push(F[k][1]); else if (!String(c || '').trim()) empty.push(F[k][1]); });
          return { id: r.p.id, code: r.p.code || '', title: r.p.title, tier: r.v.tier, lang: jl, otherLang: jl !== (en ? 'en' : 'th'), stale: r.stale, locked: locked, empty: empty };
        }).filter(function (x) { return x.otherLang || x.locked.length || x.empty.length; }) };
    },
    'jd.export.xlsx': function () { throw fail('DEMO', 'โหมดตัวอย่างสร้างไฟล์ Excel ไม่ได้ ลองเลือก CSV หรือเข้าสู่ระบบจริง'); },
    'jd.export.log': function () { return { logged: true }; },
    'jd.export.translateQuote': function (p) {
      var L = p.lang === 'en' ? 'en' : 'th', items = [];
      (p.positionIds || []).forEach(function (id) {
        var v = vers(id).slice(-1)[0];
        if (!v || (v.jd.lang || 'th') === L) return;
        var q = trQuote(id, L);
        if (q.mode !== 'current') items.push({ id: id, mode: q.mode, credits: q.credits, version: q.version });
      });
      return { items: items, count: items.length, credits: Math.round(items.reduce(function (n, x) { return n + x.credits; }, 0) * 10) / 10, balance: balance() };
    },
    // ---- org chart (demo copy of OrgStructure.structure/save; docs/DESIGN-org-structure.md 7) ----
    'org.structure': function () { return orgStructure(); },
    'org.structure.save': function (p) {
      var real = {}; db.positions.forEach(function (x) { real[x.id] = x; });
      var planned = {}; (db.planned || []).forEach(function (x) { planned[x.id] = x; });
      var map = {};
      (p.added || []).forEach(function (a, i) {
        var t = String(a.title || '').trim();
        if (!t) throw fail('BAD_VALUE', 'ใส่ชื่อตำแหน่งที่เพิ่มให้ครบ');
        map[a.tempId] = 'pl_' + Date.now() + '_' + i;
      });
      var parentOf = {};
      var all = (p.rows || []).concat((p.added || []).map(function (a) { return Object.assign({}, a, { id: map[a.tempId] }); }));
      all.forEach(function (r) { parentOf[r.id] = r.top ? '' : (map[r.parentId] || r.parentId || ''); });
      Object.keys(parentOf).forEach(function (id) {
        var seen = {}, cur = id;
        while (cur) { if (seen[cur]) throw fail('ORG_CYCLE', 'สายบังคับบัญชาวนกลับมาที่เดิม ตรวจช่อง "รายงานต่อ" อีกครั้ง'); seen[cur] = 1; cur = parentOf[cur]; }
      });
      db.planned = db.planned || [];
      all.forEach(function (r) {
        var row = real[r.id] || planned[r.id];
        if (!row) { row = { id: r.id, title: String(r.title).trim() }; db.planned.push(row); }
        row.parentId = parentOf[r.id]; row.parentStatus = r.top ? 'top' : row.parentId ? 'confirmed' : '';
        row.headcount = r.headcount === '' || r.headcount == null ? '' : Math.max(0, Math.floor(Number(r.headcount) || 0));
        row.level = String(r.level || '').trim().slice(0, 60); row.departmentId = r.departmentId || '';
        if (r.hidden !== undefined) row.chartHidden = !!r.hidden;
      });
      return orgStructure();
    },
    'org.planned.delete': function (p) {
      if (orgRows().some(function (x) { return x.parentId === p.id; })) throw fail('HAS_CHILDREN', 'มีตำแหน่งที่รายงานต่อกล่องนี้ ย้ายไปหาหัวหน้าคนอื่นก่อน');
      db.planned = (db.planned || []).filter(function (x) { return x.id !== p.id; });
      return orgStructure();
    },
    'org.planned.start': function (p) {
      var pl = (db.planned || []).filter(function (x) { return x.id === p.id; })[0];
      if (!pl) throw fail('NOT_FOUND', 'ไม่พบตำแหน่งนี้');
      var d = (db.departments || []).filter(function (x) { return x.id === pl.departmentId; })[0];
      var row = newIds({ id: 'pos_' + Date.now(), status: 'draft', paidTier: '', answers: { position_title: pl.title, department: d ? d.name : '' }, skipped: [],
        title: pl.title, department: d ? d.name : '', updated_at: now(), answerLang: 'th', jdLang: db.org.jd_lang || 'th' });
      ['parentId', 'parentStatus', 'headcount', 'level', 'departmentId'].forEach(function (k) { row[k] = pl[k]; });
      db.positions.push(row);
      db.planned = db.planned.filter(function (x) { return x !== pl; });
      orgRows().forEach(function (x) { if (x.parentId === pl.id) x.parentId = row.id; });
      return { id: row.id };
    },
    'org.departments.save': function (p) {
      orgDepts();
      var D = db.departments;
      (p.items || []).forEach(function (it) {
        var d = D.filter(function (x) { return x.id === it.id; })[0];
        if (!d) return;
        if (String(it.name || '').trim()) d.name = String(it.name).trim();
        if (ORG_COLORS.indexOf(it.color) >= 0) d.color = it.color;
      });
      (p.confirm || []).forEach(function (id) { D.forEach(function (d) { if (d.id === id) d.confirmed = true; }); });
      (p.split || []).forEach(function (s) {
        var d = D.filter(function (x) { return x.id === s.id; })[0];
        if (!d) return;
        d.aliases = d.aliases.filter(function (a) { return a !== s.alias; });
        var nd = { id: 'dep_' + Date.now() + D.length, name: s.alias, color: ORG_COLORS[D.length % ORG_COLORS.length], aliases: [], confirmed: true };
        D.push(nd);
        db.positions.forEach(function (x) { if (x.departmentId === d.id && String(x.department || '').trim() === s.alias) x.departmentId = nd.id; });
      });
      return orgStructure();
    },
    'org.structure.xlsx': function () { throw fail('DEMO', 'โหมดตัวอย่างสร้างไฟล์ Excel ไม่ได้ ลอง PDF หรือ PNG หรือเข้าสู่ระบบจริง'); },
    'org.planned.add': function (p) {
      var x = pos(p.positionId), title = String(p.title || rtOf(x)).trim();
      if (!title) throw fail('BAD_VALUE', 'ใส่ชื่อตำแหน่งหัวหน้าก่อน');
      var same = orgRows().filter(function (y) { return y.id !== x.id && okey(y.title) === okey(title); })[0];
      if (same) throw fail('BAD_VALUE', 'มีตำแหน่ง "' + same.title + '" ในบริษัทแล้ว เลือกจากรายการได้เลย');
      var box = { id: 'pos_planned_' + Date.now(), title: title, parentStatus: '', parentId: '', headcount: '', level: '', departmentId: x.departmentId || '' };
      orgRows(); db.planned.push(box);
      x.parentId = box.id; x.parentStatus = 'confirmed';
      var n = linkWaiting(box);
      return { box: { id: box.id, title: title }, boss: bossView(x), linked: n };
    },
    'org.options': function (p) {
      var names = [];
      db.positions.forEach(function (x) { var d = String(x.department || '').trim(); if (d && names.indexOf(d) < 0) names.push(d); });
      return { departments: names.map(function (n, i) { return { id: 'dep_' + i, name: n }; }),
        positions: db.positions.filter(function (x) { return x.id !== p.positionId && x.title; }).map(function (x) { return { id: x.id, title: x.title, code: x.code || '', planned: false }; })
          .concat(orgRows().filter(function (x) { return db.positions.indexOf(x) < 0; }).map(function (x) { return { id: x.id, title: x.title, code: '', planned: true }; })) };
    },
    'positions.delete': function (p) { db.positions = db.positions.filter(function (x) { return x.id !== p.id; }); return { deleted: true }; },
    'jd.quote': function (p) {
      var left = unreviewed(pos(p.positionId));
      if (left.length) return { tier: p.tier, credits: 0, blocked: true, code: 'IMPORT_UNCONFIRMED', unconfirmed: left, reason: 'ทบทวนคำตอบที่เติมจาก JD เดิมให้ครบก่อน เหลือ ' + left.length + ' ข้อ: ' + left.join(', ') };
      return price(pos(p.positionId), p.tier);
    },
    'jd.translate': function (p) { return Object.assign(handlers['jd.translation.make'](p), { translation: true }); },
    'jd.translation.quote': function (p) { pos(p.positionId); return trQuote(p.positionId, p.lang === 'en' ? 'en' : 'th'); },   // a Brief too, 1 credit (owner 2026-12-12)
    'jd.translation.make': function (p) {
      var row = pos(p.positionId);
      var lang = p.lang === 'en' ? 'en' : 'th';
      var last = vers(row.id).slice(-1)[0];
      if (last && p.version && Number(p.version) !== last.version) throw fail('STALE_VERSION', 'มีการแก้ JD นี้จากที่อื่นแล้ว กรุณาโหลดหน้าใหม่');
      var q = trQuote(row.id, lang);
      if (q.mode === 'current') throw fail('ALREADY_CURRENT', q.reason);
      if (q.credits > balance()) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: q.credits, balance: balance() });
      if (q.credits) db.ledger.push({ action: q.mode === 'new' ? 'jd_translate' : 'jd_translate_update', amount: -q.credits, note: row.code + ' · ' + ui.rev(last.version, lang), at: now() });
      var t = trMake(row.id, lang, last, trJd(last, lang), q.sections, q.credits, q.mode === 'new' ? 'แปลทั้งฉบับ' : q.mode === 'bump' ? 'เลื่อนตาม ' + ui.rev(last.version, last.jd.lang) : 'แปล ' + q.sections.length + ' หมวดที่เปลี่ยน');
      return { version: last.version, lang: lang, jd: briefView(t.jd, last.tier, row.answers), charged: q.credits, credits: me().credits, quote: q };
    },
    'jd.master.switch': function (p) {
      var row = pos(p.positionId);
      var lang = p.lang === 'en' ? 'en' : 'th';
      var last = vers(row.id).slice(-1)[0];
      if (!last) throw fail('NOT_FOUND', 'ยังไม่มี JD ของตำแหน่งนี้');
      if (last.tier === 'bronze') throw briefLocked('ตั้งฉบับแปลเป็นต้นฉบับ');
      var old = last.jd.lang || 'th';
      if (lang === old) throw fail('SAME_LANG', 'ภาษานี้เป็นต้นฉบับอยู่แล้ว');
      var t = trCur(row.id, lang);
      if (!t) throw fail('NOT_FOUND', 'ยังไม่มีฉบับแปล');
      if (t.version !== last.version) throw fail('TRANSLATION_STALE', ui.rev(t.version, lang) + ' ยังไม่ตรงกับ ' + ui.rev(last.version, old) + ' อัปเดตฉบับแปลก่อนแล้วจึงตั้งเป็นต้นฉบับได้');
      var jd = JSON.parse(JSON.stringify(t.jd));
      jd.meta = Object.assign({}, jd.meta, { master_from: { version: last.version, lang: old } });
      delete jd.meta.translation_of;
      var n = addVersion(row.id, last.tier, jd, true);
      var nv = vers(row.id).slice(-1)[0];
      trMake(row.id, old, nv, JSON.parse(JSON.stringify(last.jd)), [], 0, 'ต้นฉบับเดิม ' + ui.rev(last.version, old));
      row.jdLang = lang;
      return { version: n, lang: lang, jd: jd };
    },
    'jd.generate': function (p) {
      var row = pos(p.positionId);
      // ?demobusy=1: the first two tries wait in line, to see the queue
      if (/[?&]demobusy=1/.test(location.search) && (db._busy = (db._busy || 0) + 1) < 3) throw fail('BUSY', 'ตอนนี้มีคนสร้าง JD พร้อมกันหลายคน ระบบจะลองให้อีกครั้งเอง');
      if (unreviewed(row).length) throw fail('IMPORT_UNCONFIRMED', 'ทบทวนคำตอบที่เติมจาก JD เดิมให้ครบก่อน');
      if (row.imported) Object.keys(row.imported.items).forEach(function (k) { delete row.imported.items[k].quote; });
      var pr = price(row, p.tier);
      if (pr.blocked) throw fail('BRONZE_LIMIT', pr.reason);
      if (pr.credits > balance()) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: pr.credits, balance: balance() });
      if (pr.credits) db.ledger.push({ action: 'jd_' + p.tier, amount: -pr.credits, note: row.title + ' · ' + p.tier, at: now() });
      db.gens.push({ positionId: row.id, tier: p.tier, charged: pr.credits, at: now() });
      var jd = buildJd(row, p.tier);
      var prev = vers(row.id).slice(-1)[0];
      jd.lang = prev ? (prev.jd.lang || 'th') : (row.jdLang || db.org.jd_lang || 'th');   // demo text stays Thai; labels follow the language
      // Upgrade: existing sections stay exactly as they are; summary sections get extra items.
      var last = vers(row.id).slice(-1)[0];
      var upgraded = !!(last && RANK[p.tier] > RANK[last.tier]);
      if (upgraded) {
        last.jd.order.forEach(function (k) {
          if (APPEND_KEYS.indexOf(k) >= 0) jd.sections[k] = last.jd.sections[k].concat(['(ข้อเพิ่มสำหรับหมวดใหม่ · โหมดตัวอย่าง)']);
          else jd.sections[k] = last.jd.sections[k];
        });
        jd.meta = Object.assign({}, jd.meta, { upgraded_from: last.tier });
      }
      var listed = 0;
      ['key_responsibilities_input', 'expected_outputs_input', 'success_indicators_input', 'qualification_input'].forEach(function (k) { var v = (row.answers || {})[k]; if (Array.isArray(v)) listed += v.length; });
      jd.meta = Object.assign({}, jd.meta, { coverage: { items: listed, filled: 0, missing: [] } });
      var version = addVersion(row.id, p.tier, jd);
      if (p.tier !== 'bronze' && (!row.paidTier || RANK[p.tier] > RANK[row.paidTier])) row.paidTier = p.tier;
      return { version: version, jd: briefView(jd, p.tier, row.answers), charged: pr.credits, upgraded: upgraded, credits: me().credits };
    },
    'jd.get': function (p) {
      var vs = vers(p.positionId);
      var v = p.version ? vs.filter(function (x) { return x.version === Number(p.version); })[0] : vs[vs.length - 1];
      if (!v) throw fail('NOT_FOUND', 'ยังไม่มี JD');
      var newest = vs[vs.length - 1];
      var master = newest.jd.lang || 'th';
      var languages = trLanguages(p.positionId);
      if (p.lang && p.lang !== master) {
        var rows = trRows(p.positionId, p.lang);
        var t = p.version ? rows.filter(function (x) { return x.version === Number(p.version); }).pop() : rows[rows.length - 1];
        if (!t) throw fail('NOT_FOUND', 'ยังไม่มีฉบับ' + (p.lang === 'en' ? 'ภาษาอังกฤษ' : 'ภาษาไทย'));
        return { version: t.version, tier: t.jd.tier || v.tier, jd: briefView(t.jd, t.jd.tier || v.tier, pos(p.positionId).answers), lang: p.lang, master: master, translation: true, stale: t.version < newest.version,
          translatedAt: t.created_at, latestVersion: newest.version, latestLang: master, languages: languages,
          code: pos(p.positionId).code || '', refNo: pos(p.positionId).refNo || '' };
      }
      var used = (db.edits || []).filter(function (e) { return e.positionId === p.positionId; }).length;
      return { version: v.version, tier: v.tier, jd: briefView(v.jd, v.tier, pos(p.positionId).answers), created_at: v.created_at, versions: vs.length, latest: v === vs[vs.length - 1], latestLang: master,
        lang: v.jd.lang || 'th', master: master, translation: false, languages: languages,
        code: pos(p.positionId).code || '', refNo: pos(p.positionId).refNo || '', changedSections: [],
        freeAiEdits: Math.max(0, 3 - used), editCosts: { item: 0.2, section: 0.5 }, competencyStatus: competencyStatus(v.jd) };
    },
    'jd.edit.saveMany': function (p) {
      var vs = vers(p.positionId);
      var last = vs[vs.length - 1];
      if (last.tier === 'bronze') throw briefLocked('แก้');
      if (Number(p.version) !== last.version) throw fail('STALE_VERSION', 'มีการแก้ JD นี้จากที่อื่นแล้ว กรุณาโหลดหน้าใหม่');
      var keys = Object.keys(p.changes || {});
      if (!keys.length) throw fail('NEED_INPUT', 'ยังไม่มีอะไรเปลี่ยน');
      var jd = JSON.parse(JSON.stringify(last.jd));
      keys.forEach(function (k) { jd.sections[k] = p.changes[k]; });
      var titles = keys.map(function (k) { var s = D.questions.sections.filter(function (x) { return x.key === k; })[0]; return s ? s.title : k; });
      jd.meta = Object.assign({}, jd.meta, { edit_note: 'แก้เอง: ' + titles.join(', ') });
      delete jd.meta.restored_from;
      return { version: addVersion(p.positionId, last.tier, jd), tier: last.tier, jd: jd };
    },
    'jd.edit.save': function (p) {
      var vs = db.versions.filter(function (v) { return v.positionId === p.positionId; });
      var last = vs[vs.length - 1];
      if (last.tier === 'bronze') throw briefLocked('แก้');
      if (Number(p.version) !== last.version) throw fail('STALE_VERSION', 'มีการแก้ JD นี้จากที่อื่นแล้ว กรุณาโหลดหน้าใหม่');
      var jd = JSON.parse(JSON.stringify(last.jd));
      jd.sections[p.sectionKey] = p.value;
      jd.meta = Object.assign({}, jd.meta, { edit_note: p.note || 'แก้ด้วยตัวเอง' });
      delete jd.meta.restored_from;
      return { version: addVersion(p.positionId, last.tier, jd), jd: jd };
    },
    // demo copy of JdEdit.header / OrgStructure.syncJd (owner 2026-12-12: department and reports-to only; a Brief stays read-only)
    'jd.header.save': function (p) {
      var x = pos(p.positionId), vs = vers(x.id), last = vs[vs.length - 1];
      if (!last) throw fail('NOT_FOUND', 'ยังไม่มี JD ของตำแหน่งนี้');
      if (last.tier === 'bronze') throw briefLocked('แก้');
      if (p.version && Number(p.version) !== last.version) throw fail('STALE_VERSION', 'มีการแก้ JD นี้จากที่อื่นแล้ว กรุณาโหลดหน้าใหม่');
      var jd = JSON.parse(JSON.stringify(last.jd)), a = x.answers || (x.answers = {});
      var oldRt = a.reports_to;
      if (p.department !== undefined) { jd.department = String(p.department).trim(); a.department = jd.department; x.department = jd.department; if (p.departmentId) x.departmentId = p.departmentId; else delete x.departmentId; }
      if (p.reportsTo !== undefined) {
        jd.reports_to = String(p.reportsTo).trim(); a.reports_to = jd.reports_to;
        if (p.reportsToId) { x.parentId = p.reportsToId; x.parentStatus = 'confirmed'; }
        else if (okey(oldRt) !== okey(a.reports_to)) { x.parentStatus = ''; linkBoss(x); }
      }
      jd.meta = Object.assign({}, jd.meta, { edit_note: 'แก้หน่วยงาน / รายงานต่อ' });
      var same = jd.department === last.jd.department && jd.reports_to === last.jd.reports_to;
      return { version: same ? last.version : addVersion(x.id, last.tier, jd), tier: last.tier, jd: jd };
    },
    'org.structure.syncJd': function (p) {
      var st = orgStructure(), by = {}, out = { items: [], briefs: 0, updated: 0 };
      st.positions.forEach(function (r) { by[r.id] = r; });
      (p.ids || []).forEach(function (id) {
        var r = by[id], vs = vers(id), last = vs[vs.length - 1];
        if (!r || !last) return;
        var want = {}, boss = r.parentId && by[r.parentId], dep = (db.departments || []).filter(function (d) { return d.id === r.departmentId; })[0];
        if (boss && r.parentStatus !== 'top' && okey(boss.title) !== okey(last.jd.reports_to)) want.reports_to = boss.title;
        if (dep && orgKey(dep.name) !== orgKey(last.jd.department)) want.department = dep.name;
        if (!Object.keys(want).length) return;
        if (last.tier === 'bronze') { out.briefs++; return; }
        out.items.push({ id: id, title: r.title, code: r.code, from: { department: last.jd.department || '', reports_to: last.jd.reports_to || '' }, to: want });
        if (p.dryRun !== false) return;
        var jd = Object.assign(JSON.parse(JSON.stringify(last.jd)), want);
        jd.meta = Object.assign({}, jd.meta, { edit_note: 'แก้ให้ตรงกับผังองค์กร' });
        addVersion(id, last.tier, jd);
        var x = pos(id); x.answers = Object.assign({}, x.answers, want); if (want.department) x.department = want.department;
        out.updated++;
      });
      return out;
    },
    // Demo of the soft-launch queue and company-wide requests (admin tabs).
    'admin.waitlist': function () { return demoQueue(); },
    'admin.waitlist.config': function (p) {
      var q = db.queue || (db.queue = demoQueueState());
      if (p.mode) q.mode = p.mode === 'waitlist' ? 'waitlist' : 'open';
      if (p.dailyQuota !== undefined) q.dailyQuota = Math.max(0, Math.floor(Number(p.dailyQuota) || 0));
      if (p.startDate !== undefined) q.startDate = String(p.startDate || '');
      if (p.admitHour !== undefined) q.admitHour = Number(p.admitHour);
      return demoQueue();
    },
    'admin.waitlist.admit': function (p) {
      var q = db.queue || (db.queue = demoQueueState());
      q.rows.forEach(function (r) { if ((p.ids || []).indexOf(r.id) >= 0 && r.status === 'waiting') { r.status = 'admitted'; r.admitted_by = 'admin'; r.admitted_at = now(); } });
      return demoQueue();
    },
    'admin.waitlist.reminder': function (p) { db.reminderOn = !!p.enabled; return demoQueue(); },
    'admin.waitlist.reminderPreview': function () { return { subject: 'สิทธิ์เข้าใช้ Role Intelligence ของคุณยังรออยู่', html: '<p style="font-family:sans-serif">(โหมดตัวอย่าง: ข้อความจริงดูได้บนระบบจริง)</p>', text: '' }; },
    'admin.waitlist.remove': function (p) { var q = db.queue || (db.queue = demoQueueState()); q.rows = q.rows.filter(function (r) { return r.id !== p.id; }); return demoQueue(); },
    'inquiry.fromApp': function (p) { if (!String(p.company || '').trim() || !String(p.name || '').trim()) throw fail('NEED_INPUT', 'กรอกชื่อและบริษัท'); return { received: true }; },
    'admin.inquiries': function () { return demoInquiries(); },
    'admin.inquiry.update': function (p) { demoInquiries().rows.forEach(function (r) { if (r.id === p.id && p.status) r.status = p.status; }); return demoInquiries(); },
    // Demo of the consistency check: a fixed example result (the real one comes from AI reading the whole JD).
    'jd.quality': function (p) {
      var vs = db.versions.filter(function (v) { return v.positionId === p.positionId; });
      var v = p.version ? vs.filter(function (x) { return Number(x.version) === Number(p.version); })[0] : vs[vs.length - 1];
      if (!v) throw fail('NOT_FOUND', 'ยังไม่มี JD ของตำแหน่งนี้');
      if (v.tier === 'bronze') return { status: 'not_checked', issues: [], auto: false, brief: true };
      var m = v.jd.meta || {}, auto = !(m.edit_note || m.restored_from);
      db.checks = db.checks || {};
      var key = p.positionId + '/' + v.version;
      if (!db.checks[key] && !auto && !p.run) return { status: 'not_checked', issues: [], auto: auto };
      var has = function (k) { return (v.jd.order || []).indexOf(k) >= 0; };
      db.checks[key] = db.checks[key] || [
        { sections: ['key_indicators', 'key_responsibilities'].filter(has), problem: 'ตัวชี้วัดเรื่องอัตราการลาออก ไม่มีหน้าที่ในหมวดหน้าที่หลักที่ดูแลเรื่องการรักษาพนักงานโดยตรง', suggestion: 'เพิ่มหน้าที่ด้านการรักษาพนักงาน หรือปรับตัวชี้วัดให้ตรงกับหน้าที่ที่มี' },
        { sections: ['people_management_responsibility', 'job_evaluation_information_summary'].filter(has), problem: 'จำนวนลูกน้องในหมวดการบริหารคน กับข้อมูลประเมินค่างาน เขียนไม่ตรงกัน', suggestion: 'ยืนยันจำนวนลูกน้องโดยตรงที่ถูกต้อง แล้วแก้ให้ตรงกันทั้งสองหมวด' }
      ].filter(function (x) { return x.sections.length === 2; });
      return { status: 'done', issues: db.checks[key], checkedAt: now(), version: Number(v.version), auto: auto };
    },
    'jd.edit.reject': function () { return { ok: true }; },
    'jd.edit.ai': function (p) {
      if (lastTier(p.positionId) === 'bronze') throw briefLocked('แก้');
      if (!String(p.instruction || '').trim()) throw fail('NEED_INPUT', 'บอก AI ว่าอยากให้แก้อย่างไร');
      db.edits = db.edits || [];
      var used = db.edits.filter(function (e) { return e.positionId === p.positionId; }).length;
      var isItem = p.itemIndex !== undefined;
      var cost = used < 3 ? 0 : (isItem ? 0.2 : 0.5);
      if (cost > balance()) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: cost, balance: balance() });
      if (cost) db.ledger.push({ action: isItem ? 'ai_edit_item' : 'ai_edit_section', amount: -cost, note: p.sectionKey, at: now() });
      db.edits.push({ positionId: p.positionId });
      var vs = db.versions.filter(function (v) { return v.positionId === p.positionId; });
      var cur = vs[vs.length - 1].jd.sections[p.sectionKey];
      var target = isItem ? cur[p.itemIndex] : cur;
      var tweak = function (x) {
        if (typeof x === 'string') return x + ' (ปรับตาม: ' + p.instruction + ')';
        if (Array.isArray(x)) return x.map(tweak);
        var o = {}; Object.keys(x).forEach(function (k, i) { o[k] = i === 0 ? tweak(x[k]) : x[k]; }); return o;
      };
      return { proposal: tweak(target), scope: isItem ? 'item' : 'section', itemIndex: isItem ? p.itemIndex : null, charged: cost, freeLeft: Math.max(0, 3 - used - 1), credits: me().credits };
    },
    // ---- documents made from a JD (backend Outputs.js); every kind is on in demo mode ----
    'output.kinds': function (p) {
      var row = pos(p.positionId);
      var vs = vers(row.id);
      var v = p.version ? vs.filter(function (x) { return x.version === Number(p.version); })[0] : vs[vs.length - 1];
      if (!v) throw fail('NO_JD', 'ตำแหน่งนี้ยังไม่มี JD');
      var rank = { bronze: 0, silver: 1, gold: 2 };
      db.outputs = db.outputs || [];
      var jdLangs = trLanguages(row.id).map(function (l) {
        if (l.master) return { lang: v.jd.lang || 'th', master: true, ready: true, version: v.version };
        return { lang: l.lang, master: false, ready: trRows(row.id, l.lang).some(function (t) { return t.version === v.version; }), version: l.version };
      });
      return { jdVersion: v.version, jdTier: v.tier, jdLang: v.jd.lang || 'th', jdLangs: jdLangs, credits: me().credits,
        scale: demoMethodGet(v.jd.lang), weights: demoWeightsGet(),
        kinds: (window.RI_DEMO.outputs || []).filter(function (k) { return k.scope !== 'org'; }).map(function (k) {
          var can = rank[v.tier] >= rank[k.minTier];
          return { key: k.key, name: demoKindName(k), desc: k.desc, credits: k.credits, can: can, reason: can ? '' : 'ต้องเป็น JD ระดับ ' + (k.minTier === 'gold' ? 'Role Blueprint' : 'Role Profile') + ' ขึ้นไป',
            made: db.outputs.filter(function (o) { return o.kind === k.key && o.source.positionId === row.id; }).map(function (o) { return o.id; }) };
        }) };
    },
    'output.generate': function (p) {
      var k = demoKind(p.kind);
      if (k.scope === 'org') return demoOrgGenerate(k, p);
      var row = pos(p.positionId);
      var vs = vers(row.id);
      var v = p.version ? vs.filter(function (x) { return x.version === Number(p.version); })[0] : vs[vs.length - 1];
      if (balance() < k.credits) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: k.credits, balance: balance() });
      db.ledger.push({ action: 'out_' + k.key, amount: -k.credits, note: demoKindName(k) + ' · ' + row.title, at: now() });
      db.outputs = db.outputs || [];
      var srcLang = v.jd.lang || 'th';   // the translation of this very Rev. when the document is in its language
      if (p.lang && p.lang !== srcLang && trRows(row.id, p.lang).some(function (t) { return t.version === v.version; })) srcLang = p.lang;
      var o = { id: 'out' + (db.outputs.length + 1), kind: k.key, title: [row.code, row.title].filter(Boolean).join(' · '), source: { positionId: row.id, version: v.version, lang: srcLang },
        versions: [{ version: 1, lang: p.lang || 'th', note: 'สร้างจาก JD ' + ui.rev(v.version, srcLang), created_at: now(),
          content: { lang: p.lang || 'th', order: k.sections.map(function (x) { return x.key; }), sections: JSON.parse(JSON.stringify(k.sample)), meta: {} } }],
        aiUsed: 0, created_at: now() };
      if (k.methodKind === 'job_weights') {
        var jm = demoWeightsResolve(p.weights);
        if (p.weights && p.weights !== 'org') db.weights = Object.assign({}, db.weights || { version: 0 }, { mode: 'preset', preset: p.weights });
        o.method = jm; o.versions[0].content.meta = { method: jm };
        o.versions[0].content.sections.result = demoJobResult(o.versions[0].content.sections.factors, jm);
      } else if (k.methodKind) {
        var m = demoResolve(p.scale, p.lang);
        o.method = m;
        o.versions[0].content.meta = { method: m };
        o.versions[0].content.sections.scale = m.levels.map(function (l) { return { level: l.level, name: l.name, desc: l.desc }; });
      }
      db.outputs.push(o);
      return Object.assign(demoOutput(o), { charged: k.credits });
    },
    'output.sample': function (p) {
      var k = demoKind(p.kind);
      var c = { lang: 'th', order: k.sections.map(function (x) { return x.key; }), sections: JSON.parse(JSON.stringify(k.sample)), meta: {} };
      var o = { id: 'sample:' + k.key, kind: k.key, title: 'ตัวอย่าง', source: {}, versions: [{ version: 1, lang: 'th', content: c, created_at: now() }], aiUsed: 3, created_at: now() };
      if (k.methodKind === 'job_weights') { o.method = demoWeightsResolve('balanced'); c.meta = { method: o.method }; c.sections.result = demoJobResult(c.sections.factors, o.method); }
      var out = demoOutput(o);
      return Object.assign(out, { sample: true, latest: false, versions: [] });
    },
    'output.sampleDocx': function () { throw fail('DEMO', 'โหมดตัวอย่างดาวน์โหลดไฟล์ไม่ได้ · ลองบนระบบจริง'); },
    'admin.outputs.samples': function () { return { kinds: (window.RI_DEMO.outputs || []).filter(function (k) { return k.scope !== 'org'; }).map(function (k) { return { key: k.key, name: demoKindName(k), made: true, at: now(), current: true }; }) }; },
    'admin.outputs.sample.make': function () { return handlers['admin.outputs.samples'](); },
    'output.hub': function () {
      db.outputs = db.outputs || [];
      var org = handlers['output.orgKinds']();
      var lastOf = function (id) { var vs = vers(id); return vs[vs.length - 1]; };
      return { credits: me().credits,
        kinds: (window.RI_DEMO.outputs || []).filter(function (k) { return k.scope !== 'org'; }).map(function (k) {
          return { key: k.key, name: demoKindName(k), desc: k.desc, credits: k.credits, minTier: k.minTier, methodKind: k.methodKind || '',
            made: db.outputs.filter(function (o) { return o.kind === k.key; }).length, isNew: k.key === 'job_eval', hasSample: true };
        }),
        org: org.kinds.map(function (k) { k.isNew = k.key === 'grade_report'; return k; }),
        methods: { comp_scale: { label: (demoResolve('', 'th').label || {}).th, own: false, version: 0 }, job_weights: { label: demoWeightsResolve('').label.th, own: false, version: 0 } },
        positions: db.positions.filter(function (p) { return lastOf(p.id); }).map(function (p) { var v = lastOf(p.id); return { id: p.id, code: p.code, title: p.title, tier: v.tier, version: v.version, lang: v.jd.lang || 'th', updated_at: p.updated_at }; }).reverse(),
        documents: db.outputs.map(function (o) { return demoOutput(o).output; }).reverse() };
    },
    'output.orgKinds': function () {
      db.outputs = db.outputs || [];
      return { credits: me().credits, kinds: (window.RI_DEMO.outputs || []).filter(function (k) { return k.scope === 'org'; }).map(function (k) {
        var from = demoKind(k.from);
        return { key: k.key, name: demoKindName(k), desc: k.desc, credits: k.credits, from: k.from, fromName: demoKindName(from), cap: k.key === 'grade_report' ? 100 : 20,
          sources: db.outputs.filter(function (o) { return o.kind === k.from; }).map(function (o) {
            var last = o.versions[o.versions.length - 1];
            return { id: o.id, title: o.title, lang: last.lang, version: last.version, updated_at: last.created_at,
              positionId: (o.source || {}).positionId || '',
              positionTitle: (demoPos(o) || {}).title || '', code: (demoPos(o) || {}).code || '', department: ((demoPos(o) || {}).answers || {}).department || (demoPos(o) || {}).department || '',
              method: o.method ? { key: o.method.key, version: o.method.version || 0, label: o.method.label, levels: (o.method.levels || []).length } : null,
              group: o.method && o.method.factorVersion ? last.lang + '|' + o.method.factorVersion : null };
          }),
          weights: k.methodKind === 'job_weights' ? demoWeightsGet() : null,
          reports: db.outputs.filter(function (o) { return o.kind === k.key; }).map(function (o) { return demoOutput(o).output; }) };
      }) };
    },
    'method.get': function (p) { return p.kind === 'job_weights' ? demoWeightsGet() : demoMethodGet(p.lang); },
    'method.choose': function (p) {
      if (p.kind === 'job_weights') { db.weights = Object.assign({}, db.weights || { version: 0 }, { mode: 'preset', preset: p.preset }); return demoWeightsGet(); }
      db.scale = { mode: 'preset', preset: p.preset, levels: (db.scale || {}).levels || null, version: (db.scale || {}).version || 0 }; return demoMethodGet(); },
    'method.saveOwn': function (p) {
      if (p.kind === 'job_weights') {
        var sum = window.RI_DEMO.jobFactors.reduce(function (a, f) { return a + (Number((p.weights || {})[f.key]) || 0); }, 0);
        if (sum !== 100) throw fail('WEIGHTS_NOT_100', 'น้ำหนักรวมต้องเท่ากับ 100% (ตอนนี้ ' + sum + '%)');
        if (balance() < 1) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: 1, balance: balance() });
        db.ledger.push({ action: 'method_job_weights', amount: -1, note: 'ตั้งน้ำหนักประเมินค่างานของบริษัท', at: now() });
        db.weights = { mode: 'own', weights: p.weights, grades: p.grades, version: ((db.weights || {}).version || 0) + 1 };
        return Object.assign(demoWeightsGet(), { charged: 1, credits: me().credits });
      }
      if (!p.levels || p.levels.length < 3 || p.levels.length > 6) throw fail('BAD_VALUE', 'สเกลต้องมี 3–6 ระดับ');
      if (p.levels.some(function (l) { return !String(l.name || '').trim(); })) throw fail('BAD_VALUE', 'ใส่ชื่อให้ครบทุกระดับ');
      if (balance() < 1) throw fail('NOT_ENOUGH_CREDITS', 'เครดิตไม่พอ', { needed: 1, balance: balance() });
      db.ledger.push({ action: 'method_comp_scale', amount: -1, note: 'ตั้งสเกล Competency ของบริษัท', at: now() });
      db.scale = { mode: 'own', levels: p.levels, version: ((db.scale || {}).version || 0) + 1 };
      return Object.assign(demoMethodGet(), { charged: 1, credits: me().credits });
    },
    'output.list': function (p) {
      return (db.outputs || []).filter(function (o) { return !p || !p.positionId || o.source.positionId === p.positionId; }).map(function (o) { return demoOutput(o).output; });
    },
    'output.get': function (p) { return demoOutput(demoOut(p.id), p.version); },
    'output.save': function (p) {
      var o = demoOut(p.id), last = o.versions[o.versions.length - 1];
      if (p.version && Number(p.version) !== last.version) throw fail('STALE_VERSION', 'มีการแก้เอกสารนี้จากที่อื่นแล้ว กรุณาโหลดหน้าใหม่');
      var c = JSON.parse(JSON.stringify(last.content));
      var k = demoKind(o.kind);
      if (o.kind === 'appraisal' && p.sections && p.sections.split && Number(p.sections.split.custom_weight) > 0 &&
        !((p.sections.company_topics || c.sections.company_topics || []).some(function (t) { return t.scored && String(t.topic).trim(); }))) {
        throw fail('PART3_EMPTY', 'ส่วนที่ 3 มีสัดส่วน ' + p.sections.split.custom_weight + '% แต่ยังไม่มีหัวข้อเพิ่มเติมที่ให้คะแนน · เพิ่มหัวข้อ หรือตั้งส่วนที่ 3 เป็น 0%');
      }
      Object.keys(p.sections || {}).forEach(function (key) {
        var sec = k.sections.filter(function (x) { return x.key === key; })[0], v = p.sections[key];
        if (sec && sec.total) {   // same rule as the backend: weights of what counts (ticked "in the form") add up to the total
          var w = sec.schema.type === 'array' ? v.filter(function (it) { return !sec.pickField || it[sec.pickField]; }).map(function (it) { return Number(it[sec.weightField]) || 0; })
            : Object.keys(sec.schema.properties).map(function (pk) { return Number(v[pk]) || 0; });
          if (!w.length && sec.allowEmpty) { c.sections[key] = v; return; }
          if (!w.length) throw fail('WEIGHTS_EMPTY', sec.title.th + ' ต้องเลือกอย่างน้อย 1 ข้อ');
          var t = w.reduce(function (a, b) { return a + b; }, 0);
          if (t !== sec.total) throw fail('WEIGHTS_NOT_100', 'น้ำหนักใน "' + sec.title.th + '" รวมได้ ' + t + '% ต้องรวมเป็น ' + sec.total + '% ก่อนบันทึก');
        }
        c.sections[key] = v;
      });
      if (o.kind === 'job_eval' && o.method) {
        var F = window.RI_DEMO.jobFactors;
        c.sections.factors = F.map(function (f, i) { var it = c.sections.factors[i] || {}, lv = Math.max(1, Math.min(6, Number(it.level) || 1)); return { factor: f.name, level: lv, level_meaning: f.levels[lv - 1], reason: it.reason || '' }; });
        c.sections.result = demoJobResult(c.sections.factors, o.method);
      }
      o.versions.push({ version: last.version + 1, lang: c.lang, content: c, created_at: now(),
        note: p.note || 'แก้ไข: ' + Object.keys(p.sections || {}).map(function (key) { return k.sections.filter(function (x) { return x.key === key; })[0].title.th; }).join(', ') });
      return demoOutput(o);
    },
    'output.aiEdit': function (p) {
      var o = demoOut(p.id), last = o.versions[o.versions.length - 1];
      var cur = last.content.sections[p.sectionKey];
      var item = p.itemIndex !== undefined && p.itemIndex !== null && p.itemIndex !== '';
      var target = JSON.parse(JSON.stringify(item ? cur[p.itemIndex] : cur));
      var tweak = function (v) {
        if (typeof v === 'string') return v + ' (AI แก้ตามที่ขอ: ' + p.instruction + ')';
        if (Array.isArray(v)) return v.map(tweak);
        if (v && typeof v === 'object') { var out = {}; Object.keys(v).forEach(function (x) { out[x] = typeof v[x] === 'string' ? tweak(v[x]) : v[x]; }); return out; }
        return v;
      };
      var cost = o.aiUsed < 3 ? 0 : (item ? 0.2 : 0.5);
      o.aiUsed++;
      if (cost) db.ledger.push({ action: item ? 'ai_edit_item' : 'ai_edit_section', amount: -cost, note: o.title, at: now() });
      return { editId: 'e' + Date.now(), proposal: tweak(target), scope: item ? 'item' : 'section', itemIndex: item ? Number(p.itemIndex) : null, charged: cost,
        freeLeft: Math.max(0, 3 - o.aiUsed), credits: me().credits };
    },
    'output.reject': function () { return { ok: true }; },
    'output.remove': function (p) {
      var o = demoOut(p.id);
      db.outputs = db.outputs.filter(function (x) { return x.id !== o.id; });
      return { ok: true, files: 0, positionId: o.source.positionId || '', scope: demoKind(o.kind).scope || 'jd' };
    },
    'output.translate': function (p) {
      var o = demoOut(p.id), last = o.versions[o.versions.length - 1];
      if (last.lang === p.lang) throw fail('SAME_LANG', 'เอกสารนี้เป็นภาษานี้อยู่แล้ว');
      db.ledger.push({ action: 'out_translate', amount: -1, note: o.title, at: now() });
      var c = JSON.parse(JSON.stringify(last.content)); c.lang = p.lang;
      o.versions.push({ version: last.version + 1, lang: p.lang, content: c, created_at: now(), note: 'เปลี่ยนภาษาเป็น' + (p.lang === 'en' ? 'อังกฤษ' : 'ไทย') });
      return Object.assign(demoOutput(o), { charged: 1 });
    },
    'output.exportXlsx': function () { throw fail('DEMO', 'โหมดตัวอย่างดาวน์โหลดไฟล์ Excel ไม่ได้ ใช้ได้เมื่อเข้าสู่ระบบจริง'); },
    'output.exportDocx': function () { throw fail('DEMO', 'โหมดตัวอย่างดาวน์โหลดไฟล์ Word ไม่ได้ ใช้ได้เมื่อเชื่อมระบบจริง'); },
    'jd.exportDocx': function () { db.wordDone = true; throw fail('DEMO', 'โหมดตัวอย่างดาวน์โหลดไฟล์ Word ไม่ได้ ใช้ได้เมื่อเชื่อมระบบจริง'); },
    'credits.history': function () { return db.ledger.slice().reverse().map(function (r, i) { return { id: 'l' + i, action: r.action, amount: r.amount, note: r.note, created_at: r.at }; }); },
    'ai.settings.get': demoAiSettings,
    'ai.models.list': function (p) { return { provider: p.provider, models: demoCheck(Object.assign({ model: 'x' }, p)).models }; },
    'ai.connection.check': demoCheck,
    'ai.connection.save': function (p) {
      var r = demoCheck(p);
      if (!r.ok) return { saved: false, check: r };
      if ((p.apiKey || '').trim()) db.ai.keys[p.provider] = p.apiKey.trim();
      db.ai[p.role === 'fallback' ? 'fallback' : 'primary'] = { provider: p.provider, model: p.model, effort: p.effort || '' };
      return { saved: true, check: r, settings: demoAiSettings() };
    },
    'ai.routes.save': function (p) { db.ai.routes = p.routes || {}; return { saved: true, routes: db.ai.routes }; },

    // ---- admin (sample numbers; the demo has no other customers) ----
    'admin.overview': function () {
      return { days: 30, users: { total: 14, today: 1, week: 5, month: 14, period: 14, active: 8, suspended: 0 }, orgs: 14, positions: 23,
        jds: { total: 31, byTier: { bronze: 19, silver: 8, gold: 4 } }, credits: { given: 61, bought: 0, used: 34, outstanding: 57 + balance() },
        revenue: 0, aiCost: 342.18, margin: -342.18, unpricedModels: [],
        funnel: [{ step: 'signup', count: 14 }, { step: 'company', count: 11 }, { step: 'firstJd', count: 9 }, { step: 'paid', count: 0 }] };
    },
    'admin.aiCost': function () { return demoCost(); },
    'admin.prices.refresh': function () { db.pricesFetched = now(); return demoCost(); },
    'admin.orgs': function (p) {
      var q = String(p.q || '').toLowerCase();
      var st = bonusStatus();
      var rows = [{ id: db.org.id, name: db.org.name || '', business_type: db.org.business_type || '', created_at: now(),
        taxId: db.billing ? db.billing.taxId : '', legalName: db.billing ? db.billing.name : '', taxType: db.billing ? db.billing.type : '', taxDuplicate: st.duplicate, taxShared: st.duplicate,
        users: [{ id: 'usr_demo', email: (db.user || {}).email || 'demo@example.com', role: 'admin', status: 'active' }], balance: balance(),
        positions: db.positions.length, jds: db.positions.filter(function (x) { return db.versions.some(function (v) { return v.positionId === x.id; }); }).length, last_login_at: now(), briefExtra: freeBriefs().extra }]
        .concat((db.demoOrgs = db.demoOrgs || [
          { id: 'org_a', name: 'ร้านตัวอย่าง ก', business_type: 'ค้าปลีกเครื่องสำอาง', created_at: '2026-11-20T03:00:00Z', taxId: '0000000000019', legalName: 'บริษัท ตัวอย่าง ก จำกัด', taxType: 'company', taxShared: true, users: [{ id: 'u_a', email: 'hr@shop-a.example', role: 'owner', status: 'active', deleteRequestedAt: '2026-11-22T05:00:00Z', deleteReason: 'ปิดกิจการ' }], balance: 5, positions: 3, jds: 2, last_login_at: '2026-11-22T02:10:00Z' },
          { id: 'org_b', name: '', business_type: '', created_at: '2026-11-21T09:00:00Z', users: [{ id: 'u_b', email: 'owner@shop-b.example', role: 'owner', status: 'active' }], balance: 3, positions: 0, jds: 0, last_login_at: '2026-11-21T09:00:00Z' }]));
      rows = rows.filter(function (r) { return !q || r.name.toLowerCase().indexOf(q) >= 0 || String(r.taxId || '').indexOf(q) >= 0 || r.users.some(function (u) { return u.email.indexOf(q) >= 0; }); });
      return { total: rows.length, rows: rows };
    },
    'admin.briefs.grant': function (p) {
      var amount = Number(p.amount);
      if (!amount || amount !== Math.floor(amount) || amount < 1 || amount > 100) throw fail('BAD_VALUE', 'จำนวนสิทธิ์ต้องเป็นจำนวนเต็ม 1–100');
      if (String(p.reason || '').trim().length < 3) throw fail('BAD_VALUE', 'ใส่เหตุผลก่อน');
      if (p.orgId === db.org.id) { db.briefGranted = (db.briefGranted || 0) + amount; db.briefGrantAt = db.briefGrantAt || now(); persist(); var fb = freeBriefs(); return { orgId: p.orgId, briefLeft: fb.left, briefExtra: fb.extra }; }
      var o = (db.demoOrgs || []).filter(function (x) { return x.id === p.orgId; })[0];
      if (o) o.briefExtra = (o.briefExtra || 0) + amount;
      return { orgId: p.orgId, briefLeft: FREE + (o ? o.briefExtra : amount), briefExtra: o ? o.briefExtra : amount };
    },
    'admin.org.ledger': function (p) {
      if (p.orgId === db.org.id) return db.ledger.slice().reverse().map(function (r) { return { action: r.action, amount: r.amount, note: r.note, created_at: r.at }; });
      return [{ action: 'signup_bonus', amount: 2, note: 'เครดิตฟรีเมื่อสมัคร', created_at: '2026-11-20T03:00:00Z' }];
    },
    'admin.credits.adjust': function (p) {
      var amount = Math.round(Number(p.amount) * 10) / 10;
      if (!amount || Math.abs(amount) > 1000) throw fail('BAD_VALUE', 'จำนวนเครดิตต้องไม่เป็น 0 และไม่เกิน 1,000');
      if (String(p.reason || '').trim().length < 3) throw fail('BAD_VALUE', 'ใส่เหตุผลก่อน');
      if (p.orgId === db.org.id) {
        if (amount < 0 && balance() + amount < 0) throw fail('BAD_VALUE', 'หักได้ไม่เกินที่เหลือ (' + balance() + ' เครดิต)');
        db.ledger.push({ action: amount > 0 ? 'admin_grant' : 'admin_deduct', amount: amount, note: p.reason, at: now() });
        return { orgId: p.orgId, balance: balance() };
      }
      var o = (db.demoOrgs || []).filter(function (x) { return x.id === p.orgId; })[0];
      if (!o) throw fail('NOT_FOUND', 'ไม่พบบริษัทนี้');
      if (amount < 0 && o.balance + amount < 0) throw fail('BAD_VALUE', 'หักได้ไม่เกินที่เหลือ (' + o.balance + ' เครดิต)');
      o.balance = Math.round((o.balance + amount) * 10) / 10;
      return { orgId: o.id, balance: o.balance };
    },
    'admin.dormant': function () { return demoDormant(); },
    'admin.outputs': function () { return demoOutputsAdmin(); },
    'admin.outputs.save': function (p) { db.outputsSwitch = { enabled: !!p.enabled, kinds: p.kinds || [] }; return demoOutputsAdmin(); },
    'admin.journey': function () { return demoJourney(); },
    'admin.journey.detail': function (p) {
      var r = demoJourney().rows.filter(function (x) { return x.email === p.email; })[0];
      if (!r) throw fail('NOT_FOUND', 'ไม่พบผู้ใช้นี้');
      var ev = [];
      var add = function (k, kind, text) { if (typeof r.steps[k] === 'string') ev.push({ at: r.steps[k], kind: kind, text: text }); };
      add('joined', 'queue', 'ลงชื่อรอคิว' + (r.company ? ' · ' + r.company : '')); add('admitted', 'queue', 'ถึงคิว (ระบบปล่อยตามรอบ) · ส่งอีเมลแจ้งแล้ว');
      add('code', 'signin', 'ขอรหัสเข้าสู่ระบบ' + (r.steps.signup ? '' : ' · ยังไม่ได้ใช้รหัส')); add('signup', 'signin', 'เข้าสู่ระบบสำเร็จ'); add('signup', 'signup', 'สมัครสมาชิก · ได้ 2 เครดิต');
      add('company', 'company', 'กรอกข้อมูลบริษัท'); add('competency', 'competency', 'บันทึก Core Competency 5 ข้อ (AI เสนอ)');
      add('firstJd', 'jd', 'สร้าง Role Brief JD-0001 · ผู้จัดการฝ่ายขาย · ฟรี'); add('feedback', 'feedback', 'ตอบแบบสอบถาม · ' + r.rating + ' ดาว · แนะนำ 9/10');
      ev.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      return { row: r, codeDays: 2, events: ev, positions: r.jds ? [{ title: 'JD-0001 · ผู้จัดการฝ่ายขาย', tier: r.tiers.silver ? 'silver' : 'bronze', revisions: r.tiers.silver ? 2 : 1, word: !!r.steps.word }] : [] };
    },
    'admin.reminders.set': function (p) { db.remind = Object.assign({}, db.remind, { enabled: !!p.enabled }); return demoDormant(); },
    'admin.reminders.run': function () {
      if (!(db.remind || {}).enabled) throw fail('REMINDERS_OFF', 'เปิดอีเมลเตือนก่อน แล้วค่อยกดส่ง');
      db.remind.sentB = true; db.remind.lastRun = now(); db.remind.lastResult = { sent: 1, errors: 0 };
      var d = demoDormant(); d.justSent = { sent: 1, errors: 0 }; return d;
    },
    'admin.org.positions': function (p) {
      if (p.orgId === db.org.id) return db.positions.filter(function (x) { return vers(x.id).length; }).map(function (x) { var v = vers(x.id); return { id: x.id, code: x.code || '', title: x.title || x.answers.position_title || '', tier: v[v.length - 1].tier, version: v.length }; });
      return [{ id: 'pos_hr', code: 'JD-0001', title: 'HR Manager', tier: 'gold', version: 1 }];
    },
    'admin.sample.set': function (p) {
      var x = db.positions.filter(function (q) { return q.id === p.positionId; })[0];
      var v = x ? vers(x.id) : [];
      var jd = v.length ? v[v.length - 1].jd : (D.sampleJd || null);
      db.sample = jd ? { title: jd.title || 'HR Manager', department: jd.department || '', reports_to: jd.reports_to || '', tier: v.length ? v[v.length - 1].tier : 'gold',
        order: jd.order || Object.keys(jd.sections || {}), sections: jd.sections || {}, from: { code: x ? x.code || '' : 'JD-0001', version: v.length || 1 }, set_at: now() } : null;
      if (!db.sample) throw fail('NOT_FOUND', 'โหมดตัวอย่างมีเฉพาะ JD ที่สร้างในเครื่องนี้');
      return demoDormant().sample;
    },
    'admin.sample.clear': function () { db.sample = null; return null; },
    'sample.get': function () { return db.sample ? { title: db.sample.title, department: db.sample.department, reports_to: db.sample.reports_to, tier: db.sample.tier, order: db.sample.order, sections: db.sample.sections } : null; },
    'user.unsubscribe': function (p) { if (String(p.token || '').length < 20) throw fail('BAD_LINK', 'ลิงก์ไม่ถูกต้อง'); return { unsubscribed: true }; },
    'admin.user.deletePreview': function (p) {
      var u = null, org = null;
      (db.demoOrgs || []).forEach(function (o) { o.users.forEach(function (x) { if (x.id === p.userId) { u = x; org = o; } }); });
      if (!u) throw fail('NOT_FOUND', 'ไม่พบผู้ใช้นี้ (อาจถูกลบไปแล้ว)');
      return { userId: u.id, email: u.email, orgName: org.name, wholeOrg: org.users.length === 1, otherUsers: org.users.length - 1,
        positions: org.positions || 0, versions: org.jds || 0, docs: Math.min(org.jds || 0, 2), competencies: 2, ordersRemoved: 0, paidKept: 0,
        balance: org.balance || 0, deleteRequestedAt: u.deleteRequestedAt || '', deleteReason: u.deleteReason || '' };
    },
    'admin.user.delete': function (p) {
      var found = null;
      (db.demoOrgs || []).forEach(function (o) { o.users.forEach(function (x) { if (x.id === p.userId) found = { o: o, u: x }; }); });
      if (!found) throw fail('NOT_FOUND', 'ไม่พบผู้ใช้นี้ (อาจถูกลบไปแล้ว)');
      if (String(p.confirmEmail || '').trim().toLowerCase() !== found.u.email) throw fail('BAD_VALUE', 'อีเมลที่พิมพ์ยืนยันไม่ตรงกับบัญชีนี้');
      found.o.users = found.o.users.filter(function (x) { return x !== found.u; });
      if (!found.o.users.length) db.demoOrgs = db.demoOrgs.filter(function (o) { return o !== found.o; });
      return { deleted: true, userId: p.userId, wholeOrg: !found.o.users.length, files: 0, filesFailed: 0, mailed: true, paidKept: 0, creditsClosed: 0 };
    },
    'admin.user.status': function (p) {
      var u = null;
      (db.demoOrgs || []).forEach(function (o) { o.users.forEach(function (x) { if (x.id === p.userId) u = x; }); });
      if (!u) throw fail('BAD_VALUE', 'ระงับบัญชีนี้ไม่ได้');
      u.status = p.suspend ? 'suspended' : 'active';
      return { userId: u.id, status: u.status };
    }
  };

  function demoBilling(b) {
    b = b || {};
    var id = String(b.taxId || '').replace(/[\s-]/g, '');
    var ok = /^\d{13}$/.test(id) && (function () { var s = 0; for (var i = 0; i < 12; i++) s += Number(id[i]) * (13 - i); return (11 - (s % 11)) % 10 === Number(id[12]); })();
    if (!String(b.name || '').trim()) throw fail('BAD_VALUE', 'ใส่ชื่อสำหรับออกใบกำกับภาษี');
    if (!ok) throw fail('BAD_VALUE', 'เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลักที่ถูกต้อง');
    if (String(b.address || '').trim().length < 10) throw fail('BAD_VALUE', 'ใส่ที่อยู่ตามที่จดทะเบียนให้ครบ');
    var br = String(b.branch || '').trim();
    br = b.type === 'person' ? '' : (!br || /^(สำนักงานใหญ่|00000)$/.test(br) ? 'สำนักงานใหญ่' : /^\d{1,5}$/.test(br) ? ('00000' + br).slice(-5) : null);
    if (br === null) throw fail('BAD_VALUE', 'สาขาใส่ "สำนักงานใหญ่" หรือเลขสาขา 5 หลัก');
    return { type: b.type === 'person' ? 'person' : 'company', name: String(b.name).trim(), taxId: id, branch: br, address: String(b.address).trim(), email: String(b.email || '').trim() || (db.user || {}).email };
  }
  function demoQuote(packId, wht) {
    var pk = (D.packs || []).filter(function (p) { return p.id === packId; })[0] || { id: packId, name: packId, credits: 0, priceThb: 0 };
    var before = pk.priceThb / 1.07, w = wht ? Math.round(before * 0.03 * 100) / 100 : 0;
    var r2 = function (n) { return Math.round(n * 100) / 100; };
    return { packId: pk.id, packName: pk.name, credits: pk.credits, bonusCredits: db.paidOnce ? 0 : Math.round(pk.credits * 0.2), beforeVat: r2(before), vat: r2(pk.priceThb - before),
      total: pk.priceThb, whtThb: w, amountDue: r2(pk.priceThb - w) };
  }
  function demoPayConfig() {
    var s = db.paySet || {};
    return { enabled: !!(s.enabled && s.bank && s.bank.accountNo), whtEnabled: !!s.whtEnabled, whtRate: 0.03, bank: s.enabled ? s.bank : null, promptpayId: s.promptpayId || '',
      packs: (D.packs || []).map(function (p) { return demoQuote(p.id, false); }), billing: db.billing || null, vatRate: 0.07, pricesIncludeVat: true, orders: db.orders || [],
      seller: { name: 'บริษัท ภูมิใจ ดีใจ จำกัด', branch: 'สำนักงานใหญ่', taxId: '0575562000046', address: '103 ม.13 ต.ป่าอ้อดอนชัย อ.เมือง จ.เชียงราย 57000' } };
  }

  function demoJourney() {
    var ago = function (h) { return new Date(Date.now() - h * 3600000).toISOString(); };
    var row = function (email, name, company, steps, extra) {
      var keys = ['joined', 'admitted', 'code', 'signup', 'company', 'competency', 'firstJd', 'word', 'feedback', 'paid'];
      var r = Object.assign({ email: email, name: name, company: company, steps: steps, reached: keys.filter(function (k) { return steps[k]; }).length,
        lastActive: '', jds: 0, tiers: {}, positions: 0, credits: null, rating: 0, paidThb: 0, payPending: false, core: false, leadership: false }, extra);
      return r;
    };
    var rows = [
      row('nok@hrthai.co', 'คุณนก', 'เอชอาร์ไทย', { joined: ago(70), admitted: ago(5), code: ago(4.6), signup: ago(4.5), company: ago(4.4), competency: ago(4.2), firstJd: ago(4), word: true, feedback: ago(3.5) },
        { group: 'active', stuckAt: 'ใช้งานแล้ว ยังไม่ซื้อ', lastActive: ago(3.5), jds: 1, tiers: { bronze: 1, silver: 1 }, positions: 1, credits: 4, rating: 5, core: true }),
      row('pim@factory.co.th', 'พิม', 'โรงงานตัวอย่าง', { joined: ago(60), admitted: ago(5), code: ago(3), signup: ago(3) },
        { group: 'stuck', stuckAt: 'ยังไม่กรอกข้อมูลบริษัท', lastActive: ago(3), credits: 2 }),
      row('somchai@logis.co', 'สมชาย', 'โลจิสติกส์', { joined: ago(50), admitted: ago(5), code: ago(1) }, { group: 'notIn', stuckAt: 'ขอรหัสแล้ว ยังไม่ได้เข้าระบบ', lastActive: ago(1) }),
      row('aom@retail.co.th', 'อ้อม', 'ค้าปลีก', { joined: ago(40), admitted: ago(5) }, { group: 'notIn', stuckAt: 'ได้คิวแล้ว ยังไม่เข้ามา' }),
      row('old@shop.example', 'ร้านเดิม', 'ร้านตัวอย่าง', { code: ago(400), signup: ago(400), company: ago(399), firstJd: ago(398), word: true },
        { group: 'inactive', stuckAt: 'ใช้งานแล้ว ยังไม่ซื้อ', lastActive: ago(390), jds: 1, tiers: { bronze: 1 }, positions: 1, credits: 2 }),
      row('mint@school.ac.th', 'มิ้นท์', 'โรงเรียน', { joined: ago(2) }, { group: 'waiting', stuckAt: 'รอคิว' })];
    var keys = ['joined', 'admitted', 'code', 'signup', 'company', 'competency', 'firstJd', 'word', 'feedback', 'paid'];
    var groups = {};
    rows.forEach(function (r) { groups[r.group] = (groups[r.group] || 0) + 1; });
    return { rows: rows, groups: groups, codeDays: 2, activeDays: 7, now: new Date().toISOString(),
      funnel: keys.map(function (k) { return { step: k, count: rows.filter(function (r) { return r.steps[k]; }).length }; }) };
  }
  function demoDormant() {
    var r = db.remind || {};
    var day = function (n) { return new Date(Date.now() - n * 86400000).toISOString(); };
    var mail = function (subject, lines) { return '<div style="font-family:sans-serif;font-size:15px;line-height:1.6">' + lines.map(function (l) { return '<p>' + l + '</p>'; }).join('') +
      '<p><a href="#" style="display:inline-block;background:#1B3A6B;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">เริ่มสร้าง JD แรก</a></p><p style="font-size:12px;color:#5B6472">ไม่อยากรับอีเมลแนะนำแบบนี้อีก <a href="#">กดเลิกรับ</a></p></div>'; };
    return { enabled: !!r.enabled, lastRun: r.lastRun || '', lastResult: r.lastResult || null, dueNow: r.enabled && !r.sentB ? 1 : (r.enabled ? 0 : 1),
      rows: [
        { userId: 'u_b', email: 'owner@shop-b.example', status: 'active', created_at: day(2), days: 2, stage: 'company', sent: r.sentB ? [{ key: 'r1', at: now() }] : [], unsubscribed: false, next: r.sentB ? { key: 'r2', due: false } : { key: 'r1', due: true } },
        { userId: 'u_c', email: 'hr@shop-c.example', status: 'active', created_at: day(5), days: 5, stage: 'answering', sent: [{ key: 'r1', at: day(4) }, { key: 'r2', at: day(1) }], unsubscribed: false, next: { key: 'r3', due: false } }],
      templates: [
        { key: 'r1', days: 1, subject: 'เหลืออีกขั้นเดียวก็ได้ JD แรกของคุณ', html: mail('', ['ขอบคุณที่สมัครใช้ Role Intelligence', 'ตอบคำถามเรื่องตำแหน่ง 4 ข้อแรก (ราว 3 นาที) แล้วกดสร้าง Role Brief ได้ฟรี']) },
        { key: 'r2', days: 3, subject: 'คุณมี 3 เครดิตรออยู่ใน Role Intelligence', html: mail('', ['บัญชีของคุณมี 3 เครดิต และสร้าง Role Brief ได้ฟรีเดือนละ 3 ครั้ง', 'ลองดูตัวอย่าง JD ที่ระบบสร้างได้ก่อนก็ได้']) },
        { key: 'r3', days: 7, subject: 'ติดตรงไหนในการสร้าง JD ไหมครับ', html: mail('', ['เห็นว่าคุณยังไม่ได้สร้าง JD แรก ถ้าติดตรงไหน ตอบอีเมลนี้กลับมาบอกได้เลย เราอ่านทุกฉบับ']) }],
      sample: db.sample ? { title: db.sample.title, tier: db.sample.tier, from: db.sample.from, set_at: db.sample.set_at } : null };
  }

  function demoCost() {
    var L = function (a, b, prov) { return { 'in': a, out: b, provider: prov, source: 'litellm' }; };
    var prices = { usdThb: 32.47, fx: { source: 'open.er-api.com' }, fetched_at: db.pricesFetched || '2026-11-22T01:00:00Z', errors: [],
      featured: { anthropic: ['claude-fable-5-2', 'claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], openai: ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra'], google: ['gemini-4-neon', 'gemini-4-carbon', 'gemini-3.8-flash'] },
      models: { 'claude-fable-5-2': L(8, 40, 'anthropic'), 'claude-opus-5-5': L(4, 20, 'anthropic'), 'claude-sonnet-5-5': L(2, 10, 'anthropic'), 'claude-haiku-5-5': L(0.1, 0.5, 'anthropic'),
        'gpt-6.2-astra': L(8, 40, 'openai'), 'gpt-6.2-sol': L(2, 10, 'openai'), 'gpt-6.1-terra': L(1, 5, 'openai'),
        'gemini-4-neon': { 'in': 3, out: 15, provider: 'google', source: 'openrouter' }, 'gemini-4-carbon': L(2, 10, 'google'), 'gemini-3.8-flash': L(0.75, 3.75, 'google') } };
    var k = 1;
    var r2 = function (n) { return Math.round(n * k * 100) / 100; };
    var rate = { value: 92.52, pack: 'Organization' };
    var chips = r2(1.35);
    var write = { bronze: r2(4.62), silver: r2(9.8), gold: r2(15.4) };
    return { days: 30, total: r2(342.18), calls: 412, failed: 3, positions: 23, chipsPerPosition: chips, bahtPerCredit: rate, prices: prices,
      unpricedModels: [], modelsSeen: ['claude-opus-5-5', 'gemini-3.8-flash'],
      perJd: ['bronze', 'silver', 'gold'].map(function (t) {
        return { tier: t, chips: chips, write: write[t], total: Math.round((chips + write[t]) * 100) / 100, credits: CREDITS[t], revenue: Math.round(CREDITS[t] * rate.value * 100) / 100 };
      }),
      generations: [
        { tier: 'bronze', kind: 'new', count: 19, avgCost: write.bronze, avgSeconds: 21.4, avgCredits: 0, revenue: 0, margin: -write.bronze },
        { tier: 'silver', kind: 'new', count: 3, avgCost: write.silver, avgSeconds: 33.1, avgCredits: 2, revenue: 185.04, margin: Math.round((185.04 - write.silver) * 100) / 100 },
        { tier: 'silver', kind: 'upgrade', count: 5, avgCost: r2(5.9), avgSeconds: 24.8, avgCredits: 2, revenue: 185.04, margin: Math.round((185.04 - r2(5.9)) * 100) / 100 },
        { tier: 'gold', kind: 'upgrade', count: 4, avgCost: r2(8.7), avgSeconds: 31.5, avgCredits: 2, revenue: 185.04, margin: Math.round((185.04 - r2(8.7)) * 100) / 100 }],
      tasks: [
        { task: 'suggest_chips', calls: 286, failed: 1, cost: r2(31.05), perCall: r2(0.11), avgSeconds: 7.2, inTokens: 512400, outTokens: 201300 },
        { task: 'full_jd', calls: 58, failed: 2, cost: r2(258.4), perCall: r2(4.45), avgSeconds: 26.3, inTokens: 690200, outTokens: 1101800 },
        { task: 'org_competency', calls: 41, failed: 0, cost: r2(37.9), perCall: r2(0.92), avgSeconds: 14.8, inTokens: 98200, outTokens: 134000 },
        { task: 'ai_edit', calls: 27, failed: 0, cost: r2(14.83), perCall: r2(0.55), avgSeconds: 9.1, inTokens: 120400, outTokens: 48000 }],
      daily: ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'].map(function (d, i) {
        return { day: d, cost: r2([12.4, 30.1, 18.9, 61.2, 48.7, 102.5, 68.38][i]) };
      }) };
  }

  var PROBLEM_AREAS = { quest: 'สร้าง JD (JD Quest)', import: 'นำเข้า JD เดิม', jd: 'แก้ไข อัปเกรด หรือดาวน์โหลด JD', outputs: 'เอกสารต่อยอด', chart: 'ผังองค์กร',
    export: 'ส่งออกรายการ JD', credits: 'เครดิตและการชำระเงิน', account: 'เข้าสู่ระบบและบัญชี', other: 'อื่นๆ' };
  var PROBLEM_STATUS = { new: 'ใหม่', looking: 'กำลังดู', fixed: 'แก้แล้ว', not_bug: 'ไม่ใช่ปัญหา' };
  function problemView(r) {
    return { id: r.id, email: r.email, org: r.org, area: r.area, areaName: PROBLEM_AREAS[r.area] || r.area, what: r.what, charged: r.charged,
      chargedName: { yes: 'ถูกหัก', no: 'ไม่ถูกหัก', unsure: 'ไม่แน่ใจ' }[r.charged] || '-', errorRef: r.errorRef, positionId: (r.context || {}).positionId || '',
      status: r.status, statusName: PROBLEM_STATUS[r.status], note: r.note, createdAt: r.createdAt, updatedAt: r.updatedAt || '', page: (r.context || {}).page || '',
      failed: ((r.context || {}).recent || []).filter(function (x) { return !x.ok; }).length };
  }
  function demoProblems() {
    var rows = (db.problems || []).map(problemView);
    var errs = rows.filter(function (r) { return r.errorRef; }).map(function (r) { return { id: r.errorRef, action: 'jd.generate', code: 'AI_FAILED', message: 'สร้างด้วย AI ไม่สำเร็จ ลองใหม่อีกครั้ง', detail: '', ids: r.positionId, email: r.email, createdAt: r.createdAt }; });
    return { rows: rows, newCount: rows.filter(function (r) { return r.status === 'new'; }).length,
      errors: { week: errs.length, top: errs.length ? [{ key: 'AI_FAILED · jd.generate', count: errs.length }] : [], latest: errs }, notify: 'owner@example.com' };
  }

  function local(action, payload) {
    var delay = action === 'jd.generate' ? 2500 : action === 'jd.import.read' ? 4000 : action === 'jd.quality' ? 1800 : action === 'quest.suggest' || action === 'quest.suggestMore' ? 1200 : action === 'jd.quote' ? 1500 : 250;
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var hnd = handlers[action];
          if (!hnd) throw fail('NOT_FOUND', 'ไม่รู้จักคำสั่ง ' + action);
          var out = JSON.parse(JSON.stringify(hnd(payload || {})));
          persist();
          resolve(out);
        } catch (e) { reject(e); }
      }, delay);
    });
  }

  /** The last calls (action, ok/code, reference, time): attached to a problem report (report.js). Never the payload or the answer. */
  var RECENT = [];
  function remember(action, t0, e) {
    if (action === 'problem.submit') return;
    RECENT.push({ a: action, ok: !e, code: e ? e.code || '' : '', ref: (e && e.ref) || '', ms: Date.now() - t0, at: new Date().toISOString() });
    if (RECENT.length > 15) RECENT.shift();
  }
  function call(action, payload) {
    var t0 = Date.now();
    return (demo ? local(action, payload) : remote(action, payload))
      .then(function (d) { remember(action, t0); return d; }, function (e) { remember(action, t0, e); throw e; });
  }

  /**
   * For list pages that load slowly on Apps Script (3-6 s): onData(copy) runs at once with the copy kept from the last visit
   * in this browser tab (sessionStorage, this sign-in only), then onData(fresh) when the answer arrives, only if it changed.
   * el (optional) gets the class s-refresh while the copy is shown. Rejects only when there was no copy to show.
   */
  var PAGE_KEY = 'ri.page.';
  function signInKey() {
    var t = getToken(), h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return (demo ? 'demo.' : '') + h.toString(36);
  }
  function cached(action, payload, onData, el) {
    var key = PAGE_KEY + signInKey() + '.' + action + JSON.stringify(payload || {});
    var oldText = null, hash = location.hash;
    try { oldText = sessionStorage.getItem(key); } catch (e) { oldText = null; }
    if (oldText) {
      try { onData(JSON.parse(oldText), true); if (el) el.classList.add('s-refresh'); } catch (e) { oldText = null; }
    }
    return call(action, payload).then(function (d) {
      var text = JSON.stringify(d);
      try { sessionStorage.setItem(key, text); } catch (e) { /* storage full or off: fine */ }
      if (el) el.classList.remove('s-refresh');
      if (text !== oldText && location.hash === hash) onData(d, false);   // the user may have gone to another page meanwhile
      return d;
    }, function (e) {
      if (el) el.classList.remove('s-refresh');
      if (!oldText) throw e;
      if (window.ui) ui.toast('อัปเดตข้อมูลล่าสุดไม่สำเร็จ: ' + (e.message || ''), 'err');
    });
  }
  /** Sign-out: forget the copies (they belong to that sign-in). */
  function forgetPages() {
    try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf(PAGE_KEY) === 0) sessionStorage.removeItem(k); }); } catch (e) { /* ignore */ }
  }

  window.api = {
    demo: demo,
    call: call,
    cached: cached,
    recent: function () { return RECENT.map(function (x) { return Object.assign({}, x); }); },
    forgetPages: forgetPages,
    setToken: setToken,
    hasToken: function () { return !!getToken(); }
  };
})();
