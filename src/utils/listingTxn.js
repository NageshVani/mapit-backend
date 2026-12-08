// ============================================================
// Real Estate transaction type ('Rent' | 'Sell') — Session 9G, moved here
// from routes/listings.js in Release 10O so the admin Overview tiles
// (Rent Property / Buy Property) count exactly like the map filter.
// Stored in details.transaction_type by the post form. Legacy/seed rows
// predate that field: a 'per month' price label means Rent, anything else
// Sell. Mirrors isRental() in the frontend so pins and filters always agree.
// ============================================================
function listingTxn(l) {
  const t = l.details?.transaction_type;
  if (t === 'Rent' || t === 'Sell') return t;
  return /per\s*month|\/\s*month|monthly/i.test(l.price_label || '') ? 'Rent' : 'Sell';
}

module.exports = { listingTxn };
