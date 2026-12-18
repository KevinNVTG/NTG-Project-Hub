import test from 'node:test'
import assert from 'node:assert/strict'
import {capturePreparerName, currentPreparerName, documentPreparerName, saveOwnProfileName} from '../lib/prepared-by.ts'

function fixture() {
  const rows = new Map([['a', {full_name:'Kevin Melendez'}], ['b', {full_name:'Second Estimator'}], ['c',{full_name:''}], ['d',{full_name:''}]])
  const writes = []
  const supabase = {from(table) {
    assert.equal(table,'profiles')
    let id, patch
    const query = {
      select(fields) {assert.equal(fields,'full_name'); return query},
      eq(field, value) {assert.equal(field,'id'); id=value; return query},
      update(value) {patch=value; return query},
      async maybeSingle() {
        if(patch && rows.has(id)) {writes.push({id, patch}); Object.assign(rows.get(id),patch)}
        return {data:rows.get(id) || null, error:null}
      }
    }
    return query
  }}
  const session = (id, metadata={})=>({supabase,user:{id,user_metadata:metadata}})
  return {rows, writes, session, supabase}
}
test('creator attribution cannot be overridden by another submitted name', async()=>{
  const {session,writes}=fixture()
  const fd=new FormData(); fd.set('preparer_name','Incorrect name')
  assert.equal(await capturePreparerName(session('a'),fd),'Kevin Melendez')
  assert.equal(await capturePreparerName(session('b'),fd),'Second Estimator')
  assert.equal(writes.length,0)
})
test('first use of an unnamed account saves only its own full name',async()=>{
  const {session,writes,rows}=fixture()
  const fd=new FormData(); fd.set('preparer_name','  New Team Member  ')
  assert.equal(await capturePreparerName(session('c'),fd),'New Team Member')
  assert.deepEqual(writes,[{id:'c',patch:{full_name:'New Team Member'}}])
  assert.equal(rows.get('a').full_name,'Kevin Melendez')
  assert.equal(await capturePreparerName(session('c'),new FormData()),'New Team Member')
})
test('metadata fallback uses signed-in account name, not email',async()=>{
  const {session}=fixture()
  assert.equal(await currentPreparerName(session('d',{full_name:'Fourth Estimator'})),'Fourth Estimator')
  assert.equal(await currentPreparerName(session('d')),'')
})
test('snapshots stay stable after profile name changes; legacy names are retained',async()=>{
  const {session,supabase}=fixture()
  const doc={created_by:'a',prepared_by_name:await capturePreparerName(session('a'),new FormData())}
  await saveOwnProfileName(session('a'),'Updated Name')
  assert.equal(await documentPreparerName(supabase,doc),'Kevin Melendez')
  assert.equal(await documentPreparerName(supabase,{created_by:'a',estimator:'Legacy Name'}),'Legacy Name')
  assert.equal(await documentPreparerName(supabase,{created_by:'b'}),'Second Estimator')
  assert.equal(await documentPreparerName(supabase,{created_by:'c'}),'Not recorded')
  assert.equal(await documentPreparerName(supabase,{}),'Not recorded')
})
test('blank or excessively long names are rejected without writing',async()=>{
  const {session,writes}=fixture()
  await assert.rejects(saveOwnProfileName(session('c'),'   '))
  await assert.rejects(saveOwnProfileName(session('c'),'x'.repeat(101)))
  assert.equal(writes.length,0)
})
