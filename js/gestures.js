// Small global helpers: a floating menu button that shows after a short
// upward scroll.
import { ACT, ic, topOverlayOpen } from './ui.js';

export function initGestures() {
  // ---- floating menu button: appears after scrolling up a little ----
  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'fabmenu'; fab.setAttribute('aria-label', 'Open menu'); fab.innerHTML = ic('menu');
  fab.onclick = () => { const a = ACT.menu; if (a) a(); fab.classList.remove('show'); };
  document.body.appendChild(fab);
  let lastY = scrollY, upSum = 0, hideT = 0;
  window.addEventListener('scroll', () => {
    const y = scrollY, dy = y - lastY; lastY = y;
    if (dy < 0) upSum += -dy; else upSum = 0;
    if (y > 200 && upSum > 60 && !topOverlayOpen()) { fab.classList.add('show'); clearTimeout(hideT); hideT = setTimeout(() => fab.classList.remove('show'), 4000); }
    if (dy > 12 || y < 120) fab.classList.remove('show');
  }, { passive: true });
  // There is no swipe from the left edge any more: that gesture is the phone's own way to go back, so it must never open the menu.
}
