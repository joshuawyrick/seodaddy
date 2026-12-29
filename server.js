import http from 'node:http'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {database,get,put,read} from './database.js'
import {jobs,summary,usage,defaults} from './jobs.js'
import {day,usd} from './provider.js'
import {authentication} from './auth.js'
import {list,stream,exportReport} from './reports.js'
import {fileURLToPath} from 'node:url'
const files=Object.fromEntries(Object.entries({'/':'text/html','/app.js':'text/javascript','/style.css':'text/css','/logo.webp':'image/webp'}).map(([p,m])=>[p,[m,readFileSync(new URL('./public'+(p==='/'?'/index.html':p),import.meta.url))]]))
export function createServer(db,j,auth=authentication(db),wake=()=>{}){
 const {query:q,transaction:tx}=db
 return http.createServer(async(req,res)=>{
 let path=req.url.split('?')[0]
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'")
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 function send(data,status=200){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 try{
 if(req.method==='GET'&&Object.hasOwn(files,path)){const [m,b]=files[path];res.writeHead(200,{'Content-Type':m+'; charset=utf-8'});return res.end(b)}
 if(req.method==='GET'&&['/login','/api/callback'].includes(path)){
  try{return await auth.handle(path,req,res)}catch{return send({error:'Check Replit Auth, authorized deployment origin and callback configuration.'},403)}
 }
 const signed=await auth.owner(req)
 if(req.method==='GET'&&path==='/session')return send({ready:auth.ready,signed})
 if(!signed)return send({error:'Sign in with the authorized Replit account.'},401)
 let x
 if(req.method==='GET'&&path.startsWith('/download/')){
  const [ticket]=await q("DELETE FROM sd_sessions WHERE id=? AND subject='download' AND expires>? RETURNING body",[path.slice(10),Date.now()])
  if(!ticket)return send({error:'Expired export. Try again.'},410)
  const saved=JSON.parse(ticket.body);path='/'+saved.path;x=saved.params
 }else{
 if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['x-seodaddy']!=='1'||(req.headers.origin&&req.headers.origin!==process.env.APP_ORIGIN)||req.headers['sec-fetch-site']==='cross-site')return send({},403)
 if(path==='/logout')return auth.handle(path,req,res)
 let raw=''
 req.setEncoding('utf8')
 for await(const c of req){raw+=c;if(raw.length>128000)return send({},413)}
 x=JSON.parse(raw)
 }
 const id=x.id
 switch(path){
 case '/download':{
  if(!['ledger','csv','stars'].includes(x.path))throw Error('Invalid export')
  if(x.path==='csv'){
   const r=await read(q,x.params.id)
   if(['running','queued','waiting'].includes(r.status))throw Error('Pause before exporting.')
  }
  const ticket=randomUUID()
  await q("DELETE FROM sd_sessions WHERE expires<?",[Date.now()])
  await q("INSERT INTO sd_sessions VALUES(?,?,?,?)",[ticket,'download',Date.now()+120000,JSON.stringify(x)])
  return send({id:ticket})
 }
 case '/dashboard':{
 const reports=(await q('SELECT body FROM reports ORDER BY created DESC')).map(t=>summary(JSON.parse(t.body)))
 const plans=(await q('SELECT * FROM plans ORDER BY due')).map(x=>({...JSON.parse(x.body),due:Number(x.due)}))
 return send({reports,plans,library:await get(q,'library',{stars:[],projects:[],prefs:{}}),account:await get(q,'account'),limits:await get(q,'limits',defaults),usage:await usage(q),ledger:await q('SELECT * FROM ledger ORDER BY created DESC LIMIT 100')})
 }
 case '/account':return send(await j.account())
 case '/quote':return send(await j.quote(x))
 case '/start':{const r=await j.start(x);wake();return send(summary(r))}
 case '/control':await j.control(x);wake();return send({})
 case '/schedule':await j.schedule(x);wake();return send({})
 case '/limits':{
 const single=usd(x.single),daily=usd(x.daily)
 if(![single,daily].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9))throw Error('Limits must be $0 to $1,000.')
 await tx(sql=>put(sql,'limits',{single,daily}));return send({})
 }
 case '/library':{
 const out=await tx(async sql=>{
 const lib=await get(sql,'library',{stars:[],projects:[],prefs:{}})
 if(x.star){
 const {term,market,folder}=x.star
 if(typeof term!=='string'||!term||term.length>700||typeof folder!=='string'||typeof market!=='number')throw Error('Invalid keyword')
 lib.stars=lib.stars.filter(v=>v.term!==term||v.market!==market)
 if(!x.remove)lib.stars.push({term,market,folder:folder.slice(0,100)})
 }
 if(x.project){
 const {name,a,b}=x.project
 if(!name||![name,a,b].every(v=>typeof v==='string'&&v.length<500))throw Error('Check project fields.')
 lib.projects=lib.projects.filter(p=>p.name!==name)
 if(!x.remove)lib.projects.push({name,a,b})
 }
 if(x.prefs)lib.prefs=x.prefs
 await put(sql,'library',lib);return lib
 });return send(out)
 }
 case '/report':return send(summary(await read(q,id)))
 case '/rows':return send(await list(q,await read(q,id),x))
 case '/detail':{
 const [row]=await q('SELECT data FROM entries WHERE rid=? AND side=? AND channel=? AND seq=?',[id,x.side,x.channel,Number(x.seq)])
 return send(row?JSON.parse(row.data):{})
 }
 case '/trend':{
 const rows=await q('SELECT e.position_n,e.side,e.channel,r.body FROM entries e JOIN reports r ON r.id=e.rid WHERE e.term=? AND e.channel=? ORDER BY r.created DESC LIMIT 500',[String(x.term).toLowerCase(),x.channel])
 return send(rows.flatMap(row=>{
 const r=JSON.parse(row.body),cfg=r.cfg
 if(cfg.market!==x.market||x.city&&cfg.city!==x.city||x.query&&cfg.query!==x.query)return []
 return [{date:day(r.created),rank:row.position_n,site:row.side==='A'?cfg.a:cfg.b}]
 }))
 }
 case '/csv':{
 const r=await read(q,id)
 if(['running','queued','waiting'].includes(r.status))throw Error('Pause the report before exporting.')
 return await stream(res,exportReport(q,r,x),[r.cfg.a||r.cfg.query,r.cfg.mode,x.all?'all':x.channel,day(r.created)].join('-'))
 }
 case '/stars':{
  const library=await get(q,'library',{stars:[]})
  return await stream(res,[['Keyword','Market','Folder'],...library.stars.map(t=>[t.term,t.market,t.folder])],'saved-keywords')
 }
 case '/ledger':{
 async function* rows(){yield ['UTC','Report','Tool','Estimated USD','Reported USD','Status','Task'];let n=0
 for(;;){const batch=await q('SELECT * FROM ledger ORDER BY created DESC,id LIMIT 500 OFFSET ?',[n])
 for(const t of batch)yield [new Date(+t.created).toISOString(),t.rid,t.kind,t.estimate/1e6,t.actual==null?'':t.actual/1e6,t.outcome,t.provider]
 if(batch.length<500)break;n+=500}}
 return await stream(res,rows(),'usage-'+day(Date.now()))
 }
 default:return send({},404)
 }
 }catch(e){if(res.headersSent)return res.destroy();send({error:e.code?'Database or service error. Check server configuration.':String(e.message).slice(0,220)},400)}
 })
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const db=await database(),j=jobs(db),auth=authentication(db)
 const enabled=!!(auth.ready&&process.env.DATAFORSEO_LOGIN&&process.env.DATAFORSEO_PASSWORD)
 let running=false,wanted=false,timer
 function wake(){
  if(!enabled)return
  if(running){wanted=true;return}
  clearTimeout(timer);timer=setTimeout(loop,20)
 }
 const server=createServer(db,j,auth,wake)
 server.listen(Number(process.env.PORT||3000),'0.0.0.0')
 async function loop(){
  running=true;wanted=false
  let next=350
  try{
   if(!await j.tick()){
    // Avoid keeping a metered database active when there is no work.
    const [due]=await db.query('SELECT MIN(due) AS earliest FROM plans')
    const pending=await db.query("SELECT body FROM reports WHERE status IN ('running','waiting','queued')")
    next=Math.min(3600000,due.earliest==null?Infinity:Number(due.earliest)-Date.now(),
     ...pending.map(row=>{const r=JSON.parse(row.body);return (r.status==='running'?r.started+181000:r.next||0)-Date.now()}))
   }
  }catch{console.error('Job interrupted. Inspect the usage ledger.');next=15000}
  running=false;timer=setTimeout(loop,wanted?50:Math.max(350,next))
 }
 if(enabled)wake()
 else console.warn('Worker disabled. Complete required secrets and restart.')
}
