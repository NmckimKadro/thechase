/**
 * Keeps the page exactly the size of the screen. An installed iPhone web app
 * can open with the page laid out at the wrong height (the start screen's
 * cards stretched off the bottom until the first tap). Setting the height
 * from `innerHeight` whenever the screen changes forces the right layout.
 */
export function trackViewport(win: Window = window): void {
  const root = win.document.documentElement;
  const fit = () => root.style.setProperty('--app-h', `${win.innerHeight}px`);
  fit();
  win.addEventListener('resize', fit);
  win.addEventListener('orientationchange', () => {
    fit();
    // iOS reports the new size a moment after the event.
    win.setTimeout(fit, 250);
  });
  win.visualViewport?.addEventListener('resize', fit);
  win.addEventListener('pageshow', fit);
  // Fonts and the safe area settle after the first paint on launch.
  win.requestAnimationFrame(() => win.requestAnimationFrame(fit));
  win.setTimeout(fit, 500);
}
