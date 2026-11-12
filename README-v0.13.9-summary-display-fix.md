# NTG Project Hub v0.13.9 — Proposal Price Summary Display Fix

## Change
- Lump-sum proposal print view shows only **Scope / Component** and **Total** when estimated union labor billing is zero.
- If estimated union labor billing is greater than zero, the four columns are **Scope / Component**, **Installation & Materials**, **Union Labor**, and **Total**.
- No pricing calculations, stored values, migrations, invoices, or other screens are changed.

## Installation
1. Back up the repository or create a Git commit before applying.
2. Extract this ZIP and copy its `app` folder into the root of your existing NTG Project Hub repository, merging and replacing the matching print page file.
3. Commit and push to GitHub; check Vercel build logs for a successful deployment.
4. Open a standard lump-sum proposal print preview and a union proposal print preview. Verify the summary column count and totals.

## Verification
Source change is scoped to `app/commercial-proposals/[id]/print/page.tsx`. A full Next.js production build was not run in this environment. No Supabase migration is needed.
