import type { requireUser } from '@/lib/auth'

type Session = Awaited<ReturnType<typeof requireUser>>
type Client = Session['supabase']

export function cleanPreparerName(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export async function profileName(supabase: Client, userId: string | null | undefined): Promise<string> {
  if (!userId) return ''
  const { data, error } = await supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle()
  if (error) throw new Error('Could not load the account name: ' + error.message)
  return cleanPreparerName(data?.full_name)
}

export async function saveOwnProfileName({supabase, user}: Session, value: unknown): Promise<string> {
  const name = cleanPreparerName(value)
  if (!name || name.length > 100) throw new Error('Enter your full name (1–100 characters).')
  const {data, error} = await supabase.from('profiles').update({full_name: name}).eq('id', user.id).select('full_name').maybeSingle()
  if (error || !data) throw new Error(error?.message || 'Account profile is missing. Contact your administrator.')
  return cleanPreparerName(data.full_name)
}

export async function currentPreparerName(session: Session): Promise<string> {
  const name = await profileName(session.supabase, session.user.id)
  return name || cleanPreparerName(session.user.user_metadata?.full_name) || cleanPreparerName(session.user.user_metadata?.name)
}

export async function capturePreparerName(session: Session, formData: FormData): Promise<string> {
  // Never take a creator ID or override an established account name from the form.
  const name = await currentPreparerName(session)
  if (name) return name
  return saveOwnProfileName(session, formData.get('preparer_name'))
}

export async function documentPreparerName(supabase: Client, document: {prepared_by_name?: unknown; estimator?: unknown; created_by?: string | null}): Promise<string> {
  const stored = cleanPreparerName(document.prepared_by_name) || cleanPreparerName(document.estimator)
  if (stored) return stored
  // Legacy records have no name snapshot; look up only their original creator, never the viewer.
  return (await profileName(supabase, document.created_by).catch(() => '')) || 'Not recorded'
}
