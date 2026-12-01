// Checks that the changelog, package.json and the page agree. Run with: node test-changelog.js
const assert = require('node:assert/strict'), fs = require('node:fs');
const CHANGELOG = require('./changelog'), pkg = require('./package.json');

assert(CHANGELOG.length > 0);
const num = v => v.split('.').map(Number);
for (let k = 0; k < CHANGELOG.length; k++) {
  let c = CHANGELOG[k];
  assert.match(c.version, /^\d+\.\d+$/, 'versions look like 0.8');
  assert(c.date && c.entries.length > 0, `version ${c.version} has a date and entries`);
  if (k) {
    let [a, b] = [num(CHANGELOG[k - 1].version), num(c.version)];
    assert(a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), `newest first: ${CHANGELOG[k - 1].version} before ${c.version}`);
  }
}
assert.equal(pkg.version, CHANGELOG[0].version + '.0', 'package.json version matches the newest changelog version');
const html = fs.readFileSync('index.html', 'utf8');
assert(html.indexOf('src="changelog.js"') > 0 && html.indexOf('src="changelog.js"') < html.indexOf('src="ui.js"'), 'index.html loads changelog.js before ui.js');
assert(html.includes('<details id="changelog">'), 'the page has the collapsed changelog');
console.log('Changelog assertions passed');
