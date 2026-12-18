# NTG Project Hub v0.13.12 — Automatic document preparer names

Incremental patch for v0.13.11. Use the current live repository as the destination; do not replace it with the old full source archive.

## Changes
- Estimates and commercial proposals automatically capture the signed-in creator's name at creation, using the account profile first and authenticated name metadata second.
- The creator's name is shown in the document builder and print/PDF header. Later viewers, edits and profile name changes do not change new documents' stored attribution.
- Company Settings → My Profile lets each signed-in user set their own name. If a name was not set, the create form asks for it once and saves it to that user's profile.
- Existing commercial proposals retain their saved estimator. Older estimates (and proposals with no saved estimator) display the original creator's profile name when available, otherwise "Not recorded." No historical names are guessed, and no emails are substituted for names.
- Keeps the v0.13.11 lump-sum summary and v0.13.10 customer-name fix. Existing commercial proposal payment defaults are unchanged and remain configurable in Company Settings.
- No changes to pricing, totals, invoices, contracts, payment records, permissions, or project data.

## Install (Supabase first)
1. Confirm you have a current Supabase backup and the live GitHub repository is on v0.13.11.
2. In the live Supabase SQL Editor, run the entire file `supabase/migrations/202612170001_document_preparer_names.sql` once. It adds two nullable text columns, uses IF NOT EXISTS, and makes no changes to existing rows. Confirm Success before deploying the application.
3. Extract this patch. Copy/merge the included `app`, `lib` and `supabase` directories into the existing repository root, preserving unrelated files. Include this README if desired. The `tests` directory is optional.
4. GitHub commit summary: `v0.13.12 - Automatic Prepared By names for estimates and commercial proposals`
5. Push to GitHub and wait for Vercel to report a successful production deployment. If its build fails, do not promote the deployment. The nullable SQL columns are safe to leave in place if rolling back the code.
6. Each user can visit Company Settings → My Profile to save their name.

## Post-deployment smoke test
- With two distinct signed-in accounts, verify their full names in My Profile.
- Create a test draft estimate and commercial proposal with account A, then repeat with account B. Check the builder and Print / PDF for the corresponding names.
- Open account A's test documents while signed in as B, edit and save ordinary details, and print again. A's recorded name must remain. Check totals and the existing lump-sum summary are unchanged.
- Verify an older commercial proposal still uses its stored estimator and an older estimate uses its original creator's profile if present.
- Update a user's name and verify existing newly-created test drafts keep their original snapshot while the next new document shows the updated name.
- Use test drafts only; do not change customer-facing issued documents just to test.

## Validation
Five automated name-resolution tests passed on Node 24 using mocked Supabase. Changed non-JSX TypeScript files pass Node syntax checks; patch diff and ZIP contents checked. A full Next.js build, browser print test and live Supabase test could not be run here because dependencies were not cached and the live system is not available. Verify the Vercel build and perform the post-deployment checks above.
