// ============================================================
// Report events (Release 10J, migration 024) — append-only log behind the
// Admin marketing reports. One row per counted event:
//   'listing_approved' — the FIRST time a listing is approved
//   'signup'           — a person finishes /api/auth/register (Terms accepted)
// The unique key (kind, subject_id) + ignoreDuplicates means a re-approval
// after an edit, or a repeat register call, is never counted twice.
//
// Best-effort: the approval / registration has already happened when this
// runs, so it NEVER throws. Failures are logged with kind + id only (Rule 8).
// No names, emails or phones are stored.
// ============================================================
const { supabaseAdmin } = require('../config/supabase');
const { bucketAddress } = require('./bangaloreAreas');

async function recordReportEvent(row) {
  try {
    const { error } = await supabaseAdmin
      .from('report_events')
      .upsert(row, { onConflict: 'kind,subject_id', ignoreDuplicates: true });
    if (error) console.error('report_events insert failed:', row.kind, row.subject_id, '-', error.message);
  } catch (err) {
    console.error('report_events insert failed:', row.kind, row.subject_id, '-', err.message);
  }
}

// Category / sub-category / area are a snapshot at approval time, so later
// edits or deletion of the listing never move past numbers.
// Area: Bangalore bucket today (same rule as the 10J backfill SQL); a future
// city or country only needs a different bucketer here.
function recordListingApproved(listing) {
  return recordReportEvent({
    kind:        'listing_approved',
    subject_id:  listing.id,
    category:    listing.category || null,
    subcategory: listing.subcategory ? String(listing.subcategory).slice(0, 60) : null,
    area:        bucketAddress(listing.address),
  });
}

function recordSignup(userId) {
  return recordReportEvent({ kind: 'signup', subject_id: userId });
}

module.exports = { recordListingApproved, recordSignup };
