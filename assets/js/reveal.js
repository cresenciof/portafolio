// Reveals sections as they scroll into view.
//
// Content must never depend on this file to be readable. index.html only hides
// it when IntersectionObserver exists, and drops that class on window load
// unless the flag at the bottom of this file was set — so any failure here
// leaves a fully visible page instead of a blank one.

// threshold is 0, not a ratio. Several reveal targets — the work and personal
// project lists — are taller than the viewport, so their intersection ratio
// climbs slowly: at 0.12 a 3000px block only fired after 360px of it had
// scrolled past, and the top of the section read as blank on the way in. On a
// short viewport a tall enough block could never reach the ratio at all.
//
// rootMargin grows the root 15% past the fold so the fade starts just before
// the element arrives rather than once it is already being read.
const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('in');
    observer.unobserve(entry.target);
  });
}, { threshold: 0, rootMargin: '0px 0px 15% 0px' });

document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

// Last line on purpose: it means "the observer is watching every target". If
// anything above threw, the flag is absent and index.html un-hides the page.
document.documentElement.setAttribute('data-reveal-ready', '');
