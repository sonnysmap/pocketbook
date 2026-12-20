// Face ID (phone) / passkey with Windows Hello or Touch ID (laptop) lock for Pocket Book.
// Local to each device: it gates opening the app here. Your account password still works as a fallback.
window.PBLock = (() => {
  const KEY = 'pb-lock-id', AWAY = 5 * 60 * 1000;
  const ok = !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMac = !isIOS && /Mac/.test(navigator.platform);
  const isWin = /Win/.test(navigator.platform);
  const NAME = isIOS ? 'Face ID' : isMac ? 'Touch ID' : isWin ? 'Windows Hello' : 'Passkey';

  const st = document.createElement('style');
  st.textContent = `#pblock{position:fixed;inset:0;z-index:200;display:grid;place-items:center;padding:24px;background:#05070f url(home.jpg) 50% 72%/cover no-repeat;font-family:Figtree,system-ui,sans-serif;color:#f6f1e7}
#pblock::before{content:"";position:absolute;inset:0;background:rgba(3,5,14,.55)}
#pblock[hidden]{display:none}
#pblock .lbox{position:relative;width:min(340px,100%);display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center}
#pblock .t{font:900 28px/1 Figtree,sans-serif;letter-spacing:.14em;text-shadow:0 0 18px rgba(255,226,140,.5)}
#pblock p{margin:0;color:rgba(246,241,231,.85)}
#pblock .go{background:#f6f1e7;color:#1f1c17;border:0;border-radius:99px;padding:14px 22px;font:800 16px Figtree,system-ui,sans-serif;width:100%;min-height:50px;cursor:pointer}
#pblock .alt{background:none;border:0;color:#f6f1e7;font:600 14px Figtree,system-ui,sans-serif;text-decoration:underline;padding:8px;cursor:pointer}
#pblock .err{color:#ffb4a8;min-height:1.4em}`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'pblock'; el.hidden = true;
  el.innerHTML = `<div class="lbox"><div class="t">POCKET BOOK</div><p>Locked. Open it with ${NAME}.</p>
  <button class="go" type="button">Unlock with ${NAME}</button><p class="err" role="status"></p>
  <button class="alt" type="button">Use my password instead</button></div>`;
  const mount = () => document.body.appendChild(el);
  document.body ? mount() : document.addEventListener('DOMContentLoaded', mount);
  const err = el.querySelector('.err');

  async function verify() {
    const id = localStorage.getItem(KEY); if (!id) return true;
    return !!(await navigator.credentials.get({publicKey: {challenge: rand(32), allowCredentials: [{type: 'public-key', id: unb64(id)}], userVerification: 'required', timeout: 60000}}));
  }
  let busy = false, hiddenAt = 0;
  async function unlock(auto) {
    if (busy) return; busy = true; err.textContent = '';
    try { if (await verify()) { el.hidden = true; hiddenAt = 0; } }
    catch (e) { if (auto !== true) err.textContent = e && e.name === 'NotAllowedError' ? 'Didn\'t work. Tap to try again.' : 'Couldn\'t unlock: ' + (e && e.name || e); }
    finally { busy = false; }
  }
  function lock() { if (!localStorage.getItem(KEY) || !ok) return; el.hidden = false; err.textContent = ''; }
  el.querySelector('.go').addEventListener('click', () => unlock());
  el.querySelector('.alt').addEventListener('click', () => {
    // turn the lock off and sign out, so your account password is needed instead
    localStorage.removeItem(KEY); localStorage.removeItem('pb-mode');
    const done = () => location.reload();
    if (window.PBFB) window.PBFB.signOut().then(done, done); else done();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (el.hidden) hiddenAt = Date.now(); }
    else if (hiddenAt && Date.now() - hiddenAt > AWAY) { lock(); unlock(true); }
  });

  async function available() { if (!ok) return false; try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return isIOS; } }
  async function enable() {
    const c = await navigator.credentials.create({publicKey: {challenge: rand(32), rp: {name: 'Pocket Book'},
      user: {id: rand(16), name: 'Pocket Book on this device', displayName: 'Pocket Book'},
      pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}],
      authenticatorSelection: {authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged'},
      timeout: 60000, attestation: 'none'}});
    if (!c) return false; localStorage.setItem(KEY, b64(c.rawId)); return true;
  }
  async function disable() { if (await verify()) { localStorage.removeItem(KEY); return true; } return false; }

  if (localStorage.getItem(KEY) && ok) { lock(); unlock(true); }
  return {available, enable, disable, isOn: () => !!localStorage.getItem(KEY), NAME};
})();
