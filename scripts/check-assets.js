#!/usr/bin/env node
/**
 * check-assets.js
 *
 * Verifies that every image path in data/brands.json points at a file that
 * actually exists, using the path exactly as written — no extension probing.
 *
 * js/finished.js used to retry .jpg / .png / .webp / .jpeg on failure, which
 * hid wrong paths behind a burst of 404s. That retry is gone, so a path that
 * does not resolve on the first request is now a visible defect and this
 * check is what catches it before deploy.
 *
 * Checks, for every brand with published !== false:
 *   - logo exists
 *   - hero exists, when a hero is set
 *   - every entry of photos exists
 *
 * Unpublished brands are not rendered, so their missing images are reported
 * as warnings only and never fail the build.
 *
 * Node standard library only. No dependencies.
 *
 *   node scripts/check-assets.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data/brands.json');

let pass = 0;
const fails = [];
const warns = [];

function check(cond, msg) { cond ? pass++ : fails.push(msg); }

if (!fs.existsSync(DATA)) {
  console.error('data/brands.json not found at ' + DATA);
  process.exit(1);
}

let doc;
try {
  doc = JSON.parse(fs.readFileSync(DATA, 'utf8'));
} catch (e) {
  console.error('data/brands.json is not valid JSON — ' + e.message);
  process.exit(1);
}

const brands = doc.brands || [];
const published = brands.filter(function (b) { return b.published !== false; });
const hidden = brands.filter(function (b) { return b.published === false; });

/** Every image path a brand declares, tagged with the field it came from. */
function imagePaths(b) {
  const out = [];
  if (b.logo) out.push({ key: 'logo', p: b.logo });
  if (b.hero) out.push({ key: 'hero', p: b.hero });
  (b.photos || []).forEach(function (p, i) { out.push({ key: 'photos[' + i + ']', p: p }); });
  return out;
}

/** Same-basename file with a different extension — the likely intended target. */
function nearMiss(p) {
  const dir = path.join(ROOT, path.dirname(p));
  if (!fs.existsSync(dir)) return null;
  const stem = path.basename(p).replace(/\.[^.]+$/, '');
  const hit = fs.readdirSync(dir).find(function (f) {
    return f !== path.basename(p) && f.replace(/\.[^.]+$/, '') === stem;
  });
  return hit ? path.posix.join(path.dirname(p).replace(/\\/g, '/'), hit) : null;
}

published.forEach(function (b) {
  check(!!b.logo, b.id + ': published brand has no logo path');
  imagePaths(b).forEach(function (img) {
    const exists = fs.existsSync(path.join(ROOT, img.p));
    const near = exists ? null : nearMiss(img.p);
    check(exists, b.id + ' ' + img.key + ': missing — ' + img.p +
      (near ? '  (did you mean ' + near + '?)' : ''));
  });
});

hidden.forEach(function (b) {
  const missing = imagePaths(b).filter(function (img) {
    return !fs.existsSync(path.join(ROOT, img.p));
  });
  if (missing.length) {
    warns.push(b.id + ': unpublished, ' + missing.length + ' image path(s) not on disk');
  }
});

/* Orphan check: files present but referenced by nobody. Informational only. */
const BRAND_DIR = path.join(ROOT, 'assets/brands');
if (fs.existsSync(BRAND_DIR)) {
  const referenced = new Set();
  brands.forEach(function (b) {
    imagePaths(b).forEach(function (img) { referenced.add(path.basename(img.p)); });
  });
  const orphans = fs.readdirSync(BRAND_DIR).filter(function (f) { return !referenced.has(f); });
  if (orphans.length) warns.push('assets/brands: ' + orphans.length + ' file(s) referenced by no brand — ' + orphans.join(', '));
}

/* ---------------------------------------------------------- report ----- */
console.log('check-assets — data/brands.json');
console.log('='.repeat(62));
console.log(brands.length + ' brands: ' + published.length + ' published, ' + hidden.length + ' unpublished');
if (warns.length) {
  console.log('\nWarnings (' + warns.length + '):');
  warns.forEach(function (w) { console.log('  ! ' + w); });
}
if (fails.length) {
  console.log('\nFailures (' + fails.length + '):');
  fails.forEach(function (f) { console.log('  x ' + f); });
}
console.log('\n' + '='.repeat(62));
console.log(pass + ' checks passed, ' + fails.length + ' failed, ' + warns.length + ' warnings');
process.exit(fails.length ? 1 : 0);
