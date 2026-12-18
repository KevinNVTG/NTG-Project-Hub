'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { capturePreparerName } from '@/lib/prepared-by'

function text(fd: FormData, key: string) { const v = fd.get(key); return typeof v === 'string' ? v.trim() : '' }
function num(fd: FormData, key: string) { const n = Number(text(fd,key) || 0); return Number.isFinite(n) ? n : 0 }

export async function createCommercialProposal(fd: FormData) {
  const session = await requireUser()
  const { supabase, user } = session
  const projectId = text(fd,'project_id')
  const { data: project } = await supabase.from('projects').select('id,customer_id,project_name,project_address').eq('id',projectId).maybeSingle()
  if (!project) throw new Error('Project not found')
  const { data: settings } = await supabase.from('commercial_proposal_settings').select('*').limit(1).maybeSingle()
  const validDays = Number(settings?.default_valid_days || 30)
  const proposalDate = text(fd,'proposal_date') || new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
  const validUntil = text(fd,'valid_until') || new Date(new Date(proposalDate+'T12:00:00').getTime()+validDays*86400000).toISOString().slice(0,10)
  const proposalScopeType = text(fd,'proposal_scope_type') || 'tile_and_stone'
  const separateTradeSheets = fd.get('separate_trade_sheets') === 'on'
  const scopeConfig:Record<string,{title:string,codes:string[]}> = {
    tile_only:{title:'Commercial Tile Proposal',codes:['09 30 00']},
    stone_tiling_only:{title:'Commercial Stone Tiling Proposal',codes:['09 30 33']},
    stone_only:{title:'Commercial Stone Countertop Proposal',codes:['12 36 40']},
    tile_stone_tiling:{title:'Commercial Tile & Stone Tiling Proposal',codes:['09 30 00','09 30 33']},
    tile_and_stone:{title:'Commercial Tile & Stone Countertop Proposal',codes:['09 30 00','12 36 40']},
    stone_tiling_countertops:{title:'Commercial Stone Tiling & Countertop Proposal',codes:['09 30 33','12 36 40']},
    tile_stone_tiling_countertops:{title:'Commercial Tile & Stone Proposal',codes:['09 30 00','09 30 33','12 36 40']},
  }
  const selectedScope = scopeConfig[proposalScopeType] || scopeConfig.tile_and_stone
  const autoTitle = selectedScope.title
  const preparerName = await capturePreparerName(session, fd)
  const { data: proposal, error } = await supabase.from('commercial_proposals').insert({
    project_id: project.id,
    customer_id: project.customer_id,
    proposal_date: proposalDate,
    valid_until: validUntil,
    template_depth: text(fd,'template_depth') || settings?.default_template_depth || 'standard',
    pricing_basis: text(fd,'pricing_basis') || settings?.default_pricing_basis || 'lump_sum',
    proposal_scope_type: proposalScopeType,
    separate_trade_sheets: separateTradeSheets,
    title: text(fd,'title') || autoTitle,
    estimator: preparerName, prepared_by_name: preparerName,
    payment_terms: settings?.default_payment_terms || '', inclusions: settings?.default_inclusions || '', exclusions: settings?.default_exclusions || '',
    clarifications: settings?.default_clarifications || '', schedule_text: settings?.default_schedule_text || '', warranty_text: settings?.default_warranty_text || '',
    insurance_bonding: settings?.default_insurance_bonding || '', closeout_text: settings?.default_closeout_text || '', created_by:user.id,
  }).select('id').single()
  if (error || !proposal) throw new Error(error?.message || 'Could not create proposal')
  const wantedCodes = selectedScope.codes
  const { data: presets } = await supabase.from('csi_scope_presets').select('*').eq('active',true).in('csi_code',wantedCodes).order('sort_order')
  const presetRows = presets ?? []
  if (presetRows.length) await supabase.from('commercial_proposal_csi_sections').insert(presetRows.map((preset:any,index:number)=>({proposal_id:proposal.id,sort_order:index,csi_code:preset.csi_code,csi_title:preset.csi_title,scope_text:preset.default_scope || ''})))
  await supabase.from('activity_logs').insert({project_id:project.id,user_id:user.id,action:'Commercial proposal created',details:{proposal_id:proposal.id}})
  redirect(`/commercial-proposals/${proposal.id}`)
}

export async function updateCommercialProposal(id:string, fd:FormData) {
  const { supabase } = await requireUser()
  const payload:any = {
    status:text(fd,'status')||'draft', template_depth:text(fd,'template_depth')||'standard', pricing_basis:text(fd,'pricing_basis')||'lump_sum',
    proposal_scope_type:text(fd,'proposal_scope_type')||undefined, separate_trade_sheets:fd.get('separate_trade_sheets')==='on',
    proposal_date:text(fd,'proposal_date'), valid_until:text(fd,'valid_until')||null, title:text(fd,'title'), client_contact:text(fd,'client_contact'), client_email:text(fd,'client_email'), estimator:text(fd,'estimator'),
    executive_summary:text(fd,'executive_summary'), drawings_reference:text(fd,'drawings_reference'), specifications_reference:text(fd,'specifications_reference'), addenda_reference:text(fd,'addenda_reference'),
    inclusions:text(fd,'inclusions'), exclusions:text(fd,'exclusions'), clarifications:text(fd,'clarifications'), assumptions:text(fd,'assumptions'), schedule_text:text(fd,'schedule_text'), payment_terms:text(fd,'payment_terms'), warranty_text:text(fd,'warranty_text'), insurance_bonding:text(fd,'insurance_bonding'), closeout_text:text(fd,'closeout_text'), alternates_notes:text(fd,'alternates_notes'), proposal_notes:text(fd,'proposal_notes'),
    labor_rate:num(fd,'labor_rate')||null, overtime_rate:num(fd,'overtime_rate')||null, material_markup:num(fd,'material_markup')||null, equipment_markup:num(fd,'equipment_markup')||null, subcontractor_markup:num(fd,'subcontractor_markup')||null, cost_plus_fee:num(fd,'cost_plus_fee')||null, not_to_exceed_amount:num(fd,'not_to_exceed_amount')||null, gmp_amount:num(fd,'gmp_amount')||null,
    estimated_project_cost:num(fd,'estimated_project_cost')||null, estimated_project_cost_notes:text(fd,'estimated_project_cost_notes')||null, show_estimated_project_cost:fd.get('show_estimated_project_cost')==='on', show_client_labor_rates:fd.get('show_client_labor_rates')==='on', tm_labor_terms:text(fd,'tm_labor_terms')||null,
  }
  const { error } = await supabase.from('commercial_proposals').update(payload).eq('id',id)
  if (error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${id}`); revalidatePath(`/commercial-proposals/${id}/print`); revalidatePath('/commercial-proposals')
}

export async function addCsiSection(id:string, fd:FormData) {
  const { supabase } = await requireUser(); const { count } = await supabase.from('commercial_proposal_csi_sections').select('*',{count:'exact',head:true}).eq('proposal_id',id)
  const { error } = await supabase.from('commercial_proposal_csi_sections').insert({proposal_id:id,sort_order:count||0,csi_code:text(fd,'csi_code'),csi_title:text(fd,'csi_title'),scope_text:text(fd,'scope_text')})
  if (error) throw new Error(error.message); revalidatePath(`/commercial-proposals/${id}`); revalidatePath(`/commercial-proposals/${id}/print`)
}
export async function updateCsiSection(proposalId:string, sectionId:string, fd:FormData) {
  const { supabase } = await requireUser(); const { error } = await supabase.from('commercial_proposal_csi_sections').update({csi_code:text(fd,'csi_code'),csi_title:text(fd,'csi_title'),scope_text:text(fd,'scope_text')}).eq('id',sectionId)
  if (error) throw new Error(error.message); revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}
export async function deleteCsiSection(proposalId:string, sectionId:string) {
  const { supabase } = await requireUser(); const { error } = await supabase.from('commercial_proposal_csi_sections').delete().eq('id',sectionId)
  if (error) throw new Error(error.message); revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}
export async function addProposalItem(id:string, fd:FormData) {
  const { supabase } = await requireUser(); const { count } = await supabase.from('commercial_proposal_items').select('*',{count:'exact',head:true}).eq('proposal_id',id)
  const { error } = await supabase.from('commercial_proposal_items').insert({proposal_id:id,csi_section_id:text(fd,'csi_section_id')||null,area_id:text(fd,'area_id')||null,sort_order:count||0,category:text(fd,'category')||'labor',description:text(fd,'description'),quantity:num(fd,'quantity')||1,unit:text(fd,'unit')||'LS',unit_price:num(fd,'unit_price'),allowance_markup_pct:num(fd,'allowance_markup_pct'),internal_unit_cost:num(fd,'internal_unit_cost'),is_alternate:fd.get('is_alternate')==='on',alternate_label:text(fd,'alternate_label')||null})
  if (error) throw new Error(error.message); revalidatePath(`/commercial-proposals/${id}`); revalidatePath(`/commercial-proposals/${id}/print`)
}
export async function updateProposalItem(proposalId:string,itemId:string,fd:FormData) {
  const { supabase } = await requireUser(); const { error } = await supabase.from('commercial_proposal_items').update({csi_section_id:text(fd,'csi_section_id')||null,area_id:text(fd,'area_id')||null,category:text(fd,'category')||'labor',description:text(fd,'description'),quantity:num(fd,'quantity')||1,unit:text(fd,'unit')||'LS',unit_price:num(fd,'unit_price'),allowance_markup_pct:num(fd,'allowance_markup_pct'),internal_unit_cost:num(fd,'internal_unit_cost'),is_alternate:fd.get('is_alternate')==='on',alternate_label:text(fd,'alternate_label')||null}).eq('id',itemId)
  if (error) throw new Error(error.message); revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}

export async function assignProposalItemArea(proposalId:string,itemId:string,fd:FormData) {
  const { supabase } = await requireUser()
  const areaId = text(fd,'area_id') || null
  const { data, error } = await supabase.from('commercial_proposal_items').update({area_id:areaId}).eq('id',itemId).eq('proposal_id',proposalId).select('id,area_id').maybeSingle()
  if(error) throw new Error(error.message)
  if(!data) throw new Error('Could not save area assignment. Please verify the proposal area still exists and try again.')
  if((data.area_id || null) !== areaId) throw new Error('Area assignment did not persist. Please try again.')
  revalidatePath(`/commercial-proposals/${proposalId}`)
  revalidatePath(`/commercial-proposals/${proposalId}/print`)
  redirect(`/commercial-proposals/${proposalId}#pricing-item-${itemId}`)
}

export async function deleteProposalItem(proposalId:string,itemId:string) { const { supabase } = await requireUser(); const { error } = await supabase.from('commercial_proposal_items').delete().eq('id',itemId); if(error) throw new Error(error.message); revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`) }



export async function loadNtgUnionLaborPreset(proposalId:string) {
  const { supabase } = await requireUser()
  const preset = [
    { classification:'Union Tile Setter/Journeyman', client_st_rate:116.50, client_ot_rate:174.75, client_dt_rate:233.00, internal_wage_rate:52.23 },
    { classification:'Union Finisher/Journeyman', client_st_rate:90.08, client_ot_rate:135.12, client_dt_rate:180.16 },
    { classification:'Union Marble/Journeyman', client_st_rate:125.45, client_ot_rate:188.18, client_dt_rate:250.90 },
  ]
  const { data: existing, error: readError } = await supabase.from('commercial_proposal_labor_rates').select('*').eq('proposal_id',proposalId)
  if(readError) throw new Error(readError.message)
  const rows = existing || []
  for (let index=0; index<preset.length; index++) {
    const p = preset[index]
    const current = rows.find((r:any)=>String(r.classification||'').trim().toLowerCase()===p.classification.toLowerCase())
    if(current){
      const payload:any={client_st_rate:p.client_st_rate,client_ot_rate:p.client_ot_rate,client_dt_rate:p.client_dt_rate}
      if(p.internal_wage_rate && !Number(current.internal_wage_rate||0)) payload.internal_wage_rate=p.internal_wage_rate
      const { error } = await supabase.from('commercial_proposal_labor_rates').update(payload).eq('id',current.id)
      if(error) throw new Error(error.message)
    } else {
      const { error } = await supabase.from('commercial_proposal_labor_rates').insert({
        proposal_id:proposalId, sort_order:rows.length+index, classification:p.classification,
        client_st_rate:p.client_st_rate, client_ot_rate:p.client_ot_rate, client_dt_rate:p.client_dt_rate,
        internal_wage_rate:p.internal_wage_rate||0, internal_fringe_rate:0, internal_burden_pct:0,
        estimated_st_hours:0, estimated_ot_hours:0, estimated_dt_hours:0,
        notes:'NTG standard commercial union billing preset'
      })
      if(error) throw new Error(error.message)
    }
  }
  revalidatePath(`/commercial-proposals/${proposalId}`)
  revalidatePath(`/commercial-proposals/${proposalId}/print`)
}

export async function addProposalLaborRate(proposalId:string, fd:FormData) {
  const { supabase } = await requireUser()
  const { count } = await supabase.from('commercial_proposal_labor_rates').select('*',{count:'exact',head:true}).eq('proposal_id',proposalId)
  const { error } = await supabase.from('commercial_proposal_labor_rates').insert({
    proposal_id:proposalId, sort_order:count||0, classification:text(fd,'classification'),
    client_st_rate:num(fd,'client_st_rate'), client_ot_rate:num(fd,'client_ot_rate'), client_dt_rate:num(fd,'client_dt_rate'),
    internal_wage_rate:num(fd,'internal_wage_rate'), internal_fringe_rate:num(fd,'internal_fringe_rate'), internal_burden_pct:num(fd,'internal_burden_pct'),
    estimated_st_hours:num(fd,'estimated_st_hours'), estimated_ot_hours:num(fd,'estimated_ot_hours'), estimated_dt_hours:num(fd,'estimated_dt_hours'), notes:text(fd,'notes')||null,
  })
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}

export async function updateProposalLaborRate(proposalId:string, rateId:string, fd:FormData) {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('commercial_proposal_labor_rates').update({
    classification:text(fd,'classification'), client_st_rate:num(fd,'client_st_rate'), client_ot_rate:num(fd,'client_ot_rate'), client_dt_rate:num(fd,'client_dt_rate'),
    internal_wage_rate:num(fd,'internal_wage_rate'), internal_fringe_rate:num(fd,'internal_fringe_rate'), internal_burden_pct:num(fd,'internal_burden_pct'),
    estimated_st_hours:num(fd,'estimated_st_hours'), estimated_ot_hours:num(fd,'estimated_ot_hours'), estimated_dt_hours:num(fd,'estimated_dt_hours'), notes:text(fd,'notes')||null,
  }).eq('id',rateId)
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}

export async function deleteProposalLaborRate(proposalId:string, rateId:string) {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('commercial_proposal_labor_rates').delete().eq('id',rateId)
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}


export async function addProposalArea(proposalId:string, fd:FormData) {
  const { supabase } = await requireUser()
  const { count } = await supabase.from('commercial_proposal_areas').select('*',{count:'exact',head:true}).eq('proposal_id',proposalId)
  const { error } = await supabase.from('commercial_proposal_areas').insert({proposal_id:proposalId,sort_order:count||0,area_name:text(fd,'area_name'),notes:text(fd,'notes')||null})
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}
export async function updateProposalArea(proposalId:string, areaId:string, fd:FormData) {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('commercial_proposal_areas').update({area_name:text(fd,'area_name'),notes:text(fd,'notes')||null}).eq('id',areaId)
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}
export async function deleteProposalArea(proposalId:string, areaId:string) {
  const { supabase } = await requireUser()
  const { error } = await supabase.from('commercial_proposal_areas').delete().eq('id',areaId)
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}
export async function saveProposalAreaLabor(proposalId:string, areaId:string, laborRateId:string, fd:FormData) {
  const { supabase } = await requireUser()
  const payload={area_id:areaId,labor_rate_id:laborRateId,csi_section_id:text(fd,'csi_section_id')||null,estimated_st_hours:num(fd,'estimated_st_hours'),estimated_ot_hours:num(fd,'estimated_ot_hours'),estimated_dt_hours:num(fd,'estimated_dt_hours')}
  const { error } = await supabase.from('commercial_proposal_area_labor').upsert(payload,{onConflict:'area_id,labor_rate_id'})
  if(error) throw new Error(error.message)
  revalidatePath(`/commercial-proposals/${proposalId}`); revalidatePath(`/commercial-proposals/${proposalId}/print`)
}


export async function saveProposalScopeLabor(proposalId:string, csiSectionId:string, laborRateId:string, fd:FormData) {
  const { supabase } = await requireUser()
  // Direct scope allocation intentionally reuses the proven Area Labor tables.
  // A hidden system area is created per CSI section, so the same labor
  // classification can be allocated across multiple CSI scopes without a new table.
  const areaName = `__DIRECT_CSI__:${csiSectionId}`
  let { data: systemArea, error: areaReadError } = await supabase
    .from('commercial_proposal_areas')
    .select('id')
    .eq('proposal_id', proposalId)
    .eq('area_name', areaName)
    .maybeSingle()
  if (areaReadError) throw new Error(areaReadError.message)

  if (!systemArea) {
    const { data: created, error: createError } = await supabase
      .from('commercial_proposal_areas')
      .insert({proposal_id:proposalId,sort_order:9999,area_name:areaName,notes:'System labor allocation record - hidden from proposal area views.'})
      .select('id')
      .single()
    if (createError || !created) throw new Error(createError?.message || 'Could not create labor allocation record')
    systemArea = created
  }

  const payload={
    area_id:systemArea.id,
    labor_rate_id:laborRateId,
    estimated_st_hours:num(fd,'estimated_st_hours'),
    estimated_ot_hours:num(fd,'estimated_ot_hours'),
    estimated_dt_hours:num(fd,'estimated_dt_hours')
  }
  const { data, error } = await supabase
    .from('commercial_proposal_area_labor')
    .upsert(payload,{onConflict:'area_id,labor_rate_id'})
    .select('area_id,labor_rate_id,estimated_st_hours,estimated_ot_hours,estimated_dt_hours')
    .maybeSingle()
  if(error || !data) throw new Error(error?.message || 'Could not save scope labor hours')

  revalidatePath(`/commercial-proposals/${proposalId}`)
  revalidatePath(`/commercial-proposals/${proposalId}/print`)
  redirect(`/commercial-proposals/${proposalId}#direct-scope-labor`)
}
