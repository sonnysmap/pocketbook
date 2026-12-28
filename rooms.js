// Rooms: each tab is a room in the house, with framed quotes and paintings on the wall.
window.PBRooms = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const ROOMS = {
    today:   {name: 'The Foyer',        cls: 'w-foyer'},
    review:  {name: 'The Study',        cls: 'w-study'},
    gym:     {name: 'The Gym',          cls: 'w-gym'},
    book:    {name: 'The Library',      cls: 'w-library'},
    journal: {name: 'The Reading Nook', cls: 'w-nook'},
    flags:   {name: 'The Map Room',     cls: 'w-map'},
  };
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
  function findCard(cards, key) { for (const c of cards.values()) if (c.front.toLowerCase().includes(key)) return c; return null; }
  function painting(a, cards) {
    const c = findCard(cards, a.key);
    return `<button class="frame painting" ${c ? `data-act="view" data-id="${c.id}"` : 'tabindex="-1"'} aria-label="${esc(a.title)}"><span class="wire"></span><svg viewBox="0 0 120 90" aria-hidden="true">${a.svg}</svg><span class="plaque">${esc(a.title)}</span></button>`;
  }
  function quoteFrame(c) {
    const who = c.back.split('\n')[0];
    return `<button class="frame qframe" data-act="view" data-id="${c.id}"><span class="wire"></span><span class="mat"><q>${esc(c.front.replace(/^[“"]|[”"]$/g, ''))}</q><cite>${esc(who)}</cite></span></button>`;
  }
  function wall(view, cards, day, small, own) {
    const r = ROOMS[view]; if (!r) return '';
    const ri = Object.keys(ROOMS).indexOf(view), h = hash(day) % 997 + ri * 5;
    const quotes = [...cards.values()].filter(c => c.deck === 'quotes').sort((a, b) => a.id < b.id ? -1 : 1);
    const arts = ART.filter(a => findCard(cards, a.key));
    const pool = arts.length >= 2 ? arts : ART;
    const a1 = pool[(h * 2) % pool.length], a2 = pool[(h * 2 + 1) % pool.length];
    const q = quotes.length ? quotes[(hash(day) % 997 + ri * 3) % quotes.length] : null;
    const frames = own && own.length ? own : small ? [q ? quoteFrame(q) : painting(a1, cards)] : [painting(a1, cards), q ? quoteFrame(q) : '', painting(a2, cards)];
    return `<section class="wall ${r.cls} ${small ? 'small' : ''}" aria-label="${esc(r.name)}"><div class="rail"></div><div class="frames">${frames.join('')}</div><div class="roomname">${esc(r.name)}</div><div class="baseboard"></div></section>`;
  }
  // parallax: frames drift as you scroll, like walking past them
  let ticking = false;
  addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; document.documentElement.style.setProperty('--sy', Math.min(scrollY, 400)); }); }, {passive: true});
  return {wall, ROOMS};
})();
