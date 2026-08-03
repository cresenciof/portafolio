# Portfolio — Cresencio Vázquez Flores

Static portfolio in English and Spanish. No framework and no dependencies —
one Node script renders two pages from a single template.

```bash
node build.js                  # regenerate the pages
python3 -m http.server 8000    # then visit http://localhost:8000
```

Serve the folder rather than opening the file directly: asset paths are
root-absolute (`/assets/...`) so that `/es/` resolves them correctly, and
`file://` cannot follow those.

## Structure

```
index.template.html        SOURCE for both pages — edit this
i18n/en.json               English copy
i18n/es.json               Spanish copy
build.js                   renders the template per locale

index.html                 GENERATED — English, served at /
es/index.html              GENERATED — Spanish, served at /es/
sitemap.xml                GENERATED — both URLs with hreflang alternates

assets/css/tokens.css      design tokens (color, type, layout scale)
assets/css/base.css        reset, document defaults, a11y utilities
assets/css/layout.css      structural chrome: skip link, nav, lang switcher, footer
assets/css/components.css  hero, stats, work, experience, skills, contact
assets/js/reveal.js        scroll reveal via IntersectionObserver
assets/js/year.js          keeps the footer copyright year current
assets/js/theme.js         light/dark toggle (theme itself resolves in <head>)
assets/favicon.svg         CV monogram
assets/og-image.png        1200x630 share card (generated, see below)
tools/og-image.html        source for the share card
robots.txt                 crawler directives
```

**`index.html`, `es/index.html` and `sitemap.xml` are build output.** Editing
them works until the next `node build.js`, which silently discards the change.
They carry a `GENERATED FILE` banner as a reminder. Edit
`index.template.html` for structure and `i18n/*.json` for words.

Stylesheets are layered and loaded in that order: tokens feed base, base
feeds layout and components. Add new rules to the narrowest layer that
fits.

**Do not add a `public/` directory.** Vercel detects no framework here, so
it falls back to looking for an output directory — and `public` is the
name it checks first. If that directory exists, Vercel serves *only* its
contents as the site root and `index.html` never ships. Keep static files
under `assets/`. To override this explicitly instead, add a `vercel.json`
with `{"outputDirectory": "."}`.

## Theming

Light and dark, selected by `data-theme` on `<html>`. Light is the default;
with no stored choice the site follows `prefers-color-scheme`.

Everything theme-dependent lives in `tokens.css`. Components read tokens and
never test the theme, so a new theme is one block in one file. If you find
yourself writing a `[data-theme="dark"]` rule in `components.css`, add a
token instead — that is how `--nav-bg`, `--ink-soft`, `--on-accent`,
`--accent-glow` and `--shot-shadow` came to exist.

The dark palette mirrors the light one's **contrast ratios**, not its
lightness: `--muted` is 7.25:1 in light and 7.34:1 in dark, `--dim` 6.62 and
6.65. The hierarchy reads the same in both.

Three things that are easy to break:

- **The anti-FOUC script must stay inline, blocking, and in `<head>`.**
  It sets `data-theme` before the first paint. Move it, defer it, or make it
  external and the page flashes the wrong palette on every load.
- **The two dark blocks in `tokens.css` must stay identical.** One serves
  `[data-theme="dark"]`, the other the no-JS media query. `build.js` fails
  the build if they drift, because nothing else would ever catch it.
- **The reduced-motion override needs its repeated selector.** The universal
  `*` rule is specificity (0,0,0) and cannot beat `.theme-transition *` at
  (0,1,0) — `!important` on both means specificity decides. Verified: with
  only the universal rule the toggle still animated at 0.28s.

`theme.js` only adds the button. Without it the page still renders in the
right theme and still follows the system; the toggle stays hidden (same
reasoning as the reveal guard — a control that cannot work is not shown).

## Internationalization

English is the default and lives at `/`. Spanish lives at `/es/`. Separate
URLs, not a JavaScript swap — a language toggle that rewrites the DOM leaves
search engines with one page and one language, which is the whole reason to
do this properly.

**There is deliberately no `navigator.language` redirect.** Auto-redirecting
sends Googlebot (which crawls from the US) somewhere the reader did not ask
for, hides one language from the index, and traps anyone whose browser
language does not match what they want to read. The switcher in the nav is
the only way the language changes.

### Adding or changing copy

1. Add the key to **both** `i18n/en.json` and `i18n/es.json`.
2. Reference it in `index.template.html` as `{{t.your_key}}`.
3. Run `node build.js`.

The build refuses to produce output when anything is off — a key present in
one locale but not the other, an empty value, a placeholder with no matching
value, or a substitution that breaks the JSON-LD block. A half-translated
page should never be deployable.

Values are inserted **raw, not escaped**, because several strings carry
intentional markup (`<em>`, `<b>`, the contact `<a>`). The locale files are
authored content in this repo; treat them as code, not as user input.

Brand and product names that read identically in both languages — Spot2Nite,
FleetSync, React, Stripe — stay literal in the template instead of becoming
keys, so every key in the JSON is something a translator must actually
translate.

### Adding a third locale

Add `i18n/<code>.json` with the full key set, then one entry to `LOCALES` in
`build.js`. The hreflang block, `og:locale:alternate` and the sitemap all
derive from that array. The nav switcher is the one place still written by
hand in the template.

## Before deploying

1. **Keep the canonical domain in sync.** It lives in `build.js` as `SITE`
   and flows into both pages and the sitemap. `robots.txt` is not generated,
   so change it there too:

   ```bash
   OLD=https://cresenciof.vercel.app
   NEW=https://your-new-domain
   grep -rl "$OLD" build.js robots.txt | xargs sed -i '' "s|$OLD|$NEW|g"
   node build.js
   ```

2. **Bump `LASTMOD`** in `build.js` when content changes, then rebuild.
   `PUBLISHED` and `MODIFIED` live beside it. They are constants rather than
   `new Date()` so that a rebuild with no edits produces a byte-identical
   result and an empty diff.

3. **Commit the generated files.** Vercel then needs no build command and no
   `vercel.json`: it deploys the repo as-is and `/es/` resolves to
   `es/index.html`. This is the recommended setup — it keeps the deploy path
   identical to what it has always been.

   To build on Vercel instead, set Build Command `node build.js` and Output
   Directory `.`. Do **not** leave the output directory blank: with no
   framework detected Vercel looks for `public/`, and if it ever finds one it
   serves only that. See the warning below.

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

There is one CV per language, and each page links only its own: English at
`/`, Spanish at `/es/`. The URLs are `cvUrl` in the `LOCALES` array in
`build.js` — per-locale configuration rather than an i18n key, since a URL is
not something a translator translates. Change it there and rebuild; the
template references it as `{{cv_url}}` in both the hero and the contact row.

Before swapping one in, check the Drive link is shared publicly. A recruiter
who lands on "Request access" is worse off than one who finds no CV at all:

```bash
curl -s -L "https://drive.google.com/file/d/<id>/view" | grep -qi 'request access' \
  && echo "NOT public" || echo "public"
```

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

- Text tiers against `--bg` are `--ink` 15.9:1, `--muted` 7.3:1 and `--dim`
  6.6:1. They deliberately sit well above the 4.5:1 AA floor rather than on
  it — `--dim` carries the 11px chips. Verify any new color pair before
  using it for text.
- **Content must never depend on JavaScript to be readable.** Three guards
  enforce this, and all three have to stay:
  1. The inline `<head>` script adds the `js` class only when
     `IntersectionObserver` exists.
  2. It also removes that class on `window.load` unless `reveal.js` set
     `data-reveal-ready`, so a 404 or parse error un-hides the page.
  3. The `prefers-reduced-motion` block forces `.reveal` opaque with
     `!important`, since reduced motion must not wait on the observer.

  Setting the `js` class unconditionally — as this once did — means any
  failure in `reveal.js` leaves every section at `opacity: 0` forever.
- `reveal.js` uses `threshold: 0`, not a ratio. The work and personal lists
  are taller than the viewport, so their intersection ratio rises slowly: at
  `0.12` the 1923px work block only fired 231px in, and its top read as
  blank while scrolling into it.
- Project entries are `<article>`, not links, because they have no
  destination. Promote one to `<a class="item" href="…">` only when a real
  URL exists — the linked styling is already in `components.css`.
- Every interactive element needs a visible focus state. The global
  `:focus-visible` rule covers this; do not override it with
  `outline: none`.
- The footer year ships as static markup that `year.js` overwrites. Keep
  the static value in `index.html` — it is the no-script fallback, not
  dead code.
