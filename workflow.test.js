import test from 'node:test'
import assert from 'node:assert/strict'
import {database,read,put} from './database.js'
import {jobs,summary,usage} from './jobs.js'
import {list,exportReport} from './reports.js'
import {createServer} from './server.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const form={mode:'domain',channel:'organic',a:'example.com',market:2840,limit:'all'}
function fake(total=100000){
 return async(path,x)=>{
 if(!x)return {result:{money:{balance:200}}}
 const n=x.target==='beta.example'?5:total
 const items=Array.from({length:Math.min(n-x.offset,x.limit)},(_,i)=>{
 const j=i+x.offset
 return {keyword_data:{keyword:'western boot '+j,keyword_info:{search_volume:j,monthly_searches:[{year:2026,month:10,search_volume:100}]}},ranked_serp_element:{serp_item:{rank_group:j%12+1,url:'https://example.com/boots',etv:10}}}
 })
 return {id:'sample',result:{total_count:n,items},cost:12000+120*items.length}
 }
}
async function start(j,x=form){const z=await j.quote(x);return j.start({...z.cfg,approved:z.total,key:z.key})}
async function finish(j){let guard=300;while(await j.tick())assert.ok(guard-->0)}
test('Persistence, duplicate controls, approval and bulk export',async()=>{
 const root=mkdtempSync(join(tmpdir(),'sd-')),path=join(root,'data.db')
 let db=await database(path),j=jobs(db,fake())
 await put(db.query,'limits',{single:20000000,daily:25000000})
 await j.account()
 const r=await start(j);await assert.rejects(start(j))
 await finish(j)
 const mid=summary(await read(db.query,r.id))
 assert.equal(mid.groups[0].loaded,1);assert.equal(mid.status,'review')
 assert.equal(mid.remaining,13199880)
 await j.control({id:r.id,action:'resume',approved:mid.remaining});await j.tick()
 await j.control({id:r.id,action:'pause'});await db.close()
 db=await database(path);j=jobs(db,fake())
 const paused=summary(await read(db.query,r.id))
 assert.equal(paused.groups[0].loaded,1001)
 await j.control({id:r.id,action:'resume',approved:paused.remaining})
 await finish(j)
 const done=await read(db.query,r.id)
 assert.equal(done.status,'done');assert.equal(done.cost,13212000)
 const page=await list(db.query,done,{channel:'organic',offset:99950,size:50,sort:'volume'})
 assert.equal(page.rows.length,50);assert.equal(page.count,100000)
 let count=0
 for await(const row of exportReport(db.query,done,{all:true})){
 if(!count)assert.ok(row.includes('2026-10'))
 count++
 }
 assert.equal(count,100002)
 await db.close();rmSync(root,{recursive:true})
})
test('Two sites, merged sets, gaps, selected rows and aggregates',async()=>{
 const db=await database(':memory:'),j=jobs(db,fake(22))
 const r=await start(j,{...form,channel:'both',b:'beta.example',limit:100})
 await finish(j)
 const get=f=>list(db.query,r,{channel:'organic',...f})
 assert.equal((await get({view:'comparison'})).count,22)
 assert.equal((await get({view:'gaps',match:'a'})).count,17)
 assert.equal((await get({view:'overlap'})).count,22)
 assert.equal((await get({view:'comparison',selected:['A:2']})).count,1)
 assert.equal((await get({view:'pages',sort:'terms'})).count,2)
 assert.equal((await get({view:'comparison',match:'both',q:'boot'})).count,5)
 await db.close()
})
test('Reject anonymous, unaffordable, duplicate or unapproved requests',async t=>{
 const db=await database(':memory:'),j=jobs(db,fake(1)),server=createServer(db,j)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>{server.close();db.close()})
 const url='http://127.0.0.1:'+server.address().port
 for(const path of ['/start','/dashboard','/csv','/schedule','/account','/limits','/library']){
 assert.equal((await fetch(url+path,{method:'POST'})).status,401)}
 await assert.rejects(j.start(form))
 await put(db.query,'limits',{single:100,daily:100});await assert.rejects(start(j))
 assert.equal((await usage(db.query)).spent,0)
})
test('Unknown charges never automatically retry',async()=>{
 const db=await database(':memory:');let n=0
 const j=jobs(db,async()=>{n++;throw Error()})
 const r=await start(j);await finish(j)
 assert.equal(n,1);await assert.rejects(j.control({id:r.id,action:'resume',approved:12120}));await db.close()
})
test('Distinct approval for a recurring monitor and expiry of its prepaid allowance',async()=>{
 const db=await database(':memory:');let calls=0
 const j=jobs(db,async()=>{calls++;return {cost:22000,result:{items:[{domain:'www.example.com',type:'organic',rank_group:6}]}}})
 const z=await j.quote({...form,mode:'rank',query:'western boots'})
 const p={...z.cfg,key:z.key,approved:z.total,days:7,budget:22000}
 await assert.rejects(j.schedule(p))
 await j.schedule({...p,confirm:true})
 await finish(j);assert.equal(calls,0)
 for(let n=0;n<2;n++){await db.query('UPDATE plans SET due=0');await finish(j)}
 assert.equal(calls,1)
 const [r]=await db.query('SELECT * FROM entries')
 assert.equal(r.position_n,6)
 await db.close()
})
test('Crawl submission, asynchronous poll and page review',async()=>{
 const db=await database(':memory:')
 const j=jobs(db,async(path,x)=>path==='on_page/task_post'?{id:'task',cost:0}:{cost:0,result:{crawl_progress:'finished',total_items_count:1,items:[{url:'https://example.com',status_code:404,meta:{},broken_links:true}]}})
 const r=await start(j,{...form,mode:'crawl',pages:50})
 await j.tick()
 const paused=await read(db.query,r.id)
 assert.equal(paused.status,'waiting')
 assert.equal(paused.cost,7500)
 paused.next=0;await db.query('UPDATE reports SET body=? WHERE id=?',[JSON.stringify(paused),paused.id])
 await finish(j)
 assert.equal((await list(db.query,r,{})).rows[0].priority,'High')
 await db.close()
})
test('Every specialty report and comparison export works with fixtures',async()=>{
 const db=await database(':memory:')
 const j=jobs(db,async()=>({cost:0,result:{items:[{title:'Test',domain:'example.com',url:'https://example.com',month:12,year:2026,keyword:'test',question:'Which?',domain_from:'other.com',metrics:{organic:{count:50}},keyword_info:{search_volume:280}}]}}))
 for(const mode of ['ideas','maps','ai','audit','history','competitors','links','domain']){
 const r=await start(j,{...form,mode,from:'2025-02-01',to:'2025-03-30',query:'test',city:'London,England,United Kingdom',brand:'Example',channel:'lost',limit:100})
 await finish(j)
 const got=await read(db.query,r.id);assert.equal(got.status,'done')
 for(const g of got.groups)assert.equal((await list(db.query,got,{channel:g.kind})).count,1)
 let n=0;for await(const x of exportReport(db.query,got,{all:true}))n++
 assert.equal(n,1+2*got.groups.length)
 }
 await db.close()
})
test('Cross-device library, usage CSV, one-use downloads and HTTP query flow',async t=>{
 const db=await database(':memory:'),j=jobs(db,fake(2)),s=createServer(db,j,{ready:true,owner:async req=>req.headers.cookie==='fixture'})
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));t.after(()=>{s.close();db.close()})
 const url='http://127.0.0.1:'+s.address().port+'/'
 const post=async(path,x={})=>{
 const res=await fetch(url+path,{method:'POST',headers:{cookie:'fixture','content-type':'application/json','x-seodaddy':'1'},body:JSON.stringify(x)})
 assert.equal(res.status,200);return res.json()
 }
 const star={term:'term',folder:'one',market:2840}
 await post('library',{star});assert.deepEqual((await post('dashboard')).library.stars,[star])
 await post('account')
 const plan=await post('quote',{...form,limit:100})
 const r=await post('start',{...plan.cfg,key:plan.key,approved:plan.total})
 await finish(j)
 const rows=await post('rows',{id:r.id,channel:'organic'})
 assert.equal(rows.rows.length,2)
 for(const path of ['csv','ledger']){
 const ticket=await post('download',{path,params:{all:true,id:r.id}})
 const get=()=>fetch(url+'download/'+ticket.id,{headers:{cookie:'fixture'}})
 const res=await get();assert.equal(res.status,200);assert.ok((await res.text()).includes(r.id));assert.equal((await get()).status,410)
 }
})

test('Organic estimates use each site’s position, preserve zero and missing data, sort and export archived rows',async t=>{
 const {insert}=await import('./provider.js')
 const db=await database(':memory:')
 t.after(()=>db.close())
 const groups=['A','B'].map(side=>({kind:'organic',side,loaded:0}))
 const r={id:'saved',cfg:{a:'a.test',b:'b.test',market:2840},groups,created:0,reported:0,status:'done'}
 const item=(keyword,rank,kd=0,volume=720,intent='commercial')=>({
  keyword_data:{keyword,keyword_info:{search_volume:volume},keyword_properties:{keyword_difficulty:kd},search_intent_info:{main_intent:intent}},
  ranked_serp_element:{serp_item:{rank_group:rank}}
 })
 await insert(db.query,r,groups[0],[item('shared',12),item('missing',12,null),item('top',1),item('brand',70,0,720,'navigational'),item('unknown',null),item('no demand data',18,7,null),item('max',100,100,500,'navigational')])
 await insert(db.query,r,groups[1],[item('shared',60),item('exclusive',11)])
 const readRows=async f=>(await list(db.query,r,{channel:'organic',...f})).rows
 const rows=await readRows({view:'opportunities',sort:'opportunity'})
 assert.equal(rows[0].keyword,'shared')
 const [a]=rows
 assert.deepEqual([a.kd,a.pkd,a.pkdB,a.opportunity,a.opportunityB],[0,2,45,82,57])
 const by=k=>rows.find(x=>x.keyword===k)
 for(const k of ['missing','unknown','exclusive'])assert.deepEqual([by(k).pkd,by(k).opportunity],[null,null])
 assert.equal(by('exclusive').pkdB,1)
 assert.equal(by('brand').pkd,60)
 assert.equal(by('max').pkd,100)
 assert.equal(by('no demand data').opportunity,null)
 assert.ok(by('top').opportunity<a.opportunity)
 assert.equal((await readRows({sort:'pkd',size:1}))[0].pkd,100)
 assert.equal((await readRows({view:'comparison',sort:'pkdB',size:1}))[0].pkdB,45)
 for(const f of [{all:true},{channel:'organic',view:'comparison',sort:'opportunity'}]){
  const lines=[]
  for await(const line of exportReport(db.query,r,f))lines.push(line)
  const [header,...values]=lines
  const shared=values.find(row=>row[header.indexOf('keyword')]==='shared')
  assert.deepEqual(['kd','pkd','opportunity'].map(k=>shared[header.indexOf(k)]),[0,2,82])
  if(!f.all)assert.equal(shared[header.indexOf('pkdB')],45)
 }
})
