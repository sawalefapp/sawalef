/* طبقة صغيرة للوحة التحكم: أسماء الامتيازات بالعربي بدل أكوادها */
/* روابط قديمة/قصيرة للوحة → معرّفات الصفحات الحقيقية (#صفحة/تبويب) */
(function () {
  if (!/^\/admin/.test(location.pathname || '')) return;
  var A = {
    users: 'members', 'members/all': 'members',
    skins: 'look/skins', looks: 'look/skins',
    monitor: 'live', server: 'logs', 'monitor/live': 'live', 'monitor/logs': 'logs', 'monitor/radio': 'radio',
    ips: 'ban/ips', muted: 'ban/muted', banned: 'ban/banned', ban: 'ban/banned',
    filters: 'words/word', words: 'words/word',
    settings: 'points', 'settings/general': 'points', 'settings/points': 'points',
    'settings/words': 'words/word', 'settings/filters': 'words/word',
    'settings/seo': 'seo', 'settings/texts': 'texts', 'settings/entry': 'entry',
    'settings/maint': 'maint', 'settings/ads': 'ads', 'settings/inbox': 'inbox',
    'settings/fortban': 'fortset',
    roomoptions: 'rooms/options', roomOptions: 'rooms/options', speaker: 'perms/speaker', hidden: 'perms/hidden',
    email: 'words/email', fortset: 'ban/fortset', giftoptions: 'gifts', giftOptions: 'gifts',
    'settings/roomOptions': 'rooms/options', 'settings/speaker': 'perms/speaker',
    'settings/hidden': 'perms/hidden', 'settings/email': 'words/email', 'settings/fortset': 'ban/fortset'
  };
  function fix() {
    var h = (location.hash || '').slice(1);
    if (!h) return;
    var k = h.toLowerCase();
    var to = A[k];
    if (!to && /^settings\//.test(k)) to = A['settings/' + k.split('/')[1]] || 'points';
    if (to && to !== h) location.hash = to;
  }
  fix();
  window.addEventListener('hashchange', function () { setTimeout(fix, 0); });
})();

(function () {
  if (!/^\/admin/.test(location.pathname || '')) return;
  var names = new Map();
  var tries = 0;
  function load() {
    fetch('/api/admin/store', { credentials: 'include', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        ((j && j.items) || []).forEach(function (it) { if (it && it.code) names.set(String(it.code), String(it.name || it.code)); });
        if (!names.size && tries++ < 10) setTimeout(load, 1000);
        else if (names.size) relabel();
      })
      .catch(function () { if (tries++ < 10) setTimeout(load, 1000); });
  }
  function relabel() {
    if (!names.size) return;
    document.querySelectorAll('.z6oq .z6nq span').forEach(function (sp) {
      var code = (sp.textContent || '').trim();
      var ar = names.get(code);
      if (ar && ar !== code) sp.textContent = ar;
    });
  }
  window.addEventListener('load', function () {
    load();
    setTimeout(relabel, 1200);
    setInterval(relabel, 1000);
  });
})();
