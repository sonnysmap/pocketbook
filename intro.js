// Opening animation: the book's cover swings open, then you walk in.
(() => {
  const el = document.getElementById('intro'); if (!el) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seen = false; try { seen = sessionStorage.getItem('pb-intro') === '1'; sessionStorage.setItem('pb-intro', '1'); } catch (e) {}
  if (calm || seen) { el.remove(); return; }
  const timers = [];
  const finish = () => { timers.forEach(clearTimeout); el.classList.add('open', 'enter'); setTimeout(() => el.remove(), 650); };
  el.addEventListener('click', finish);
  timers.push(setTimeout(() => el.classList.add('open'), 350));
  timers.push(setTimeout(() => el.classList.add('enter'), 1750));
  timers.push(setTimeout(() => el.remove(), 2450));
})();
