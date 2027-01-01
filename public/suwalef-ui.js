/* تعديلات واجهة صغيرة على الدوم بعد الرسم.
   ١) صف الرسالة: الترتيب المطلوب أفاتار ← أيقونة الرتبة ← اسم.
      المرجع بيحط الرتبة في السطر التاني قبل نص الرسالة، فبننقلها قبل الاسم على طول.
   ٢) صف قائمة الأعضاء: المرجع بيحط أيقونة الرتبة قبل الأفاتار، والمطلوب أفاتار ← رتبة ← اسم. */
(function () {
  function fixRow(row) {
    if (!row || row.dataset.swRank === '1') return;
    const line1 = row.querySelector('.mline1');
    const line2 = row.querySelector('.mline2');
    const mark = row.querySelector('.mmark');
    const name = row.querySelector('.mname');
    if (!line1 || !mark || !name) return;
    const holder = mark.closest('.mtip') || mark;
    holder.classList.add('sw-rank');
    if (holder.nextElementSibling !== name) name.insertAdjacentElement('beforebegin', holder);
    if (line2 && !line2.textContent.trim() && !line2.querySelector('img,button,audio,video')) line2.remove();
    row.dataset.swRank = '1';
  }
  function fixMember(row) {
    if (!row || row.dataset.swMrank === '1') return;
    const ava = row.querySelector('.uava');
    const tip = row.querySelector('.utip');
    if (!ava || !tip) return;
    const kids = [...row.children];
    if (kids.indexOf(tip) < kids.indexOf(ava)) ava.insertAdjacentElement('afterend', tip);
    row.dataset.swMrank = '1';
  }
  function sweep(root) {
    const doc = root || document;
    doc.querySelectorAll('.msg').forEach(fixRow);
    doc.querySelectorAll('.zinq, .uitem').forEach(fixMember);
  }
  const start = () => {
    sweep(document);
    const obs = new MutationObserver((list) => {
      for (const m of list) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.classList && (n.classList.contains('msg') || n.classList.contains('zinq'))) { fixRow(n); fixMember(n); }
          else if (n.querySelectorAll) sweep(n);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
