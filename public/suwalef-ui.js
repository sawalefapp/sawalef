/* تعديلات واجهة صغيرة على الدوم بعد الرسم.
   ١) أيقونة الرتبة في صف الرسالة: المرجع بيحطها في السطر التاني قبل نص الرسالة،
      والمطلوب إنها تيجي بعد الاسم على طول (أفاتار ← رتبة ← اسم). */
(function () {
  function fixRow(row) {
    if (!row || row.dataset.swRank === '1') return;
    const line1 = row.querySelector('.mline1');
    const line2 = row.querySelector('.mline2');
    const mark = row.querySelector('.mmark');
    const name = row.querySelector('.mname');
    if (!line1 || !mark || !name) return;
    const holder = mark.closest('.mtip') || mark;
    if (holder.parentElement === line1) { row.dataset.swRank = '1'; return; }
    holder.classList.add('sw-rank');
    name.insertAdjacentElement('afterend', holder);
    if (line2 && !line2.textContent.trim() && !line2.querySelector('img,button,audio,video')) line2.remove();
    row.dataset.swRank = '1';
  }
  function sweep(root) {
    (root || document).querySelectorAll('.msg').forEach(fixRow);
  }
  const start = () => {
    sweep(document);
    const obs = new MutationObserver((list) => {
      for (const m of list) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.classList && n.classList.contains('msg')) fixRow(n);
          else if (n.querySelectorAll) n.querySelectorAll('.msg').forEach(fixRow);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
