import Link from 'next/link'
import { AppShell } from '@/components/app-shell'
import { requireUser } from '@/lib/auth'
import { currentPreparerName } from '@/lib/prepared-by'
import { updateMyProfile } from './actions'

export default async function MyProfile({searchParams}: {searchParams: Promise<{saved?: string}>}) {
  const session = await requireUser()
  const name = await currentPreparerName(session)
  const {saved} = await searchParams
  return <AppShell title="My Profile">
    <div className="page-heading"><div><Link className="eyebrow-link" href="/settings">← Company Settings</Link><h2>My Profile</h2><p>Your name appears on estimates and proposals you prepare.</p></div></div>
    <div className="card form-card">
      <form action={updateMyProfile}>
        {saved === '1' ? <p role="status">Your profile name was saved.</p> : null}
        <div className="field"><label htmlFor="account-email">Signed-in account</label><input id="account-email" value={session.user.email || ''} readOnly /></div>
        <div className="field"><label htmlFor="full-name">Full name</label><input id="full-name" name="full_name" defaultValue={name} required maxLength={100} autoComplete="name" /></div>
        <button className="primary-button" type="submit">Save profile</button>
      </form>
    </div>
  </AppShell>
}
