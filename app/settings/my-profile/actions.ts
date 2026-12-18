'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { saveOwnProfileName } from '@/lib/prepared-by'

export async function updateMyProfile(formData: FormData) {
  const session = await requireUser()
  await saveOwnProfileName(session, formData.get('full_name'))
  revalidatePath('/settings/my-profile')
  redirect('/settings/my-profile?saved=1')
}
