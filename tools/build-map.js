// Rebuilds map.json, the world map behind the Passport. Shapes are Natural Earth's (public domain).
// 1. Download and unzip these into one folder, from https://naturalearth.s3.amazonaws.com/ :
//    50m_cultural/ne_50m_admin_0_countries, 50m_cultural/ne_50m_admin_0_breakaway_disputed_areas,
//    10m_cultural/ne_10m_admin_0_countries, 10m_cultural/ne_10m_admin_0_disputed_areas
// 2. npm i mapshaper && node tools/build-map.js <that folder>
//
// Places whose status is unsettled are cut out of every country and saved on their own (z), so the app
// never paints anybody's flag over them. ZONES decides which places those are; NOTES is what the app says.
const fs = require('fs'), path = require('path'), ms = require('mapshaper');
const root = path.join(__dirname, '..'), src = path.resolve(process.argv[2] || '.');
global.window = {}; require(path.join(root, 'flags-data.js'));
const CC = window.PB_FLAGS.map(f => f[0].toUpperCase());

// [id, name in the app, names in the 50m file, names in the 10m file]
const ZONES = [
  ['kashmir', 'Kashmir', ['Jammu and Kashmir', 'Shaksam Valley', 'Aksai Chin', 'Gilgit-Baltistan', 'Siachen Glacier'], ['Azad Kashmir']],
  ['sahara', 'Western Sahara', ['W. Sahara'], []],
  ['crimea', 'Crimea', ['Crimea'], []],
  ['golan', 'Golan Heights', ['Golan Heights'], []],
  ['ncyprus', 'Northern Cyprus', ['N. Cyprus'], []],
  ['somaliland', 'Somaliland', ['Somaliland'], []],
  ['abkhazia', 'Abkhazia', ['Abkhazia'], []],
  ['ossetia', 'South Ossetia', ['South Ossetia'], []],
  ['transnistria', 'Transnistria', ['Transnistria'], []],
  ['abyei', 'Abyei', ['Abyei'], []],
  ['halaib', 'Hala\'ib Triangle', [], ['Halayib Triangle']],
  ['kuril', 'southern Kuril Islands', ['Kuril Is.'], []],
];
const NOTES = {
  kashmir: 'India and Pakistan both claim it, and each runs part of it. China runs part of it too.',
  sahara: 'Morocco runs most of it. The Sahrawi people\'s Polisario Front wants it to be its own country, and the UN lists it as a territory still waiting to decide.',
  crimea: 'Russia took it in 2014. The UN General Assembly says it\'s part of Ukraine.',
  golan: 'Israel has held it since 1967. The UN says it\'s Syrian land under occupation.',
  ncyprus: 'It has run itself since Turkey\'s army came in 1974. Only Turkey calls it a country.',
  somaliland: 'It has run itself since 1991, but nearly every country still counts it as part of Somalia.',
  abkhazia: 'It broke away from Georgia in the 1990s with Russia\'s help. Most countries say it\'s part of Georgia.',
  ossetia: 'It broke away from Georgia in the 1990s with Russia\'s help. Most countries say it\'s part of Georgia.',
  transnistria: 'It has run itself since 1992, but every UN member counts it as part of Moldova.',
  abyei: 'Sudan and South Sudan both claim it, and people there are still waiting for a vote.',
  halaib: 'Egypt runs it, and Sudan claims it too.',
  kuril: 'Russia has run them since 1945, and Japan claims them.',
};
const OWNER = { 'United States of America': 'us', 'United Kingdom': 'gb', 'New Zealand': 'nz', France: 'fr', Denmark: 'dk', Netherlands: 'nl', China: 'cn', Finland: 'fi', Australia: 'au' };
const LONG = { 'N. Mariana Is.': 'Northern Mariana Islands', 'U.S. Virgin Is.': 'US Virgin Islands', 'S. Geo. and the Is.': 'South Georgia', 'Br. Indian Ocean Ter.': 'Chagos Archipelago', 'Pitcairn Is.': 'Pitcairn Islands', 'Falkland Is.': 'Falkland Islands', 'Cayman Is.': 'Cayman Islands', 'British Virgin Is.': 'British Virgin Islands', 'Turks and Caicos Is.': 'Turks and Caicos Islands', 'Cook Is.': 'Cook Islands', 'St. Pierre and Miquelon': 'Saint Pierre and Miquelon', 'Wallis and Futuna Is.': 'Wallis and Futuna', 'St-Martin': 'Saint Martin', 'St-BarthÃ©lemy': 'Saint Barthélemy', 'St-Barthélemy': 'Saint Barthélemy', 'Fr. Polynesia': 'French Polynesia', 'Faeroe Is.': 'Faroe Islands', 'Macao': 'Macau' };
const EXTRA = { 'Falkland Islands': 'Argentina claims it too.', 'South Georgia': 'Argentina claims it too.', 'Chagos Archipelago': 'Mauritius claims it, and in 2025 the UK signed a deal to hand it over.' };
const DROP = new Set(['Antarctica', 'Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.', 'Ashmore and Cartier Is.', 'Indian Ocean Ter.', 'Siachen Glacier']);

const shp = n => path.join(src, n, n + '.shp');
const js = o => JSON.stringify(o);

(async () => {
  const pick = (k) => `z=(${js(Object.fromEntries(ZONES.flatMap(z => z[k].map(n => [n, z[0]]))))})[(this.properties.BRK_NAME||'').trim()]||''`;
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pbmap-')), t = n => path.join(tmp, n);
  const R = c => ms.runCommands(c);
  await R(`-i ${shp('ne_50m_admin_0_breakaway_disputed_areas')} encoding=utf8 -each "${pick(2).replace(/"/g, '\\"')}" -filter "!!z" -filter-fields z -o ${t('a.json')} format=geojson`);
  await R(`-i ${shp('ne_10m_admin_0_disputed_areas')} encoding=utf8 -each "${pick(3).replace(/"/g, '\\"')}" -filter "!!z" -filter-fields z -o ${t('b.json')} format=geojson`);
  // Tuvalu is too small for the 50m file
  await R(`-i ${shp('ne_10m_admin_0_countries')} encoding=utf8 -filter "ISO_A2_EH=='TV'" -each "n='Tuvalu',i='TV',s=n" -filter-fields n,i,s -o ${t('tv.json')} format=geojson`);
  await R(`-i ${shp('ne_50m_admin_0_countries')} encoding=utf8 -each "n=NAME.trim(),i=ISO_A2_EH.trim(),s=SOVEREIGNT.trim()" -filter-fields n,i,s -o ${t('c.json')} format=geojson`);
  await R(`-i ${t('a.json')} ${t('b.json')} combine-files -merge-layers force name=z -dissolve2 z -i ${t('c.json')} name=land -target z -clip land remove-slivers -target z -o ${t('z.json')} format=geojson`);
  await R(`-i ${t('c.json')} name=c -erase ${t('z.json')} remove-slivers -i ${t('tv.json')} name=tv -merge-layers target=c,tv name=c -o ${t('c2.json')} format=geojson`);
  await R(`-i ${t('c2.json')} ${t('z.json')} combine-files -filter target=c2 "n!='Antarctica'" -proj target=* +proj=eqearth +lon_0=11 -simplify target=* weighted interval=5500 keep-shapes -o ${tmp}/out/ format=geojson target=*`);
  const C = JSON.parse(fs.readFileSync(t('out/c2.json'))), Z = JSON.parse(fs.readFileSync(t('out/z.json')));
  fs.rmSync(tmp, { recursive: true });

  const W = 8000, polys = g => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let x0 = 1e12, x1 = -1e12, y0 = 1e12, y1 = -1e12;
  for (const f of C.features) if (!DROP.has(f.properties.n)) for (const p of polys(f.geometry)) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const k = W / (x1 - x0), H = Math.round((y1 - y0) * k), P = ([x, y]) => [Math.round((x - x0) * k), Math.round((y1 - y) * k)];
  const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2) };
  const box = r => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
  const quant = p => p.map(r => { const q = r.map(P); return q.filter((a, i) => !i || a[0] !== q[i - 1][0] || a[1] !== q[i - 1][1]) });
  const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c } return c };
  // The roomiest spot inside a shape: where a small country's disc sits and where the map centers.
  const spot = r => { const [a, b, c, d] = box(r); let best = [(a + c) / 2, (b + d) / 2, -1];
    for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { const x = a + (c - a) * i / 24, y = b + (d - b) * j / 24; if (!inside(r, x, y)) continue; const m = Math.min(...r.map(q => Math.hypot(q[0] - x, q[1] - y))); if (m > best[2]) best = [x, y, m] }
    return [Math.round(best[0]), Math.round(best[1])] };
  const d = ps => ps.map(p => p.map((r, h) => { const pts = r.slice(0, -1); if (pts.length < 3) { if (h) return ''; const [x, y] = r[0]; return `M${x - 1} ${y - 1}h2v2h-2z` }
    let s = `M${pts[0][0]} ${pts[0][1]}l`; for (let i = 1; i < pts.length; i++) { const x = pts[i][0] - pts[i - 1][0], y = pts[i][1] - pts[i - 1][1]; s += (i > 1 && x >= 0 ? ' ' : '') + x + (y >= 0 ? ' ' : '') + y } return s + 'z' }).join('')).join('');
  // Islands and mainland that sit close together share one flag; far ones (Alaska, French Guiana) get their own.
  const NEAR = 130;
  const groups = ps => { const g = ps.map(p => ({ b: box(p[0]), ps: [p] })); let hit = true;
    while (hit) { hit = false; for (let i = 0; i < g.length && !hit; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i].b, b = g[j].b;
      if (Math.max(a[0] - b[2], b[0] - a[2]) < NEAR && Math.max(a[1] - b[3], b[1] - a[3]) < NEAR) { g[i] = { b: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], ps: [...g[i].ps, ...g[j].ps] }; g.splice(j, 1); hit = true; break } } }
    return g.map(q => ({ ...q, a: q.ps.reduce((s, p) => s + area(p[0]), 0) })).sort((a, b) => b.a - a.a) };
  const shape = ps => groups(ps.map(quant)).map(g => [...g.b, d(g.ps.sort((a, b) => area(b[0]) - area(a[0])))]);
  // p: that spot on the biggest island. s: how wide its land is, to tell which places are too small to see.
  const main = ps => { const q = ps.map(quant).sort((a, b) => area(b[0]) - area(a[0]))[0]; return { p: spot(q[0]), s: Math.max(1, Math.round(Math.sqrt(area(q[0])))) } };

  const out = { w: W, h: H, c: {}, z: [], t: [] };
  for (const f of C.features) { const { n, i, s } = f.properties, ps = polys(f.geometry); if (!ps.length || DROP.has(n)) continue;
    const cc = i.toLowerCase();
    if (CC.includes(i) && (n !== 'Indian Ocean Ter.')) out.c[cc] = { ...main(ps), g: shape(ps) };
    else if (n !== 'Somaliland' && n !== 'N. Cyprus' && n !== 'W. Sahara') { const name = LONG[n] || n; out.t.push({ n: name, o: OWNER[s] || '', x: EXTRA[name] || '', ...main(ps), g: shape(ps) }) } }
  for (const f of Z.features) { const z = ZONES.find(q => q[0] === f.properties.z), ps = polys(f.geometry); out.z.push({ n: z[1], x: NOTES[z[0]], ...main(ps), g: shape(ps) }) }
  const miss = CC.filter(c => !out.c[c.toLowerCase()]); if (miss.length) throw Error('missing ' + miss);
  if (out.z.length !== ZONES.length) throw Error('zones ' + out.z.map(z => z.n));
  fs.writeFileSync(path.join(root, 'map.json'), JSON.stringify(out));
  console.log(Object.keys(out.c).length + ' countries, ' + out.t.length + ' territories, ' + out.z.length + ' disputed, ' + W + 'x' + H + ', ' + Math.round(fs.statSync(path.join(root, 'map.json')).size / 1024) + ' KB');
  console.log(out.t.map(q => q.n + ':' + q.o).join(', '));
})().catch(e => { console.error(e); process.exit(1) });
