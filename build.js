#!/usr/bin/env node
'use strict';

/**
 * Renders index.template.html once per locale.
 *
 *   node build.js
 *
 * Outputs index.html (English, site root) and es/index.html (Spanish), plus
 * sitemap.xml. Those files are generated: edit the template or i18n/*.json,
 * never the output.
 *
 * No dependencies, no framework. The site stays a folder of static files.
 *
 * The build fails loudly rather than shipping a broken page — a missing
 * translation key, a stray placeholder or malformed JSON-LD stops it. Silent
 * degradation is how a half-translated page reaches production.
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SITE = 'https://cresenciof.vercel.app';

/* Bumped by hand when content changes. Constants, not new Date(), so a
   rebuild with no edits produces byte-identical output and an empty diff. */
const PUBLISHED = '2026-08-02T00:00:00-05:00';
const MODIFIED = '2026-08-02T00:00:00-05:00';
const LASTMOD = '2026-08-02';

/* `dir: ''` means the site root.

   cvUrl is per-locale configuration rather than an i18n key: a URL is not
   something a translator translates, and every key in i18n/*.json should be.
   The CV itself is hosted on Drive and deliberately not in this repo — see
   "The CV lives outside this repo" in the README. */
const LOCALES = [
  {
    code: 'en', htmlLang: 'en', ogLocale: 'en_US', dir: '', urlPath: '/',
    cvUrl: 'https://drive.google.com/file/d/1iwnSgtmVdzbSRPjUsln57xMQmwDh2ek8/view',
  },
  {
    code: 'es', htmlLang: 'es', ogLocale: 'es_MX', dir: 'es', urlPath: '/es/',
    cvUrl: 'https://drive.google.com/file/d/1pZyZQe_aK1HRpTOpFvL-7KKG-dHvA7iZ/view',
  },
];

const DEFAULT_LOCALE = 'en'; // the x-default target

const BANNER = `<!--
  GENERATED FILE — do not edit.

  Rendered from index.template.html + i18n/<locale>.json by \`node build.js\`.
  Any change made here is overwritten by the next build.
-->`;

/* Strips the template's own "SOURCE FILE" note so it does not end up telling
   readers of the generated page to edit the page they are reading. */
const TEMPLATE_NOTE = /<!--\s*\n\s*SOURCE FILE[\s\S]*?-->/;

function readJson(file) {
  const raw = fs.readFileSync(file, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`${path.relative(ROOT, file)} is not valid JSON: ${err.message}`);
  }
}

/**
 * Every locale must define exactly the same keys. Without this check a key
 * added to en.json and forgotten in es.json fails only at render time, and a
 * key deleted from en.json leaves dead weight in es.json forever.
 */
function assertKeyParity(dicts) {
  const [reference, ...rest] = dicts;
  const refKeys = new Set(Object.keys(reference.data));
  const problems = [];

  for (const { code, data } of rest) {
    const keys = new Set(Object.keys(data));
    const missing = [...refKeys].filter((k) => !keys.has(k));
    const extra = [...keys].filter((k) => !refKeys.has(k));
    if (missing.length) problems.push(`${code}.json is missing: ${missing.join(', ')}`);
    if (extra.length) problems.push(`${code}.json has keys absent from ${reference.code}.json: ${extra.join(', ')}`);
  }

  for (const { code, data } of dicts) {
    const blank = Object.keys(data).filter((k) => String(data[k]).trim() === '');
    if (blank.length) problems.push(`${code}.json has empty values: ${blank.join(', ')}`);
  }

  if (problems.length) throw new Error(`Locale files disagree:\n  - ${problems.join('\n  - ')}`);
}

/** Substitutes {{name}} and {{t.key}}. Values are inserted raw — see the note
 *  at the top of the template about why. */
function render(template, vars) {
  const missing = new Set();
  const out = template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, key) => {
    const value = key.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), vars);
    if (value === undefined) {
      missing.add(key);
      return match;
    }
    return String(value);
  });

  if (missing.size) {
    throw new Error(`Template references undefined values: ${[...missing].sort().join(', ')}`);
  }
  return out;
}

/**
 * Both localized pages advertise every version of the site, themselves
 * included. That is what Google expects; a page that omits itself, or two
 * pages that disagree, get the whole cluster ignored.
 */
function hreflangLinks() {
  const lines = LOCALES.map(
    (l) => `<link rel="alternate" hreflang="${l.code}" href="${SITE}${l.urlPath}">`
  );
  const fallback = LOCALES.find((l) => l.code === DEFAULT_LOCALE);
  lines.push(`<link rel="alternate" hreflang="x-default" href="${SITE}${fallback.urlPath}">`);
  return lines.join('\n');
}

/**
 * The dark palette is declared twice in tokens.css — once for [data-theme="dark"]
 * (the JS path) and once inside the prefers-color-scheme media query (the
 * no-JS path). Plain CSS has no way to share them. Drift between the two is
 * invisible in normal use: you would only see it by disabling JavaScript on a
 * dark-mode machine, which nobody does on purpose.
 */
function assertDarkPaletteInSync() {
  const css = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'tokens.css'), 'utf8');

  const grab = (label, re) => {
    const match = css.match(re);
    if (!match) throw new Error(`tokens.css: could not find the ${label} dark block`);
    return match[1]
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split(';')
      .map((d) => d.trim().replace(/\s+/g, ' '))
      .filter(Boolean)
      .sort();
  };

  const explicit = grab('[data-theme="dark"]', /:root\[data-theme="dark"\]\s*\{([^}]*)\}/);
  const system = grab('prefers-color-scheme', /:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/);

  const only = (a, b) => a.filter((d) => !b.includes(d));
  const missingFromSystem = only(explicit, system);
  const missingFromExplicit = only(system, explicit);

  if (missingFromSystem.length || missingFromExplicit.length) {
    const detail = [
      ...missingFromSystem.map((d) => `  only in [data-theme="dark"]:  ${d}`),
      ...missingFromExplicit.map((d) => `  only in the media query:     ${d}`),
    ].join('\n');
    throw new Error(
      `tokens.css: the two dark-theme blocks have drifted apart.\n${detail}\n` +
        '  Both must declare the same values — see the note above them.'
    );
  }
}

/** Catches an injected value that breaks the structured-data block. */
function assertValidJsonLd(html, label) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error(`${label}: JSON-LD block not found`);
  try {
    JSON.parse(match[1]);
  } catch (err) {
    throw new Error(`${label}: JSON-LD is malformed after substitution — ${err.message}`);
  }
}

function buildSitemap() {
  const entries = LOCALES.map((locale) => {
    const alternates = LOCALES.map(
      (l) => `    <xhtml:link rel="alternate" hreflang="${l.code}" href="${SITE}${l.urlPath}"/>`
    );
    const fallback = LOCALES.find((l) => l.code === DEFAULT_LOCALE);
    alternates.push(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${fallback.urlPath}"/>`
    );
    return [
      '  <url>',
      `    <loc>${SITE}${locale.urlPath}</loc>`,
      ...alternates,
      `    <lastmod>${LASTMOD}</lastmod>`,
      '    <changefreq>monthly</changefreq>',
      `    <priority>${locale.code === DEFAULT_LOCALE ? '1.0' : '0.9'}</priority>`,
      '  </url>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- GENERATED by build.js. Keep the domain in sync with SITE there and with robots.txt. -->',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

function main() {
  const template = fs.readFileSync(path.join(ROOT, 'index.template.html'), 'utf8');

  const dicts = LOCALES.map((locale) => ({
    code: locale.code,
    data: readJson(path.join(ROOT, 'i18n', `${locale.code}.json`)),
  }));
  assertKeyParity(dicts);
  assertDarkPaletteInSync();

  const alternates = hreflangLinks();
  const written = [];

  for (const locale of LOCALES) {
    const t = dicts.find((d) => d.code === locale.code).data;
    const other = LOCALES.find((l) => l.code !== locale.code);

    const html = render(template.replace(TEMPLATE_NOTE, BANNER), {
      t,
      site: SITE,
      html_lang: locale.htmlLang,
      page_url: `${SITE}${locale.urlPath}`,
      og_locale: locale.ogLocale,
      og_locale_alternate: other.ogLocale,
      cv_url: locale.cvUrl,
      hreflang_links: alternates,
      published_time: PUBLISHED,
      modified_time: MODIFIED,
      en_current: locale.code === 'en' ? ' aria-current="true"' : '',
      es_current: locale.code === 'es' ? ' aria-current="true"' : '',
    });

    const label = `${locale.code} (${locale.urlPath})`;
    if (html.includes('{{')) throw new Error(`${label}: unsubstituted placeholder left in output`);
    assertValidJsonLd(html, label);

    /* LinkedIn's Post Inspector warns below 100 characters. Learned the hard
       way — it is cheaper to catch here than after a re-scrape. */
    if (t.og_description.length < 100) {
      console.warn(`  ! ${locale.code}.json og_description is ${t.og_description.length} chars; LinkedIn wants 100+`);
    }

    const dir = path.join(ROOT, locale.dir);
    fs.mkdirSync(dir, { recursive: true });
    const outPath = path.join(dir, 'index.html');
    fs.writeFileSync(outPath, html);
    written.push(`${path.relative(ROOT, outPath)}  (${label}, ${html.length} bytes)`);
  }

  const sitemapPath = path.join(ROOT, 'sitemap.xml');
  fs.writeFileSync(sitemapPath, buildSitemap());
  written.push(`sitemap.xml  (${LOCALES.length} urls with hreflang alternates)`);

  console.log('Built:');
  for (const line of written) console.log(`  ${line}`);
}

try {
  main();
} catch (err) {
  console.error(`\nBuild failed: ${err.message}\n`);
  process.exit(1);
}
