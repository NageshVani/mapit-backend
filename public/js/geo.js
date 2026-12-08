// ============================================================
// Release 10N (FB-2026-001, 2026-12-08) — "📍 Use my current location"
// One helper for every location picker (Post a Listing, Home location;
// the posting wizard and My Locations can reuse it later). It only reads
// the browser's position and hands it to the picker, which drops the same
// draggable pin a map tap would. Nothing is stored or sent until the user
// saves, exactly like tapping the map.
//
// Browsers only allow location on https or localhost (a "secure context"):
// testing from a phone at http://192.168.x.x will always say "not available".
// Loaded after core.js; only runs on a button tap, so load order is safe.
// ============================================================
const GEO_TIMEOUT_MS = 15000;  // give a phone's GPS time to get a fix
const GEO_ROUGH_M    = 100;    // worse than this → say "approximate, drag the pin"
let _geoBusy = false;          // one request at a time (double taps)

// btn      = the button that was tapped (disabled while waiting)
// msgEl    = a line under it for status / error text
// onFix    = called with { lat, lng, accuracy, zoom } when the position is usable
function useMyLocation(btn, msgEl, onFix){
  if(_geoBusy) return;
  const say = (text, isError) => {
    msgEl.textContent = text;
    msgEl.classList.toggle('geo-msg-err', !!isError);
  };
  if(!('geolocation' in navigator) || !window.isSecureContext){
    say("Your browser can't share your location here. Search for your area or tap the map instead.", true);
    return;
  }
  _geoBusy = true;
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '⏳ Finding your location…';
  say('');
  const done = () => { _geoBusy = false; btn.disabled = false; btn.innerHTML = label; };

  navigator.geolocation.getCurrentPosition(pos => {
    done();
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    // Maps are locked to the service area (config.js MAPIT_REGION_BOUNDS);
    // a pin outside it could not be seen or dragged.
    if(!MAPIT_REGION_BOUNDS.contains([lat, lng])){
      say("You seem to be outside the area MapIt covers right now. Search for the area or tap the map instead.", true);
      return;
    }
    const m = Math.round(accuracy || 0);
    if(m > GEO_ROUGH_M) say(`📍 Approximate location (about ±${m} m). Drag the pin to the exact spot.`);
    else say('📍 Pin placed at your current location. Drag it if it is not exactly right.');
    onFix({ lat, lng, accuracy: m, zoom: m > GEO_ROUGH_M ? 16 : 17 });
  }, err => {
    done();
    if(err.code === 1) say('Location permission is off. Allow location for this site in your browser settings, or search / tap the map instead.', true);
    else if(err.code === 3) say("Finding your location took too long. Try again, or search / tap the map instead.", true);
    else say("Couldn't get your location. Check that location (GPS) is on, or search / tap the map instead.", true);
  }, { enableHighAccuracy: true, timeout: GEO_TIMEOUT_MS, maximumAge: 0 });
}
