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
index.template.html        SOURCE for both pages — edit this for structure
i18n/en.json               English copy — edit this for words
i18n/es.json               Spanish copy
build.js                   renders the template per locale

index.html                 GENERATED — English, served at /
es/index.html              GENERATED — Spanish, served at /es/
sitemap.xml                GENERATED — both URLs with hreflang alternates

404.html                   not-found page (hand-written, self-contained, noindex)
robots.txt                 crawler directives (hand-written)
vercel.json                response headers (security, asset caching)
.vercelignore              keeps build inputs out of the deployment
googleaed2730e7a21dda2.html   Google Search Console verification — do not touch

assets/css/site.css        the whole stylesheet: tokens, base, components, motion, print
assets/js/main.js          theme toggle, mobile menu, reveals, section marker, copy email, year
assets/work/*.webp         project screenshots, 1200w plus an 800w variant each
assets/og-image.png        1200x630 share card, English
assets/og-image-es.png     1200x630 share card, Spanish
assets/favicon.svg         CV monogram (plus the PNG/ICO set and the web manifest)

tools/og-image.html        source for the English share card
tools/og-image-es.html     source for the Spanish share card
tools/og.mjs               renders a share-card source to PNG
```

**`index.html`, `es/index.html` and `sitemap.xml` are build output.** Editing
them works until the next `node build.js`, which silently discards the change.
They carry a `GENERATED` banner as a reminder. Edit `index.template.html` for
structure and `i18n/*.json` for words.

**Do not add a `public/` directory.** Vercel detects no framework here, so
it falls back to looking for an output directory — and `public` is the
name it checks first. If that directory exists, Vercel serves *only* its
contents as the site root and `index.html` never ships. Keep static files
under `assets/`. To override this explicitly instead, add
`"outputDirectory": "."` to `vercel.json`.

## How a page is put together

Three places, each with one job:

- **`index.template.html`** is the document: head, navigation, hero, the six
  sections, footer, analytics. Change the structure here.
- **`i18n/<locale>.json`** holds every word, grouped by section (`meta`,
  `ui`, `nav`, `hero`, `about`, `work`, `personal`, `experience`, `skills`,
  `contact`, `footer`).
- **`build.js`** holds what is neither: per-locale configuration (`LOCALES`:
  URL path, Open Graph locale, share image, CV link), contact constants
  (`EMAIL`, `LINKEDIN`, `GITHUB`), the dates, the structured data, and the
  markup of the *repeated* blocks — one stat, one project entry, one
  experience row, one skill group. The template has a single placeholder per
  list (`{{stats}}`, `{{featured_cases}}`, `{{more_cases}}`,
  `{{personal_cases}}`, `{{experience_rows}}`, `{{skill_groups}}`); the
  functions under "Repeated blocks" in `build.js` render the entries.

Placeholders in the template:

| Form | Meaning |
|---|---|
| `{{t.hero.lead}}` | text from the locale JSON, by dotted path |
| `{{t.about.paragraphs.0}}` | a number indexes a list |
| `{{t.meta.title \| attr}}` | the same text, escaped for an attribute value |
| `{{page_url}}`, `{{cv_url}}`, `{{stats}}` … | values computed by `build.js` |

Text is inserted **raw, not escaped**, unless piped through `attr`, because
several strings carry intentional markup (`<em>`, `<b>`, `<span class="nb">`).
The locale files are authored content in this repo; treat them as code, not
as user input.

### Changing words

Edit the value in **both** `i18n/en.json` and `i18n/es.json`, then run
`node build.js`.

### Adding a project

Add one object to `work.items` (or `personal.items`) in **both** locale files,
at the same position:

```json
{
  "year": "2026",
  "name": "Project name",
  "shot": "project-name",
  "alt": "What the screenshot shows.",
  "description": "One or two sentences.",
  "role": "Your role",
  "org": "Company",
  "outcome": "The measurable result",
  "stack": ["Next.js", "Stripe"],
  "links": [
    { "kind": "live", "url": "https://example.com/" },
    { "label": "App Store", "url": "https://apps.apple.com/..." }
  ]
}
```

- `shot`, `alt`, `role`, `org`, `outcome` and `links` are optional; a row
  that has no value is simply not rendered. `shot` and `alt` go together.
- `shot` is a file name without extension. It needs two files:
  `assets/work/<shot>.webp` (1200x750) and `assets/work/<shot>-800.webp`
  (800x500). The build stops if either is missing.
- A link is either `{ "kind": … }`, labelled per language from
  `work.link_labels` (`live`, `source`, `releases`), or `{ "label": … }` for
  a name that reads the same in every language.
- `year`, `shot`, `stack` and `links` are not translated. They are repeated
  in each file so an entry reads whole, and the build stops if the copies
  differ.
- The first two `work.items` get the wide featured layout (`FEATURED` in
  `build.js`); the rest go to the grid.
- `personal.items` lays out in two columns; with three or more entries it
  switches to three columns from 1000px (`TRIO_AT` in `build.js`, the
  `.trio` rules in `site.css`), so no entry is left alone on a second row.
  Its screenshots use the `sizes` of the active layout.

### Adding a new piece of text

1. Add the key to **both** locale files.
2. Reference it in `index.template.html` as `{{t.section.key}}`.
3. Run `node build.js`.

### What stops the build

The build refuses to produce output when anything is off — a half-translated
page should never be deployable:

- a locale file that is not valid JSON;
- a key, or a list entry, present in one locale but not the other;
- an empty value;
- a non-translated project field that differs between locales;
- a placeholder with no matching value, an unknown filter, or `{{` left in
  the output;
- a screenshot or share image that does not exist;
- structured data that does not parse;
- the two dark palettes in `site.css` drifting apart (see Theming).

## Theming

Light and dark, selected by `data-theme` on `<html>`. With no stored choice
the site follows `prefers-color-scheme`, and keeps following live system
changes until the reader uses the toggle.

Everything theme-dependent is a token in the "Tokens" block at the top of
`assets/css/site.css`. Components read tokens and never test the theme, so a
new theme is one block. If you find yourself writing a `[data-theme="dark"]`
rule for a component, add a token instead — that is how `--nav-bg`,
`--ink-soft`, `--on-accent`, `--accent-glow` and `--shot-shadow` came to
exist.

The dark palette mirrors the light one's **contrast ratios**, not its
lightness: `--muted` is 7.25:1 in light and 7.34:1 in dark, `--dim` 6.62 and
6.65. The hierarchy reads the same in both.

Three things that are easy to break:

- **The theme script must stay inline, blocking, and in `<head>`, before the
  stylesheet.** It sets `data-theme` before the first paint. Move it, defer
  it, or make it external and the page flashes the wrong palette on every
  load.
- **The two dark blocks in `site.css` must stay identical.** One serves
  `[data-theme="dark"]`, the other the no-JS media query. `build.js` fails
  the build if they drift, because nothing else would ever catch it.
- **The reduced-motion override needs its repeated `.theme-transition`
  selector.** The universal `*` rule is specificity (0,0,0) and cannot beat
  `.theme-transition *` at (0,1,0) — `!important` on both means specificity
  decides.

`main.js` only adds the button. Without it the page still renders in the
right theme and still follows the system; the toggle stays hidden (a control
that cannot work is not shown).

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

### Adding a third locale

Add `i18n/<code>.json` with the full structure, then one entry to `LOCALES`
in `build.js`. The hreflang block and the sitemap derive from that array.
Two places are still written for two languages: the nav switcher in the
template, and `og:locale:alternate`.

## Deploying

Vercel serves this repository as static files, with no build step: **the
generated files are committed.** Run `node build.js` and commit its output
together with the change that caused it.

1. **Keep the canonical domain in sync.** It lives in `build.js` as `SITE`
   and flows into both pages and the sitemap. `robots.txt` is not generated,
   so change it there too:

   ```bash
   OLD=https://cresenciof.vercel.app
   NEW=https://your-new-domain
   grep -rl "$OLD" build.js robots.txt | xargs sed -i '' "s|$OLD|$NEW|g"
   node build.js
   ```

2. **Bump `MODIFIED` and `LASTMOD`** in `build.js` when content changes,
   then rebuild. `PUBLISHED` lives beside them. They are constants rather
   than `new Date()` so that a rebuild with no edits produces a
   byte-identical result and an empty diff.

3. **`vercel.json` only sets response headers**: four security headers on
   every response and a one-day cache on images, icons and the manifest. It
   deliberately leaves two options alone:
   - no `cleanUrls` — it would redirect
     `/googleaed2730e7a21dda2.html` to an extensionless URL, and Search
     Console expects the verification file at its exact path;
   - no `trailingSlash` — `/es` and `/es/` both keep answering, as they
     always have. The canonical and hreflang tags name `/es/`.

   There is no `X-Robots-Tag` header. Indexing is controlled by the
   `robots` meta tag of each page (`index, follow`; `404.html` is
   `noindex`).

4. **`.vercelignore` keeps the build inputs out of the deployment**
   (`build.js`, `index.template.html`, `i18n/`, `tools/`, `README.md`), so
   they are not reachable over HTTP. `robots.txt` still disallows them as a
   fallback. This only works because Vercel does not build: if you ever set
   Build Command `node build.js` (with Output Directory `.` — never blank,
   see the `public/` warning above), remove `build.js`,
   `index.template.html` and `i18n` from `.vercelignore` first.

5. **`404.html`** at the root is what Vercel serves for unknown paths. It is
   a single self-contained file with its own inline styles, in both
   languages, and is not produced by the build.

## Regenerating the share images

Each language has its own card, rendered from an HTML source that reuses the
site tokens so the card and the page share one design. They are built with
headless Chrome rather than an SVG because the webfonts are loaded from
Google Fonts at render time — an SVG would fall back to whatever is installed
locally and stop matching the site.

```bash
node tools/og.mjs tools/og-image-es.html assets/og-image-es.png
```

`tools/og.mjs` has no dependencies. It needs Node 22+ and Google Chrome (set
`CHROME=/path/to/chrome` when it is not in the default macOS location), waits
for the fonts, and stops if none loaded. It renders at 1x, which is how
`assets/og-image-es.png` was produced.

`assets/og-image.png` (English) was rendered at 2x and downscaled, which
gives slightly cleaner text. To reproduce it exactly:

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

After changing an image, re-scrape the URL in the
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

Vercel Web Analytics and Speed Insights are loaded at the end of the template
as two deferred scripts. No npm package and no build step: the dashboard also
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

- Text tiers against `--bg` are `--ink` 16.1:1, `--muted` 7.3:1 and `--dim`
  6.6:1. They deliberately sit well above the 4.5:1 AA floor rather than on
  it — `--dim` carries the 11px chips. Verify any new color pair before
  using it for text.
- **Content must never depend on JavaScript to be readable.** Three guards
  enforce this, and all three have to stay:
  1. The second inline `<head>` script adds the `js` class, which is what
     hides `.reveal` blocks and collapses the mobile menu.
  2. The same script removes that class on `window.load` unless `main.js`
     set `data-ready`, so a 404 or parse error restores the complete
     no-script layout: everything visible, nav links in the page, no
     toggle or menu button.
  3. The `prefers-reduced-motion` block forces `.reveal` opaque with
     `!important`, since reduced motion must not wait on the observer.
     Without `IntersectionObserver`, `main.js` adds `no-reveal` for the same
     effect.
- The reveal observer uses `threshold: 0`, not a ratio. The work lists are
  taller than the viewport, so their intersection ratio rises slowly and a
  ratio threshold leaves the top of a block blank while scrolling into it.
- **Keyboard order equals visual order.** On small screens `main.js` moves
  the nav links to the end of the bar, right after the menu button that
  opens them. The menu is a real button with `aria-expanded`; Escape closes
  it and returns focus.
- Interactive targets are at least 44px. Keep that when adding controls.
- Project entries are `<article>`, not links, because the entry itself has
  no destination; its links live in the "Links" row.
- Every interactive element needs a visible focus state. The global
  `:focus-visible` rule covers this; do not override it with
  `outline: none`.
- The copy-email button ships `hidden` and `main.js` reveals it only when
  the Clipboard API exists. The result is announced through the
  `role="status"` line below it.
- The footer year ships as static markup that `main.js` overwrites. Keep
  the static value in the template — it is the no-script fallback, not
  dead code.
- `site.css` ends with a print stylesheet that turns the page into a clean
  one-document résumé.
