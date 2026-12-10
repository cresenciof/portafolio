// Portfolio v2 behaviour: theme toggle, mobile menu, scroll reveals, current-section marker,
// copy-email button and footer year. Loaded with `defer`. Every feature is additive: the page is
// fully readable and navigable without this file (see the guards in the inline head scripts).
(function () {
  "use strict";
  var root = document.documentElement;

  /* ---- Theme toggle ----
     The theme is already resolved before first paint by the inline head script
     (stored choice, else the system preference). This only adds the control. */
  (function theme() {
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    var media = window.matchMedia("(prefers-color-scheme: dark)");

    function current() {
      return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
    }
    function stored() {
      try {
        var v = localStorage.getItem("theme");
        return v === "light" || v === "dark" ? v : null;
      } catch (err) {
        return null;
      }
    }
    function sync() {
      var dark = current() === "dark";
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? btn.dataset.labelLight : btn.dataset.labelDark);
      var bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (!bg) return;
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < metas.length; i += 1) metas[i].setAttribute("content", bg);
    }
    function apply(theme, persist) {
      root.setAttribute("data-theme", theme);
      if (persist) {
        try { localStorage.setItem("theme", theme); } catch (err) { /* storage blocked: still works for this visit */ }
      }
      sync();
    }

    btn.addEventListener("click", function () {
      root.classList.add("theme-transition");
      apply(current() === "dark" ? "light" : "dark", true);
      setTimeout(function () { root.classList.remove("theme-transition"); }, 320);
    });

    // Keep following the system until the reader makes a choice of their own.
    function onSystemChange(event) {
      if (stored()) return;
      apply(event.matches ? "dark" : "light", false);
    }
    if (media.addEventListener) media.addEventListener("change", onSystemChange);
    else if (media.addListener) media.addListener(onSystemChange);

    if (!root.hasAttribute("data-theme")) root.setAttribute("data-theme", media.matches ? "dark" : "light");
    sync();
    root.setAttribute("data-theme-ready", "");
  })();

  /* ---- Mobile menu: a real button with aria-expanded; Escape and link clicks close it ---- */
  (function menu() {
    var btn = document.getElementById("menu-btn");
    var panel = document.getElementById("nav-links");
    if (!btn || !panel) return;

    function set(open, returnFocus) {
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? btn.dataset.labelClose : btn.dataset.labelOpen);
      panel.classList.toggle("open", open);
      if (!open && returnFocus) btn.focus();
    }
    btn.addEventListener("click", function () {
      set(btn.getAttribute("aria-expanded") !== "true", false);
    });
    panel.addEventListener("click", function (event) {
      if (event.target.closest("a")) set(false, false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && btn.getAttribute("aria-expanded") === "true") set(false, true);
    });
    // Keep keyboard order equal to visual order. On wide screens the links sit between the wordmark
    // and the language switch (their place in the markup). On small screens the panel opens below
    // the bar, so it moves to the end of the bar, right after the button that controls it.
    var wide = window.matchMedia("(min-width: 1024px)");
    var bar = panel.parentNode;
    var anchor = bar.querySelector(".lang");
    function place() {
      if (wide.matches) {
        set(false, false);
        bar.insertBefore(panel, anchor);
      } else {
        bar.appendChild(panel);
      }
    }
    if (wide.addEventListener) wide.addEventListener("change", place);
    else if (wide.addListener) wide.addListener(place);
    place();
  })();

  /* ---- Copy email ---- */
  (function copy() {
    var btn = document.querySelector("[data-copy]");
    var status = document.getElementById("copy-status");
    if (!btn || !status || !navigator.clipboard) return;
    btn.hidden = false;
    btn.addEventListener("click", function () {
      navigator.clipboard.writeText(btn.getAttribute("data-copy")).then(
        function () { status.textContent = btn.dataset.done; },
        function () { status.textContent = btn.dataset.fail; }
      );
      setTimeout(function () { status.textContent = ""; }, 4000);
    });
  })();

  /* ---- Footer year ---- */
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  // Tells the head guard that the controls above are wired; without this flag it drops the
  // `js` class on load and the page falls back to its no-script layout.
  root.setAttribute("data-ready", "");

  if (!("IntersectionObserver" in window)) {
    root.classList.add("no-reveal");
    return;
  }

  /* ---- Current section in the top bar ---- */
  (function spy() {
    var links = {};
    document.querySelectorAll("#nav-links a[href^='#']").forEach(function (a) {
      links[a.getAttribute("href").slice(1)] = a;
    });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        Object.keys(links).forEach(function (id) {
          if (id === entry.target.id) links[id].setAttribute("aria-current", "true");
          else links[id].removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
    Object.keys(links).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    // The hero has no nav entry: observing it clears the marker when the reader is back at the top.
    var top = document.getElementById("top");
    if (top) observer.observe(top);
  })();

  /* ---- Scroll reveals ----
     threshold 0 with a positive bottom margin: tall blocks start fading just before they arrive. */
  var reveal = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("in");
      reveal.unobserve(entry.target);
    });
  }, { threshold: 0, rootMargin: "0px 0px 12% 0px" });
  document.querySelectorAll(".reveal").forEach(function (el) { reveal.observe(el); });
})();
