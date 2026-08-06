#!/usr/bin/env node
/**
 * generate-sitemap.js
 *
 * Writes sitemap.xml and robots.txt at the repository root from
 * seo.config.json. Only pages that exist on disk are included.
 *
 * lastmod is never guessed. It is emitted only for pages that declare
 * an explicit "lastmod": "YYYY-MM-DD" in seo.config.json, set by hand when
 * that page's main content actually changed. Pages without the field keep
 * no <lastmod> at all, which is better than a date we cannot back up.
 *
 * Node standard library only. No dependencies.
 *
 *   node scripts/generate-sitemap.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG = path.join(ROOT, 'seo.config.json');

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function main() {
  const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  const origin = cfg.site.origin.replace(/\/+$/, '');
  const excluded = new Set(cfg.excludeFromSitemap || []);

  const entries = [];
  const skipped = [];

  cfg.pages.forEach(function (p) {
    if (excluded.has(p.file)) { skipped.push(p.file + ' (excluded)'); return; }
    if (!fs.existsSync(path.join(ROOT, p.file))) { skipped.push(p.file + ' (file not found)'); return; }
    if (p.lastmod && !ISO_DATE.test(p.lastmod)) {
      throw new Error('invalid lastmod on ' + p.file + ': "' + p.lastmod + '" (expected YYYY-MM-DD)');
    }
    entries.push({ loc: origin + (p.path === '/' ? '/' : p.path), lastmod: p.lastmod || '' });
  });

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries.map(function (e) {
      return '  <url>\n    <loc>' + esc(e.loc) + '</loc>\n' +
        (e.lastmod ? '    <lastmod>' + esc(e.lastmod) + '</lastmod>\n' : '') +
        '  </url>';
    }).join('\n') +
    '\n</urlset>\n';

  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml, 'utf8');

  const robots =
    'User-agent: *\n' +
    'Allow: /\n' +
    '\n' +
    'Sitemap: ' + origin + '/sitemap.xml\n';

  fs.writeFileSync(path.join(ROOT, 'robots.txt'), robots, 'utf8');

  console.log('generate-sitemap — origin ' + origin);
  console.log('-'.repeat(60));
  entries.forEach(function (e) { console.log('  + ' + e.loc + (e.lastmod ? '   lastmod ' + e.lastmod : '')); });
  skipped.forEach(function (s) { console.log('  - ' + s); });
  console.log('-'.repeat(60));
  console.log('sitemap.xml: ' + entries.length + ' urls');
  console.log('robots.txt : written');
}

main();
