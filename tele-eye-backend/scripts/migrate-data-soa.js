console.log(`
[migrate:data:soa]
Data migration is intentionally explicit for safety.

Recommended order:
1. Export the current monolith database.
2. Run npm run migrate:soa to create service databases.
3. Copy identity-owned tables to tele_eye_identity.
4. Copy profile-owned tables to tele_eye_profile.
5. Copy booking-owned tables to tele_eye_booking.
6. Copy payment-owned tables to tele_eye_payment.
7. Copy medical-owned tables to tele_eye_medical.
8. Rebuild reporting projections from Booking and Payment.

The schemas keep existing numeric IDs so logical references remain stable.
`);
