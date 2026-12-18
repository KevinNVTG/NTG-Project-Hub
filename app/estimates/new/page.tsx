import Link from 'next/link'
import { AppShell } from '@/components/app-shell'
import { requireUser } from '@/lib/auth'
import { currentPreparerName } from '@/lib/prepared-by'
import { addDaysToNtgDate, ntgToday } from '@/lib/ntg-date'
import { createEstimate } from '../actions'
import { customerDisplayName } from '@/lib/customer-display'


export default async function NewEstimatePage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project: selectedProject = '' } = await searchParams
  const session = await requireUser()
  const { supabase } = session
  const preparerName = await currentPreparerName(session)
  const { data: projects } = await supabase.from('projects').select('id,project_number,project_name,customers(first_name,last_name,co_client_first_name,co_client_last_name,company_name)').order('created_at', { ascending: false })
  const today = ntgToday()
  const validUntil = addDaysToNtgDate(today, 30)

  return (
    <AppShell title="New Estimate">
      <div className="page-heading"><div><Link className="eyebrow-link" href="/estimates">← Estimates</Link><h2>Create Estimate</h2><p>Start with project scope and pricing. Payment terms are finalized later in the contract.</p></div></div>
      <div className="card form-card wide-form-card"><form action={createEstimate}>
        <div className="field"><label htmlFor="preparer-name">Prepared by</label><input id="preparer-name" name={preparerName ? undefined : "preparer_name"} defaultValue={preparerName} readOnly={Boolean(preparerName)} required={!preparerName} maxLength={100} autoComplete="name" />{!preparerName ? <small>Enter your full name once to set up your account for future documents.</small> : null}</div>
        <div className="field"><label>Project</label><select name="project_id" required defaultValue={selectedProject}><option value="">Select a project</option>{projects?.map((p: any) => { const c = Array.isArray(p.customers) ? p.customers[0] : p.customers; return <option key={p.id} value={p.id}>{p.project_number} · {p.project_name} · {customerDisplayName(c)}</option> })}</select></div>
        <div className="form-grid"><div className="field"><label>Estimate date</label><input type="date" name="estimate_date" defaultValue={today} /></div><div className="field"><label>Valid until</label><input type="date" name="valid_until" defaultValue={validUntil} /></div></div>
        <div className="field"><label>Scope of work</label><textarea name="scope" rows={6} placeholder="Describe the work included in this estimate..." /></div>
        <div className="field"><label>Sales tax rate (%)</label><input name="sales_tax_rate" type="number" min="0" step="0.01" defaultValue="0" /></div>
        <div className="field"><label>Exclusions</label><textarea name="exclusions" rows={3} placeholder="Owner-supplied materials, plumbing, electrical, permits, etc." /></div>
        <div className="field"><label>Notes</label><textarea name="notes" rows={3} /></div>
        <div className="form-actions"><Link className="secondary-button" href="/estimates">Cancel</Link><button className="inline-primary" type="submit">Create estimate</button></div>
      </form></div>
    </AppShell>
  )
}
