// Rebuilds flags.json (all flag drawings in one file, so the app can cache them for offline use).
// Run from anywhere: npm i flag-icons svgo && node tools/build-flags.js
const fs = require('fs'), path = require('path');
const { optimize } = require('svgo');
const root = path.join(__dirname, '..');
const src = path.join(path.dirname(require.resolve('flag-icons/package.json')), 'flags');
global.window = {}; require(path.join(root, 'flags-data.js'));
const SQUARE = new Set(['ch', 'va']); // these two really are square
const out = {};
for (const [cc] of window.PB_FLAGS) {
  let svg = fs.readFileSync(path.join(src, SQUARE.has(cc) ? '1x1' : '4x3', cc + '.svg'), 'utf8');
  if (cc === 'np') svg = svg.replace('viewBox="0 0 640 480"', 'viewBox="0 0 394 480"'); // trim the empty side so it sits centered
  out[cc] = optimize(svg, { multipass: true, floatPrecision: 1 }).data;
}
fs.writeFileSync(path.join(root, 'flags.json'), JSON.stringify(out));
console.log(Object.keys(out).length + ' flags, ' + Math.round(fs.statSync(path.join(root, 'flags.json')).size / 1024) + ' KB');
