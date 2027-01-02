/* طبقة صغيرة للوحة التحكم: أسماء الامتيازات بالعربي بدل أكوادها */
(function () {
  if (!/^\/admin/.test(location.pathname || '')) return;
  var names = new Map();
  function load() {
    fetch('/api/admin/store', { credentials: 'include' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        ((j && j.items) || []).forEach(function (it) { if (it && it.code) names.set(String(it.code), String(it.name || it.code)); });
      })
      .catch(function () {});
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
