// MapIt frontend: chat.js. Split from MapIt_MVP_v1.html lines 3808-4047 on 2026-11-15. Load order is set in public/index.html. Functions are global on purpose (inline onclick=).
// ═══════════════════════════════════════════════
// CHAT — real, backed by conversations/chat_messages + Supabase Realtime
// ═══════════════════════════════════════════════

// FB-2026-010 (Nagesh + Arun 2026-12-12) — "I'm Interested" opens the chat
// window straight away, in a NEW CHAT state. This replaces the left-panel note
// box (the note-first flow of 18 Jul 2026). The reason for that flow still
// holds and is kept: the seller is emailed on the buyer's FIRST message — the
// server does that (POST /api/conversations/:id/messages, isFirstMessage),
// whichever screen sends it.
// The conversation is created on the first Send, never on the tap, so a buyer
// who taps and walks away leaves no empty chat in the seller's Inbox.
// Gotcha: until that Send there is no conversation id, so there is no Realtime
// channel and no history to load. ST.chatNew is a stand-in conversation built
// from the listing; _chatConv() falls back to it, so the header, pill, quick
// messages and "View listing" work unchanged.
const CHAT_PLACEHOLDER = 'Type a message…';
let _chatCreating = false;

function _findListing(id){
  return ST.listings.find(x=>x.id===id) || ST.favListings.find(x=>x.id===id)
      || ST.myListings.find(x=>x.id===id) || (ST.sharedListing?.id===id ? ST.sharedListing : null);
}

function startInterestChat(listingId){
  const l = _findListing(listingId);
  if(!l){ toast('Listing not found.'); return; }
  if(!ST.user){ toast('Please sign in first.'); return; }
  if(!l.seller_id){ toast('Seller information not available.'); return; }
  const existing = ST.conversationsByListing.get(l.id);
  if(existing){ openChat(existing.id); return; }
  if(ST.chatNew?.listing_id === l.id){ restoreChat(); return; }   // same new chat, keep the typed text
  closeChat();
  ST.chatNew = {
    listing_id: l.id, buyer_id: ST.user.id, seller_id: l.seller_id,
    other_user: { id: l.seller_id, nickname: l.seller?.nickname, full_name: l.seller?.full_name },
    listing: { id: l.id, title: l.title, price_label: l.price_label, status: l.status },
  };
  const inp = _chatEl('cinput');
  if(inp) inp.placeholder = `Hi! I'm interested in your listing "${l.title}". Please get in touch.`;
  renderChatHeader();
  _chatShow();
  _chatAutoGrow();   // fit the box to the hint (needs the window shown first)
}

// First message of a new chat: create the conversation, then send.
async function _chatSendFirst(txt){
  if(_chatCreating) return;          // a double Enter / tap sends once
  const draft = ST.chatNew; if(!draft) return;
  _chatCreating = true;
  const inp = _chatEl('cinput');
  inp.value=''; _chatAutoGrow();
  const qm=_chatEl('qmsgs'); if(qm) qm.innerHTML='';
  addMsg('sent', txt);
  try {
    const { conversation } = await apiPost('/api/conversations', { listing_id: draft.listing_id });
    await apiPost(`/api/conversations/${conversation.id}/messages`, { content: txt });
    // Enough to draw the chat button and header now; the next
    // /api/conversations refresh fills in the rest (nickname etc).
    conversation.other_user = conversation.other_user || draft.other_user;
    conversation.listing = conversation.listing || draft.listing;
    ST.conversationsByListing.set(draft.listing_id, conversation);
    ST.allConversations.set(conversation.id, conversation);
    if(ST.chatNew !== draft) return;   // closed meanwhile: the chat exists, the window stays closed
    ST.chatNew = null;
    ST.chatConvId = conversation.id;
    if(inp){ inp.placeholder = CHAT_PLACEHOLDER; _chatAutoGrow(); }
    toast('✅ Sent — the seller is emailed too.');
    renderSidebar();   // the button becomes "💬 Chat with seller"
    subscribeChatChannel(conversation.id);
  } catch(e){
    if(ST.chatNew === draft){
      ST.chatMsgs = ST.chatMsgs.filter(m=>!(m.type==='sent' && m.text===txt));
      renderChatMsgs();
      if(inp && !inp.value){ inp.value = txt; _chatAutoGrow(); }
      showQM();   // chips back (the suggested-message chip stays hidden while text is in the box)
    }
    toast('Could not send: '+(e.message||'Unknown error'));
  } finally {
    _chatCreating = false;
  }
}

// ═══════════════════════════════════════════════
// Release 10M (2026-12-10) — CHAT POP-UP WINDOW
// ═══════════════════════════════════════════════
// Pattern: ONE global window that owns its own state. The markup (#chatWin,
// #chatPill) is static in index.html, outside the sidebar, so re-drawing the
// listing details no longer wipes the chat, the typed text or the Realtime
// channel (before 10M the chat lived inside renderSidebar() and was rebuilt on
// every render). The channel is opened in openChat() and closed in closeChat()
// only. One chat at a time; opening another one replaces it.
// States: open (window shown) · minimised (pill shown, channel still live) · closed.
// The backdrop does not close the window, so a half-typed message isn't lost;
// to browse while chatting the user minimises (—, ‹ on phones, or Back).
// Gotcha: messages only count as read on the server when the history is fetched
// (GET /:id/messages marks them). So a restore after new messages, and new
// messages arriving while the window is open, re-fetch it quietly — otherwise
// the Inbox badge and the My Listings alerts would keep counting them.
const CHAT_MARK_READ_MS = 1500;
let _chatReadTimer = null;
let _chatLoading = false;

function _chatEl(id){ return document.getElementById(id); }
// The real conversation, or the new chat's stand-in before its first message
function _chatConv(){ return ST.chatConvId ? ST.allConversations.get(ST.chatConvId) : (ST.chatNew || null); }
function _chatActive(){ return !!(ST.chatConvId || ST.chatNew); }
// The current user is the seller in this conversation (sellers never create one)
function _chatIAmSeller(conv){ return !!conv && conv.buyer_id !== ST.user?.id; }
function _chatListing(conv){
  const id = conv?.listing_id; if(!id) return null;
  return ST.listings.find(x=>x.id===id) || ST.favListings.find(x=>x.id===id) || ST.myListings.find(x=>x.id===id) || null;
}
function _chatName(conv){
  const o = conv?.other_user || {};
  return o.nickname || o.full_name || 'User';
}

// ── Open / minimise / restore / close ─────────────────────────────
async function openChat(conversationId){
  if(!ST.user){ toast('Please sign in first.'); return; }
  if(ST.chatConvId === conversationId && ST.chatChannel){ restoreChat(); return; }
  unsubscribeChatChannel();
  ST.chatNew = null;
  ST.chatConvId = conversationId;
  ST.chatMsgs = [];
  ST.chatUnread = 0;
  const inp = _chatEl('cinput'); if(inp){ inp.value=''; inp.placeholder = CHAT_PLACEHOLDER; _chatAutoGrow(); }
  renderChatHeader();
  _chatShow();
  await _chatLoad(true);
  if(ST.chatConvId !== conversationId) return;   // another chat was opened meanwhile
  subscribeChatChannel(conversationId);
}

function _chatShow(){
  ST.chatOpen = true; ST.chatMin = false;
  _chatEl('chatWin')?.classList.remove('hide');
  _chatEl('chatPill')?.classList.add('hide');
  renderChatMsgs(); scrollChat(); showQM();
  // Phones: no auto focus, or the keyboard covers the messages straight away
  if(!window.matchMedia('(max-width:768px)').matches) setTimeout(()=>_chatEl('cinput')?.focus(), 50);
}

function minimiseChat(){
  if(!_chatActive()) return;
  ST.chatOpen = false; ST.chatMin = true;
  _chatEl('chatWin')?.classList.add('hide');
  _chatUpdatePill();
  _chatEl('chatPill')?.classList.remove('hide');
}

function restoreChat(){
  if(!_chatActive()) return;
  const hadUnread = ST.chatUnread > 0;
  ST.chatUnread = 0;
  _chatShow();
  if(hadUnread) _chatLoad(false);   // marks the new ones read on the server
}

function closeChat(){
  unsubscribeChatChannel();
  clearTimeout(_chatReadTimer);
  ST.chatOpen = false; ST.chatMin = false; ST.chatConvId = null; ST.chatNew = null; ST.chatMsgs = []; ST.chatUnread = 0;
  _chatEl('chatWin')?.classList.add('hide');
  _chatEl('chatPill')?.classList.add('hide');
  const inp = _chatEl('cinput'); if(inp){ inp.value=''; inp.placeholder = CHAT_PLACEHOLDER; _chatAutoGrow(); }
}

// "View listing ›" — shows the listing behind the chat (minimised, so the page can be used)
async function viewChatListing(){
  const conv = _chatConv(); if(!conv) return;
  minimiseChat();
  await openConversationListing(conv);
}

// ── Load history (this also marks the other person's messages read) ──
async function _chatLoad(showLoading){
  const convId = ST.chatConvId; if(!convId) return;
  if(showLoading){ _chatLoading = true; renderChatMsgs(); }
  try {
    const data = await apiGet(`/api/conversations/${convId}/messages`);
    if(ST.chatConvId !== convId) return;
    ST.chatMsgs = (data.messages||[]).map(m=>({
      type: m.sender_id===ST.user.id ? 'sent' : 'recv',
      text: m.content,
      iso:  m.sent_at,
    }));
    _chatMarkedRead(convId);
  } catch(e){
    toast('Could not load chat: '+(e.message||'Unknown error'));
  } finally {
    if(ST.chatConvId === convId){ _chatLoading = false; renderChatMsgs(); scrollChat(); showQM(); }
  }
}
function _chatMarkedRead(convId){
  const conv = ST.allConversations.get(convId);
  if(conv) conv.unread_count = 0;
  updateInboxBadge();
  updateMyChatAlerts();
}
// New message while the window is open: mark it read a moment later (one fetch per burst)
function _chatMarkReadSoon(){
  clearTimeout(_chatReadTimer);
  const convId = ST.chatConvId;
  _chatReadTimer = setTimeout(()=>{
    if(!ST.chatOpen || ST.chatConvId !== convId) return;
    apiGet(`/api/conversations/${convId}/messages`).then(()=>_chatMarkedRead(convId)).catch(()=>{});
  }, CHAT_MARK_READ_MS);
}

// ── Realtime — receive-only. All writes go through the backend REST routes. ──
async function subscribeChatChannel(conversationId){
  const client = await getSbClient();
  if(ST.chatConvId !== conversationId) return;   // closed or switched while the client loaded
  if(ST.session?.access_token) client.realtime.setAuth(ST.session.access_token);
  const channel = client.channel(`chat-${conversationId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'chat_messages',
      filter: `conversation_id=eq.${conversationId}`,
    }, payload => {
      const m = payload.new;
      // Own messages are already appended optimistically by sendMsg() — avoid a duplicate bubble.
      if(!m || m.sender_id === ST.user?.id || ST.chatConvId !== conversationId) return;
      addMsg('recv', m.content, m.sent_at);
      if(ST.chatMin){ ST.chatUnread++; _chatUpdatePill(); }
      else if(ST.chatOpen) _chatMarkReadSoon();
    })
    .subscribe();
  ST.chatChannel = channel;
}

function unsubscribeChatChannel(){
  if(ST.chatChannel && sbClient) sbClient.removeChannel(ST.chatChannel);
  ST.chatChannel = null;
}

// ── Rendering ────────────────────────────────────────────────────
function renderChatHeader(){
  const conv = _chatConv();
  const iAmSeller = _chatIAmSeller(conv);
  const name = _chatName(conv);
  _chatEl('cwName').textContent = name;
  _chatEl('cwAv').textContent = (name.trim()[0] || '?').toUpperCase();
  _chatEl('cwRole').textContent = iAmSeller ? 'Buyer' : 'Seller';   // the other person's role

  const l = _chatListing(conv);
  const status = l?.status || conv?.listing?.status || null;
  const title = l?.title || conv?.listing?.title || 'Listing';
  // Buyers see a listing that is no longer live as "No longer available";
  // the seller sees its real state.
  const SELLER_STATUS = { pending:'Under review', sold:'Sold', expired:'Expired', rejected:'Not live' };
  const gone = !conv?.listing && !l ? true : (status && status !== 'active' && !iAmSeller);
  const priceHtml = gone ? 'No longer available'
    : (iAmSeller && status && status !== 'active') ? escHtml(SELLER_STATUS[status] || 'Not live')
    : l ? escHtml(priceText(l)) : '';
  const strip = _chatEl('cwListing');
  strip.classList.toggle('gone', !!gone);
  _chatEl('cwThumb').innerHTML = l?.cover_photo
    ? `<img src="${escHtml(l.cover_photo)}" alt="" loading="lazy" decoding="async"/>`
    : `<span>${l ? listingEmoji(l) : '📦'}</span>`;
  _chatEl('cwTitle').textContent = title;
  _chatEl('cwPrice').innerHTML = priceHtml;
  _chatEl('cwView').classList.toggle('hide', !!gone);
  _chatEl('qmsgs').classList.toggle('hide', !!gone);
}

function _chatUpdatePill(){
  const pill = _chatEl('chatPill'); if(!pill) return;
  _chatEl('chatPillName').textContent = _chatName(_chatConv());
  const n = _chatEl('chatPillCount');
  n.textContent = ST.chatUnread;
  n.classList.toggle('hide', !(ST.chatUnread > 0));
}

function fmtMsgTime(iso){
  return new Date(iso||Date.now()).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
}
// ER_29: a "Today" / "Yesterday" / "8 Dec" chip between days
function _chatDayLabel(iso){
  const d = new Date(iso||Date.now()), today = new Date();
  const key = x => x.toDateString();
  if(key(d) === key(today)) return 'Today';
  const y = new Date(today); y.setDate(today.getDate()-1);
  if(key(d) === key(y)) return 'Yesterday';
  return d.toLocaleDateString('en-IN', d.getFullYear()===today.getFullYear() ? {day:'numeric',month:'short'} : {day:'numeric',month:'short',year:'numeric'});
}

function addMsg(type,text,sentAtIso){
  ST.chatMsgs.push({type,text,iso:sentAtIso||new Date().toISOString()});
  renderChatMsgs(); scrollChat();
}

// Chat safety nudge (2026-10-17): a plain keyword check in the browser — the
// message text goes nowhere and is never blocked or changed, only annotated.
// 'pay' wins over 'contact' (an OTP/advance request is the bigger risk).
// 10M (Nagesh 2026-12-10): no "ask before sending" prompt — the note under the
// message stays the only warning.
const CHAT_RISK_PAY = /\botp\b|upi\s*pin|\badvance\b|token\s*(amount|money)|\bqr\b|scan\s*(the|this)?\s*code|gift\s*card|\b[\w.\-]{2,}@(ok\w+|ybl|ibl|axl|paytm|upi|apl|yapl|fbl|jupiteraxis)\b/i;
const CHAT_RISK_CONTACT = /(?:\+?\d[\s\-.]?){10,}|[\w.+\-]+@[\w\-]+\.\w{2,}|https?:\/\/|www\.|\b(wa\.me|t\.me|bit\.ly|tinyurl\.com|chat\.whatsapp\.com)\b|whats\s*app|telegram|\bsignal\b/i;
function chatRisk(text){
  const t = String(text||'');
  if(CHAT_RISK_PAY.test(t)) return 'pay';
  if(CHAT_RISK_CONTACT.test(t)) return 'contact';
  return null;
}
function chatRiskNote(type, text){
  const risk = chatRisk(text); if(!risk) return '';
  const msg = type==='sent'
    ? (risk==='pay' ? '🔒 Never share an OTP or UPI PIN — MapIt and genuine buyers/sellers never need them.'
                    : '🔒 Your contact details are now visible to this person. MapIt chat keeps them private.')
    : (risk==='pay' ? '⚠️ Never share an OTP or UPI PIN, and never pay before seeing the item.'
                    : '⚠️ Has contact details or a link. Scammers move chats off MapIt — keep chatting here.');
  return `<div class="bwarn ${type==='sent'?'r':''}">${msg} <a onclick="openSafetyModal()" style="cursor:pointer;text-decoration:underline;">Tips</a></div>`;
}

function renderChatMsgs(){
  const el=_chatEl('cmsgs'); if(!el) return;
  if(_chatLoading && !ST.chatMsgs.length){ el.innerHTML = '<div class="cw-note">Loading…</div>'; return; }
  if(ST.chatNew && !ST.chatMsgs.length){ el.innerHTML = '<div class="cw-note">Say hello — the seller also gets your first message by email.</div>'; return; }
  let lastDay = '';
  el.innerHTML = ST.chatMsgs.map(m=>{
    const day = _chatDayLabel(m.iso);
    const chip = day !== lastDay ? `<div class="cw-day">${day}</div>` : '';
    lastDay = day;
    return `${chip}<div class="bubble ${m.type==='sent'?'bsent':'brecv'}">${escHtml(m.text)}<span class="btime">${fmtMsgTime(m.iso)}</span></div>${chatRiskNote(m.type, m.text)}`;
  }).join('');
}

function scrollChat(){ const el=_chatEl('cmsgs');if(el)el.scrollTop=el.scrollHeight; }
function showQM(){
  const el=_chatEl('qmsgs'); if(!el) return;
  const qs=_chatIAmSeller(_chatConv())
    ? ['Yes, still available','Price is negotiable','Yes, you can visit today','No defects, great condition']
    : ['Is this still available?','Best price?','Can I visit today?','Any defects?'];
  // New chat: the first chip sends the suggested message (the box's hint) as is (Nagesh 2026-12-12)
  const hint = ST.chatNew ? `<span class="qm qm-hint" id="qmHint" onclick="sendHintMsg()">✓ Send suggested message</span>` : '';
  el.innerHTML=hint+qs.map(q=>`<span class="qm" onclick="sendQM(${jsArg(q)})">${escHtml(q)}</span>`).join('');
  _chatHintChip();
}
function sendQM(t){ const ci=_chatEl('cinput'); if(ci)ci.value=t; sendMsg(); }
// Hidden while the buyer has typed something, so a tap never throws their text away
function _chatHintChip(){
  const c=_chatEl('qmHint'), ci=_chatEl('cinput');
  if(c) c.classList.toggle('hide', !!(ci && ci.value.trim()));
}
function sendHintMsg(){
  const ci=_chatEl('cinput'); if(!ci || !ST.chatNew || ci.value.trim()) return;
  sendQM(ci.placeholder);
}
async function sendMsg(){
  const inp=_chatEl('cinput'); if(!inp)return;
  const txt=inp.value.trim(); if(!txt)return;
  if(!ST.chatConvId){ if(ST.chatNew) _chatSendFirst(txt); return; }
  const convId = ST.chatConvId;
  inp.value=''; _chatAutoGrow();
  const el=_chatEl('qmsgs'); if(el)el.innerHTML='';
  addMsg('sent',txt);
  try {
    await apiPost(`/api/conversations/${convId}/messages`, { content: txt });
  } catch(e){
    toast('Could not send: '+(e.message||'Unknown error'));
  }
}

// Message box grows with the text, up to ~5 lines
function _chatAutoGrow(){
  const ta=_chatEl('cinput'); if(!ta) return;
  // Empty or hidden (window closed): back to the CSS height. Measuring a hidden
  // box gives 0 and would squash it the next time the window opens.
  if(ta.offsetParent===null){ ta.style.height=''; return; }
  // A new chat's box is empty but shows the long "Hi! I'm interested…" hint:
  // size the box to the hint so it isn't cut off (measured with the hint as text).
  if(!ta.value && !ST.chatNew){ ta.style.height=''; return; }
  const hint = !ta.value;
  if(hint) ta.value = ta.placeholder;
  ta.style.height='auto';
  ta.style.height=Math.min(ta.scrollHeight, 120)+'px';
  if(hint) ta.value = '';
}

// ── Inbox badge, conversations and My Listings alerts ─────────────
// One place that loads /api/conversations (startup, and the inbox keeps its own fetch).
async function refreshConversations(){
  const [d, td] = await Promise.all([
    apiGet('/api/conversations'),
    apiGet('/api/messages/legacy/mine').catch(()=>null),
  ]);
  const convs = d.conversations || [];
  ST.allConversations = new Map(convs.map(c=>[c.id, c]));
  // Only conversations where the current user is the buyer — a listing_id can
  // have several conversations (one per buyer), so this map is keyed by
  // listing_id from the buyer's own point of view only.
  ST.conversationsByListing = new Map(convs.filter(c=>c.buyer_id===ST.user?.id).map(c=>[c.listing_id, c]));
  // Unread admin feedback replies live in messages_legacy (see openInboxModal)
  if(td) ST.teamUnread = (td.messages||[]).filter(m=>!m.is_read).length;
  updateInboxBadge();
  updateMyChatAlerts();
  return convs;
}
function updateInboxBadge(){
  const badge = _chatEl('inboxBadge'); if(!badge) return;
  let total = ST.teamUnread || 0;
  ST.allConversations.forEach(c=>{ total += c.unread_count || 0; });
  if(total>0){ badge.textContent=total; badge.style.display='inline'; }
  else badge.style.display='none';
}

// My Listings (seller side): "💬 3 buyers · 2 new ›" on each card (Nagesh 2026-12-10)
function _sellerConvs(listingId){
  return [...ST.allConversations.values()].filter(c=>c.listing_id===listingId && c.buyer_id!==ST.user?.id);
}
function myChatAlert(listingId){
  const convs = _sellerConvs(listingId);
  if(!convs.length) return '';
  const unread = convs.reduce((n,c)=>n+(c.unread_count||0),0);
  return `<button type="button" class="my-chat${unread?'':' quiet'}" onclick="event.stopPropagation();openListingChats('${listingId}')">💬 ${convs.length} buyer${convs.length>1?'s':''}${unread?` <span class="n">${unread} new</span>`:''} ›</button>`;
}
function updateMyChatAlerts(){
  document.querySelectorAll('[data-mychat]').forEach(el=>{ el.innerHTML = myChatAlert(el.dataset.mychat); });
}
// One buyer → straight into the chat; several → pick one (in the Inbox window)
function openListingChats(listingId){
  const convs = _sellerConvs(listingId).sort((a,b)=>(b.last_message?.sent_at||'').localeCompare(a.last_message?.sent_at||''));
  if(!convs.length) return;
  if(convs.length===1){ openChat(convs[0].id); return; }
  const l = ST.myListings.find(x=>x.id===listingId);
  _chatEl('inboxTitle').textContent = `💬 ${l?.title || 'Buyers'}`;
  _chatEl('inboxList').innerHTML = convs.map(c=>{
    const other = c.other_user || {};
    const unread = (c.unread_count||0) > 0;
    return `<div class="inbox-item ${unread?'unread':''}" style="cursor:pointer" onclick="closeInboxModal();openChat('${c.id}')">
      <div class="inbox-av" style="background:${escHtml(other.avatar_color || 'var(--orange)')}">${escHtml(getInitials(other.nickname || other.full_name || '?'))}</div>
      <div class="inbox-meta">
        <div class="inbox-name">${escHtml(other.nickname||other.full_name||'User')}</div>
        <div class="inbox-preview">${escHtml(c.last_message?.content)}</div>
      </div>
      ${unread?'<div class="inbox-unread-dot"></div>':''}
    </div>`;
  }).join('');
  _chatEl('inboxModal').classList.remove('hide');
}

// ── Keys: bound once, on the static markup ───────────────────────
(function initChatWindow(){
  const ta = _chatEl('cinput');
  if(ta){
    ta.addEventListener('keydown', e=>{
      // D7: Enter sends, Shift+Enter is a new line (not while an IME is composing)
      if(e.key==='Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); sendMsg(); }
    });
    ta.addEventListener('input', ()=>{ _chatAutoGrow(); _chatHintChip(); });
  }
  document.addEventListener('keydown', e=>{
    if(e.key!=='Escape' || !ST.chatOpen) return;
    // A dialog or window above the chat closes first (they have their own Esc / ✕)
    if(['mapitDlg','safetyModal','pgOverlay'].some(id=>{ const el=_chatEl(id); return el && !el.classList.contains('hide'); })) return;
    closeChat();
  });
})();

// ═══════════════════════════════════════════════
// SHARE URL
// ═══════════════════════════════════════════════
function shareListingUrl(id){
  const url=`${location.origin}${location.pathname}#listing-${id}`;
  if(navigator.clipboard){
    navigator.clipboard.writeText(url).then(()=>toast('🔗 Link copied! Share via WhatsApp.'));
  } else {
    const ta=document.createElement('textarea');ta.value=url;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.focus();ta.select();document.execCommand('copy');document.body.removeChild(ta);
    toast('🔗 Link copied! Share via WhatsApp.');
  }
}

// Session 9J — a shared link (#listing-<id>) opens that listing with its pin,
// even when it is outside the viewer's radius (pins are otherwise drawn only for
// listings inside it). The hash is saved at page load, so it survives signing in
// or signing up first — Google's redirect replaces the hash.
const SHARE_HASH_KEY = 'mapit_shared_listing';
try { if(/^#listing-/.test(location.hash)) sessionStorage.setItem(SHARE_HASH_KEY, location.hash); } catch(_){}
// Session 9L — seller emails (Needs change / Not approved) link to
// #my-listings. Saved at load the same way, so it survives signing in first.
const MINE_HASH_KEY = 'mapit_open_my_listings';
try { if(location.hash === '#my-listings') sessionStorage.setItem(MINE_HASH_KEY, '1'); } catch(_){}
function checkMyListingsLink(){
  let open = false;
  try { open = sessionStorage.getItem(MINE_HASH_KEY) === '1'; sessionStorage.removeItem(MINE_HASH_KEY); } catch(_){}
  if(!open) return;
  if(location.hash === '#my-listings') history.replaceState(null, '', location.pathname);   // not again on reload
  setViewMode('list', false);   // phones: show the list pane
  switchTab('mine');
  try { expandFromRail(); } catch(_){}
}
async function checkShareUrl(){
  let hash = location.hash;
  try { hash = /^#listing-/.test(hash) ? hash : (sessionStorage.getItem(SHARE_HASH_KEY) || ''); sessionStorage.removeItem(SHARE_HASH_KEY); } catch(_){}
  const m = hash.match(/^#listing-([0-9a-f-]{36})$/i);
  if(!m) return;
  history.replaceState(null, '', location.pathname);   // don't reopen it on every reload
  const id = m[1];
  let l = ST.listings.find(x=>x.id===id);
  if(!l){ try { l = (await apiGet(`/api/listings/${id}`)).listing; } catch(_){} }
  if(!l){ toast('This shared listing is no longer available.'); return; }
  ST.sharedListing = l;
  _keepSharedListing();
  setViewMode('list', false);          // phones: details first, "Show on map" is one tap away
  await selListing(id);
  map.setView([l.lat, l.lng], 16, { animate:false });
  drawMarkers();
  toast(`📍 Opened shared listing: ${l.title}`);
}
// Keeps the shared listing in ST.listings (so its pin, details, interest note and
// report all work) until its details are closed. _sharedOnly marks one that is
// outside the current search, so closeDetail() can take it out again.
function _keepSharedListing(){
  const sh = ST.sharedListing;
  if(!sh || ST.listings.some(x=>x.id===sh.id)) return;
  const loc = activeLoc();
  ST.listings = [...ST.listings, { ...sh, d: dist(loc.lat, loc.lng, sh.lat, sh.lng), _sharedOnly: true }];
}
// Phones: from a listing's details, switch to the map centred on its pin
function showListingOnMap(id){
  const l = ST.listings.find(x=>x.id===id) || ST.favListings.find(x=>x.id===id) || ST.myListings.find(x=>x.id===id);
  if(!l) return;
  setViewMode('map', false);
  setTimeout(() => { map.setView([l.lat, l.lng], 16, { animate:false }); drawMarkers(); }, 80);
}
