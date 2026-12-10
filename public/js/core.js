// MapIt frontend: core.js. Split from MapIt_MVP_v1.html lines 1957-2157 on 2026-11-15. Load order is set in public/index.html. Functions are global on purpose (inline onclick=).
// ═══════════════════════════════════════════════
// MULTI-SESSION (shared device — family switch)
// ═══════════════════════════════════════════════
// Release 10K (S1, decided by Nagesh + Arun 2026-12-04): a remembered account
// is forgotten after 30 days without use. "Use" = last_login, which every
// save below stamps (sign-in, picking the account, token renewal).
const REMEMBER_DAYS = 30;
function getMultiSessions(){
  let all;
  try { all = JSON.parse(localStorage.getItem('mapit_sessions') || '{}'); } catch(_){ return {}; }
  const cutoff = Date.now() - REMEMBER_DAYS * 864e5;
  let pruned = false;
  for(const [uid, u] of Object.entries(all)){
    const t = new Date(u?.last_login || 0).getTime();
    if(!(t >= cutoff)){ delete all[uid]; pruned = true; }
  }
  if(pruned){ try { localStorage.setItem('mapit_sessions', JSON.stringify(all)); } catch(_){} }
  return all;
}
function forgetMultiSession(userId){
  const all = getMultiSessions();
  delete all[userId];
  localStorage.setItem('mapit_sessions', JSON.stringify(all));
}

// S1 / beta B1: the account in use in THIS tab. sessionStorage survives a
// refresh but not a new tab, so a refresh carries on as the same person,
// while a new tab (or a family member's turn) still gets "Who's using MapIt?".
const ACTIVE_UID_KEY = 'mapit_active_uid';
function setActiveUid(uid){ try { uid ? sessionStorage.setItem(ACTIVE_UID_KEY, uid) : sessionStorage.removeItem(ACTIVE_UID_KEY); } catch(_){} }
function getActiveUid(){ try { return sessionStorage.getItem(ACTIVE_UID_KEY) || ''; } catch(_){ return ''; } }
function saveToMultiSessions(userId, patch){
  const all = getMultiSessions();
  all[userId] = { ...(all[userId]||{}), ...patch, last_login: new Date().toISOString() };
  localStorage.setItem('mapit_sessions', JSON.stringify(all));
}
function renderWhoamiScreen(){
  const all = getMultiSessions();
  const entries = Object.entries(all).sort((a,b)=>new Date(b[1].last_login||0)-new Date(a[1].last_login||0));
  const list = document.getElementById('whoamiUserList');
  list.innerHTML = entries.map(([uid, u])=>{
    const rawName = u.nickname || u.created_for || u.name || 'Family Member';
    const displayInit = escHtml(rawName !== 'Family Member' ? getInitials(rawName) : (u.initials || '?'));
    const displayName = escHtml(rawName);
    uid = escHtml(uid); u = { ...u, invite_code: escHtml(u.invite_code) };
    return `
    <div style="position:relative;">
      <button class="whoami-yes" onclick="continueAs('${uid}')" title="${displayName}"
        style="display:flex;align-items:center;gap:10px;text-align:left;padding:10px 12px;border-radius:10px;min-width:0;width:100%;box-sizing:border-box;">
        <div style="width:36px;height:36px;border-radius:50%;background:var(--orange);display:flex;align-items:center;
          justify-content:center;font-size:13px;font-weight:700;color:#fff;flex-shrink:0;letter-spacing:.5px;">
          ${displayInit}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${displayName}</div>
          <div style="font-size:11px;opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${u.invite_code||''}</div>
        </div>
      </button>
      <span class="whoami-remove" onclick="removeMultiSession('${uid}', event)" title="Remove ${displayName} from this device">✕</span>
    </div>`;
  }).join('');
}

function removeMultiSession(userId, ev){
  ev.stopPropagation();
  const all = getMultiSessions();
  // S1: ✕ also ends that session on the server (fire and forget)
  revokeSessionOnServer(all[userId]?.session);
  delete all[userId];
  localStorage.setItem('mapit_sessions', JSON.stringify(all));
  if(Object.keys(all).length === 0){
    document.getElementById('whoamiScreen').classList.add('hide');
    showAuthOrWelcome();
    return;
  }
  renderWhoamiScreen();
}

function listingRow(l){
  const loc = activeLoc();
  const d   = l.d != null ? l.d : dist(loc.lat,loc.lng,l.lat,l.lng);
  const sel = l.id === ST.selId;
  const views = viewsText(l, isOwnListing(l));
  return `<div class="lr-row ${sel?'sel':''}" onclick="selListing('${l.id}', ST.tab==='fav'||ST.tab==='mine')">
    <div class="lr-ico">${l.cover_photo?`<img src="${escHtml(l.cover_photo)}" alt="" loading="lazy" decoding="async"/>`:`<span>${listingEmoji(l)}</span>`}</div>
    <div class="lr-info">
      <div class="lr-title">${escHtml(l.title)}</div>
      <div class="lr-price">${priceText(l)}</div>
      <div class="lr-meta">📍 ${fmtD(d)} · ${escHtml(l.subcategory)} · ${timeAgo(l.created_at)}</div>
    </div>
    ${views ? `<div class="lr-views">${views}</div>` : ''}
  </div>`;
}

// View counts (Release 10B, decision 2026-11-15): the seller sees the exact
// count from 1; everyone else only from BUYER_VIEWS_MIN, so a new listing
// never advertises "2 views". The server never counts the seller's own views.
// Used by listingRow() above and by listings.js (My Listings, listing detail).
const BUYER_VIEWS_MIN = 10;
function isOwnListing(l){ return !!ST.user && l.seller_id === ST.user.id; }
function viewsText(l, isOwner){
  const n = Number(l.views_count) || 0;
  if(n < (isOwner ? 1 : BUYER_VIEWS_MIN)) return '';
  return `👁 ${n} view${n!==1?'s':''}`;
}

// ═══════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════
const DEFAULT_LOC = { lat:12.9352, lng:77.6245, label:'Koramangala' };
// "Whole city" radius (Feedback Release 3, 2026-10-29): replaces "Region 50 km" +
// an unlimited "Whole city". 65 km from anywhere in the city reaches the growth
// belts on the far side (Devanahalli, Hoskote, Kanakapura Rd, Hosur). No circle drawn.
const WHOLE_CITY_KM = 65;
let ST = {
  // Release 10K (Nagesh, 2026-12-07): open on the whole city, not 5 km, so a
  // first visit never lands on an empty map. Keep in step with the radius
  // chip label + the 'on' option in index.html.
  cat:'all', chip:'all', txn:null, sub:null, rad:WHOLE_CITY_KM, q:'', exploreMode:false, viewMode:'map',
  price:null,           // Release 10D — { band, min, max } or null (pricefilter.js)
  selId:null, tab:'browse', editingId:null, sharedListing:null,
  chatOpen:false, chatMsgs:[], chatConvId:null, chatChannel:null,
  chatMin:false, chatUnread:0, teamUnread:0,   // 10M pop-up: minimised, new while minimised; unread team replies
  conversationsByListing: new Map(), // listing_id -> conversation, buyer's own conversations only
  allConversations: new Map(),       // conversation_id -> conversation, every conversation (buyer or seller side)
  listings:[],          // from API (browse — excludes the current user's own listings)
  myListings:[],        // from /api/listings/mine/all — only the current user's own listings
  favListings:[],       // from /api/listings/saved/all — saved listings with lat/lng for map display
  savedIds: new Set(),  // listing IDs saved by user
  userPins: [],         // from API
  activePin: null,      // { lat, lng, label }
  user: null,           // Supabase user object
  profile: null,        // profile row
  session: null,        // session object
  inviteCode: null,
  authProvider: null,
  loadingListings: false,
};

// ═══════════════════════════════════════════════
// UTILS
// ═══════════════════════════════════════════════
function dist(a,b,c,d){
  const R=6371,dLat=(c-a)*Math.PI/180,dLng=(d-b)*Math.PI/180;
  const x=Math.sin(dLat/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(dLng/2)**2;
  return R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));
}
function fmtD(km){return km<1?`${Math.round(km*1000)} m`:`${km.toFixed(1)} km`;}
function timeAgo(dateStr){
  if(!dateStr) return '';
  const mins = (Date.now() - new Date(dateStr).getTime())/60000;
  if(mins < 1) return 'just now';
  const round1 = n => { const r = Math.round(n*2)/2; return r%1===0 ? r.toFixed(0) : r.toFixed(1); };
  if(mins < 60)  return `${Math.round(mins)}m ago`;
  if(mins < 1440) return `${round1(mins/60)}hr ago`;
  return `${round1(mins/1440)}d ago`;
}
function catCol(c){return (CATS.find(x=>x.id===c)||CATS[0]).col;}
function catLbl(c){return (CATS.find(x=>x.id===c)||CATS[0]).lbl;}
function nowStr(){return new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});}
// Session 9J — full Indian words for amounts: ₹28 Lakh, ₹1.25 Crore; below
// 1 lakh Indian commas (₹28,000). Used where the full figure is shown.
function fmtINRWords(v){
  const n = Number(v);
  if(!isFinite(n) || n <= 0) return '';
  const trim = x => String(+x.toFixed(2));
  if(n >= 1e7) return `₹${trim(n / 1e7)} Crore`;
  if(n >= 1e5){ const l = trim(n / 1e5); return l === '100' ? '₹1 Crore' : `₹${l} Lakh`; }
  return '₹' + n.toLocaleString('en-IN');
}
// Release 10P (Nagesh, 2026-12-10): the price label says what the figure is, in the
// post form and in the buyer's listing panel. Real Estate follows Sell / Rent; PG keeps
// "Monthly Rent per Bed (₹)" (the fallback, from LISTING_FIELDS); everything else is for
// sale (Vehicles / Household have no Rent), so "Total selling price (₹)" (click-test 6).
function priceFieldLabel(cat, sub, rent, fallback){
  if(RENT_ONLY_SUBCATS.includes(sub)) return fallback;
  return (cat === 're' && rent) ? 'Rent per month (₹)' : 'Total selling price (₹)';
}
// Release 10P (Nagesh): the post form shows the full figure with a short form in
// brackets, so a missing or extra zero is obvious: "₹ 28,000 (28K) per month",
// "₹ 1,25,00,000 (1.25 Crore)". fmtINRWords stays for the listing details.
function fmtPriceWords(v, perMonth){
  const n = Number(v);
  if(!isFinite(n) || n <= 0) return '';
  const trim = x => String(+x.toFixed(2));
  let s = '';
  if(n >= 1e7) s = `${trim(n / 1e7)} Crore`;
  else if(n >= 1e5){ const l = trim(n / 1e5); s = l === '100' ? '1 Crore' : `${l} Lakh`; }
  else if(n >= 1e3){ const k = trim(n / 1e3); s = k === '100' ? '1 Lakh' : `${k}K`; }
  return `₹ ${n.toLocaleString('en-IN')}${s ? ` (${s})` : ''}${perMonth ? ' per month' : ''}`;
}
function fmtPrice(p){
  if(p>=10000000) return `₹${(p/10000000).toFixed(2)}Cr`;
  if(p>=100000)   return `₹${(p/100000).toFixed(1)}L`;
  if(p>=1000)     return `₹${(p/1000).toFixed(0)}K`;
  return `₹${p}`;
}
// Session 9G — rentals are Real Estate listings tagged 'Rent' in the post form.
// Legacy/seed rows predate that field, so a 'per month' price label also counts.
function isRental(l){
  return l.category==='re' &&
    (l.details?.transaction_type==='Rent' || /per\s*month|\/\s*month|monthly/i.test(l.price_label||''));
}
// Session 9G — one price string for pins, cards and detail. Always the real
// number (never free text like 'negotiable'), with /mo for rentals.
function priceText(l){
  if(!(l.price>0)) return 'Price on request';
  return fmtPrice(l.price) + (isRental(l) ? '/mo' : '');
}
function activeLoc(){
  if(ST.exploreMode && map){
    const c = map.getCenter();
    return { lat: c.lat, lng: c.lng };
  }
  return ST.activePin
    ? { lat: ST.activePin.lat, lng: ST.activePin.lng }
    : { lat: DEFAULT_LOC.lat, lng: DEFAULT_LOC.lng };
}

// ═══════════════════════════════════════════════
// API SERVICE
// ═══════════════════════════════════════════════
// ── Token renewal (Release 10K, S1) ──
// Supabase access tokens last 1 hour. Before 10K the page never renewed them,
// so after an hour every call failed and a remembered account said "expired".
// Now: renew shortly before expiry (ensureFreshSession) and, as a safety net,
// once after a 401. Refresh tokens ROTATE: an old one used again after a short
// grace period makes Supabase revoke the whole session. So before renewing,
// adopt a newer token another tab already saved for the same account.
function jwtExp(t){
  try { return JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp || 0; } catch(_){ return 0; }
}
let _renewing = null;
async function renewSession(uid){
  if(_renewing) return _renewing;
  _renewing = (async () => {
    uid = uid || ST.user?.id || getActiveUid();
    const saved = uid ? getMultiSessions()[uid]?.session : null;
    if(saved?.access_token && saved.access_token !== ST.session?.access_token
       && jwtExp(saved.access_token) * 1000 > Date.now() + 60000){
      ST.session = saved;
      return true;
    }
    const refresh_token = ST.session?.refresh_token;
    if(!refresh_token) return false;
    try {
      const r = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token }),
      });
      const d = await r.json().catch(() => ({}));
      if(!r.ok || !d.session?.access_token) return false;
      ST.session = { ...ST.session, ...d.session };
      // Only update an account that is still remembered (never resurrect one
      // that was signed out in another tab meanwhile)
      if(uid && getMultiSessions()[uid]) saveToMultiSessions(uid, { session: ST.session });
      return true;
    } catch(_){ return false; }
  })();
  try { return await _renewing; } finally { _renewing = null; }
}
async function ensureFreshSession(uid){
  const t = ST.session?.access_token;
  if(t && jwtExp(t) * 1000 < Date.now() + 60000) await renewSession(uid);
}
// End a saved session on the server (sign out, picker ✕). Never throws.
function revokeSessionOnServer(session){
  if(!session?.access_token && !session?.refresh_token) return Promise.resolve();
  const headers = { 'Content-Type': 'application/json' };
  if(session.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
  return fetch(`${API_URL}/api/auth/logout`, {
    method: 'POST', headers, body: JSON.stringify({ refresh_token: session.refresh_token || '' }),
  }).catch(() => {});
}

async function api(path, options = {}, _retried = false){
  if(path !== '/api/auth/refresh') await ensureFreshSession();
  const token = ST.session?.access_token;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if(token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if(res.status === 401 && !_retried && ST.session?.refresh_token && await renewSession()){
    return api(path, options, true);
  }
  if(res.status === 403 && data.suspended){
    // A suspended user can hit this from any random action — force a clean
    // sign-out with one clear message instead of letting scattered generic
    // "Error: ..." toasts fire across whatever they happen to click next.
    forceSuspendedSignOut();
    throw new Error(data.error || 'Your account has been suspended.');
  }
  if(!res.ok){
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status; err.code = data.code || '';   // 10K: callers can react to a code
    throw err;
  }
  return data;
}

let _suspendedSignoutInProgress = false;
function forceSuspendedSignOut(){
  if(_suspendedSignoutInProgress) return;
  _suspendedSignoutInProgress = true;
  try { closeChat(); } catch(_){}   // 10M
  try { apiPost('/api/auth/logout', {}).catch(()=>{}); } catch(_){}
  localStorage.removeItem('mapit_invite');
  localStorage.removeItem('mapit_created_for');
  ST.session = null; ST.user = null; ST.profile = null;
  ST.inviteCode = ''; ST.createdFor = ''; ST.authProvider = null;
  ST.userPins = []; ST.activePin = null;
  ST.listings = []; ST.savedIds = new Set();
  toast('⛔ Your account has been suspended. Contact support if you believe this is a mistake.');
  setTimeout(()=>location.reload(), 2200);
}

async function apiGet(path){ return api(path); }

async function apiPost(path, body){
  return api(path, { method:'POST', body: JSON.stringify(body) });
}

async function apiPut(path, body){
  return api(path, { method:'PUT', body: JSON.stringify(body) });
}

async function apiDelete(path){
  return api(path, { method:'DELETE' });
}

