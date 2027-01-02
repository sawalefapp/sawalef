/* طبقة صغيرة للوحة التحكم: أسماء الامتيازات بالعربي بدل أكوادها */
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
