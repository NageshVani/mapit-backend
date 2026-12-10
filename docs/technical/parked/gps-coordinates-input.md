# Parked: "paste GPS coordinates" box in the post form

**Parked:** 2026-12-10 (UAE), Release 10P (posting wizard). Decision: Nagesh. People found the box hard to use, so the wizard's Location screen leaves it out. It is kept here word for word so it can be put back.
**Source:** `public/index.html` (post modal, manual-location block) and `public/js/post.js` at commit `0da7b2` (before 10P).
**Still live elsewhere (not removed):** the same box in the home-location picker (`homeLocCoordsIn`, `_onHomeLocCoordsInput`) and in "Add to My Locations" (`addPinCoordsIn`, `_onAddPinCoordsInput`).

## How it worked
A seller pasted "lat, lng" (e.g. `12.9352, 77.6245`, from a Google Maps long-press). Once it was a valid pair (|lat| ≤ 90, |lng| ≤ 180) the pin moved there, the map flew to it at zoom 15, and the area name was looked up like a map tap.

## To put it back
1. Add the markup inside the manual-location block of the Location screen, above the map hint.
2. Add `_onPostLocCoordsInput()` to post.js (it uses `_placePostLocPin`, `_postPickerMap`, `_resolvePostLocAddr`, which stay in post.js).
3. Add the 2 reset lines to `initPostPickerMap()`.
4. Bump `?v=` for post.js; re-run the wizard no-scroll check (`npm run uat:wizard`), as the box adds about 60 px to the screen.

## Markup (index.html)
```html
<input type="text" class="form-input" id="postLocCoordsIn" placeholder="Or paste GPS coordinates, e.g. 12.9352, 77.6245" style="margin-bottom:4px;" oninput="_onPostLocCoordsInput()"/>
<div id="postLocCoordsHint" style="font-size:11px;color:var(--muted);margin-bottom:8px;line-height:1.4;">Tip: open Google Maps, long-press your location and copy the coordinates shown.</div>
```

## Reset lines (in initPostPickerMap)
```js
  document.getElementById('postLocCoordsIn').value = '';
  document.getElementById('postLocCoordsHint').textContent = 'Tip: open Google Maps, long-press your location and copy the coordinates shown.';
```

## Handler (post.js)
```js
function _onPostLocCoordsInput(){
  const raw = document.getElementById('postLocCoordsIn').value.trim();
  const hint = document.getElementById('postLocCoordsHint');
  if(!raw){ hint.textContent = 'Tip: open Google Maps, long-press your location and copy the coordinates shown.'; return; }
  const parts = raw.split(',').map(s=>parseFloat(s.trim()));
  const valid = parts.length===2 && parts.every(n=>!isNaN(n)) && Math.abs(parts[0])<=90 && Math.abs(parts[1])<=180;
  if(!valid){ hint.textContent = '⚠️ Not a valid coordinate pair yet'; return; }
  hint.textContent = '✅ Pin moved to these coordinates';
  const [lat,lng] = parts;
  _placePostLocPin(lat, lng);
  if(_postPickerMap) _postPickerMap.flyTo([lat,lng], 15);
  _resolvePostLocAddr(lat, lng);
}
```
