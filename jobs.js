import {competitionPlan,competitionRequest,remainingCompetition,nextPrice,advance,breakdown} from './competition.js'
import {randomUUID,createHash} from 'node:crypto'
import {get,put,read,write} from './database.js'
import {day,prepare,payload,estimate,call,insert,usd} from './provider.js'
export const defaults={single:5000000,daily:10000000}
const fingerprint=cfg=>createHash('sha256').update(JSON.stringify(cfg)).digest('hex')
const groupCost=g=>g.kind==='competition'?remainingCompetition(g):estimate(g)
const amount=groups=>groups.reduce((a,g)=>a+groupCost(g),0)
function describe(group){
 const {meta,work,...g}=group
 return {...g,metrics:meta?.metrics?.[g.kind],estimated:groupCost(group),breakdown:g.kind==='competition'?breakdown(group):undefined}
}
const editable=['review','paused','failed','blocked']
export async function usage(q){
 const since=Date.parse(day(Date.now()))
 const [row]=await q('SELECT SUM(actual) AS spent,SUM(CASE WHEN created>=? THEN COALESCE(actual,estimate) ELSE 0 END) AS today FROM ledger',[since])
 const pending=await q("SELECT body FROM reports WHERE status IN ('queued','running','waiting')")
 return {spent:Number(row.spent||0),today:Number(row.today||0),reserved:pending.reduce((n,x)=>n+amount(JSON.parse(x.body).groups),0)}
}
async function check(q,r,cost){
 const {single,daily}=await get(q,'limits',defaults),stats=await usage(q)
 if(cost+r.cost>single)throw Error('Per-search limit exceeded. Review settings.')
 if(stats.today+stats.reserved+cost>daily)throw Error('Daily limit or outstanding reservations exceeded.')
 const acct=await get(q,'account')
 if(acct?.balance!=null&&cost+stats.reserved>acct.balance)throw Error('Insufficient estimated DataForSEO balance. Recheck connection.')
}
export function jobs(db,api=call){
 const {query:q,transaction:tx}=db
 async function account(){
  const t=await api('appendix/user_data')
  if(t.error||typeof t.result.money?.balance!=='number')throw Error(t.error||'Could not verify DataForSEO balance.')
  const a={balance:usd(t.result.money.balance),checked:Date.now()}
  await tx(sql=>put(sql,'account',a));return a
 }
 async function quote(input,internal=false){
  const comp=input.mode==='competition'
  const {cfg,groups}=comp?await competitionPlan(q,input):prepare(input)
  const key=fingerprint(comp?[cfg.market,cfg.level,cfg.links,groups[0].meta.terms.map(t=>t.term)]:cfg)
  const [cached]=await q("SELECT id,created,status FROM reports WHERE fingerprint=? ORDER BY created DESC LIMIT 1",[key])
  return {cfg,key,groups:internal?groups:groups.map(describe),total:amount(groups),cached}
 }
 function fresh(plan){
  return {id:randomUUID(),key:plan.key,created:Date.now(),cfg:plan.cfg,groups:plan.groups,status:'queued',cost:0,reported:0,approved:plan.total}
 }
 async function start(input){
  const plan=await quote(input,true)
  return tx(async sql=>{
   if(input.approved!==plan.total||input.key!==plan.key)throw Error('Review the current quote.')
   const [prior]=await sql('SELECT id,status FROM reports WHERE fingerprint=? ORDER BY created DESC LIMIT 1',[plan.key])
   if(prior&&(['queued','running','waiting'].includes(prior.status)||input.refresh!==prior.id))throw Error('Existing report found. Reopen it or explicitly review a refresh.')
   const r=fresh(plan)
   await check(sql,r,plan.total);await write(sql,r);return r
  })
 }
 async function control({id,action,approved}){
  return tx(async sql=>{
   const r=await read(sql,id)
   if(action==='remove'){
    if(['queued','running','waiting'].includes(r.status))throw Error('Pause this job before removing it.')
    await sql('DELETE FROM entries WHERE rid=?',[id]);await sql('DELETE FROM reports WHERE id=?',[id]);return {}
   }
   if(action==='resume'){
    if(!editable.includes(r.status)||r.unknown)throw Error('Cannot safely retry. Review usage and start a fresh search if needed.')
    const cost=amount(r.groups)
    if(cost!==approved)throw Error('Review the new quote.')
    await check(sql,r,cost);r.approved=r.cost+cost;r.status='queued';r.error=null;r.stop=null;r.next=0
   }else if(['pause','cancel'].includes(action)){
    if(r.status==='running')r.stop=action
    else if(r.status!=='done')r.status=action==='pause'?'paused':'cancelled'
   }else throw Error('Unknown action')
   await write(sql,r);return r
  })
 }
 async function schedule(x){
  if(x.remove)return tx(sql=>sql('DELETE FROM plans WHERE id=?',[x.remove]))
  const plan=await quote(x)
  if(!['rank','maps'].includes(plan.cfg.mode)||plan.total!==x.approved||plan.key!==x.key||![1,7,30].includes(x.days)||!Number.isInteger(x.budget)||x.budget<plan.total||x.budget>1e9||x.confirm!==true)throw Error('Explicit approval, interval and budget required.')
  const p={id:plan.key,cfg:plan.cfg,days:x.days,left:x.budget,each:plan.total}
  await tx(sql=>sql('INSERT INTO plans VALUES(?,?,?)',[p.id,Date.now()+p.days*86400000,JSON.stringify(p)]))
  return p
 }
 async function scheduled(sql){
  const [row]=await sql('SELECT * FROM plans WHERE due<=? ORDER BY due LIMIT 1',[Date.now()])
  if(!row)return
  const p=JSON.parse(row.body),{cfg,groups}=prepare(p.cfg),total=amount(groups)
  try{
   if(total!==p.each||p.left<total)throw Error('Budget exhausted or prices changed. Reapprove this schedule.')
   const r=fresh({cfg,groups,key:p.id,total})
   await check(sql,r,total)
   if((await sql("SELECT id FROM reports WHERE fingerprint=? AND status IN ('queued','running','waiting')",[p.id])).length)throw Error('A matching report is already in progress.')
   r.scheduled=true;await write(sql,r);p.left-=total;p.last=r.id;p.error=null
  }catch(e){p.error=e.message}
  await sql('UPDATE plans SET due=?,body=? WHERE id=?',[Date.now()+p.days*86400000,JSON.stringify(p),p.id])
 }
 async function claim(sql){
  const now=Date.now()
  for(const row of await sql("SELECT body FROM reports WHERE status='running' AND created<?",[now-180000])){
   const old=JSON.parse(row.body)
   if(old.started<now-180000){
    old.status='failed';old.unknown=true;old.error='Interrupted call. Check the provider ledger before starting another search.'
    await sql("UPDATE ledger SET outcome='Unconfirmed' WHERE id=?",[old.ticket]);await write(sql,old)
   }
  }
  await scheduled(sql)
  const rows=await sql("SELECT body FROM reports WHERE status IN ('queued','waiting') ORDER BY created")
  const r=rows.map(x=>JSON.parse(x.body)).find(x=>!x.next||x.next<=now)
  if(!r)return
  const ix=r.groups.findIndex(g=>!g.done),g=r.groups[ix]
  if(!g){r.status='done';await write(sql,r);return}
  const cost=g.kind==='competition'?nextPrice(g):estimate(g,Math.min(g.kind==='crawl'?g.goal:1000,g.goal-g.loaded))
  const limits=await get(sql,'limits',defaults),acct=await get(sql,'account')
  const [spent]=await sql('SELECT SUM(COALESCE(actual,estimate)) AS n FROM ledger WHERE created>=?',[Date.parse(day(now))])
  if(cost>0&&(r.cost+cost>Math.min(r.approved,limits.single)||Number(spent.n||0)+cost>limits.daily||acct?.balance<cost)){
   r.status='blocked';r.error='Spending cap or balance reached.';await write(sql,r);return
  }
  r.status='running';r.started=now;r.ticket=randomUUID()
  const params=g.kind==='competition'?competitionRequest(r.cfg,g):payload(r.cfg,g)
  await sql('INSERT INTO ledger VALUES (?,?,?,?,?,?,?,?)',[r.ticket,r.id,now,g.kind==='competition'?'competition/'+g.stage:g.kind,cost,null,'Pending',null])
  await write(sql,r)
  return {id:r.id,ix,params,cost,ticket:r.ticket}
 }
 async function tick(){
  const job=await tx(claim)
  if(!job)return false
  let response
  try{response=await api(...job.params)}
  catch{response={error:'Unconfirmed provider request. Check your DataForSEO ledger. No automatic retry.',unknown:true}}
  await tx(async sql=>{
   const r=await read(sql,job.id),g=r.groups[job.ix]
   if(r.ticket!==job.ticket||r.status!=='running')return
   const {id,cost=0,unknown,result={}}=response
   const empty=g.kind==='competition'&&[40102,40106].includes(response.status)&&!unknown
   const error=empty?null:response.error
   const crawl=g.kind==='crawl',submitted=crawl&&!g.task&&!error
   const held=unknown||submitted&&cost===0
   await sql('UPDATE ledger SET actual=?,outcome=?,provider=? WHERE id=?',[held?null:cost,unknown?'Unconfirmed':error?'Failed':held?'Crawl reserved':'Reported',id||null,job.ticket])
   r.cost+=held?job.cost:cost;r.reported+=cost
   const acct=await get(sql,'account')
   if(acct){acct.balance-=held?job.cost:cost;await put(sql,'account',acct)}
   r.next=0;r.status='queued'
   if(error){r.error=error;r.status='failed';r.unknown=!!unknown}
   else if(g.kind==='competition'){
    const item=advance(g,result)
    if(item){
     const {obj,raw}=item
     await sql('INSERT INTO entries VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[r.id,g.kind,'A',g.loaded,obj.keyword,obj.keyword,null,null,raw.volume,raw.kd,null,null,null,obj.sdkd,null,'sdkd:'+r.cfg.market,JSON.stringify({obj:{...obj,kd:raw.kd,volume:raw.volume},raw})])
     g.loaded++
     if(g.loaded===g.goal){g.done=true;r.status='done'}
    }
   }
   else if(submitted){
    g.task=id;g.crawlTicket=job.ticket;r.status='waiting';r.next=Date.now()+12000
    if(!id){r.status='failed';r.unknown=true;r.error='No crawl ID. Verify provider status.'}
   }else if(crawl&&result.crawl_progress!=='finished'){
    g.progress=result.crawl_status;g.polls=(g.polls||0)+1;r.status='waiting';r.next=Date.now()+30000
    if(g.polls%120===0){r.status='paused';r.error='Long-running crawl. Resume to check again.'}
   }else{
    let items=result.items||[]
    if(g.kind==='summary')items=[result]
    if(g.kind==='rank')items=[items.find(i=>i.type==='organic'&&(i.domain===g.domain||i.domain?.endsWith('.'+g.domain)))||{}]
    const {items:skip,...metadata}=result
    if(!g.loaded)g.meta=metadata
    g.total??=result.total_count??result.total_items_count??items.length
    const paged=['organic','paid','lost','crawl'].includes(g.kind)
    if(paged&&g.total!=null)g.goal=Math.min(g.goal,g.total)
    await insert(sql,r,g,items);g.loaded+=items.length
    g.done=!paged||g.loaded>=g.goal
    if(!g.done&&!items.length){r.status='paused';r.error='Provider returned an empty page. Check coverage before continuing.'}
    if(r.groups.every(t=>t.done)){
     if(r.cfg.limit==='all'&&!r.counted){
      r.counted=true
      for(const t of r.groups){t.goal=t.total||0;t.done=t.loaded>=t.goal}
     }
     r.status=r.groups.every(t=>t.done)?'done':'review'
    }
   }
   if(cost>job.cost&&r.status!=='done'){r.status='paused';r.error='Price exceeded estimate. Check rates.'}
   if(r.stop&&r.status!=='done'&&!r.unknown)r.status=r.stop==='pause'?'paused':'cancelled'
   await write(sql,r)
  })
  return true
 }
 return {account,quote,start,control,schedule,tick}
}
export function summary(r){
 const groups=r.groups.map(describe)
 return {...r,groups,remaining:amount(r.groups)}
}
