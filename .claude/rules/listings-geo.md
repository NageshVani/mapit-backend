---
paths:
  - "src/routes/listings.js"
  - "src/utils/geo.js"
  - "database/migrations/013-listings-within-radius-rpc.sql"
  - "public/js/map.js"
  - "public/js/listings.js"
---
# Listings radius query and location fuzzing (don't change without flagging)
- The `listings_within_radius` RPC returns `(id, distance_m)`; the backend follows up with `select('*')`.
- Fuzzed listings (viewer isn't the owner and `show_exact_location` is false): distance and radius membership use the visible point. The RPC is called with radius + FUZZ_MARGIN_M (500 m), then filtered with `haversineM()`.
- FUZZ_MARGIN_M must stay above fuzzLocation()'s maximum offset (400 m). fuzzLocation() and haversineM() live in src/utils/geo.js; FUZZ_MARGIN_M is set in src/routes/listings.js; the RPC was created in migration 013.
