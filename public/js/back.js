// MapIt frontend: back.js. Release 10K, beta B5 (2026-12-04): the phone / browser
// Back button must not leave MapIt or lose the user's place. Load order is set in
// public/index.html (after account.js, before main.js). Functions are global on
// purpose (inline onclick=). Nothing here runs at load time except the listener.
//
// Pattern: ONE guard history entry. While someone is signed in, MapIt keeps a
// single extra entry ({ mapitGuard: true }, same URL). Back pops it → popstate →
// we close the TOPMOST open thing and push the guard again. With nothing left to
// close, the first Back shows "Press Back again to leave MapIt" and a second Back
// within BACK_EXIT_MS leaves. One entry (not one per window) on purpose: a window
// closed with its ✕ never leaves a stale entry behind, so history and screen
// cannot drift apart. The screen is the only source of truth.
// Gotcha: Chrome skips entries pushed without a user gesture until the person
// interacts with the page; a signed-in user always has, so the guard holds.
const BACK_EXIT_MS = 3000;
let _backExitPrimed = 0;

function armBackGuard(){
  if(!ST.user || history.state?.mapitGuard) return;
  history.pushState({ mapitGuard: true }, '');
}

function _backVisible(id){
  const el = document.getElementById(id);
  return !!el && !el.classList.contains('hide');
}

async function confirmLeavePostForm(){
  const leave = await mapitDialog({
    title: 'Leave this form?',
    message: 'What you typed will not be saved.',
    okText: 'Leave', cancelText: 'Keep editing', danger: true,
  });
  if(leave) closePostModal();
}

// Closes the topmost open thing. Returns false when there was nothing to close.
function backCloseTop(){
  if(_backVisible('pgOverlay')){ hidePhotoGallery(); return true; }
  if(_backVisible('mapitDlg')){ _dlgClose(false); return true; }
  if(_backVisible('postModal')){ confirmLeavePostForm(); return true; }
  // Signed in, the sign-in window only shows the phone check ("Post a listing"
  // or View Profile → Verify now): Back = close it, like "Verify later"
  if(_backVisible('authModal')){ document.getElementById('authModal').classList.add('hide'); return true; }
  const windows = [
    ['reportModal',   closeReportModal],
    ['safetyModal',   closeSafetyModal],
    ['helpModal',     closeHelpModal],
    ['feedbackModal', closeFeedbackModal],
    ['profileModal',  closeProfileModal],
    ['inboxModal',    closeInboxModal],
    ['pinsModal',     closePinsModal],
  ];
  for(const [id, close] of windows){ if(_backVisible(id)){ close(); return true; } }
  const menu = document.getElementById('uavMenu');
  if(menu?.classList.contains('open')){ menu.classList.remove('open'); return true; }
  // 10M: the chat pop-up minimises to its pill (like ‹), so Back never loses a
  // half-typed message; a minimised chat is skipped.
  if(ST.chatOpen){ minimiseChat(); return true; }
  if(ST.selId){ closeDetail(); return true; }
  if(ST.tab && ST.tab !== 'browse'){ switchTab('browse'); return true; }
  return false;
}

window.addEventListener('popstate', () => {
  if(!ST.user) return;                       // signed-out screens: normal browser Back
  if(history.state?.mapitGuard) return;      // Forward back onto the guard: nothing to do
  if(backCloseTop()){ _backExitPrimed = 0; armBackGuard(); return; }
  if(Date.now() - _backExitPrimed < BACK_EXIT_MS){ history.back(); return; }   // leave MapIt
  _backExitPrimed = Date.now();
  toast('Press Back again to leave MapIt');
  armBackGuard();
});
