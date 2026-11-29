// ============================================================
// Release 10D (2026-11-29) — price filter for GET /api/listings
// ?min_price= / ?max_price= — plain numbers in the listing's own currency
// (no ₹, K, L or Cr here: the page turns band labels into numbers, so this
// stays currency-neutral for a future market).
//
// Rules (Nagesh, 2026-11-23):
//   - both bounds are INCLUSIVE (a 20000 listing shows in 10–20K and 20–35K;
//     only one band is chosen at a time, so nothing is listed twice)
//   - a missing or empty bound = no limit on that side
//   - min > max is swapped silently (same as the page does)
//   - price 0 / missing ("Price on request") counts as 0, so it appears only
//     when the range starts at 0 (the lowest band)
//   - anything that is not a plain non-negative number up to MAX_PRICE is a
//     400, never silently ignored (Rule 8: validate server-side)
// ============================================================

const MAX_PRICE = 1e12;                      // far above any real listing
const PLAIN_NUMBER = /^\d{1,13}(\.\d{1,2})?$/; // no sign, exponent, hex or spaces

// Returns { range: { min, max } | null } or { error: '...' }.
function parsePriceRange(query = {}) {
  const read = (name) => {
    const raw = query[name];
    if (raw === undefined || raw === '') return { value: null };
    if (typeof raw !== 'string' || !PLAIN_NUMBER.test(raw)) {
      return { error: `${name} must be a plain number (digits only, e.g. 25000).` };
    }
    const n = Number(raw);
    if (!(n >= 0 && n <= MAX_PRICE)) return { error: `${name} must be between 0 and ${MAX_PRICE}.` };
    return { value: n };
  };

  const lo = read('min_price');
  if (lo.error) return { error: lo.error };
  const hi = read('max_price');
  if (hi.error) return { error: hi.error };

  let min = lo.value, max = hi.value;
  if (min === null && max === null) return { range: null };
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  return { range: { min, max } };
}

function inPriceRange(price, range) {
  if (!range) return true;
  const p = Number(price) > 0 ? Number(price) : 0;
  if (range.min !== null && p < range.min) return false;
  if (range.max !== null && p > range.max) return false;
  return true;
}

module.exports = { parsePriceRange, inPriceRange, MAX_PRICE };
