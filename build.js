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
 * The template owns the page structure. The words live in i18n/<locale>.json.
 * This file owns the per-locale configuration, the repeated blocks rendered
 * from the JSON lists (stats, project entries, experience rows, skill groups),
 * the structured data and the sitemap.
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

const EMAIL = 'cresenciofl@icloud.com';
const LINKEDIN = 'https://www.linkedin.com/in/cresenciof/';
const GITHUB = 'https://github.com/cresenciof';

/* Bumped by hand when content changes. Constants, not new Date(), so a
   rebuild with no edits produces byte-identical output and an empty diff. */
const PUBLISHED = '2026-08-02T00:00:00-05:00';
const MODIFIED = '2026-12-10T00:00:00-05:00';
const LASTMOD = '2026-12-10';

/* `dir: ''` means the site root.

   cvUrl and ogImage are per-locale configuration rather than i18n keys: a URL
   is not something a translator translates. The CV itself is hosted on Drive
   and deliberately not in this repo — see "The CV lives outside this repo" in
   the README. */
const LOCALES = [
  {
    code: 'en', htmlLang: 'en', ogLocale: 'en_US', dir: '', urlPath: '/',
    ogImage: '/assets/og-image.png',
    cvUrl: 'https://drive.google.com/file/d/1iwnSgtmVdzbSRPjUsln57xMQmwDh2ek8/view',
  },
  {
    code: 'es', htmlLang: 'es', ogLocale: 'es_MX', dir: 'es', urlPath: '/es/',
    ogImage: '/assets/og-image-es.png',
    cvUrl: 'https://drive.google.com/file/d/1pZyZQe_aK1HRpTOpFvL-7KKG-dHvA7iZ/view',
  },
];

const DEFAULT_LOCALE = 'en'; // the x-default target

/* The first FEATURED work entries get the wide layout; the rest go to the grid. */
const FEATURED = 2;

/* The `sizes` attribute of each screenshot. They mirror the breakpoints in
   assets/css/site.css; change both together. */
const SIZES_FEATURED = '(min-width: 1120px) 570px, (min-width: 900px) 52vw, calc(100vw - 40px)';
const SIZES_PERSONAL = '(min-width: 1120px) 485px, (min-width: 800px) 44vw, calc(100vw - 40px)';

/* With three or more personal projects the list switches from two columns to three
   (`.trio`), so no entry is left alone on a second row. */
const TRIO_AT = 3;
const SIZES_TRIO = '(min-width: 1000px) 330px, calc(100vw - 40px)';

/* Fields of a project entry that must be identical in every locale. */
const NEUTRAL_ITEM_FIELDS = ['year', 'shot', 'stack', 'links'];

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

const kindOf = (value) => (Array.isArray(value) ? 'list' : value === null ? 'null' : typeof value);

/** Collects every place where `other` does not have the shape of `ref`. */
function shapeProblems(ref, other, at, problems) {
  const refKind = kindOf(ref);
  const otherKind = kindOf(other);
  if (refKind !== otherKind) {
    problems.push(`${at}: ${refKind} in one locale, ${otherKind} in the other`);
    return;
  }
  if (refKind === 'list') {
    if (ref.length !== other.length) {
      problems.push(`${at}: ${ref.length} entries in one locale, ${other.length} in the other`);
    }
    for (let i = 0; i < Math.min(ref.length, other.length); i += 1) {
      shapeProblems(ref[i], other[i], `${at}.${i}`, problems);
    }
    return;
  }
  if (refKind === 'object') {
    for (const key of Object.keys(ref)) {
      if (!(key in other)) problems.push(`${at}.${key}: missing`);
      else shapeProblems(ref[key], other[key], `${at}.${key}`, problems);
    }
    for (const key of Object.keys(other)) {
      if (!(key in ref)) problems.push(`${at}.${key}: absent from the reference locale`);
    }
  }
}

function blankValues(value, at, found) {
  const kind = kindOf(value);
  if (kind === 'list') value.forEach((v, i) => blankValues(v, `${at}.${i}`, found));
  else if (kind === 'object') Object.keys(value).forEach((k) => blankValues(value[k], at ? `${at}.${k}` : k, found));
  else if (kind !== 'string' || value.trim() === '') found.push(at);
}

/**
 * Every locale must have exactly the same structure: the same keys, the same
 * number of entries in every list, and a non-empty string at every leaf.
 * Without this check a key added to en.json and forgotten in es.json fails
 * only at render time, and a project added to one language silently never
 * appears in the other.
 *
 * Project entries also carry fields that are not translated (year, screenshot,
 * stack, link targets). They are repeated in each file so an entry reads whole,
 * and compared here so the copies cannot drift apart.
 */
function assertLocaleParity(dicts) {
  const [reference, ...rest] = dicts;
  const problems = [];

  for (const { code, data } of rest) {
    const found = [];
    shapeProblems(reference.data, data, '', found);
    problems.push(...found.map((p) => `${code}.json vs ${reference.code}.json — ${p.replace(/^\./, '')}`));

    for (const list of ['work', 'personal']) {
      const refItems = (reference.data[list] && reference.data[list].items) || [];
      const items = (data[list] && data[list].items) || [];
      refItems.forEach((refItem, i) => {
        for (const field of NEUTRAL_ITEM_FIELDS) {
          if (items[i] && JSON.stringify(refItem[field]) !== JSON.stringify(items[i][field])) {
            problems.push(`${code}.json ${list}.items.${i}.${field} differs from ${reference.code}.json; it is not a translated field`);
          }
        }
      });
    }
  }

  for (const { code, data } of dicts) {
    const blank = [];
    blankValues(data, '', blank);
    if (blank.length) problems.push(`${code}.json has empty or non-text values: ${blank.join(', ')}`);
  }

  if (problems.length) throw new Error(`Locale files disagree:\n  - ${problems.join('\n  - ')}`);
}

/** Escapes text for use inside a double-quoted attribute. Entities already
 *  written in the copy (&amp;) are left alone. */
const attr = (s) => String(s).replace(/&(?!amp;|quot;|lt;|gt;)/g, '&amp;').replace(/"/g, '&quot;');

const FILTERS = { attr };

/** Substitutes {{name}}, {{t.path.to.key}} and {{t.key | attr}}. Values are
 *  inserted raw unless a filter is named — see the note at the top of the
 *  template about why. */
function render(template, vars) {
  const missing = new Set();
  const out = template.replace(/\{\{\s*([\w.]+)\s*(?:\|\s*(\w+)\s*)?\}\}/g, (match, key, filter) => {
    const value = key.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), vars);
    if (value === undefined || (filter && !FILTERS[filter])) {
      missing.add(filter && !FILTERS[filter] ? `${key} | ${filter} (unknown filter)` : key);
      return match;
    }
    if (typeof value !== 'string') {
      missing.add(`${key} (not a text value)`);
      return match;
    }
    return filter ? FILTERS[filter](value) : value;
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
  return lines.join('\n    ');
}

/* ---------- Repeated blocks ----------
   The template holds one placeholder per list; these render the entries. The
   indentation inside the strings is the indentation of the generated page. */

const pad = (n) => String(n).padStart(2, '0');

const chips = (items) => `<ul class="chips">${items.map((s) => `<li>${s}</li>`).join('')}</ul>`;

function externalLink(t, url, label) {
  return `<a class="tlink" href="${url}" target="_blank" rel="noopener noreferrer"><span class="t">${label}</span> <span class="arr" aria-hidden="true">↗</span><span class="vh">${t.ui.new_tab}</span></a>`;
}

/** A link is either `{ kind, url }`, labelled from work.link_labels, or
 *  `{ label, url }` for a name that reads the same in every language. */
function linkLabel(t, link, where) {
  if (link.label) return link.label;
  const label = t.work.link_labels[link.kind];
  if (!label) throw new Error(`${where}: link kind "${link.kind}" has no entry in work.link_labels`);
  return label;
}

function assertScreenshot(shot, where) {
  for (const file of [`${shot}.webp`, `${shot}-800.webp`]) {
    if (!fs.existsSync(path.join(ROOT, 'assets', 'work', file))) {
      throw new Error(`${where}: assets/work/${file} does not exist`);
    }
  }
}

function caseEntry(t, item, n, where, { feature = false, sizes, shotFirst = false } = {}) {
  let shot = '';
  if (item.shot) {
    assertScreenshot(item.shot, where);
    shot = `
              <figure class="shot">
                <img src="/assets/work/${item.shot}.webp" srcset="/assets/work/${item.shot}-800.webp 800w, /assets/work/${item.shot}.webp 1200w" sizes="${sizes}" width="1200" height="750" loading="lazy" decoding="async" alt="${attr(item.alt)}">
              </figure>`;
  }

  const rows = [];
  if (item.role) {
    const org = item.org ? ` <span class="org">· ${item.org}</span>` : '';
    rows.push(`<div><dt>${t.work.labels.role}</dt><dd>${item.role}${org}</dd></div>`);
  }
  if (item.outcome) rows.push(`<div><dt>${t.work.labels.outcome}</dt><dd class="out">${item.outcome}</dd></div>`);
  rows.push(`<div><dt>${t.work.labels.stack}</dt><dd>${chips(item.stack)}</dd></div>`);
  if (item.links) {
    const links = item.links.map((link) => externalLink(t, link.url, linkLabel(t, link, where))).join('');
    rows.push(`<div><dt>${t.work.labels.links}</dt><dd><div class="links">${links}</div></dd></div>`);
  }

  const head = `
                <p class="case-top"><span class="no" aria-hidden="true">${pad(n)}</span><span class="yr">${item.year}</span></p>
                <h3>${item.name}</h3>
                <p class="desc">${item.description}</p>`;
  const meta = `
                <dl class="meta">
                  ${rows.join('\n                  ')}
                </dl>`;

  return `
            <li>
              <article class="case${feature ? ' feature' : ''} reveal">${shotFirst ? shot : ''}${head}${shotFirst ? '' : shot}${meta}
              </article>
            </li>`;
}

function blocks(t, code) {
  const work = t.work.items;
  const at = (list, i) => `${code}.json ${list}.items.${i}`;
  return {
    stats: t.hero.stats
      .map((s) => `<div class="stat"><dt>${s.label}</dt><dd>${s.value}</dd></div>`)
      .join('\n            '),
    featured_cases: work
      .slice(0, FEATURED)
      .map((item, i) => caseEntry(t, item, i + 1, at('work', i), { feature: true, sizes: SIZES_FEATURED }))
      .join(''),
    more_cases: work
      .slice(FEATURED)
      .map((item, i) => caseEntry(t, item, i + FEATURED + 1, at('work', i + FEATURED)))
      .join(''),
    personal_class: t.personal.items.length >= TRIO_AT ? 'pair trio' : 'pair',
    personal_cases: t.personal.items
      .map((item, i) =>
        caseEntry(t, item, i + 1, at('personal', i), {
          shotFirst: true,
          sizes: t.personal.items.length >= TRIO_AT ? SIZES_TRIO : SIZES_PERSONAL,
        }),
      )
      .join(''),
    experience_rows: t.experience.items
      .map((x) => `<li><span class="when">${x.when}</span><span class="co">${x.company}</span><span class="rl">${x.role}</span></li>`)
      .join('\n            '),
    skill_groups: t.skills.groups
      .map((g) => `<div class="skill"><h3>${g.name}</h3>${chips(g.items)}</div>`)
      .join('\n            '),
  };
}

/** Structured data. Built as an object and serialized, so no value can break
 *  the block; `<` is escaped so no string can close the script element. */
function jsonLd(t, locale) {
  const url = `${SITE}${locale.urlPath}`;
  const image = `${SITE}${locale.ogImage}`;
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Cresencio Vázquez Flores',
        inLanguage: LOCALES.map((l) => l.htmlLang), publisher: { '@id': `${SITE}/#person` },
      },
      {
        '@type': 'ProfilePage', '@id': `${url}#profilepage`, url, name: t.meta.title,
        description: t.meta.description, inLanguage: locale.htmlLang,
        isPartOf: { '@id': `${SITE}/#website` }, dateCreated: PUBLISHED, dateModified: MODIFIED,
        mainEntity: { '@id': `${SITE}/#person` }, primaryImageOfPage: { '@id': `${url}#primaryimage` },
      },
      {
        '@type': 'ImageObject', '@id': `${url}#primaryimage`, url: image, contentUrl: image,
        width: 1200, height: 630, caption: t.meta.og_image_alt, inLanguage: locale.htmlLang,
      },
      {
        '@type': 'Person', '@id': `${SITE}/#person`, name: 'Cresencio Vázquez Flores',
        givenName: 'Cresencio', familyName: 'Vázquez Flores',
        jobTitle: t.meta.job_title, description: t.meta.description, email: `mailto:${EMAIL}`, url: `${SITE}/`,
        address: { '@type': 'PostalAddress', addressLocality: 'Cancún', addressCountry: 'MX' },
        sameAs: [LINKEDIN, GITHUB],
        worksFor: { '@type': 'Organization', name: 'Foxlabs Developers' },
        alumniOf: { '@type': 'EducationalOrganization', name: 'ITSR' },
        knowsAbout: ['React', 'Next.js', 'React Native', 'TypeScript', 'Node.js', 'Elixir', 'Phoenix', 'GraphQL', 'PostgreSQL', 'AWS'],
      },
    ],
  };
  return JSON.stringify(graph, null, 2).replace(/</g, '\\u003c');
}

/**
 * The dark palette is declared twice in site.css — once for [data-theme="dark"]
 * (the JS path) and once inside the prefers-color-scheme media query (the
 * no-JS path). Plain CSS has no way to share them. Drift between the two is
 * invisible in normal use: you would only see it by disabling JavaScript on a
 * dark-mode machine, which nobody does on purpose.
 */
function assertDarkPaletteInSync() {
  const css = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'site.css'), 'utf8');

  const grab = (label, re) => {
    const match = css.match(re);
    if (!match) throw new Error(`site.css: could not find the ${label} dark block`);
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
      `site.css: the two dark-theme blocks have drifted apart.\n${detail}\n` +
        '  Both must declare the same values — see the note above them.'
    );
  }
}

/** Catches anything that breaks the structured-data block. */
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
  const fallback = LOCALES.find((l) => l.code === DEFAULT_LOCALE);
  const entries = LOCALES.map((locale) => {
    const alternates = LOCALES.map(
      (l) => `    <xhtml:link rel="alternate" hreflang="${l.code}" href="${SITE}${l.urlPath}"/>`
    );
    alternates.push(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${fallback.urlPath}"/>`
    );
    return [
      '  <url>',
      `    <loc>${SITE}${locale.urlPath}</loc>`,
      ...alternates,
      `    <lastmod>${LASTMOD}</lastmod>`,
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
  if (!TEMPLATE_NOTE.test(template)) {
    throw new Error('index.template.html: the SOURCE FILE note is missing, so the GENERATED banner has nowhere to go');
  }

  const dicts = LOCALES.map((locale) => ({
    code: locale.code,
    data: readJson(path.join(ROOT, 'i18n', `${locale.code}.json`)),
  }));
  assertLocaleParity(dicts);
  assertDarkPaletteInSync();

  const alternates = hreflangLinks();
  const written = [];

  for (const locale of LOCALES) {
    const t = dicts.find((d) => d.code === locale.code).data;
    const other = LOCALES.find((l) => l.code !== locale.code);
    const label = `${locale.code} (${locale.urlPath})`;

    if (!fs.existsSync(path.join(ROOT, locale.ogImage))) {
      throw new Error(`${label}: ${locale.ogImage} does not exist`);
    }

    const html = render(template.replace(TEMPLATE_NOTE, BANNER), {
      t,
      ...blocks(t, locale.code),
      html_lang: locale.htmlLang,
      page_url: `${SITE}${locale.urlPath}`,
      og_locale: locale.ogLocale,
      og_locale_alternate: other.ogLocale,
      og_image_url: `${SITE}${locale.ogImage}`,
      cv_url: locale.cvUrl,
      email: EMAIL,
      linkedin_url: LINKEDIN,
      github_url: GITHUB,
      hreflang_links: alternates,
      json_ld: jsonLd(t, locale),
      en_current: locale.code === 'en' ? ' aria-current="true"' : '',
      es_current: locale.code === 'es' ? ' aria-current="true"' : '',
    });

    if (html.includes('{{')) throw new Error(`${label}: unsubstituted placeholder left in output`);
    assertValidJsonLd(html, label);

    /* LinkedIn's Post Inspector warns below 100 characters. Learned the hard
       way — it is cheaper to catch here than after a re-scrape. */
    if (t.meta.og_description.length < 100) {
      console.warn(`  ! ${locale.code}.json meta.og_description is ${t.meta.og_description.length} chars; LinkedIn wants 100+`);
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
