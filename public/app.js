const $=id=>document.getElementById(id),v=id=>$(id).value,esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const num=x=>x==null?'—':typeof x==='number'?x.toLocaleString('en-US',{maximumFractionDigits:2}):esc(x)
const money=n=>n==null?'—':'$'+(Number(n)/1e6).toFixed(6).replace(/0{1,3}$/,'')
const date=t=>new Date(+t).toLocaleString(),iso=t=>new Date(t).toISOString().slice(0,10)
const modes={domain:'Domain research',competition:'Keyword competition',ideas:'Keyword research',competitors:'Competitor discovery',links:'Backlinks',history:'Historical rankings · monthly totals',rank:'Rank tracking',maps:'Google Maps',audit:'Page audit',crawl:'Site crawl',ai:'AI visibility'}
const label={organic:'Organic keywords',paid:'Paid ads',lost:'Lost keywords',comparison:'Compare',gaps:'Keyword gaps',pages:'Top pages',prospects:'Link prospects',overlap:'SEO / ad overlap',opportunities:'Opportunities',summary:'Overview',linkChanges:'New & lost · 30 days',brand:'Brand mentions',related:'Related terms',...modes}
const markets={2840:'US',2124:'CA',2826:'UK',2036:'AU'}
const hidden=(id,flag)=>$(id).hidden=flag
const options=obj=>Object.entries(obj).map(([k,n])=>'<option value="'+esc(k)+'">'+esc(n)+'</option>').join('')
const fields=['mode','a','b','query','city','market','platform','brand','business','limit','channel','project','pages','from','to']
const filters=['q','side','match','intent','movement','minRank','maxRank','volume','difficulty','minCpc','maxCpc','size']
let data,report,channel,view='',offset=0,sort='seq',asc=true,found=[],total=0,cols=[],timer,version=0,selected=new Set(),active=false
const show=content=>{$('body').innerHTML=content+'<p class=bad id=warning role=alert></p>';if(!$('modal').open)$('modal').showModal()}
const close=()=>$('modal').close()
$('close').onclick=close
function error(e){const box=$('modal').open?$('warning'):$('error');if(box)box.textContent=e.message||String(e)}
window.addEventListener('unhandledrejection',e=>error(e.reason))
async function api(path,x={},file=false){
 if(file){
  const ticket=await api('download',{path,params:x})
  const a=document.createElement('a');a.href='/download/'+ticket.id;a.download='';a.click();return
 }
 const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-SEODaddy':'1'},body:JSON.stringify(x)})
 if(!res.ok)throw Error((await res.json()).error||'Request failed.')
 return res.json()
}
function title(cfg){return [cfg.a,cfg.b,cfg.query,cfg.city,cfg.brand].filter(Boolean).join(' · ')}
function button(id,text,cls=''){return '<button id="'+id+'" class="'+cls+'">'+text+'</button>'}
function metrics(obj){return '<div class=metrics>'+Object.entries(obj).map(([k,n])=>'<div><small>'+esc(k)+'</small><strong>'+num(n)+'</strong></div>').join('')+'</div>'}
function showProjects(){
 const old=v('project')
 $('project').innerHTML='<option value="">No project</option>'+data.library.projects.map(p=>'<option>'+esc(p.name)+'</option>').join('')
 $('project').value=old
}
async function dashboard(){
 data=await api('dashboard');showProjects()
 if(!report)home()
}
function reportLinks(items){return items.map(r=>'<div class=item><button class="kw" data-open="'+r.id+'">'+esc(title(r.cfg))+'</button><p class=muted>'+esc(modes[r.cfg.mode])+' · '+esc(r.cfg.project)+' · '+date(r.created)+' · '+esc(r.status)+' · '+money(r.reported)+'</p></div>').join('')||'<p>No matching reports yet.</p>'}
function home(){
 report=null;version++;clearTimeout(timer);hidden('report',true);$('graph').innerHTML=''
 $('info').innerHTML='<b>Overview</b><span class=push>'+button('balance','Check connection')+'</span>'
 $('balance').onclick=async()=>{data.account=await api('account');home()}
 $('cards').innerHTML='<article><b>DataForSEO</b>'+metrics({'Balance est.':money(data.account?.balance),'Today · UTC':money(data.usage.today),'Reported spend':money(data.usage.spent),'Daily limit':money(data.limits.daily)})+'<p class=muted>Last balance check · '+(data.account?date(data.account.checked):'Not yet checked')+'</p><h3>Workspace</h3>'+metrics({'Reports':data.reports.length,'Saved terms':data.library.stars.length,'Projects':data.library.projects.length,'Schedules':data.plans.length})+'</article><article><b>Recent reports</b>'+reportLinks(data.reports.slice(0,5))+'</article>'
}
$('mode').innerHTML=options(modes)
$('from').value=iso(Date.now()-330*86400000);$('to').value=iso(Date.now())
let comparing=false
function config(){
 const m=v('mode'),single=['ideas','maps','competition'].includes(m)
 const canCompare=!single&&m!=='rank'
 const showBoth=canCompare&&comparing
 hidden('abox',single)
 hidden('compare',!canCompare)
 for(const key of ['bbox','swap','siteBadge'])hidden(key,!showBoth)
 $('b').disabled=!showBoth
 $('b').required=showBoth
 $('compare').textContent=showBoth?'Remove comparison':'+ Compare sites'
 $('compare').setAttribute('aria-expanded',String(showBoth))
 $('a').required=!single
 hidden('querybox',!single&&m!=='rank');$('query').required=!$('querybox').hidden
 for(const [key,mode] of Object.entries({platform:'ai',brand:'ai',citybox:'maps',business:'maps',pages:'crawl',limit:'domain',channel:'domain',from:'history',to:'history'}))hidden(key,m!==mode)
 hidden('custom',m!=='domain'||v('limit')!=='custom')
 hidden('schedule',!['maps','rank'].includes(m))
 hidden('market',['links','audit','crawl','maps'].includes(m))
 $('hint').textContent=({competition:'Enter a keyword to compare the top 10 organic results. Review costs before paying.',domain:'Choose All keywords for a billable count check and a separate full-report quote.',ideas:'Ideas and related terms · 100 per source',links:'Summary, 30-day changes and up to 100 referring links per domain',history:'Monthly totals only. Choose Domain research for individual keywords.',maps:'Enter city, state and country in DataForSEO format',rank:'Live Google search · first 100 results',crawl:'Set the maximum pages per domain. DataForSEO continues accepted crawls even if you pause retrieval.',audit:'Enter full page URLs',ai:'Up to 100 citation records per site. ChatGPT requires US English.',competitors:'Up to 100 competing sites per domain'})[m]
 $('title').textContent=m==='domain'?'Search visibility':modes[m]
}
$('mode').onchange=$('limit').onchange=config
$('compare').onclick=()=>{
 comparing=!comparing
 if(!comparing)$('b').value=''
 config()
 if(comparing)$('b').focus()
}
$('swap').onclick=()=>{const a=v('a');$('a').value=v('b');$('b').value=a}
$('project').onchange=()=>{const p=data.library.projects.find(p=>p.name===v('project'));if(p){$('a').value=p.a;$('b').value=p.b||'';comparing=!!p.b;config()}}
function input(){
 const x=Object.fromEntries(fields.map(k=>[k,v(k)]))
 if(x.limit==='custom')x.limit=v('custom')
 if($('b').disabled)x.b=''
 return x
}
function fill(cfg){
 comparing=!!cfg.b
 if(!comparing)$('b').value=''
 if(!cfg.brand)$('brand').value=''
 for(const k of fields)if(cfg[k]!=null)$(k).value=cfg[k]
 if(cfg.limit&&!v('limit')){$('limit').value='custom';$('custom').value=cfg.limit}
 config()
}
async function guard(fn){
 if(active)return
 active=true;$('run').disabled=true
 try{await fn()}catch(e){error(e)}finally{active=false;$('run').disabled=false}
}
function chooseCompetition(scope){
 const selectedCount=scope.selected?.length
 const subtitle=scope.source?(selectedCount?(scope.term||selectedCount+' selected organic rows'):'All loaded organic rows across both sites if present. Filters do not apply.'):scope.query
 show('<h2>Keyword competition</h2><p>'+esc(subtitle)+' · '+markets[scope.market]+'</p>'+
 '<p>SDKD measures the current Google top 10, independently of your site. Standard KD stays unchanged.</p>'+
 '<label class="tier"><input type="radio" name="tier" id="basicTier" checked> <b>Advanced</b> · $0.00436 per phrase<br>Live organic results, title and URL targeting, recent ranking stability and available historical link signals.</label>'+
 '<label class="tier"><input type="radio" name="tier" id="deepTier"> <b>Deep</b> · $0.00586 per phrase<br>Also check up to ten competitor pages for H1, title, word count and on-page health.</label>'+
 '<label class="tier"><input type="checkbox" id="extraLinks"> <b>Add backlink summaries</b> · up to $0.02436 extra per phrase<br>Requires Backlinks API access. Includes Deep page checks.</label>'+
 '<p class="muted">Standard rate estimates. Review the total before approving. A missing signal reduces coverage. It is never counted as zero competition.</p>'+button('priceCompetition','Review total cost','blue'))
 $('extraLinks').onchange=()=>{if($('extraLinks').checked)$('deepTier').checked=true}
 $('basicTier').onchange=()=>{$('extraLinks').checked=false}
 $('priceCompetition').onclick=()=>quote(false,null,{...scope,mode:'competition',level:$('deepTier').checked?'deep':'advanced',links:$('extraLinks').checked})
}
function compPrice(g){
 const types={live:'Live Google top 10',history:'Recent SERP history',page:'Competitor page audits',links:'Bulk page backlinks'}
 return (g.stage==='history'?'<p class="notice">Resuming from saved live results. The completed Google lookup will not be repeated.</p>':'')+'<p class="notice"><b>'+num(g.goal-g.loaded)+' unique keywords left · '+(g.level==='deep'?'Deep':'Advanced')+'</b><br>Up to 10 organic results per phrase.'+(g.skipped?' Skipped '+num(g.skipped)+' duplicates or unsupported terms.':'')+'</p>'+
 Object.entries(g.breakdown).map(([k,x])=>'<div class="item row">'+types[k]+' × '+num(x.count)+'<b class="push">'+money(x.cost)+'</b></div>').join('')+
 '<p>Includes all listed steps. Partial results may cost less. Matching prior reports can be reopened free. Overlapping batches can charge again.</p>'
}
function evidence(raw,obj){
 const yn=v=>v==null?'—':v?'Yes':'No'
 const score=obj.sdkd==null?'Insufficient data':num(obj.sdkd)+' / 100'
 const check=(name,val)=>'<div><small>'+name+'</small><br><b>'+val+'</b></div>'
 const page=p=>'<article class="rival"><b>'+num(p.position)+' · '+esc(p.domain)+'</b><p><a target="_blank" rel="noopener noreferrer" href="'+esc(p.url)+'">'+esc(p.pageTitle||p.title||p.url)+' ↗</a></p>'+
 (p.audit?'<p>H1 · '+esc(p.h1||p.audit==='Unavailable'&&'Page unavailable'||'No heading found')+'</p>':'')+
 '<div class="rivalGrid">'+check('Title match',yn(p.titleMatch))+check('URL match',yn(p.urlMatch))+check('H1 match',yn(p.h1Match))+
 check('Domain rank',num(p.domainRank))+check('Page rank',num(p.pageRank))+check('Ref. domains',num(p.referringDomains))+
 check('Backlinks',num(p.backlinks))+check('Words',num(p.words))+check('Page health',num(p.onPage))+'</div>'+
 (p.signals?.length?'<p class="notice">'+esc(p.signals.join(' · '))+'</p>':'')+
 '<p class="muted">'+(raw.snapshots?.length?'Seen in '+p.persistence+' of '+raw.snapshots.length+' snapshots. ':'')+esc(p.linkSource||'No link data')+'</p></article>'
 show('<h2>'+esc(obj.keyword)+'</h2><p class="muted">'+esc(obj.method)+' · Google · '+markets[report.cfg.market]+' · '+esc(raw.checked)+'</p>'+
 '<div class="notice"><b>SDKD · '+score+'</b><p>'+esc(obj.confidence)+' confidence · '+num(obj.coveragePct)+'% evidence coverage</p>'+esc(obj.actions)+'</div>'+
 '<p>'+num(obj.results)+' ranked pages · '+num(obj.domains)+' unique hosts · '+num(obj.titleMatches)+' exact title matches</p>'+
 '<p class="muted">Lower SDKD means weaker observed competition. Confidence reflects available evidence, not your chance of ranking. Domain and page ranks use a 0–1,000 scale.</p>'+
 '<details><summary>How this score was calculated</summary>'+raw.factors.map(f=>'<div class="item">'+esc(f.name)+' · '+num(f.score)+' / 100<br><small>'+f.observed+' pages measured · '+num(f.used)+' of '+f.weight+' weight points used</small></div>').join('')+
 '<p>Weighted average of measured signals. Missing observations reduce the weight. Word count is a rough depth signal. Exact matches may miss synonyms. Estimated Google result counts are excluded.</p></details>'+
 '<h3>Ranking pages</h3>'+raw.pages.map(page).join('')+
 '<details><summary>Search features and saved evidence</summary><pre>'+esc(JSON.stringify(raw,null,2))+'</pre></details>')
 $('modal').scrollTop=0
}

async function quote(scheduled=false,resume=null,spec=null){
 return guard(async()=>{
 $('error').textContent=''
 const acct=await api('account');data.account=acct
 const z=resume?{...resume,total:resume.remaining}:await api('quote',spec||input())
 const count=!resume&&z.cfg.limit==='all'
 const payload={...z.cfg,key:z.key,approved:z.total,refresh:z.cached?.id}
 const lines=z.groups.filter(g=>!g.done).map(g=>{
 if(g.kind==='competition')return compPrice(g)
 const n=g.goal-g.loaded
 return '<div class="item row"><b>'+(z.cfg.b?esc(g.side)+' · ':'')+esc(label[g.kind])+'</b><span>'+(g.total!=null?num(g.total)+' available · ':'')+num(n)+' '+(g.kind==='crawl'?'pages':'requested')+' · '+(g.kind==='crawl'?'asynchronous':Math.ceil(n/1000)+' call(s)')+'</span><span class=push>'+money(g.estimated??(z.total/z.groups.length))+'</span></div>'
 }).join('')
 const scoring=z.groups.some(g=>g.kind==='organic')?'<p class=notice>Personalized KD + Keyword Opportunity Score <b>· $0.00 extra</b><br>Calculated from the organic rows you load. No extra API calls. SDKD is a separate optional analysis.</p>':''
 show('<h2>'+(scheduled?'Approve monitoring':count?'Check keyword counts':'Review cost')+'</h2><p>'+esc(title(z.cfg))+'</p>'+lines+scoring+'<p class=price>'+money(z.total)+' estimated '+(scheduled?'per run':'charge')+'</p><p>Balance '+money(acct.balance)+' → '+money(acct.balance-z.total)+'</p>'+(resume?'<p>Including earlier charges · '+money(z.total+resume.cost)+'</p>':'')+(count?'<p class=notice>One paid row per domain and channel. You will approve the remaining cost separately.</p>':'')+(scheduled?'<label>Frequency<select id=interval><option value=1>Daily</option><option value=7>Weekly</option><option value=30>Every 30 days</option></select></label><label>Total schedule budget, USD<input type=number id=budget min=.001 step=.001></label><p>First check runs after one interval. Stop future runs in API costs.</p>':'')+'<p class=muted>Standard rates. Actual charges may vary. No automatic retries.</p>'+(z.cached&&!scheduled?'<p>'+button('cached','Open prior report free')+' · '+date(z.cached.created)+'</p>':'')+button('approve',scheduled?'Authorize recurring charges':z.cached?'Approve paid refresh':'Approve & run','blue')+' '+button('cancel','Cancel'))
 $('cancel').onclick=close
 if($('cached'))$('cached').onclick=()=>openReport(z.cached.id)
 $('approve').onclick=()=>guard(async()=>{
 if(scheduled){
  await api('schedule',{...payload,days:+v('interval'),budget:Math.round(v('budget')*1e6),confirm:true})
  await dashboard();costs();return
 }
 const id=resume?resume.id:(await api('start',payload)).id
 if(resume)await api('control',{id,action:'resume',approved:z.total})
 close();await openReport(id)
 })
 })
}
$('search').onsubmit=e=>{e.preventDefault();if(v('mode')==='competition')return chooseCompetition({query:v('query'),market:+v('market')});quote()}
$('schedule').onclick=()=>quote(true)
async function openReport(id){
 close();clearTimeout(timer);$('error').textContent=''
 report=await api('report',{id});fill(report.cfg.mode==='competition'&&report.cfg.source?{...report.cfg,query:''}:report.cfg)
 channel=report.groups[0].kind;view='';reset();if(channel==='history')$('side').value='A'
 await render()
}
function graph(rows,keys){
 if(!rows.length)return ''
 return '<article class=pad>'+keys.map(k=>{
 const max=Math.max(1,...rows.map(t=>Number(t[k])||0))
 return '<b>'+esc(k)+'</b><div class=trend>'+rows.map(t=>'<button data-point="'+esc((t.month||t.date)+' · '+k+' · '+num(t[k]))+'" title="'+esc((t.month||t.date)+' · '+num(t[k]))+'" style="height:'+Math.max(2,100*(Number(t[k])||0)/max)+'%"></button>').join('')+'</div><small>'+esc(rows[0].month||rows[0].date)+' — '+esc(rows.at(-1).month||rows.at(-1).date)+'</small>'
 }).join('<hr>')+'<p class=legend>Choose a bar for its value</p></article>'
}
async function render(){
 const r=report,c=r.cfg,live=['queued','running','waiting'].includes(r.status)
 hidden('report',live)
 const can=['paused','review','failed','blocked'].includes(r.status)&&!r.unknown
 $('info').innerHTML='<b>'+esc(title(c))+'</b> '+esc(r.status)+' · '+money(r.reported)+' reported'+(r.cost!==r.reported?' · '+money(r.cost)+' incl. reserves':'')+'<span class=push></span>'+(live?button('pause','Pause')+button('cancelJob','Cancel'):can?button('resume','Review remaining '+money(r.remaining),'blue'):'')+(!live?button('refresh','Refresh data')+button('remove','Delete report'):'')
 if(r.status==='review'&&can){
  const loaded=r.groups.reduce((n,g)=>n+g.loaded,0)
  const available=r.groups.reduce((n,g)=>n+g.goal,0)
  $('resume').textContent='Review cost for '+num(available-loaded)+' more · '+money(r.remaining)
  $('info').insertAdjacentHTML?.('beforeend','<strong class="preview">'+num(loaded)+' of '+num(available)+' keyword rows loaded. Approve the remaining cost to load the rest.</strong>')
 }
 $('error').textContent=r.error||''
 if(can&&c.mode==='competition'&&r.groups[0].stage==='history'&&r.error?.includes('40501')&&r.error.includes('date_to')){
  $('error').textContent='The history request was rejected (40501). Your live results are saved. Choose Review remaining to resume at history without repeating the completed lookup.'
  $('refresh').hidden=true
 }
 const groups=r.groups.map(g=>(c.b?g.side+' · ':'')+label[g.kind]+' '+g.loaded+' / '+(g.total??g.goal)+(g.progress?' · '+g.progress.pages_crawled+' crawled':''))
 if(c.mode==='competition')groups[0]+=' · '+(c.level==='deep'?(c.links?'Deep + links':'Deep'):'Advanced')+(live?' · '+({live:'Google results',history:'Ranking history',page:'Page checks',links:'Backlinks'})[r.groups[0].stage]:'')
 const partial=r.groups.some(g=>!g.done||g.total==null||g.total>g.loaded||g.loaded===0)
 $('coverage').textContent=groups.join(' | ')+(partial?(c.b?' · Limited coverage. Gaps are provisional.':' · Limited coverage.'):'')
 $('cards').innerHTML=(c.mode==='domain'?[c.a,c.b].filter(Boolean).map((site,i)=>{
 const side='AB'[i],metric=k=>r.groups.find(g=>g.side===side&&g.kind===k)?.metrics||{},a=metric('organic'),p=metric('paid')
 return '<article class="'+(i?'b':'')+'"><div class=row>'+(c.b?'<b class=badge>'+side+'</b>':'')+'<strong>'+esc(site)+'</strong><small class=push>Google · '+markets[c.market]+'</small></div>'+metrics({'Organic traffic':a.etv,'Organic terms':a.count,'Paid traffic':p.etv,'Paid terms':p.count})+'<details><summary>Traffic value and ranking distribution</summary>'+metrics({'Organic value':a.estimated_paid_traffic_cost,'Paid value':p.estimated_paid_traffic_cost,'Top 1':a.pos_1,'2–3':a.pos_2_3,'4–10':a.pos_4_10,'11–20':a.pos_11_20,'New':a.is_new,'Lost':a.is_lost,'Improved':a.is_up,'Declined':a.is_down})+'</details></article>'
 }):[]).join('')
 $('graph').innerHTML=''
 if(live){
 $('graph').innerHTML='<article>'+groups.map((x,i)=>'<p>'+esc(x)+' <progress value="'+r.groups[i].loaded+'" max="'+Math.max(1,r.groups[i].goal)+'"></progress></p>').join('')+'</article>'
 timer=setTimeout(async()=>{const current=await api('report',{id:r.id});if(report?.id===r.id){report=current;await render()}},1700)
 }
 for(const [id,action] of [['pause','pause'],['cancelJob','cancel'],['remove','remove']])if($(id))$(id).onclick=async()=>{
 if(!confirm(action==='remove'?'Delete report data? Usage records remain.':'Stop after any submitted request? Provider crawls already accepted may continue.'))return
 await api('control',{id:r.id,action});if(action==='remove'){report=null;await dashboard()}else await openReport(r.id)
 }
 if(c.mode==='competition'&&!live){
  $('cards').innerHTML='<article><b>SDKD · Lower suggests weaker competition</b><p>Tap a row for ranking pages, gaps and scoring evidence. Compare results from the same analysis level. Low coverage can make scores misleading.</p></article>'
 }
 if(!live)$('refresh').onclick=()=>{if(c.mode==='competition')return quote(false,null,c);fill(c);quote()}
 if(c.mode==='competition'&&c.source){
  $('info').insertAdjacentHTML('beforeend','<button data-open="'+esc(c.source)+'">Back to keywords</button>')
 }
 if(can)$('resume').onclick=()=>quote(false,r)
 if(live)return
 await dashboard()
 if(report?.id!==r.id)return
 await draw()
}
function reset(){
 for(const k of filters)if(k!=='size')$(k).value=k==='match'?'b':''
 $('long').checked=false;offset=0;sort='seq';asc=true;selected.clear()
}
function filter(){
 const f={id:report.id,channel,view,offset,sort,asc,long:$('long').checked}
 for(const k of filters)if(!$(k).hidden)f[k]=v(k)
 return f
}
function tabs(){
 const kinds=[...new Set(report.groups.map(g=>g.kind))]
 let all=kinds.map(k=>[k,'',label[k]])
 const paired=report.cfg.b&&['organic','paid'].includes(channel)
 if(paired)all.push([channel,'comparison','Compare'],[channel,'gaps','Keyword gaps'])
 if(channel==='organic')all.push([channel,'opportunities','Opportunities'])
 if(['organic','paid'].includes(channel))all.push([channel,'pages',channel==='paid'?'Ad landing pages':'Top pages'])
 if(kinds.includes('paid')&&kinds.includes('organic'))all.push(['organic','overlap',report.cfg.b?'SEO / ads · A':'SEO / ads'])
 if(channel==='links'&&report.cfg.b)all.push(['links','prospects','Link prospects'])
 $('tabs').innerHTML=all.map(([k,t,name])=>'<button class="'+(channel===k&&view===t?'active':'')+'" data-kind="'+k+'" data-view="'+t+'">'+esc(name)+'</button>').join('')+(channel==='history'&&!report.cfg.b?button('currentKeywords','Find current keywords','blue'):'')+button('all','↓ Export all CSV','push')
 if(channel==='history'&&!report.cfg.b)$('currentKeywords').onclick=()=>{
  const c=report.cfg
  fill({mode:'domain',a:c.a,b:'',channel:'organic',limit:'all',market:c.market,project:c.project})
  $('search').scrollIntoView({block:'center'})
  $('run').focus()
 }
 if(channel==='organic'&&view!=='pages'){
  $('tabs').insertAdjacentHTML?.('beforeend',button('inspectTerms','Analyze competition','inspect'))
  if($('inspectTerms'))$('inspectTerms').onclick=()=>{
   const scope={source:report.id,market:report.cfg.market}
   if(selected.size)scope.selected=[...selected]
   chooseCompetition(scope)
  }
 }
 hidden('scoreGuide',channel!=='organic'||view==='pages')
 $('all').onclick=()=>api('csv',{id:report.id,all:true},true)
 hidden('side',!report.cfg.b||['comparison','gaps','overlap','opportunities','prospects'].includes(view))
 hidden('match',view!=='gaps')
 const kw=['organic','paid','lost','ideas','related'].includes(channel)&&view!=='pages'
 for(const k of ['intent','movement','advanced'])hidden(k,!kw)
 if(!kw)hidden('extra',true)
}
$('tabs').onclick=e=>{
 const t=e.target.dataset
 if(!t.kind)return
 channel=t.kind;view=t.view;reset()
 if(view==='opportunities'){sort='opportunity';asc=false}
 if(view==='pages'){sort='clicks';asc=false}
 if(channel==='history')$('side').value='A'
 draw()
}
function scoreName(k){
 const paired=report.cfg.b&&['comparison','opportunities','gaps'].includes(view)
 const key={pkd:'PKD',opportunity:'Opportunity',pkdB:'PKD B',opportunityB:'Opportunity B'}[k]
 if(!key||channel!=='organic')return names[k]
 return key+(paired&&!k.endsWith('B')?' A':'')
}
const names={sdkd:'SDKD',coveragePct:'Evidence %',titleMatches:'Title matches',h1Matches:'H1 matches',urlMatches:'URL matches',rankA:'Rank A',rankB:'Rank B',cpc:'CPC',kd:'KD',clicks:'Est. clicks',url:'Landing page',value:'Traffic value',opportunity:'Score',previousAbsolute:'Prior abs.',change:'Δ abs.',h1:'H1',urlA:'URL A',urlB:'URL B'}
const prefKey=()=>channel+'-'+view
function cell(k,row){
 const x=row[k]
 if(k==='sdkd'){
  const value=x==null?(row.analysisRef||channel==='competition'?'N/A':'Analyze'):num(x)
  return '<button class="inspect" data-evidence="1">'+value+'</button>'
 }
 if(x==null)return '—'
 if(['url','urlA','urlB','destination','page'].includes(k)&&/^https?:\/\//i.test(x))return '<a class=url target=_blank rel="noopener noreferrer" href="'+esc(x)+'">'+esc(String(x).replace(/^https?:\/\//,''))+' ↗</a>'
 if(k==='intent')return '<span class="pill '+esc(x[0]?.toUpperCase())+'">'+esc(x)+'</span>'
 if(channel==='organic'&&['pkd','pkdB','opportunity','opportunityB'].includes(k)){
  const difficulty=k.startsWith('pkd')
  const color=difficulty?(x<30?'good':x>=60?'bad':'sky'):(x>=70?'good':x<40?'bad':'sky')
  return '<b class="'+color+'" title="'+(difficulty?'Personalized Keyword Difficulty · lower is easier':'Keyword Opportunity Score · higher is better')+'">'+num(x)+'</b>'
 }
 if(k==='kd'||k==='change')return '<b class="'+(k==='kd'?x<30?'good':x>=60?'bad':'sky':x>0?'good':x<0?'bad':'')+'">'+num(x)+'</b>'
 if(k==='cpc'||k==='value')return '$'+num(x)
 if(k==='keyword')return '<button class="star '+(data.library.stars.some(a=>a.term===x&&a.market===report.cfg.market)?'on':'')+'" aria-label="Save or edit keyword" data-star="1">★</button><b class=sky>'+esc(x)+'</b>'
 if(k==='business'&&report.cfg.business&&x.toLowerCase().includes(report.cfg.business.toLowerCase()))return '<b class=good>'+esc(x)+'</b>'
 return num(x)
}
function columnName(k){return esc(view==='overlap'&&k.endsWith('B')?k.slice(0,-1)+' paid':view==='overlap'&&k.endsWith('A')?k.slice(0,-1)+' organic':scoreName(k)||k.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()))}
const glossary={
 confidence:['Evidence confidence','High ≥ 80% · Medium ≥ 55% · Low below 55%','The share of weighted competitor signals actually observed. With fewer than five organic pages or less than 15% coverage, no SDKD is shown. Confidence is not a ranking probability.'],
 sdkd:['SEODaddy keyword difficulty','Lower means weaker observed competition · 0–100','A site-independent estimate based on the top organic results, targeting, link strength and stability. Deep adds page signals. Missing data reduces confidence. Tap the score for evidence or Analyze to review the cost. This does not change KD, PKD or Opportunity.'],
 kd:['Keyword difficulty','Lower means easier · 0–100','DataForSEO estimates how difficult it is to reach Google’s top 10 organic results in this market, largely from backlinks to the pages and domains already ranking. A zero is a real score. Brand preference and search intent can still make a term difficult.'],
 pkd:['Personalized keyword difficulty','Lower means easier · 0–100','SEODaddy combines KD (up to 40 points), distance below the top 10 (up to 45) and navigational intent outside the top 10 (15). This estimate uses the site’s recorded rank. It does not audit the site or predict a probability.'],
 opportunity:['Keyword opportunity score','Higher means more promising · 0–100','SEODaddy prioritizes keywords by monthly demand (35 points), ease based on PKD (30), intent (20) and ranking potential (15). Positions 11–20 get the largest boost. Top 10 terms get a discount because they already rank well. This is a priority score, not a traffic forecast.'],
 generic:['Keyword score','Higher means more promising · 0–100','This general estimate combines demand, standard KD, intent and rank potential. Only organic reports use personalized difficulty.'],
 rank:['Rank','Position 1 is highest','The site’s position among results of the same type in the report snapshot. Organic positions and ad positions are counted separately.'],
 volume:['Monthly search volume','Estimated searches per month','How often people search Google for the keyword in the selected market. These searches can lead to many different websites.'],
 intent:['Search intent','What the searcher wants','Informational searches seek an answer. Commercial searches compare options. Transactional searches suggest readiness to act. Navigational searches look for a specific brand or website.'],
 cpc:['Cost per click','Estimated USD per ad click','What an advertiser might pay for one Google Ads click on this keyword. This is separate from the cost of running a report.'],
 clicks:['Estimated clicks','Estimated monthly traffic','The estimated clicks this result receives from the keyword, based on search demand and its position. Fractions are possible. Actual analytics can differ.'],
 value:['Traffic value','Estimated USD per month','An estimate of what equivalent traffic would cost through paid search. It does not measure revenue or actual ad spend.'],
 movement:['Rank movement','Change since the previous observation','Improved means the result moved closer to the top. Declined means it moved down. New or lost reflects visibility between snapshots.'],
 change:['Absolute rank change','Positive means improved','Previous absolute position minus current absolute position. Absolute positions count other search features too.']
}
function helpKey(k){
 if(k==='opportunity'&&channel!=='organic')return 'generic'
 return k.replace(/[AB]$/,'')
}
function metricLabel(k,header=false){
 const label=columnName(k)
 const key=helpKey(k)
 if(!Object.hasOwn(glossary,key))return header?label:'<span class="cardLabel">'+label+'</span>'
 const icon='<span class="infoIcon" aria-hidden="true">i</span>'
 return (header?label:'')+'<button type="button" class="'+(header?'headerInfo':'cardLabel')+'" data-metric="'+esc(k)+'" aria-haspopup="dialog" aria-label="Explain '+label+'">'+(header?'':label)+icon+'</button>'
}
function explainMetric(k,row){
 const key=helpKey(k)
 const [name,direction,description]=glossary[key]
 const scored=['pkd','opportunity','kd','generic','sdkd'].includes(key)
 const site=k.endsWith('B')?report.cfg.b:row?.side==='B'?report.cfg.b:report.cfg.a
 const detail=row?'<p class="muted">'+esc(row.keyword||'')+(site&&['pkd','opportunity','rank','clicks'].includes(key)?' · '+esc(site):'')+'</p><p class="metricValue">'+(row[k]==null?'Unavailable':(k==='sdkd'?num(row[k]):cell(k,row))+(scored?' / 100':''))+'</p>':''
 show('<h2>'+name+'</h2>'+detail+'<p class="notice"><strong>'+direction+'</strong></p><p>'+description+'</p>'+(scored?'<p class="muted">A dash means there is not enough data to show a score.</p>':''))
 $('modal').scrollTop=0
}
$('tools').onclick=()=>{
 const open=$('toolsPanel').classList.toggle('open')
 $('tools').setAttribute('aria-expanded',String(open))
 $('tools').textContent=open?'Hide controls':'Filters & CSV'
}
$('switchView').onclick=()=>{
 const table=$('results').classList.toggle('wide')
 $('switchView').textContent=table?'Cards':'Table'
}
$('sortField').onchange=()=>{
 sort=v('sortField');asc=sort.startsWith('rank')||sort.startsWith('pkd')||sort==='kd'||sort==='sdkd'||['label','seq','best'].includes(sort)
 offset=0;draw()
}
$('direction').onclick=()=>{asc=!asc;offset=0;draw()}
async function draw(){
 const stamp=++version;tabs()
 const result=await api('rows',filter());if(stamp!==version)return
 found=result.rows;total=result.count
 const set=new Set(found.flatMap(Object.keys))
 const pref=data.library.prefs[prefKey()]||{}
 const order=['keyword','business','question','site','side','intent','rankA','rankB','rank','change','volume','kd','sdkd','confidence','pkd','pkdB','opportunity','opportunityB','cpc','clicks','url','movement']
 cols=[...new Set([...order.filter(k=>set.has(k)),...set])].filter(k=>!['key','months','providerItem','analysisRef'].includes(k))
 if(!report.cfg.b)cols=cols.filter(k=>k!=='side')
 const keys=cols.filter(k=>!(pref.hide||['answer','copy','description','features','longTail','title','absolute','previousAbsolute','competition','featured']).includes(k))
 const agg=view==='pages'
 const sortKey=k=>k==='keyword'?'label':k
 $('sortField').innerHTML='<option value="seq">Default order</option>'+keys.map(k=>'<option value="'+esc(sortKey(k))+'">Sort by '+columnName(k)+'</option>').join('')
 $('sortField').value=sort
 $('direction').textContent=asc?'↑':'↓'
 const highlights=['keyword','rank','rankA','rankB','volume','clicks','kd','sdkd','confidence','coveragePct','titleMatches','domains','pkd','pkdB','opportunityB','cpc','intent','side','url','opportunity']
 const compact=keys.includes('keyword')
 const labels=keys.map(k=>metricLabel(k))
 const attrs=keys.map((k,i)=>' data-label="'+columnName(k)+'" class="'+(i===0||k==='keyword'?'lead ': '')+(compact&&!highlights.includes(k)&&i>0?'secondary ':'')+(k.startsWith('url')?'linkCell':'')+'"')
 $('head').innerHTML='<tr><th>'+(agg?'':'<input aria-label="Select page" id=pick type=checkbox>')+'</th>'+keys.map(k=>'<th data-col="'+k+'" style="width:'+(Number(pref[k])||130)+'px">'+metricLabel(k,true)+(k===sort?asc?' ↑':' ↓':'')+'</th>').join('')+'</tr>'
 $('rows').innerHTML=found.map((row,i)=>'<tr data-row="'+i+'"><td>'+(agg?'':'<label class="rowPick"><input type=checkbox aria-label="Select row" '+(selected.has(row.key)?'checked':'')+'></label>')+'</td>'+keys.map((k,j)=>'<td'+attrs[j]+' title="'+esc(row[k])+'">'+labels[j]+cell(k,row)+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="40" class=setup>No results for these filters or this coverage.</td></tr>'
 $('page').textContent=(total?offset+1:0)+'–'+(offset+found.length)+' of '+num(total)
 $('prev').disabled=!offset;$('next').disabled=offset+found.length>=total
 $('graph').innerHTML=channel==='history'?graph([...found].sort((a,b)=>a.month.localeCompare(b.month)),['organic','paid','keywords']):''
 updateSelected()
 if($('pick'))$('pick').onchange=()=>{for(const row of found)$('pick').checked?selected.add(row.key):selected.delete(row.key);draw()}
}
const updateSelected=()=>{
 if($('inspectTerms'))$('inspectTerms').textContent=selected.size?'Analyze selected ('+selected.size+')':'Analyze competition'
 $('chosen').disabled=!selected.size;$('chosen').textContent='Selected CSV ('+selected.size+')'}
$('rows').onclick=async e=>{
 const tr=e.target.closest('tr'),row=found[tr?.dataset.row]
 if(!row||e.target.closest('a'))return
 const info=e.target.closest('[data-metric]')
 if(info)return explainMetric(info.dataset.metric,row)
 if(e.target.closest('.rowPick')&&e.target.type!=='checkbox')return
 if(e.target.type==='checkbox'){e.target.checked?selected.add(row.key):selected.delete(row.key);return updateSelected()}
 if(e.target.dataset.evidence&&channel==='organic'){
  if(!row.analysisRef)return chooseCompetition({source:report.id,market:report.cfg.market,term:row.keyword,selected:[row.key]})
  const d=await api('detail',{id:row.analysisRef.id,seq:row.analysisRef.seq,channel:'competition',side:'A'})
  if(!d.raw)throw Error('Analysis unavailable. Reopen this report.')
  return evidence(d.raw,d.obj)
 }
 if(e.target.dataset.star){
 const existing=data.library.stars.find(s=>s.term===row.keyword&&s.market===report.cfg.market)
 const folder=prompt('Folder name. Leave blank to remove.',existing?.folder||'Watchlist')
 if(folder==null)return
 data.library=await api('library',{star:{folder,market:report.cfg.market,term:row.keyword},remove:!folder})
 return draw()
 }
 if(view==='pages'){view='';reset();$('q').value=row.url||'';$('side').value=row.side;return draw()}
 const [side,seq]=row.key.split(':')
 const detail=await api('detail',{id:report.id,side,seq,channel})
 if(channel==='competition')return evidence(detail.raw,detail.obj)
 const term=row.keyword||row.business||row.query
 let trend=[]
 if(term)trend=await api('trend',{term,channel,market:report.cfg.market,city:report.cfg.city,query:report.cfg.query})
 const explanation=channel==='organic'?'<p class=notice>PKD estimates top-10 difficulty for each site. Lower is easier. Opportunity favors high-demand terms just outside the top 10. Higher is better. Both use the saved snapshot.</p>':''
 show('<h2>'+esc(term||'Result details')+'</h2>'+explanation+Object.entries(row).filter(([k,x])=>x!=null&&!['months','key','keyword','analysisRef','sdkd'].includes(k)).map(([k,x])=>'<div class=item><b>'+esc(scoreName(k)||k)+'</b> · '+cell(k,row)+'</div>').join('')+
 (row.months?.length?graph(row.months.map(([month,volume])=>({month,volume})),['volume']):'')+
 (trend.length?'<h3>Previous observations</h3>'+trend.map(t=>'<p>'+esc(t.date)+' · '+esc(t.site||report.cfg.city)+' · Rank '+num(t.rank)+'</p>').join(''):'')+
 '<details><summary>Provider fields</summary><pre>'+esc(JSON.stringify(detail.raw,null,2))+'</pre></details>')
}
$('head').onclick=e=>{
 const info=e.target.closest('[data-metric]')
 if(info)return explainMetric(info.dataset.metric)
 let k=e.target.dataset.col;if(!k)return
 if(k==='keyword')k='label'
 asc=sort===k?!asc:k.startsWith('rank')||k.startsWith('pkd')||k==='kd';sort=k;offset=0;draw()
}
$('columns').onclick=()=>{
 const pref=data.library.prefs[prefKey()]||{}
 show('<h2>Table columns</h2>'+cols.map(k=>'<label class=line><input type=checkbox data-key="'+k+'" '+($('head').querySelector('[data-col="'+k+'"]')?'checked':'')+'>'+esc(scoreName(k)||k)+' <input type=number min=55 max=850 value="'+(Number(pref[k])||130)+'" aria-label="Column width"> px</label>').join('')+button('apply','Save layout','blue'))
 $('apply').onclick=async()=>{
 const hide=[]
 for(const el of $('body').querySelectorAll('[data-key]')){
 if(!el.checked)hide.push(el.dataset.key)
 pref[el.dataset.key]=Math.min(850,Math.max(55,+el.nextElementSibling.value))
 }
 if(hide.length===cols.length)return error('Choose at least one column.')
 data.library.prefs[prefKey()]={...pref,hide}
 data.library=await api('library',{prefs:data.library.prefs});close();draw()
 }
}
$('advanced').onclick=()=>$('extra').hidden=!$('extra').hidden
let delay
for(const k of [...filters,'long'])$(k).oninput=()=>{offset=0;selected.clear();clearTimeout(delay);delay=setTimeout(draw,220)}
$('clear').onclick=()=>{reset();draw()}
async function pageTurn(){
 await draw()
 $('results').scrollTop=0
 if(window.matchMedia('(max-width: 760px)').matches)$('layout').scrollIntoView({block:'start'})
}
$('next').onclick=()=>{offset+=+v('size');pageTurn()}
$('prev').onclick=()=>{offset=Math.max(0,offset-v('size'));pageTurn()}
$('export').onclick=()=>api('csv',filter(),true)
$('chosen').onclick=()=>api('csv',{...filter(),selected:[...selected]},true)
$('home').onclick=async()=>{fill({mode:'domain',channel:'organic',limit:'all',b:'',project:''});report=null;clearTimeout(timer);await dashboard()}
$('archive').onclick=async()=>{
 await dashboard()
 show('<h2>Report history</h2><input type=search id=lookup placeholder="Filter by project, website or keyword"><div id=prior>'+reportLinks(data.reports)+'</div>')
 $('lookup').oninput=()=>$('prior').innerHTML=reportLinks(data.reports.filter(r=>(title(r.cfg)+' '+r.cfg.project).toLowerCase().includes(v('lookup').toLowerCase())))
}
document.addEventListener('click',e=>{
 if(e.target.dataset.open)openReport(e.target.dataset.open)
 if(e.target.dataset.point)e.target.closest('article').querySelector('.legend').textContent=e.target.dataset.point
})
function costs(){
 show('<h2>API usage</h2>'+metrics({'Reported':money(data.usage.spent),'Today UTC':money(data.usage.today),'Reserved':money(data.usage.reserved),'Balance est.':money(data.account?.balance)})+'<p>Today includes unconfirmed charges. Provider-billed crawls can continue after cancellation.</p>'+button('ledger','Export usage CSV')+'<h3>Scheduled monitoring</h3>'+data.plans.map((p,i)=>'<div class=item>'+esc(title(p.cfg))+' · every '+p.days+' days · '+money(p.left)+' remaining<br>'+date(p.due)+' '+esc(p.error)+' <button data-unschedule="'+i+'">Stop</button></div>').join('')+'<h3>Recent requests</h3>'+data.ledger.map(t=>'<div class=item>'+date(t.created)+' · '+esc(t.kind)+' · '+esc(t.outcome)+'<br>Estimate '+money(t.estimate)+' · Reported '+money(t.actual)+'</div>').join(''))
 $('ledger').onclick=()=>api('ledger',{},true)
 for(const b of $('body').querySelectorAll('[data-unschedule]'))b.onclick=async()=>{await api('schedule',{remove:data.plans[b.dataset.unschedule].id});await dashboard();costs()}
}
$('usage').onclick=async()=>{await dashboard();costs()}
$('settings').onclick=()=>{
 show('<h2>DataForSEO settings</h2><p>Credentials are managed in Replit Secrets. Last balance check · '+(data.account?date(data.account.checked):'Never')+'</p>'+button('test','Test connection')+'<p id=connection></p><label>Per search · USD<input id=single type=number min=0 value="'+data.limits.single/1e6+'"></label><label>Daily total · USD, UTC<input id=daily type=number min=0 value="'+data.limits.daily/1e6+'"></label>'+button('saveLimits','Save limits','blue')+' '+button('logout','Lock'))
 $('test').onclick=async()=>{data.account=await api('account');$('connection').textContent='Connected · '+money(data.account.balance)}
 $('saveLimits').onclick=async()=>{await api('limits',{single:v('single'),daily:v('daily')});close();await dashboard()}
 $('logout').onclick=async()=>{await api('logout');location.reload()}
}
$('projects').onclick=()=>{
 const projects=data.library.projects
 show('<h2>Projects</h2>'+projects.map((p,i)=>'<div class=item><button data-project="'+i+'">'+esc(p.name)+'</button> '+esc(p.a)+(p.b?' · '+esc(p.b):'')+' <button data-remove="'+i+'">Remove</button></div>').join('')+'<h3>Save a website</h3><input id=pname placeholder="Project name"><input id=pa placeholder="Primary domain" value="'+esc(v('a'))+'"><input id=pb placeholder="Competitor (optional)" value="'+esc(v('b'))+'">'+button('saveProject','Save project','blue'))
 $('saveProject').onclick=async()=>{data.library=await api('library',{project:{name:v('pname'),a:v('pa'),b:v('pb')}});showProjects();$('project').value=v('pname');$('project').onchange();close()}
 for(const b of $('body').querySelectorAll('[data-project]'))b.onclick=()=>{$('project').value=projects[b.dataset.project].name;$('project').onchange();close()}
 for(const b of $('body').querySelectorAll('[data-remove]'))b.onclick=async()=>{data.library=await api('library',{project:projects[b.dataset.remove],remove:true});showProjects();$('projects').click()}
}
$('saved').onclick=()=>{
 const stars=data.library.stars
 show('<h2>Saved keywords</h2>'+button('starCsv','Export saved CSV')+'<input id=folder placeholder="Filter keywords or folders">'+stars.map((t,i)=>'<div class=item>'+esc(t.folder)+' · '+esc(t.term)+' · '+markets[t.market]+' <button data-track="'+i+'">Track</button> <button data-forget="'+i+'">Remove</button></div>').join('')+'<p>Track opens the rank form. Review the cost for a single check or authorize a schedule.</p>')
 $('starCsv').onclick=()=>api('stars',{},true)
 $('folder').oninput=()=>{for(const row of $('body').querySelectorAll('.item'))row.hidden=!row.textContent.toLowerCase().includes(v('folder').toLowerCase())}
 for(const b of $('body').querySelectorAll('[data-track]'))b.onclick=()=>{const t=stars[b.dataset.track];fill({mode:'rank',query:t.term,market:t.market});close();$('a').focus()}
 for(const b of $('body').querySelectorAll('[data-forget]'))b.onclick=async()=>{data.library=await api('library',{star:stars[b.dataset.forget],remove:true});$('saved').click()}
}
try{
 const session=await (await fetch('/session')).json()
 if(!session.signed){
 hidden('gate',false);for(const b of document.querySelectorAll('header button'))b.hidden=true
 $('gate').innerHTML='<h1>Unlock SEODaddy</h1>'+(session.ready?
 '<form id=unlock method=post action="/login" autocomplete=off>'+

 '<label>Four-digit PIN<input id=pin type=password inputmode=numeric pattern="[0-9]{4}" maxlength=4 minlength=4 autocomplete=off required></label><button class=blue id=enter>Unlock</button><p id=loginError class=bad role=alert></p></form>':
 '<p>Set APP_PIN to four digits in Secrets, then restart the app.</p>')
 if(session.ready){
  $('unlock').onsubmit=async e=>{
   e.preventDefault();$('enter').disabled=true
   try{
    await api('login',{pin:v('pin')})
    if(!(await (await fetch('/session')).json()).signed)throw Error('Open this site directly over HTTPS and allow cookies.')
    location.reload()
   }catch(err){$('loginError').textContent=err.message;$('pin').value='';$('enter').disabled=false}
  }
 }
 }else{hidden('workspace',false);config();await dashboard()}
}catch(e){hidden('gate',false);$('gate').textContent='Cannot load the workspace. Check database and deployment settings.'}
