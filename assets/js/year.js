// Keeps the footer copyright year current. The markup ships with a static
// year as a fallback, so this failing to load leaves a slightly stale year
// rather than an empty one.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());
