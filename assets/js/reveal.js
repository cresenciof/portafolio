// Reveals sections as they scroll into view. The matching CSS only hides
// content when the `js` class is present, so this script failing to load
// degrades to a fully visible page rather than a blank one.

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('in');
    observer.unobserve(entry.target);
  });
}, { threshold: 0.12 });

document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
