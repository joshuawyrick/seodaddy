import test from 'node:test'
import assert from 'node:assert/strict'
import {database,read,write,put} from './database.js'
import {jobs,summary,usage} from './jobs.js'
import {insert} from './provider.js'
import {list,exportReport} from './reports.js'
import {advance,competitionRequest} from './competition.js'
const input={mode:'competition',level:'advanced',market:2840,query:'Snake skin boots'}
const pages=Array.from({length:10},(_,i)=>({type:'organic',domain:'shop'+i+'.test',rank_group:i+1,url:'https://shop'+i+'.test/snake-skin-boots',title:i<6?'Snake Skin Boots for Sale':'Exotic boots'}))
function fixture(calls){
 return async (path,x)=>{
  calls.push(path)
  if(path.includes('historical'))return {cost:120,result:{items:[{datetime:'2026-10-01',items:pages.slice(0,7).map(p=>({...p,rank_info:{page_rank:110,main_domain_rank:320},backlinks_info:{referring_domains:20}}))}]}}
  if(path.includes('instant_pages'))return {cost:150,result:{items:[{status_code:200,onpage_score:92,meta:{htags:{h1:['Snake skin boots']},content:{plain_text_word_count:220}}}]}}
  if(path.includes('bulk_pages'))return {cost:24360,result:{items:x.targets.map(url=>({url,rank:250,main_domain_rank:500,referring_domains:30,backlinks:55})).reverse()}}
  return {cost:4000,result:{items:[{type:'paid'},...pages]}}
 }
}
async function setup(t){
 const db=await database(':memory:');t.after(()=>db.close())
 const calls=[],j=jobs(db,fixture(calls))
 const run=async x=>{const z=await j.quote(x);return j.start({...z.cfg,key:z.key,approved:z.total})}
 return {db,calls,j,run}
}
test('Costed competitor research, paused stages, snapshots, backlink evidence, cache and export',async t=>{
 const {db,j,calls,run}=await setup(t)
 assert.equal((await j.quote(input)).total,4360)
 const deep={...input,level:'deep'}
 assert.equal((await j.quote(deep)).total,5860)
 const x={...deep,links:true}
 const plan=await j.quote(x)
 assert.equal(plan.total,30220)
 assert.equal(plan.groups[0].breakdown.page.count,10)
 await assert.rejects(j.start({...x,key:plan.key,approved:4360}))
 await assert.rejects(j.quote({...x,query:'site:example.com'}))
 await assert.rejects(j.quote({...x,query:'site%3Aexample.com'}))
 const r=await run(x)
 assert.equal(calls.length,0)
 await j.tick();await j.tick();await j.tick()
 await j.control({action:'pause',id:r.id})
 const mid=summary(await read(db.query,r.id))
 assert.equal(mid.remaining,24360+9*150)
 assert.equal(mid.groups[0].work,undefined)
 await j.control({id:r.id,action:'resume',approved:mid.remaining})
 for(let i=0;i<10;i++)await j.tick()
 const done=await read(db.query,r.id)
 assert.equal(done.status,'done');assert.equal(done.reported,29980)
 assert.equal((await usage(db.query)).spent,29980)
 const [row]=(await list(db.query,done,{sort:'sdkd'})).rows
 assert.equal(row.results,10);assert.equal(row.titleMatches,6);assert.equal(row.h1Matches,10)
 assert.equal(row.domains,10);assert.equal(row.snapshots,1);assert.equal(row.confidence,'High')
 assert.ok(row.sdkd>0&&row.sdkd<=100)
 const [stored]=await db.query('SELECT data FROM entries WHERE rid=?',[r.id])
 const {raw}=JSON.parse(stored.data)
 assert.equal(raw.pages[0].backlinks,55)
 assert.equal(raw.pages[8].persistence,0)
 const csv=[]
 for await(const line of exportReport(db.query,done,{all:true}))csv.push(line)
 assert.ok(csv[0].includes('sdkd'));assert.equal(csv[2][csv[0].indexOf('providerItem')].pages.length,10)
 assert.equal((await j.quote(x)).cached.id,r.id)
 await assert.rejects(run(x),/Existing report/)
 assert.equal(calls.length,13)
})
test('Bulk quotes deduplicate domains. Organic rows link only to same-market analyses',async t=>{
 const {db,j,run,calls}=await setup(t)
 const r={id:'source',status:'done',key:'origin',created:Date.now(),cfg:{a:'a.test',b:'b.test',market:2840},groups:['A','B'].map(side=>({side,loaded:0,kind:'organic',done:true}))}
 await write(db.query,r)
 for(const g of r.groups)await insert(db.query,r,g,['Snake skin boots','boot snake'].map(keyword=>({keyword_data:{keyword,keyword_properties:{keyword_difficulty:0},keyword_info:{search_volume:720}},ranked_serp_element:{serp_item:{rank_group:18}}})))
 const bulk={...input,source:r.id}
 assert.equal((await j.quote(bulk)).total,8720)
 const one={...bulk,selected:['A:0','B:0']}
 assert.equal((await j.quote(one)).total,4360)
 await put(db.query,'limits',{single:4000,daily:4000})
 await assert.rejects(run(one),/limit/)
 await put(db.query,'limits',{single:50000,daily:50000})
 const run1=await run(one)
 await j.tick();await j.tick()
 for(const view of ['','comparison','opportunities']){
  const {rows}=await list(db.query,r,{view,sort:'sdkd'})
  assert.equal(rows[0].analysisRef.id,run1.id)
  assert.equal(rows[0].kd,0);assert.ok(rows[0].sdkd>0)
  assert.equal(rows.at(-1).sdkd,null)
 }
 r.cfg.market=2826
 assert.ok((await list(db.query,r,{})).rows.every(x=>x.sdkd===null))
 assert.equal(calls.length,2)
})
test('Missing data is not false ease and thin samples have no score',()=>{
 const g={stage:'live',level:'advanced',meta:{terms:[{term:'snake skin boots'}]},loaded:0}
 advance(g,{items:pages.slice(0,3)})
 const sparse=advance(g,{})
 assert.equal(sparse.obj.sdkd,null)
 advance(g,{items:pages})
 const a=advance(g,{})
 assert.equal(a.obj.confidence,'Low');assert.equal(a.obj.h1Matches,null)
 assert.equal(a.obj.coveragePct,35)
 assert.ok(a.obj.sdkd>60)
})
test('Competition worker handles missing history and stops after unconfirmed API costs',async t=>{
 const {db}=await setup(t)
 let n=0
 const j=jobs(db,async(path,x)=>{
  n++
  if(n===2)return {status:40102,error:'No results',cost:0}
  if(n>2)throw Error('timeout')
  return fixture([])(path,x)
 })
 const z=await j.quote({...input,level:'deep'})
 const r=await j.start({...z.cfg,key:z.key,approved:z.total})
 await j.tick();await j.tick();await j.tick()
 const state=summary(await read(db.query,r.id))
 assert.equal(state.status,'failed')
 assert.equal(state.unknown,true)
 assert.equal(state.cost,4150)
 await assert.rejects(j.control({action:'resume',id:r.id,approved:state.remaining}))
 await j.tick()
 assert.equal(n,3)
})
test('History dates cover three calendar months including January and leap day, with provider-defined end',()=>{
 const g={stage:'history',loaded:0,meta:{terms:[{term:'alligator boots'}]}}
 for(const [day,start] of [['2026-12-30','2026-10-01'],['2027-01-01','2026-11-01'],['2028-02-29','2027-12-01']]){
  const [path,body]=competitionRequest(input,g,new Date(day))
  assert.equal(path,'dataforseo_labs/google/historical_serps/live')
  assert.deepEqual(body,{keyword:'alligator boots',location_code:2840,language_code:'en',date_from:start})
 }
})
test('Resume a legacy 40501 report across restart without a second live search or new approval for completed work',async t=>{
 const {db,calls}=await setup(t)
 const api=fixture(calls)
 const initial=jobs(db,async(path,x)=>path.includes('historical')?{status:40501,cost:0,error:"DataForSEO 40501 · Invalid Field: 'date_to'."}:api(path,x))
 const z=await initial.quote({...input,level:'deep',query:'alligator boots'})
 const start=await initial.start({...z.cfg,key:z.key,approved:z.total})
 await initial.tick();await initial.tick()
 const prior=summary(await read(db.query,start.id))
 assert.equal(prior.status,'failed')
 assert.equal(prior.reported,4000)
 assert.equal(prior.groups[0].stage,'history')
 assert.equal(prior.remaining,1860)
 assert.equal(prior.groups[0].breakdown.live,undefined)
 const retry=jobs(db,api)
 assert.equal(await retry.tick(),false)
 await assert.rejects(retry.control({action:'resume',id:start.id,approved:5860}))
 await retry.control({action:'resume',id:start.id,approved:1860})
 for(let i=0;i<11;i++)await retry.tick()
 const done=await read(db.query,start.id)
 assert.equal(done.status,'done')
 assert.equal(done.reported,5620)
 assert.equal(calls.filter(p=>p.startsWith('serp/')).length,1)
 assert.equal(calls.filter(p=>p.includes('instant_pages')).length,10)
 assert.equal((await list(db.query,done,{})).rows[0].keyword,'alligator boots')
})
