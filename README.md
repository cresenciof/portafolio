# Portfolio — Cresencio Vázquez Flores

Static single-page portfolio. No build step, no dependencies: open
`index.html` or serve the folder with any static server.

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Structure

```
index.html                 markup only
assets/css/tokens.css      design tokens (color, type, layout scale)
assets/css/base.css        reset, document defaults, a11y utilities
assets/css/layout.css      structural chrome: skip link, nav, sections, footer
assets/css/components.css  hero, stats, work, experience, skills, contact
assets/js/reveal.js        scroll reveal via IntersectionObserver
assets/js/year.js          keeps the footer copyright year current
assets/favicon.svg         CV monogram
public/                    downloadable CV
robots.txt, sitemap.xml    crawler directives
```

Stylesheets are layered and loaded in that order: tokens feed base, base
feeds layout and components. Add new rules to the narrowest layer that
fits.

## Before deploying

1. **Replace the placeholder domain.** `https://example.com` appears in
   `index.html` (canonical, Open Graph, JSON-LD), `robots.txt` and
   `sitemap.xml`. Replace every occurrence:

   ```bash
   grep -rl 'example\.com' . --exclude-dir=.git \
     | xargs sed -i '' 's|https://example\.com|https://YOUR-DOMAIN|g'
   ```

2. **Add a share image.** Create `assets/og-image.png` at 1200×630, then
   uncomment the `og:image` block in `index.html`.

3. **Add the GitHub profile URL.** A markup comment marks the spot in the
   contact section.

4. **Update `sitemap.xml`** `lastmod` when content changes.

## Accessibility notes

The page targets WCAG 2.2 AA. Decisions worth preserving when editing:

- `--dim` and `--muted` both clear 4.5:1 against `--bg`. Verify any new
  color pair before using it for text.
- Content is only hidden by the reveal effect when the `js` class is
  present, so a script failure never blanks the page. Keep the inline
  class-setting script in `<head>`.
- Project entries are `<article>`, not links, because they have no
  destination. Promote one to `<a class="item" href="…">` only when a real
  URL exists — the linked styling is already in `components.css`.
- Every interactive element needs a visible focus state. The global
  `:focus-visible` rule covers this; do not override it with
  `outline: none`.
- The footer year ships as static markup that `year.js` overwrites. Keep
  the static value in `index.html` — it is the no-script fallback, not
  dead code.
