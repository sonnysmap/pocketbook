// Art: little paintings of things in the book, quote posters, book covers and icons.
window.PBArt = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  // little paintings of things from the book (viewBox 0 0 120 90)
  const ART = [
    {key: 'ship of theseus', title: 'Ship of Theseus', svg: '<defs><linearGradient id="sk1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c58f"/><stop offset="1" stop-color="#f3e2c4"/></linearGradient></defs><rect width="120" height="90" fill="url(#sk1)"/><circle cx="88" cy="34" r="11" fill="#f08a4b"/><rect y="58" width="120" height="32" fill="#2f5d8a"/><path d="M0 62 Q15 58 30 62 T60 62 T90 62 T120 62" stroke="#9cc2e5" stroke-width="1.5" fill="none"/><path d="M28 60 L92 60 L82 70 L38 70Z" fill="#5a3a24"/><rect x="58" y="22" width="2.5" height="38" fill="#3d2717"/><path d="M61 24 L84 54 L61 54Z" fill="#fbf4e6"/><path d="M57 28 L38 54 L57 54Z" fill="#efe3cc"/><path d="M61 20 L70 23 L61 26Z" fill="#c0392b"/>'},
    {key: 'tulip mania', title: 'Tulip Mania', svg: '<rect width="120" height="90" fill="#e9f0dc"/><rect y="70" width="120" height="20" fill="#7c9a5a"/><g stroke="#4f7a3a" stroke-width="2"><path d="M30 72 V40"/><path d="M60 72 V30"/><path d="M90 72 V44"/></g><path d="M30 72 q-10 -12 -2 -18" fill="#6e9b4c"/><path d="M60 72 q12 -14 4 -22" fill="#6e9b4c"/><path d="M22 40 q8 -18 16 0 q-8 8 -16 0z" fill="#d8394a"/><path d="M52 30 q8 -20 16 0 q-8 9 -16 0z" fill="#f2b731"/><path d="M82 44 q8 -18 16 0 q-8 8 -16 0z" fill="#b23aa0"/>'},
    {key: 'pando', title: 'Pando', svg: '<rect width="120" height="90" fill="#cfe3f0"/><rect y="66" width="120" height="24" fill="#c9a24c"/><g fill="#f3d046"><circle cx="18" cy="28" r="16"/><circle cx="44" cy="22" r="18"/><circle cx="72" cy="26" r="17"/><circle cx="100" cy="22" r="18"/><circle cx="58" cy="38" r="14" fill="#e8b93a"/><circle cx="30" cy="40" r="12" fill="#e8b93a"/><circle cx="88" cy="40" r="13" fill="#e8b93a"/></g><g fill="#f4f1ea" stroke="#5a5550" stroke-width=".6"><rect x="16" y="36" width="4" height="36"/><rect x="42" y="30" width="4.5" height="42"/><rect x="70" y="34" width="4" height="38"/><rect x="98" y="30" width="4.5" height="42"/><rect x="57" y="44" width="3" height="28"/></g><path d="M0 76 Q60 70 120 76" stroke="#8a6a2a" stroke-width="1.2" fill="none"/>'},
    {key: 'mount roraima', title: 'Mount Roraima', svg: '<rect width="120" height="90" fill="#bfe0e6"/><ellipse cx="30" cy="20" rx="20" ry="6" fill="#fff" opacity=".9"/><path d="M14 50 L22 28 L98 28 L106 50Z" fill="#5f7d4f"/><rect x="22" y="26" width="76" height="4" fill="#3f5a36"/><path d="M0 90 L0 56 Q30 46 60 52 T120 54 L120 90Z" fill="#2f6b3b"/><path d="M0 90 L0 68 Q40 60 80 66 T120 64 L120 90Z" fill="#245a30"/><path d="M60 28 L58 50" stroke="#dfeef2" stroke-width="1.5"/><ellipse cx="86" cy="30" rx="22" ry="5" fill="#fff" opacity=".75"/>'},
    {key: 'year without a summer', title: 'The Year Without a Summer', svg: '<rect width="120" height="90" fill="#9aa0a8"/><circle cx="96" cy="22" r="9" fill="#d9d2b8" opacity=".7"/><path d="M58 30 q-14 -10 -6 -22 q10 -6 18 2 q10 -6 14 6 q-6 10 -26 14z" fill="#5b5f66"/><path d="M30 74 L54 34 L66 34 L90 74Z" fill="#4a3b33"/><path d="M54 34 L66 34 L62 42 L58 42Z" fill="#e2582b"/><rect y="72" width="120" height="18" fill="#6c7b5a"/><path d="M58 42 L52 60" stroke="#e2582b" stroke-width="2"/>'},
    {key: 'namib desert', title: 'Namib Dunes', svg: '<rect width="120" height="90" fill="#f7c7a1"/><circle cx="26" cy="22" r="10" fill="#fff3d6"/><path d="M0 90 L0 56 Q30 30 56 60 L56 90Z" fill="#d9692f"/><path d="M0 56 Q30 30 56 60 L56 90 L30 90Z" fill="#b24d22"/><path d="M40 90 Q72 22 120 52 L120 90Z" fill="#e8813e"/><path d="M76 34 Q100 40 120 52 L120 90 L90 90Z" fill="#c45a26"/>'},
    {key: 'turritopsis', title: 'The Immortal Jellyfish', svg: '<defs><radialGradient id="jg" cx=".5" cy=".4"><stop offset="0" stop-color="#2d5b9a"/><stop offset="1" stop-color="#0e1f3d"/></radialGradient></defs><rect width="120" height="90" fill="url(#jg)"/><path d="M42 40 q18 -30 36 0z" fill="#f29bc4" opacity=".9"/><path d="M48 40 q-2 14 4 26 M56 40 q2 16 -2 30 M64 40 q-2 14 4 28 M72 40 q2 12 -2 24" stroke="#f7c3dc" stroke-width="1.2" fill="none"/><circle cx="60" cy="33" r="4" fill="#e0457b"/><g fill="#9fd0ff" opacity=".5"><circle cx="20" cy="70" r="1.5"/><circle cx="100" cy="20" r="1.2"/><circle cx="96" cy="70" r="1"/><circle cx="18" cy="24" r="1"/></g>'},
    {key: 'stone spheres', title: 'Stone Spheres of Costa Rica', svg: '<rect width="120" height="90" fill="#cde6c4"/><rect y="56" width="120" height="34" fill="#6aa357"/><path d="M0 56 Q60 48 120 56" fill="#7fb769"/><circle cx="38" cy="58" r="16" fill="#8d8a84"/><circle cx="34" cy="54" r="5" fill="#b3b0a9" opacity=".7"/><circle cx="82" cy="64" r="9" fill="#8d8a84"/><circle cx="80" cy="62" r="3" fill="#b3b0a9" opacity=".7"/><path d="M96 56 q6 -26 12 0" fill="#3f7a35"/><rect x="101" y="48" width="2" height="10" fill="#5a3a24"/>'},
    {key: 'emu war', title: 'The Great Emu War', svg: '<rect width="120" height="90" fill="#f3d9a6"/><rect y="64" width="120" height="26" fill="#c98b4a"/><circle cx="96" cy="20" r="9" fill="#fff6dc"/><g fill="#3b2f2a"><ellipse cx="46" cy="52" rx="16" ry="11"/><path d="M58 48 q6 -18 4 -30 l4 0 q2 14 -4 32z"/><circle cx="64" cy="18" r="4"/><path d="M40 60 l-3 18 M50 60 l3 18" stroke="#3b2f2a" stroke-width="2.5"/></g><path d="M67 18 l6 1 -6 2z" fill="#6b5a40"/><circle cx="65" cy="17" r=".9" fill="#fff"/>'},
  ];
  const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
  let n = 0;
  function svg(a) { // gradient ids must be unique per copy, or a hidden copy blanks the others
    const k = '-' + (++n);
    return `<svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${a.svg.replace(/id="(\w+)"/g, `id="$1${k}"`).replace(/url\(#(\w+)\)/g, `url(#$1${k})`)}</svg>`;
  }
  const forCard = c => { if (!c || c.deck !== 'ideas') return ''; const f = c.front.toLowerCase(), a = ART.find(x => f.includes(x.key)); return a ? svg(a) : ''; };

  // the wall in the Library: paintings and quote posters, rehung every day
  const INKS = ['ink-red', 'ink-gold', 'ink-night', 'ink-paper'];
  function gallery(cards, day) {
    const h = hash(day), all = [...cards.values()].sort((a, b) => a.id < b.id ? -1 : 1);
    const spin = list => list.map((c, i) => [hash(day + c.id), i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    const arts = spin(ART.map(a => ({a, id: a.key, c: all.find(c => c.deck === 'ideas' && c.front.toLowerCase().includes(a.key))})).filter(x => x.c)).slice(0, 5);
    const quotes = spin(all.filter(c => c.deck === 'quotes' && c.front.length < 120)).slice(0, 5);
    const out = [];
    for (let i = 0; i < 5; i++) {
      if (arts[i]) out.push(`<button class="hang painting" data-act="view" data-id="${arts[i].c.id}">${svg(arts[i].a)}<span>${esc(arts[i].a.title)}</span></button>`);
      if (quotes[i]) out.push(`<button class="hang poster ${INKS[(h + i) % 4]}" data-act="view" data-id="${quotes[i].id}"><q>${esc(quotes[i].front.replace(/^[“"]|[”"]$/g, ''))}</q><cite>${esc(quotes[i].back.split('\n')[0])}</cite></button>`);
    }
    return out.join('');
  }

  const line = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra || ''}</svg>`;
  const star = (x, y, r) => `<path fill="currentColor" stroke="none" d="M${x} ${y - r}l${r * .28} ${r * .72} ${r * .72} ${r * .28}-${r * .72} ${r * .28}-${r * .28} ${r * .72}-${r * .28}-${r * .72}-${r * .72}-${r * .28} ${r * .72}-${r * .28}z"/>`;
  const ICONS = {
    home: line('<path d="M3 11.5C6 10 9.500 10.300 12 12.500 14.500 10.300 18 10 21 11.500V20c-3-1.500-6.500-1.200-9 1-2.500-2.200-6-2.500-9-1z"/><path d="M12 12.500V21"/>', star(12, 5, 3.6)),
    practice: line('<rect x="4" y="8" width="12" height="13" rx="2.500"/><path d="M8.500 4.800 18 3.200a2.300 2.300 0 0 1 2.600 1.900l1.200 8.200"/>', star(10, 14.5, 3.4)),
    library: line('<rect x="3" y="4" width="5" height="17" rx="1.300"/><rect x="8" y="7" width="4.500" height="14" rx="1.300"/><path d="m14.300 7.800 3.600-1 3.700 13-3.600 1z"/>'),
    flag: line('<path d="M5 21.500V3.500"/><path d="M5 4.500c4-2.500 8 2.500 14 0v10c-6 2.500-10-2.500-14 0"/>'),
    cards: line('<rect x="3.500" y="7.500" width="12" height="13" rx="2.500"/><path d="M8 4.500 18 3a2.300 2.300 0 0 1 2.600 2l1.300 9"/>'),
    page: line('<path d="M6 3.500h9l4 4V20.500H6z"/><path d="M15 3.500v4h4"/>', star(12.3, 14, 3.6)),
    idea: line('<path d="M9.500 18.500h5M10.500 21.500h3"/><path d="M8.800 15.500C6.800 14 5.500 12 5.500 9.500a6.500 6.500 0 0 1 13 0c0 2.500-1.300 4.500-3.300 6z"/>'),
    old: line('<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500"/><path d="M4 4v4.500h4.500"/>', star(12, 12, 3.2)),
    dilemma: line('<path d="M3 21V9.500a4 4 0 0 1 8 0V21zM13 21V9.500a4 4 0 0 1 8 0V21z"/><path d="M8.500 14.500v.8M15.500 14.500v.8"/>'),
    dinner: line('<circle cx="12" cy="12" r="5.500"/><path d="M3.500 4v4.500a1.500 1.500 0 0 0 1.500 1.500M5 4v17M6.500 4v4.500A1.500 1.500 0 0 1 5 10M20 21V4c-1.800 1-2.500 4-2.500 8H20"/>'),
    visit: line('<path d="M5 21V5.500A2.500 2.500 0 0 1 7.500 3h9A2.500 2.500 0 0 1 19 5.500V21M3 21h18"/>', star(12, 11.5, 3.6)),
    pen: line('<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 0l.5.5a2.100 2.100 0 0 1 0 3L8.500 19z"/><path d="M14 6.500l3.500 3.500"/>'),
    gym: line('<path d="M7 6v12M4 9v6M17 6v12M20 9v6M7 12h10"/>'),
    check: line('<path d="M5 12.500 10 17.500 19.500 7"/>'),
    back: line('<path d="M15 5l-7 7 7 7"/>'),
    go: line('<path d="M9 5l7 7-7 7"/>'),
    plus: line('<path d="M12 5v14M5 12h14"/>'),
    search: line('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/>'),
    settings: line('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.600"/><circle cx="8" cy="16" r="2.600"/>'),
    // drills
    free: line('<path d="M12 21v-6M12 15C7 15 4 12 4 8.500 8 8 11.500 10.500 12 15zM12 13c0-5 3-8 8-8.500C20.500 9.500 17 13 12 13z"/>'),
    topic: line('<path d="M4 5.500h12v8H9l-3.500 3v-3H4z"/><path d="M19 9.500h1.500v8H19v2.500l-3-2.500h-5"/>'),
    monty: line('<path d="M7.500 15V5h9v10"/><path d="M2.500 15.500c5 2.500 14 2.500 19 0"/><path d="M7.500 11.500h9"/>'),
    chain: line('<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>'),
    yesterday: line('<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500"/><path d="M4 4v4.500h4.500M12 8v4.500l3 2"/>'),
    bridge: line('<path d="M2.500 17h19M6 17V6M18 17V6M2.500 12C5 11 6 8 6 6c1 5 11 5 12 0 0 2 1 5 3.500 6M10 17v-6.800M14 17v-6.800"/>'),
    song: line('<path d="M9 18V5l10-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>'),
  };

  // the collections in the Library, as covers cut from the same cloth as the logo
  const MOTIF = {
    ideas: '<path fill="#fbf6ea" d="M50 24l7.500 19.500L77 51l-19.500 7.500L50 78l-7.500-19.500L23 51l19.500-7.500z"/>',
    quotes: '<g fill="#fbf6ea"><path d="M22 58c0-16 8-26 22-29l2 6c-8 3-11 8-11 13h11v20H22zM54 58c0-16 8-26 22-29l2 6c-8 3-11 8-11 13h11v20H54z"/></g>',
    me: '<circle cx="50" cy="40" r="13" fill="#1b1712"/><path d="M22 78a28 24 0 0 1 56 0z" fill="#1b1712"/>',
    music: '<circle cx="50" cy="51" r="29" fill="#1b1712"/><g fill="none" stroke="#fbf6ea" stroke-opacity=".35"><circle cx="50" cy="51" r="24"/><circle cx="50" cy="51" r="19"/></g><circle cx="50" cy="51" r="11" fill="#ffe27a"/><circle cx="50" cy="51" r="2.500" fill="#1b1712"/>',
    flags: '<circle cx="50" cy="118" r="66" fill="#0b1024"/><g fill="none" stroke="#fbf6ea" stroke-opacity=".3"><ellipse cx="50" cy="118" rx="30" ry="66"/><path d="M50 52v48M-10 92q60-22 120 0"/></g><path d="M46 20v36" stroke="#fbf6ea" stroke-width="4" stroke-linecap="round"/><path d="M48 21c11-6 20 6 32 0v22c-12 6-21-6-32 0z" fill="#ffe27a"/><path d="M48 28.500c11-6 20 6 32 0v7c-12 6-21-6-32 0z" fill="#b93a2b"/>',
    journal: '<g stroke="#1f3f78" stroke-width="3.500" stroke-linecap="round"><path d="M26 34h46M26 46h46M26 58h30"/></g><path d="M58 70l18-20 6 5-18 20-8 3z" fill="#c23d2e"/>',
  };
  const cover = (id, name, sub, act) => `<button class="tome t-${id}" ${act}><span class="tome-cover"><svg viewBox="0 0 100 100" aria-hidden="true">${MOTIF[id]}</svg></span><b>${esc(name)}</b><small>${esc(sub)}</small></button>`;
  return {gallery, forCard, cover, icon: k => ICONS[k] || ''};
})();
