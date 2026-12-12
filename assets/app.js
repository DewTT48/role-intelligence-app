/* app.js – session state, sidebar and hash router. Pages live in pages-*.js and register on window.pages. */
(function () {
  var h = ui.h;
  var view = document.getElementById('view');
  var app = window.app = {
    me: null,
    VIDEO_URL: 'https://youtu.be/aD_j7jd-yoQ',   // how-to video on the owner's YouTube channel
    // one short tutorial per feature (same channel), shown on that feature's page by ui.videoLink(key); a missing key shows nothing
    GUIDE_VIDEOS: {
      import: { url: 'https://youtu.be/shSnyUUfoZs', len: '1:05' },
      chart: { url: 'https://youtu.be/GfvQnDtsoVM', len: '0:58' },
      docs: { url: 'https://youtu.be/OtwmobYaCV0', len: '1:37' },
      export: { url: 'https://youtu.be/SZivxa9ur8w', len: '0:42' }
    },
    questions: null,
    view: view,
    /** Reloads the signed-in user (credits change after most actions). */
    refreshMe: function () {
      return api.call('auth.me').then(function (me) { app.me = me; renderSide(); return me; });
    },
    setMe: function (me) { app.me = me; renderSide(); },
    /** Open the survey card on a JD page (from the sidebar reminder), even when the JD is new. */
    openFeedback: function (positionId) {
      app.wantFeedback = true;
      app.go('#jd/' + positionId);
    },
    loadQuestions: function () {
      if (app.questions) return Promise.resolve(app.questions);
      return api.call('quest.questions').then(function (q) { app.questions = q; return q; });
    },
    go: function (hash) { if (location.hash === hash) route(); else location.hash = hash; },
    financeOnly: function () { return !!(app.me && app.me.isFinance && app.me.user.role !== 'admin'); }
  };

  // Line icons in the menu (added once).
  document.querySelectorAll('#side .nav a').forEach(function (a) {
    if (!a.querySelector('.icon')) a.insertBefore(ui.icon(a.getAttribute('data-route')), a.firstChild);
  });
  var logoutBtn = document.getElementById('logout');
  if (logoutBtn && !logoutBtn.querySelector('.icon')) logoutBtn.insertBefore(ui.icon('logout'), logoutBtn.firstChild);

  // Phones: the menu slides out from the left (button in the top bar); any route change closes it.
  function setMenu(open) {
    document.body.classList.toggle('menu-open', !!open);
    var b = document.getElementById('menu-btn'), back = document.getElementById('menu-back');
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (back) back.hidden = !open;
    if (open) { var first = document.querySelector('#side .nav a:not([hidden])'); if (first) first.focus(); }
  }
  (function () {
    var b = document.getElementById('menu-btn'), c = document.getElementById('menu-close'), back = document.getElementById('menu-back');
    if (b) b.addEventListener('click', function () { setMenu(!document.body.classList.contains('menu-open')); });
    if (c) c.addEventListener('click', function () { setMenu(false); b && b.focus(); });
    if (back) back.addEventListener('click', function () { setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); b && b.focus(); } });
    window.addEventListener('hashchange', function () { setMenu(false); });
  })();

  // Desktop: the menu folds to icons only (remembered in this browser); names show as tooltips.
  (function () {
    var t = document.getElementById('side-toggle');
    if (!t) return;
    function set(mini) {
      document.body.classList.toggle('side-mini', mini);
      t.setAttribute('aria-pressed', mini ? 'true' : 'false');
      t.setAttribute('aria-label', mini ? 'ขยายเมนู' : 'ย่อเมนู'); t.title = mini ? 'ขยายเมนู' : 'ย่อเมนู';
      t.firstChild.textContent = mini ? '»' : '«';
      try { localStorage.setItem('ri.sideMini', mini ? '1' : ''); } catch (e) { /* ignore */ }
    }
    var saved = ''; try { saved = localStorage.getItem('ri.sideMini') || ''; } catch (e) { /* ignore */ }
    set(saved === '1');
    t.addEventListener('click', function () { set(!document.body.classList.contains('side-mini')); });
    document.querySelectorAll('#side .nav a').forEach(function (a) { if (!a.title) a.title = a.textContent.trim(); });
  })();

  function renderSide() {
    var side = document.getElementById('side');
    var me = app.me;
    side.hidden = !me;
    var tb0 = document.getElementById('topbar');
    if (tb0 && !me) tb0.hidden = true;
    if (!me) return;
    document.getElementById('nav-admin').hidden = me.user.role !== 'admin';
    var navOrg = document.getElementById('nav-org');
    if (navOrg) {
      navOrg.hidden = !me.outputs || app.financeOnly();
      var tag = navOrg.querySelector('.new-tag');
      if (me.outputsNew && !tag) navOrg.appendChild(h('span.new-tag', { text: 'ใหม่' }));
      if (!me.outputsNew && tag) tag.remove();
      navOrg.classList.toggle('has-new', !!me.outputsNew);
      navOrg.title = 'ต่อยอดจาก JD';
    }
    var navChart = document.getElementById('nav-chart');
    if (navChart) navChart.hidden = !(me.features || {}).orgChart || app.financeOnly();
    var tb = document.getElementById('topbar');
    if (tb) {
      tb.hidden = false;
      ui.mount(document.getElementById('topbar-credit'), financeOnly ? [] : [h('b', { text: ui.fmtCredits(me.credits.balance) }), ' เครดิต']);
    }
    // Finance staff who are not admins see only the payments page (admins have it as a tab in the admin page).
    var financeOnly = app.financeOnly();
    document.getElementById('nav-finance').hidden = !financeOnly;
    ['quest', 'jds', 'credits', 'company'].forEach(function (r) {
      var a = document.querySelector('#side .nav a[data-route="' + r + '"]');
      if (a) a.hidden = financeOnly;
    });
    document.getElementById('credit-box').hidden = financeOnly;
    document.getElementById('who-name').textContent = me.user.display_name || me.user.email.split('@')[0];
    document.getElementById('who').textContent = me.user.email;
    document.getElementById('who-link').title = 'บัญชีของฉัน · ' + me.user.email;
    document.getElementById('who-link').classList.toggle('on', (location.hash || '').indexOf('#account') === 0);
    var c = me.credits;
    ui.mount(document.getElementById('credit-box'), [
      h('a.credit-mini', { href: '#credits', title: 'เครดิตคงเหลือ ' + ui.fmtCredits(c.balance), text: ui.fmtCredits(c.balance) }),
      h('span.credit-label', { text: 'เครดิตคงเหลือ' }),
      h('strong.credit-num', { text: ui.fmtCredits(c.balance) }),
      h('span.muted', { text: 'Role Brief ฟรี เหลือ ' + c.freeBronzeLeft + (c.freeBriefExtra ? ' ครั้ง' : ' ครั้งเดือนนี้') }),
      h('a', { href: '#credits', text: 'เติมเครดิต' }),
      feedbackRemind(me)
    ]);
  }
  /** Sidebar reminder for the one-time survey (+2 credits) until it is answered or refused; opens the JD page that has the card. */
  function feedbackRemind(me) {
    var fb = (me.org && me.org.feedback) || {};
    if (!fb.ask || !fb.positionId) return null;
    return h('a.fb-remind', { href: '#jd/' + fb.positionId, onclick: function (e) { e.preventDefault(); app.openFeedback(fb.positionId); } },
      'ตอบแบบสอบถาม 1 นาที รับ +2 เครดิต →');
  }

  function route() {
    var raw = (location.hash || '').slice(1);
    var parts = raw.split('/');
    var name = parts[0] || 'quest';
    var arg = parts.slice(1).join('/');

    if (name === 'unsubscribe') { window.pages.unsubscribe(view, arg); return; }
    if (!api.hasToken()) {
      name = 'signin';
    } else if (!app.me) {
      ui.mount(view, h('p.muted', { text: 'กำลังโหลด…' }));
      app.refreshMe().then(route, function (e) {
        if (e.code === 'SIGNED_OUT') { api.setToken(''); route(); return; }
        ui.mount(view, ui.note('err', ui.errorText(e)));
      });
      return;
    }
    if (name === 'signin' && api.hasToken() && app.me) name = 'quest';
    if (app.financeOnly() && ['finance', 'account'].indexOf(name) < 0) name = 'finance';

    var page = window.pages[name] || window.pages.quest;
    document.querySelectorAll('.nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.route === name || (name === 'jd' && a.dataset.route === 'jds')); });
    var wl = document.getElementById('who-link');
    if (wl) wl.classList.toggle('on', name === 'account');
    page(view, arg);
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  document.getElementById('report-open').addEventListener('click', function () { window.report.open(); });
  document.getElementById('logout').addEventListener('click', function () {
    // Admin data kept for quick display belongs to this sign-in only.
    try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('ri.admin.') === 0) sessionStorage.removeItem(k); }); } catch (e) { /* ignore */ }
    api.forgetPages();
    api.call('auth.logout').catch(function () {}).then(function () {
      api.setToken('');
      app.me = null;
      renderSide();
      app.go('#signin');
    });
  });

  document.getElementById('demo-badge').hidden = !api.demo;
  // Unsaved edits: a page sets app.leaveGuard = function () { return true while there are unsaved changes }.
  var currentHash = location.hash;
  var bouncing = false;
  window.addEventListener('hashchange', function () {
    if (bouncing) { bouncing = false; return; }
    var target = location.hash;
    if (app.leaveGuard && app.leaveGuard()) {
      bouncing = true;
      location.hash = currentHash;
      ui.confirmBox('ออกจากหน้านี้?', 'ที่แก้ไว้ยังไม่ได้บันทึก ถ้าออกตอนนี้จะหายไป', 'ออกโดยไม่บันทึก').then(function (yes) {
        if (!yes) return;
        app.leaveGuard = null;
        location.hash = target;
      });
      return;
    }
    app.leaveGuard = null;
    currentHash = target;
    route();
  });
  window.addEventListener('beforeunload', function (e) {
    if (app.leaveGuard && app.leaveGuard()) { e.preventDefault(); e.returnValue = ''; }
  });
  app.route = route;
  route();
})();
