/* الإصدار: يُقرأ من الرابط ثم من التخزين المحلي قبل أول رسم، حتى لا يومض الإصدار الآخر.
   ملف خارجي لأن سياسة الأمان عندنا تمنع السكربتات المضمّنة (script-src 'self'). */
(function () {
  var e = 'dev';
  try {
    var q = new URLSearchParams(location.search).get('edition');
    var saved = localStorage.getItem('sawalef_edition');
    e = q || saved || 'dev';
    if (e !== 'dev' && e !== 'classic') e = 'dev';
    if (q) localStorage.setItem('sawalef_edition', e);
  } catch (err) { e = 'dev'; }
  document.documentElement.dataset.edition = e;
})();
