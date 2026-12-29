import {modes,markets,price,usd,request,target,remaining,keyword,score,csv} from './engine.js'
const $=id=>document.getElementById(id), val=id=>$(id).value, esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const num=x=>x==null?'—':typeof x==='number'?x.toLocaleString('en-US',{maximumFractionDigits:2}):esc(x)
const link=u=>/^https?:\/\//i.test(u)?'<a class=url href="'+esc(u)+'" target=_blank rel="noopener noreferrer">'+esc(u.replace(/^https?:\/\//,''))+' ↗</a>':'—'
const show=html=>{$('body').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
const close=()=>$('modal').close()
$('close').onclick=close
const message=e=>$('error').textContent=e?.message||e||''
let session={},report=null,busy=false,stop=false,tab='',sort='',dir=-1,page=0,view=[],stars=JSON.parse(localStorage.getItem('sd-stars')||'[]'),historyList=[],db
const initDB=()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('SEODaddy',1)
 req.onupgradeneeded=()=>{for(const s of ['reports','index'])req.result.createObjectStore(s,{keyPath:'id'})}
 req.onsuccess=()=>{db=req.result;resolve()};req.onerror=()=>reject(req.error)
})
function store(name,op,...args){return new Promise((ok,fail)=>{
 const tx=db.transaction(name,op.startsWith('get')?'readonly':'readwrite'),req=tx.objectStore(name)[op](...args)
 tx.oncomplete=()=>ok(req.result);tx.onabort=()=>fail(tx.error)
})}
async function save(){
 try{
 await store('reports','put',report)
 await store('index','put',{id:report.id,label:report.label,cost:report.cost,time:report.time,mode:report.mode,market:report.market})
 historyList=(await store('index','getAll')).sort((a,b)=>b.time-a.time)
 }catch{message('Browser storage is full or unavailable. Export your results before leaving.')}
}
async function post(path,data){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-SEODaddy':'1'},body:JSON.stringify(data)})
 if(r.status===401)session.signed=false
 return r.json()
}
function settings(){
 show('<h2>DataForSEO</h2>'+(session.ready?'<p>Server credentials are configured. A successful report confirms provider access.</p>':'<p>In Replit Secrets add <b>DATAFORSEO_LOGIN</b>, <b>DATAFORSEO_PASSWORD</b> and a separate <b>APP_PASSWORD</b> of at least 16 characters. Restart or republish after changes.</p>')+'<p><a target=_blank rel=noreferrer href="https://app.dataforseo.com/api-access">API credentials ↗</a> &nbsp; <a target=_blank rel=noreferrer href="https://dataforseo.com/pricing">Provider pricing ↗</a></p>'+(session.signed?'<button id=logout>Sign out</button>':session.ready?'<form id=login><input type=password required autocomplete=current-password id=password placeholder="App password"><button class=blue>Sign in</button><p id=bad></p></form>':'')+'<p class=muted>History and saved keywords stay on this device even after logout. Use a private browser profile.</p>')
 if($('login'))$('login').onsubmit=async e=>{e.preventDefault();const r=await post('login',{password:val('password')});if(r.error)return $('bad').textContent=r.error;session.signed=true;close();render()}
 if($('logout'))$('logout').onclick=async()=>{await post('logout',{});location.reload()}
}
$('settings').onclick=settings
$('mode').innerHTML=Object.entries(modes).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
const hints={domain:'Per site and channel · Google',maps:'Enter the exact city, state and country or provider location name.',history:'Last 12 calendar months · domain totals',audit:'One page per URL · HTML checks without JavaScript',ai:'Cited sources in provider records · up to 100 per site',links:'Up to 100 incoming links per site · check Backlinks access',ideas:'Up to 100 related terms',competitors:'Up to 100 competing domains per site'}
function config(){
 const m=val('mode'),terms=['maps','ideas'].includes(m)
 for(const id of ['abox','bbox','swap'])$(id).hidden=terms
 $('a').required=!terms;$('querybox').hidden=!terms;$('query').required=terms
 $('market').hidden=['audit','maps','links'].includes(m)
 $('citybox').hidden=m!=='maps';$('platform').hidden=m!=='ai'
 $('limit').hidden=$('channel').hidden=m!=='domain'
 $('title').textContent=m==='domain'?'Search visibility':modes[m];$('hint').textContent=hints[m]
 $('a').placeholder=m==='audit'?'Full page URL':'Website URL'
 estimate()
}
function plan(){
 const m=val('mode'),terms=['maps','ideas'].includes(m),targets=terms?['']:[...new Set([val('a').trim(),val('b').trim()].filter(Boolean).map(raw=>m==='audit'?target(raw).url:target(raw).name))]
 if(!targets.length)throw Error('Enter a website.')
 let kinds=m==='domain'?val('channel')==='both'?['organic','paid']:[val('channel')]:[m]
 return targets.flatMap(domain=>kinds.map(kind=>{
 const x={domain,kind,n:m==='domain'?+val('limit')||1:100,market:+val('market'),city:val('city'),query:val('query'),platform:val('platform')};request(x);return x
 }))
}
const sum=tasks=>tasks.reduce((n,t)=>n+price(t.kind,t.n),0)
function estimate(){try{$('estimate').textContent=(val('mode')==='domain'&&!+val('limit')?'Count check ≤ ':'Estimated ≤ ')+usd(sum(plan()))}catch{$('estimate').textContent=''}}
$('mode').onchange=config;$('search').oninput=estimate
$('swap').onclick=()=>{let v=val('a');$('a').value=val('b');$('b').value=v;estimate()}
function consent(title,lines,total,detail,go){
 show('<h2>'+title+'</h2>'+lines.map(s=>'<div class=item>'+esc(s)+'</div>').join('')+'<div class=big>'+usd(total)+'</div><p>'+detail+'</p><p class=muted>Estimated standard usage in USD. Prices and account terms may vary. No automatic retries.</p><button class=blue id=approve>Approve &amp; run</button>')
 $('approve').onclick=()=>{close();go()}
}
$('search').onsubmit=e=>{
 e.preventDefault();if(busy)return
 try{
 let tasks=plan(),mode=val('mode'),all=mode==='domain'&&!+val('limit')
 if(!session.signed)return settings()
 const label=[...new Set(tasks.map(t=>t.domain||t.query))].join(' vs ')+(mode==='maps'?' · '+val('city'):mode==='ai'?' · '+val('platform'):'')
 consent(all?'Check keyword counts':'Review search cost',tasks.map(x=>(x.domain||x.query)+' · '+x.kind+' · '+usd(price(x.kind,x.n))),sum(tasks),all?'One billable row per site and channel checks coverage. You will see a second estimate before the remaining keywords are fetched.':hints[mode],async()=>{
 report={id:crypto.randomUUID(),time:Date.now(),cost:0,label,mode,market:tasks[0].market,groups:tasks.map(x=>({x,items:[],calls:[],state:'pending'}))}
 tab=tasks[0].kind;reset();await run(false);if(all&&!stop&&outstanding().length)reviewRest()
 })
 }catch(e){message(e)}
}
function outstanding(){return report?.mode==='domain'?report.groups.filter(g=>g.total>g.items.length||g.state==='pending'||(g.total==null&&g.calls.at(-1)?.error)):[]}
function reviewRest(){
 if(!session.signed)return settings()
 const rest=outstanding(),quotes=rest.map(g=>remaining(g.total??g.x.n,g.items.length)),extra=quotes.reduce((n,x)=>n+x.cost,0)
 consent('Pull remaining keywords',rest.map((g,i)=>g.x.domain+' · '+g.x.kind+' · '+quotes[i].rows.toLocaleString()+' rows in '+quotes[i].calls+' calls · '+usd(quotes[i].cost)),extra,'Additional estimated charge. Including earlier calls, estimated total '+usd(extra+report.cost)+'. Keep this tab open. You can pause after a page. Large searches consume browser memory.',()=>run(true))
}
$('more').onclick=reviewRest
async function run(more){
 if(busy)return
 busy=true;stop=false;message('');$('search').inert=true
 for(let id of ['saved','home','archive','settings','report'])$(id).inert=true
 try{
 for(let g of more?outstanding():report.groups){
 const goal=more?(g.total??g.x.n):g.x.n
 while(g.items.length<goal&&!stop){
 const x={...g.x,offset:g.items.length,n:Math.min(1000,goal-g.items.length)}
 $('info').innerHTML='<b>Retrieving '+esc(x.domain||x.query)+' · '+esc(x.kind)+'</b> '+x.offset+' / '+goal+' · '+usd(report.cost)+' <button id=stop>Pause after request</button>'
 $('stop').onclick=()=>{stop=true;$('stop').textContent='Pausing…'}
 let r
 try{r=await post('run',{...x,approved:price(x.kind,x.n)})}catch{r={error:'Connection interrupted. Check charges before retrying.'}}
 report.cost+=r.cost||0;g.calls.push({id:r.id,cost:r.cost,n:x.n,offset:x.offset,error:r.error})
 if(r.error){g.state=r.error;message(r.error);stop=true;break}
 const {items,...meta}=r.result||{}
 if(!more||g.total==null){g.total=meta.total_count??items?.length??null;g.meta=meta}
 const batch=items||[]
 g.items.push(...batch)
 g.state=!batch.length?'No rows returned':g.items.length<g.total?'Partial':'Loaded'
 if(r.cost>price(x.kind,x.n)){message('Reported price exceeded the estimate. Further requests paused.');stop=true}
 if(!more||!batch.length||batch.length<x.n)break
 if(g.calls.length%10===0)await save()
 }
 if(stop)break
 }
 }finally{
 await save();busy=false;$('search').inert=false
 for(let id of ['saved','home','archive','settings','report'])$(id).inert=false
 render()
 }
}
function other(kind,i,domain){
 const m=i.full_domain_metrics||i.metrics||{}
 switch(kind){
 case 'competitors':return {competitor:i.domain,site:domain,shared:i.intersections,avgPosition:i.avg_position,organicClicks:m.organic?.etv,paidClicks:m.paid?.etv,keywords:m.organic?.count}
 case 'history':return {month:i.year+'-'+String(i.month).padStart(2,'0'),site:domain,organicClicks:m.organic?.etv,paidClicks:m.paid?.etv,organicTerms:m.organic?.count,paidTerms:m.paid?.count,top3:m.organic?.pos_1==null?null:m.organic.pos_1+(m.organic.pos_2_3||0)}
 case 'links':return {source:i.domain_from,site:domain,anchor:i.anchor,rank:i.rank,domainRank:i.domain_from_rank,follow:i.dofollow?'Yes':'No',firstSeen:i.first_seen,url:i.url_from,destination:i.url_to}
 case 'maps':return {business:i.title,rank:i.rank_group,rating:i.rating?.value,reviews:i.rating?.votes_count,category:i.category,address:i.address,phone:i.phone,url:i.url}
 case 'audit':return {page:i.url||domain,status:i.status_code,score:i.onpage_score,review:Object.entries(i.checks||{}).filter(([key,v])=>v===true&&/^(no_|is_broken|is_4|is_5|high|low|duplicate|broken|large|title_too|has_miss|has_render|irrelevant|deprecated|seo_friendly_url_false)/.test(key)).map(([key])=>key.replaceAll('_',' ')).join(', ')||'See checks',title:i.meta?.title,description:i.meta?.description,H1:i.meta?.htags?.h1?.join(' / '),words:i.meta?.content?.plain_text_word_count,canonical:i.meta?.canonical,loadMs:i.page_timing?.duration_time}
 case 'ai':return {question:i.question,site:domain,model:i.model_name,demand:i.ai_search_volume,citations:i.sources?.length,url:i.sources?.find(s=>s.domain===domain||s.domain?.endsWith('.'+domain))?.url}
 }
}
function groups(){return report?.groups||[]}
const domains=()=>[...new Set(groups().map(g=>g.x.domain))]
function makeRows(){
 if(tab==='saved')return stars
 if(tab==='ads'){
 const pages=new Map()
 for(const g of groups().filter(g=>g.x.kind==='paid'))for(const i of g.items){
 const k=keyword(i),id=g.x.domain+'|'+k.url
 const row=pages.get(id)||{site:g.x.domain,url:k.url,terms:0,clicks:null,value:null,raw:[]}
 row.terms++;if(k.clicks!=null)row.clicks+=k.clicks;if(k.value!=null)row.value+=k.value
 row.raw.push({keyword:k.keyword,position:k.rank,title:i.ranked_serp_element?.serp_item?.title,copy:i.ranked_serp_element?.serp_item?.description,cpc:k.cpc})
 pages.set(id,row)
 }
 return [...pages.values()]
 }
 const kind=['gaps','opportunities'].includes(tab)?'organic':tab
 const gs=groups().filter(g=>g.x.kind===kind)
 if(kind==='ideas')return gs.flatMap(g=>g.items.map(i=>({...keyword(i),marketName:markets[g.x.market]})))
 if(!['organic','paid'].includes(kind))return gs.flatMap(g=>g.items.map(i=>({...other(kind,i,g.x.domain),raw:i})))
 const rows=new Map(),ds=domains()
 for(let g of gs)for(let item of g.items){
 const r=keyword(item),key=r.keyword.toLowerCase(),o=rows.get(key)||{keyword:r.keyword}
 const side=ds.indexOf(g.x.domain)?'B':'A'
 if(!o[side]||r.rank<o[side].rank)o[side]=r
 rows.set(key,o)
 }
 return [...rows.values()].map(o=>{
 const r=(val('scope').startsWith('B')?o.B:o.A)||o.B||o.A
 return {...r,...o,rankA:o.A?.rank,rankB:o.B?.rank,opportunity:score(r.volume,r.kd,o.A?.rank,r.intent)}
 })
}
function render(){
 const d=report?.mode==='domain',ds=domains(),gs=groups()
 $('cards').innerHTML=d?ds.map((name,j)=>{
 const metrics=['organic','paid'].map(k=>gs.find(g=>g.x.domain===name&&g.x.kind===k)?.meta?.metrics?.[k])
 const values=[metrics[0]?.etv,metrics[0]?.count,metrics[1]?.etv,metrics[1]?.count]
 return '<article class="'+(j?'b':'')+'"><div class=row><b class=badge>'+('AB'[j])+'</b><strong>'+esc(name)+'</strong><small class=push>Google · '+markets[report.market]+'</small></div><div class=metrics>'+['Organic traffic','Organic keywords','Paid traffic','Paid keywords'].map((x,i)=>'<div><small>'+x+'</small><strong>'+num(values[i])+'</strong></div>').join('')+'</div></article>'
 }).join(''):''
 const tabs=d?[...new Set(gs.map(g=>g.x.kind))]:[tab]
 if(tabs.includes('paid'))tabs.push('ads')
 if(tabs.includes('organic')){if(ds.length>1)tabs.push('gaps');tabs.push('opportunities')}
 const labels={ads:'Ad landing pages',organic:'Organic keywords',paid:'Paid keywords',gaps:'Keyword gaps',opportunities:'Opportunities',saved:'Saved keywords',...modes}
 $('tabs').innerHTML=tabs.map(t=>'<button data-tab="'+t+'" class="'+(tab===t?'active':'')+'">'+esc(labels[t]||'Results')+'</button>').join('')+(report?'<button id=allcsv class=push>↓ Export all CSV</button>':'')
 if($('allcsv'))$('allcsv').onclick=fullExport
 $('info').innerHTML=report?'<b>'+esc(modes[report.mode])+' · '+esc(report.label)+'</b> '+esc(new Date(report.time).toLocaleString())+' · '+( ['links','audit','maps'].includes(report.mode)?'':markets[report.market]+' · ')+'Reported cost '+usd(report.cost):tab==='saved'?'Saved in this browser':session.signed?'Ready to research · choose a tool above':'<button id=access>Open account settings</button> Set up once with Replit Secrets or sign in.'
 if($('access'))$('access').onclick=settings
 const kw=d&&tab!=='ads'||['saved','ideas'].includes(tab)
 for(let k of ['kd','vol','intent','pos'])$(k).hidden=!kw
 $('pos').hidden=!d||tab==='ads'
 $('scope').hidden=tab==='ads'||!d||ds.length<2
 $('scope').innerHTML=(tab==='gaps'?['B only','A only','B outranks A']:['Both domains','A results','B results','Shared only']).map(s=>'<option>'+s+'</option>').join('')
 $('more').hidden=!outstanding().length
 $('coverage').textContent=gs.map(g=>(g.x.domain?('AB'[ds.indexOf(g.x.domain)]||'')+' ':'')+g.x.kind+' '+g.items.length+' / '+(g.total??'—')+' · '+g.state).join('  |  ')
 if(d&&gs.some(g=>g.total==null||!g.items.length||g.items.length<g.total))$('coverage').textContent+=' · Missing or partial coverage. Gaps are provisional.'
 draw()
}
const names={rankA:'Rank A',rankB:'Rank B',kd:'KD',cpc:'CPC',url:'Landing page',clicks:'Est. clicks',value:'Est. value',opportunity:'Opportunity',previousAbsolute:'Prior abs.',absolute:'Abs. rank'}
function draw(){
 const q=val('q').toLowerCase(),p=+val('pos'),s=val('scope'),d=report?.mode==='domain'&&tab!=='ads'
 const filtered=makeRows().filter(r=>{
 if(d&&(s==='A only'&&(!r.A||r.B)||s==='B only'&&(!r.B||r.A)||s==='B outranks A'&&!(r.rankB<r.rankA)||s==='A results'&&!r.A||s==='B results'&&!r.B||s==='Shared only'&&!(r.A&&r.B)))return false
 if(q&&!Object.values(r).some(x=>typeof x==='string'&&x.toLowerCase().includes(q)))return false
 return (!p||(p<0?r.rank>=11&&r.rank<=20:r.rank<=p))&&(!+val('vol')||r.volume>=+val('vol'))&&(val('kd')==='101'||r.kd!=null&&r.kd<=+val('kd'))&&(!val('intent')||r.intent===val('intent').toLowerCase())
 })
 if(sort)filtered.sort((a,b)=>a[sort]==null?1:b[sort]==null?-1:dir*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort]):a[sort]-b[sort]))
 view=filtered
 const cols=d?['keyword','intent','rankA',...(domains().length>1?['rankB']:[]),'volume','kd','cpc','clicks','url',...(tab==='paid'?['value']:['opportunity'])]:['ideas','saved'].includes(tab)?['keyword','intent','volume','kd','cpc','opportunity','url','marketName']:Object.keys(view[0]||{}).filter(x=>x!=='raw')
 const pages=Math.max(1,Math.ceil(view.length/50));page=Math.max(0,Math.min(pages-1,page))
 $('head').innerHTML='<tr>'+cols.map(k=>'<th data-sort="'+k+'">'+esc(names[k]||k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase()))+(sort===k?dir===1?' ↑':' ↓':'')+'</th>').join('')+'</tr>'
 $('rows').innerHTML=view.slice(page*50,page*50+50).map((r,i)=>'<tr>'+cols.map((k,j)=>{
 let v=r[k],index=i+page*50
 if(!j)return '<td>'+(r.keyword?'<button class="star '+(isStar(r)?'on':'')+'" aria-label="Save or remove keyword" data-star="'+index+'">'+(isStar(r)?'★':'☆')+'</button>':'')+'<button class=kw data-open="'+index+'">'+esc(String(v||'Details').slice(0,95))+'</button></td>'
 if(['url','destination'].includes(k))return '<td>'+link(v)+'</td>'
 if(k==='intent')return '<td><span class="pill '+esc(v?.[0]?.toUpperCase())+'">'+num(v)+'</span></td>'
 if(k==='kd')return '<td>'+num(v)+'</td>'
 return '<td>'+(v==null?'—':['cpc','value'].includes(k)?'$'+Number(v).toFixed(2):typeof v==='string'?esc(v.slice(0,75)):num(v))+'</td>'
 }).join('')+'</tr>').join('')||'<tr><td class=setup colspan=18>'+(!report&&tab!=='saved'?'Enter a domain above to review pricing before your first search.':'No matching rows. Check filters and report coverage.')+'</td></tr>'
 $('page').textContent=view.length.toLocaleString()+' results · '+(page+1)+' / '+pages
 $('prev').disabled=!page;$('next').disabled=page>=pages-1;$('export').disabled=!view.length
}
function reset(){
 $('q').value='';for(const id of ['scope','vol','kd','intent','pos'])$(id).selectedIndex=0
 page=0;dir=-1;sort=tab==='opportunities'?'opportunity':['ideas','organic','paid','gaps','saved'].includes(tab)?'volume':''
}
$('clear').onclick=()=>{reset();draw()}
$('tabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;reset();render()}}
$('head').onclick=e=>{const k=e.target.dataset.sort;if(k){dir=sort===k?-dir:k.startsWith('rank')||k==='keyword'?1:-1;sort=k;page=0;draw()}}
for(const id of ['q','pos','vol','kd','intent','scope'])$(id).oninput=()=>{page=0;draw()}
$('prev').onclick=()=>{page--;draw()};$('next').onclick=()=>{page++;draw()}
function isStar(r){return stars.find(x=>x.keyword===r.keyword&&x.marketName===(r.marketName||markets[report?.market]))}
$('rows').onclick=async e=>{
 const {star,open}=e.target.dataset
 if(star!=null){
 const r=view[star],found=isStar(r)
 if(found)stars=stars.filter(x=>x!==found)
 else stars.push({...r,marketName:markets[report.market]})
 localStorage.setItem('sd-stars',JSON.stringify(stars));draw()
 }
 if(open==null)return
 const r=view[open]
 if(!r.keyword)return show('<h2>'+esc(tab==='ads'?'Observed ads':tab==='audit'?'Page checks':'Result details')+'</h2>'+(tab==='audit'?'<p>'+esc(r.review)+'</p>':'')+'<pre>'+esc(JSON.stringify(r.raw,null,2))+'</pre>')
 show('<h2>'+esc(r.keyword)+'</h2><p>'+num(r.volume)+' monthly searches · Opportunity '+num(r.opportunity)+'/100</p>'+[r.A,r.B].map((v,j)=>v?'<p><b>'+('AB'[j])+' · Rank '+num(v.rank)+'</b> · '+num(v.clicks)+' estimated clicks<br>Absolute rank '+num(v.previousAbsolute)+' → '+num(v.absolute)+' · '+esc(v.updated)+'<br>'+link(v.url)+'</p>':'').join('')+'<p>'+esc(r.features)+'</p><b>Monthly search volume</b><div>'+r.months.map(([m,v])=>'<div class="row item">'+esc(m)+'<meter min=0 max="'+Math.max(1,...r.months.map(t=>t[1]))+'" value="'+Number(v)+'"></meter>'+num(v)+'</div>').join('')+'</div><div id=trail></div>')
 if(report?.mode!=='domain')return
 const kind=tab==='paid'?'paid':'organic',names=domains(),market=report.market,node=$('trail')
 node.innerHTML='<h3>Saved rank history</h3>'
 for(const h of historyList.filter(h=>h.mode==='domain'&&h.market===market).slice(0,30)){
 if(!node.isConnected)break
 const prior=await store('reports','get',h.id)
 for(const g of prior.groups.filter(g=>g.x.kind===kind&&names.includes(g.x.domain))){
 const hit=g.items.find(i=>i.keyword_data?.keyword===r.keyword)
 if(hit)node.insertAdjacentHTML('beforeend','<p>'+esc(new Date(h.time).toLocaleDateString())+' · '+esc(g.x.domain)+' · #'+num(keyword(hit).rank)+'</p>')
 }
 }
}
function download(list,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([csv(list)],{type:'text/csv;charset=utf-8'}))
 a.download='SEODaddy-'+name+'-'+new Date().toISOString().slice(0,10)+'.csv'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('export').onclick=()=>download(view.map(r=>({search:report?.label,market:report?.market,...r})),tab)
function fullExport(){
 const list=[]
 for(const g of groups()){
 const {domain,kind,market}=g.x
 const about={report:report.label,retrieved:new Date(report.time).toISOString(),totalCostUSD:report.cost/1e6,domain,kind,market:kind==='maps'?g.x.city:['audit','links'].includes(kind)?'Global':markets[market],coverage:g.state,total:g.total}
 list.push({...about,record:'summary',parameters:g.x,providerMetadata:g.meta,requests:g.calls})
 for(const i of g.items){
 const fields=['paid','organic','ideas'].includes(kind)?keyword(i):other(kind,i,domain)
 list.push({...about,record:'result',...fields,providerItem:i})
 }
 }
 download(list,report.mode+'-all')
}
$('saved').onclick=()=>{report=null;tab='saved';reset();render();message('')}
$('home').onclick=()=>{$('mode').value='domain';config();if(report?.mode!=='domain'){tab='';report=null;reset();render()}$('a').focus()}
$('archive').onclick=()=>{
 show('<h2>Search history</h2><p>Stored on this browser · Reported charges '+usd(historyList.reduce((n,h)=>n+h.cost,0))+'</p>'+historyList.map((h,i)=>'<div class=item><b>'+esc(h.label)+'</b><p>'+esc(modes[h.mode])+' · '+esc(new Date(h.time).toLocaleString())+' · '+usd(h.cost)+'</p><button data-load="'+i+'">Open report</button> <button data-delete="'+i+'">Remove</button></div>').join(''))
 $('body').onclick=async e=>{
 const {load,delete:del}=e.target.dataset
 if(load!=null){
 report=await store('reports','get',historyList[load].id)
 tab=report.groups[0].x.kind
 const x=report.groups[0].x
 if(report.mode==='domain'){$('limit').value=x.n===1?'0':String(x.n);$('channel').value=new Set(report.groups.map(g=>g.x.kind)).size===2?'both':x.kind}
 $('mode').value=report.mode;$('market').value=x.market;$('query').value=x.query;$('city').value=x.city;$('platform').value=x.platform
 $('a').value=domains()[0]||'';$('b').value=domains()[1]||''
 config();reset();render();message('');close()
 }
 if(del!=null&&confirm('Remove this saved report from this browser?')){
 const id=historyList[del].id;await store('reports','delete',id);await store('index','delete',id);historyList.splice(del,1);$('archive').click()
 }
 }
}
config()
try{await initDB();historyList=(await store('index','getAll')).sort((a,b)=>b.time-a.time)}catch{message('Browser storage unavailable. Export reports before leaving.')}
try{session=await (await fetch('/session')).json()}catch{message('Unable to reach the app server.')}
reset();render()
