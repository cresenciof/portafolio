// Theme toggle.
//
// The theme itself is already resolved and applied by the inline script in
// <head>, before first paint. This file only adds the control: without it the
// page still renders in the right theme and still follows the system.
//
// The button stays hidden (see layout.css) until data-theme-ready is set at
// the bottom of this file, so a control that cannot work is never presented.

(function () {
  var root = document.documentElement;
  var btn = document.getElementById('theme-toggle');
  if (!btn) return;

  var media = window.matchMedia('(prefers-color-scheme: dark)');

  function current() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function stored() {
    try {
      var v = localStorage.getItem('theme');
      return v === 'light' || v === 'dark' ? v : null;
    } catch (err) {
      return null; // private mode, disabled storage — the toggle still works
    }
  }

  function syncButton() {
    var dark = current() === 'dark';
    btn.setAttribute('aria-pressed', String(dark));
    // The label names the action, so it is the opposite of the current theme.
    btn.setAttribute('aria-label', dark ? btn.dataset.labelLight : btn.dataset.labelDark);
  }

  // Reads --bg back out of the cascade rather than repeating hex values here.
  // The inline head script has to hardcode them (it runs before the CSS), so
  // this is what keeps the browser chrome honest if a token ever changes.
  function syncMeta() {
    var bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (!bg) return;
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', bg);
  }

  function apply(theme, persist) {
    root.setAttribute('data-theme', theme);
    if (persist) {
      try { localStorage.setItem('theme', theme); } catch (err) { /* ignore */ }
    }
    syncButton();
    syncMeta();
  }

  btn.addEventListener('click', function () {
    // Colors animate only for this toggle. The class is removed straight
    // after so the next page load never cross-fades from the wrong palette.
    root.classList.add('theme-transition');
    apply(current() === 'dark' ? 'light' : 'dark', true);
    setTimeout(function () { root.classList.remove('theme-transition'); }, 320);
  });

  // Keep following the system until the reader makes a choice of their own.
  function onSystemChange(event) {
    if (stored()) return;
    apply(event.matches ? 'dark' : 'light', false);
  }
  if (media.addEventListener) media.addEventListener('change', onSystemChange);
  else if (media.addListener) media.addListener(onSystemChange); // Safari < 14

  syncButton();
  syncMeta();
  root.setAttribute('data-theme-ready', '');
})();
