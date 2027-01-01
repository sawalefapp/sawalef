/* ترتيب أيقونة الرتبة: أفاتار ← أيقونة الرتبة ← الاسم — في الوضعين (basic و adv)
   في صف الرسالة وفي قائمة الأعضاء. بنعتمد على صورة الرتبة نفسها (/media/default_images/rank/)
   عشان ما نعلّقش على أسماء كلاسات متولّدة. */
(function () {
  const RANK_IMG = 'img[src*="/media/default_images/rank/"]';
  const isRankImg = (img) => img && /\/media\/default_images\/rank\//.test(img.getAttribute('src') || '');

  function rankHolder(root) {
    const imgs = [...root.querySelectorAll('img')].filter(isRankImg);
    if (!imgs.length) return null;
    const img = imgs[0];
    return img.closest('.mtip, .utip, .z1uq, .z4uq > button') || img.closest('span') || img.parentElement;
  }
  function avatarEl(root) {
    return root.querySelector('.mava, .uava, img.z1sq') ||
      [...root.querySelectorAll('img')].find((i) => /avatar/i.test(i.getAttribute('src') || '')) || null;
  }
  function nameEl(root) {
    return root.querySelector('.mname, .uname, bdi');
  }

  // صف الرسالة: الأيقونة تيجي بعد الأفاتار على طول
  function fixRow(row) {
    if (!row) return;
    const ava = avatarEl(row);
    const holder = rankHolder(row);
    if (!ava || !holder || holder.contains(ava)) return;
    if (ava.nextElementSibling === holder) { row.dataset.swRank = '1'; return; }
    holder.classList.add('sw-rank');
    ava.insertAdjacentElement('afterend', holder);
    const line2 = row.querySelector('.mline2');
    if (line2 && !line2.textContent.trim() && !line2.querySelector('img,button,audio,video')) line2.remove();
    row.dataset.swRank = '1';
  }

  // صف قائمة الأعضاء: نفس الترتيب
  function fixMember(row) {
    if (!row) return;
    const ava = avatarEl(row);
    const holder = rankHolder(row);
    if (!ava || !holder || holder.contains(ava) || ava.contains(holder)) return;
    const kids = [...row.children];
    if (kids.indexOf(holder) > -1 && kids.indexOf(ava) > -1 && kids.indexOf(holder) > kids.indexOf(ava)) { row.dataset.swMrank = '1'; return; }
    ava.insertAdjacentElement('afterend', holder);
    row.dataset.swMrank = '1';
  }

  // ضبط السنتر رأسياً: مركز أيقونة الرتبة = مركز سطر الاسم بالظبط
  function alignRow(row) {
    if (!row || !row.querySelector) return;
    const holder = row.querySelector('.sw-rank');
    if (!holder) return;
    const img = holder.querySelector('img');
    const name = row.querySelector('.mname bdi, .mname, .uname bdi, .uname, bdi');
    if (!img || !name) return;
    holder.style.transform = '';
    const nb = name.getBoundingClientRect();
    const ib = img.getBoundingClientRect();
    if (!nb.height || !ib.height) return;
    const delta = (nb.top + nb.height / 2) - (ib.top + ib.height / 2);
    holder.dataset.swDelta = delta.toFixed(2);
    if (Math.abs(delta) > 0.25) holder.style.transform = 'translateY(' + delta.toFixed(2) + 'px)';
  }
  function alignAll() {
    document.querySelectorAll('.mbody, .msg, .mline1, [class*="rk-"]').forEach(alignRow);
  }
  let alignTimer = null;
  const scheduleAlign = () => { clearTimeout(alignTimer); alignTimer = setTimeout(alignAll, 60); };
  window.addEventListener('resize', scheduleAlign);
  window.addEventListener('load', () => setTimeout(alignAll, 300));

  function sweep(root) {
    const doc = root || document;
    doc.querySelectorAll('.msg').forEach(fixRow);
    doc.querySelectorAll('.zinq, [class*="rk-"], .uitem').forEach(fixMember);
    if (doc.matches && doc.matches('.msg')) fixRow(doc);
    if (doc.matches && doc.matches('[class*="rk-"]')) fixMember(doc);
  }
  const start = () => {
    sweep(document);
    setTimeout(alignAll, 400);
    const obs = new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        sweep(n);
      }
      scheduleAlign();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
