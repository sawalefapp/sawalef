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
    document.querySelectorAll('.z6oq label').forEach(function (lab) {
      var input = lab.querySelector('input');
      var txt = '';
      for (var i = 0; i < lab.childNodes.length; i++) {
        var n = lab.childNodes[i];
        if (n.nodeType === 3 && n.nodeValue.trim()) { txt = n.nodeValue.trim(); }
      }
      if (!txt) return;
      var ar = names.get(txt);
      if (!ar || ar === txt) return;
      for (var i = 0; i < lab.childNodes.length; i++) {
        var n = lab.childNodes[i];
        if (n.nodeType === 3 && n.nodeValue.trim() === txt) { n.nodeValue = ar; return; }
      }
    });
  }
  window.addEventListener('load', function () {
    load();
    setTimeout(relabel, 1500);
    setInterval(relabel, 1200);
  });
})();
