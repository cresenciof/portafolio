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
assets/og-image.png        1200x630 share card (generated, see below)
tools/og-image.html        source for the share card
robots.txt, sitemap.xml    crawler directives
```

Stylesheets are layered and loaded in that order: tokens feed base, base
feeds layout and components. Add new rules to the narrowest layer that
fits.

**Do not add a `public/` directory.** Vercel detects no framework here, so
it falls back to looking for an output directory — and `public` is the
name it checks first. If that directory exists, Vercel serves *only* its
contents as the site root and `index.html` never ships. Keep static files
under `assets/`. To override this explicitly instead, add a `vercel.json`
with `{"outputDirectory": "."}`.

## Before deploying

1. **Keep the canonical domain in sync.** It currently resolves to
   `https://cresenciof.vercel.app` and appears in `index.html` (canonical,
   Open Graph, JSON-LD), `robots.txt` and `sitemap.xml`. On a domain change,
   replace every occurrence at once:

   ```bash
   OLD=https://cresenciof.vercel.app
   NEW=https://your-new-domain
   grep -rl "$OLD" . --exclude-dir=.git | xargs sed -i '' "s|$OLD|$NEW|g"
   ```

2. **Update `sitemap.xml`** `lastmod` when content changes.

## Regenerating the share image

`assets/og-image.png` is rendered from `tools/og-image.html`, which reuses
the site tokens so the card and the page share one design. It is built with
headless Chrome rather than an SVG because the three webfonts are loaded
from Google Fonts at render time — an SVG would fall back to whatever is
installed locally and stop matching the site.

Render at 2x and downscale, which gives noticeably cleaner text than
rendering at 1x:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=2 --window-size=1200,630 \
  --virtual-time-budget=6000 \
  --screenshot=/tmp/og-2x.png \
  "file://$PWD/tools/og-image.html"

magick /tmp/og-2x.png -resize 1200x630 -strip -quality 92 assets/og-image.png
```

`--virtual-time-budget` matters: without it Chrome may screenshot before the
webfonts finish loading, silently producing a card in fallback typefaces.

After changing the image, re-scrape the URL in the
[LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) — social
platforms cache share cards aggressively.

## The CV lives outside this repo

The CV is hosted on Google Drive and linked from the hero and contact
sections. It is deliberately not committed here, and `*.pdf` is ignored to
keep it that way.

Two reasons. It carries a personal phone number, which a page served from
an indexed domain hands straight to scrapers. And it quotes employer
metrics, which do not belong in a public repository. Hosting it externally
also means access can be revoked without a redeploy.

To swap it, replace the Drive URL in the two `CV (PDF)` links in
`index.html`.

## Analytics

Vercel Web Analytics and Speed Insights are loaded from `index.html` as two
deferred scripts. No npm package and no build step: the dashboard also
offers an `@vercel/analytics` + `inject()` flow, but that assumes a bundler
this project does not have.

Both scripts are additive — the page does not depend on them, and their
paths 404 harmlessly when previewing locally.

Two things to know:

- **Web Analytics must be enabled in the Vercel dashboard**, and its routes
  only appear *after the next deployment*. Probing the URL before deploying
  will return 404 even when it is correctly enabled.
- The dashboard also exposes a **project-unique script path** such as
  `/AbC123xy/script.js`. It behaves identically to `/_vercel/insights/script.js`
  but is not on ad-blocker filter lists, so it captures traffic the stable
  path misses. Swap it in when convenient — it is a one-line change.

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
