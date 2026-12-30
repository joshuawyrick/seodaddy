// Prices are millionths of a USD. Each worker claim issues at most one provider task.
import {read} from './database.js'
import {markets} from './public/engine.js'
const rate={live:4000,history:360,page:150,links:24360}
const phrase=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase()
const allowed=s=>s&&s.length<=160&&!/[:%]|[\u0000-\u001f]/.test(s)
export async function competitionPlan(q,x){
 const level=x.level
 if(!['advanced','deep'].includes(level))throw Error('Choose an analysis level.')
 const links=level==='deep'&&x.links===true
 let market=Number(x.market),project='',a='',source='',rows,selected
 if(x.source){
  const r=await read(q,x.source)
  if(!r.groups.some(g=>g.kind==='organic')||['running','queued','waiting'].includes(r.status))throw Error('Open a completed or paused organic report.')
  source=r.id;market=r.cfg.market;project=r.cfg.project||'';a=r.cfg.a
  const args=[source]
  let where=''
  if(x.selected!=null){
   if(!Array.isArray(x.selected)||!x.selected.length||x.selected.length>1000||!x.selected.every(k=>/^[AB]:\d+$/.test(k)))throw Error('Choose 1–1,000 rows or the whole organic report.')
   selected=[...new Set(x.selected)].sort()
   where=" AND (side || ':' || CAST(seq AS TEXT)) IN ("+selected.map(()=>'?').join(',')+')'
   args.push(...selected)
  }
  rows=await q("SELECT term,MAX(difficulty) kd,MAX(vol) volume FROM entries WHERE rid=? AND channel='organic'"+where+" GROUP BY term ORDER BY term",args)
 }else rows=[{term:x.query}]
 if(!Object.hasOwn(markets,market))throw Error('Choose a supported market.')
 const unique=new Map()
 for(const row of rows){
  const term=phrase(row.term)
  if(allowed(term))unique.set(term,{term,kd:row.kd??null,volume:row.volume==null?null:+row.volume})
 }
 const terms=[...unique.values()]
 if(!terms.length)throw Error('No usable terms. Use plain keywords without operators, colons or percent signs.')
 const cfg={mode:'competition',level,links,market,project,a,source,selected,query:terms.length===1?terms[0].term:terms.length+' keywords'}
 const g={kind:'competition',side:'A',domain:a,level,links,goal:terms.length,total:terms.length,loaded:0,done:false,meta:{terms},stage:'live',skipped:rows.length-terms.length}
 return {cfg,groups:[g]}
}
export function breakdown(g){
 const n=g.goal-g.loaded
 if(!n)return {}
 const deep=g.level==='deep'
 const counts={live:n,history:n,page:deep?n*10:0,links:g.links?n:0}
 if(g.stage!=='live'){
  counts.live--
  if(g.stage!=='history')counts.history--
  if(deep)counts.page-=10-(g.stage==='links'?0:g.work.pages.length-(g.index||0))
 }
 return Object.fromEntries(Object.keys(rate).filter(k=>counts[k]).map(k=>[k,{count:counts[k],cost:rate[k]*counts[k]}]))
}
export const remainingCompetition=g=>Object.values(breakdown(g)).reduce((a,v)=>a+v.cost,0)
export const nextPrice=g=>g.stage==='links'?24000+36*g.work.pages.length:rate[g.stage]
export function competitionRequest(c,g,now=new Date()){
 const keyword=g.meta.terms[g.loaded].term.replaceAll('+','%2B')
 const base={keyword,location_code:c.market,language_code:'en'}
 if(g.stage==='live')return ['serp/google/organic/live/advanced',{...base,depth:10,device:'desktop',resolve_poisoned_results:true}]
 if(g.stage==='history'){
  // Let the provider choose its own current end date. Explicit same-day date_to can fail with 40501.
  const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-2,1)).toISOString().slice(0,10)
  return ['dataforseo_labs/google/historical_serps/live',{...base,date_from:start}]
 }
 if(g.stage==='links')return ['backlinks/bulk_pages_summary/live',{targets:g.work.pages.map(p=>p.url),rank_scale:'one_thousand'}]
 return ['on_page/instant_pages',{url:g.work.pages[g.index].url,enable_javascript:false,load_resources:false}]
}
const norm=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const exact=(text,key)=>!text||!key?null:(' '+norm(text)+' ').includes(' '+key+' ')
const numeric=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null
const pct=x=>x==null?null:Math.round(x*100)
const bound=x=>Math.min(1,x)
function cleanUrl(text){
 try{
  const u=new URL(text)
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!/[.][a-z]{2,}$/i.test(u.hostname)||u.href.length>2000)return null
  u.hash='';return u.href
 }catch{return null}
}
function organic(items=[]){
 const found=new Map()
 for(const i of items||[]){
  if(i.type!=='organic')continue
  const url=cleanUrl(i.url)
  if(!url||found.has(url))continue
  const u=new URL(url)
  let path=u.pathname
  try{path=decodeURIComponent(path)}catch{}
  found.set(url,{url,path,domain:u.hostname.replace(/^www\./,''),position:i.rank_group,title:i.title||'',domainRank:numeric(i.rank_info?.main_domain_rank),pageRank:numeric(i.rank_info?.page_rank),referringDomains:numeric(i.backlinks_info?.referring_domains),backlinks:numeric(i.backlinks_info?.backlinks)})
  if(found.size===10)break
 }
 return [...found.values()]
}
function history(work,items){
 const snapshots=items.map(i=>({date:i.datetime,results:organic(i.items)})).filter(t=>t.results.length).sort((a,b)=>String(b.date).localeCompare(String(a.date)))
 work.snapshots=snapshots.map(t=>({date:t.date,urls:t.results.map(p=>p.url)}))
 for(const p of work.pages){
  const matches=snapshots.flatMap(t=>t.results.filter(r=>r.url===p.url))
  const domain=snapshots.flatMap(t=>t.results).find(r=>r.domain===p.domain&&r.domainRank!=null)
  p.persistence=matches.length
  p.domainRank??=domain?.domainRank??null
  for(const k of ['pageRank','referringDomains','backlinks'])p[k]??=matches.find(t=>t[k]!=null)?.[k]??null
  if(p.domainRank!=null||p.pageRank!=null||p.referringDomains!=null)p.linkSource='SERP snapshot'
 }
}
function audit(p,item){
 const m=item?.meta
 if(!m||item.status_code!==200){p.audit='Unavailable';return}
 p.audit='Checked';p.pageTitle=m.title||null;p.h1=m.htags?.h1?.join(' · ')||null
 p.words=numeric(m.content?.plain_text_word_count)
 p.onPage=numeric(item.onpage_score)
 p.description=m.description?.slice(0,250)||null
}
function linkData(work,items){
 for(const p of work.pages){
  const a=items.find(i=>cleanUrl(i.url)===p.url)
  if(!a)continue
  for(const [k,v] of Object.entries({domainRank:a.main_domain_rank,pageRank:a.rank,referringDomains:a.referring_domains,backlinks:a.backlinks})){
   if(numeric(v)!=null){p[k]=v;p.linkSource='Bulk summary or snapshot'}
  }
 }
}
export function analyze(work){
 const {term,pages,snapshots=[]}=work,key=norm(term),n=pages.length
 const tokens=[...new Set(key.split(' ').filter(Boolean))]
 for(const p of pages){
  const title=p.pageTitle||p.title
  p.titleMatch=exact(title,key);p.urlMatch=exact(p.path,key)
  p.h1Match=p.audit==='Checked'?exact(p.h1||' ',key):null
  const words=new Set(norm(title).split(' '))
  p.signals=[]
  if(p.titleMatch===false)p.signals.push('No exact title match')
  if(p.h1Match===false)p.signals.push('No exact H1 match')
  if(p.referringDomains!=null&&p.referringDomains<=5)p.signals.push('Five or fewer referring domains')
  if(p.onPage!=null&&p.onPage<70)p.signals.push('On-page health below 70')
  p.titleCoverage=title&&tokens.length?tokens.filter(t=>words.has(t)).length/tokens.length:null
 }
 const factors=[]
 function add(name,weight,fn){
  const values=pages.map(fn).filter(v=>v!=null&&Number.isFinite(+v)).map(Number)
  const v=mean(values)
  factors.push({name,weight,observed:values.length,score:pct(v),used:weight*values.length/10})
 }
 add('Exact phrase in title',14,p=>p.titleMatch)
 add('Query words in title',15,p=>p.titleCoverage)
 add('Exact phrase in URL',6,p=>p.urlMatch)
 add('Domain strength',15,p=>p.domainRank==null?null:bound(p.domainRank/500))
 add('Page strength',10,p=>p.pageRank==null?null:bound(p.pageRank/350))
 add('Referring domains',10,p=>p.referringDomains==null?null:bound(Math.log10(1+p.referringDomains)/3))
 add('Returning pages',10,p=>snapshots.length?p.persistence/snapshots.length:null)
 add('Phrase in H1',10,p=>p.h1Match)
 add('On-page health',5,p=>p.onPage==null?null:bound(p.onPage/100))
 add('Content depth proxy',5,p=>p.words==null?null:bound(p.words/1000))
 const coverage=factors.reduce((a,f)=>a+f.used,0)
 const sdkd=n>=5&&coverage>=15?Math.round(factors.reduce((a,f)=>a+f.used*f.score,0)/coverage):null
 const count=k=>pages.some(p=>p[k]!=null)?pages.filter(p=>p[k]).length:null
 const domains=new Set(pages.map(p=>p.domain)).size
 const actions=[]
 const review=pages.filter(p=>p.signals.length>=2).slice(0,3)
 if(review.length)actions.push('Inspect '+review.map(p=>'#'+p.position+' '+p.domain).join(', ')+' first. Each has at least two potential gaps. Check whether synonyms or brand recognition explain the ranking.')
 if(n<5)actions.push('Too few usable results. Check the search results manually.')
 if(count('titleMatch')!=null&&count('titleMatch')<n/2)actions.push('Few titles use the exact phrase. Compare synonyms and intent before choosing title wording.')
 if(pages.some(p=>p.h1Match===false))actions.push('Review competing H1s. Use a clear heading that answers the query naturally.')
 if(pages.filter(p=>p.referringDomains!=null&&p.referringDomains<=5).length>=3)actions.push('Several pages rank with few referring domains. Examine their page formats and topical relevance.')
 if(domains<n)actions.push('Some domains occupy multiple positions. Compare their page types before targeting the same intent.')
 if(count('titleMatch')>=7)actions.push('Exact phrase targeting is common. Compare page type and offer a stronger answer rather than repeating the keyword.')
 if(!actions.length)actions.push('Review the top three pages for search intent, product range and unanswered questions.')
 if(coverage<55)actions.push('Limited evidence. Treat this as a screening result, especially for brands and synonyms.')
 return {keyword:term,sdkd,confidence:sdkd==null?'Insufficient':coverage>=80?'High':coverage>=55?'Medium':'Low',coveragePct:Math.round(coverage),results:n,domains,titleMatches:count('titleMatch'),urlMatches:count('urlMatch'),h1Matches:count('h1Match'),snapshots:snapshots.length,checked:work.checked,actions:actions.join(' '),factors}
}
// Advance one persisted stage. Provider errors are handled by the same job ledger as other searches.
export function advance(g,result){
 const items=result.items||[]
 if(g.stage==='live'){
  g.work={...g.meta.terms[g.loaded],checked:result.datetime||new Date().toISOString(),pages:organic(items),features:result.item_types||[],estimatedResults:result.se_results_count??null}
  if(g.work.pages.length){g.stage='history';return}
 }else if(g.stage==='history'){
  history(g.work,items)
  if(g.level==='deep'){g.stage='page';g.index=0;return}
 }else if(g.stage==='page'){
  audit(g.work.pages[g.index],items[0])
  if(++g.index<g.work.pages.length)return
  if(g.links){g.stage='links';return}
 }else linkData(g.work,items)
 const raw=g.work,{factors,...obj}=analyze(raw)
 obj.method=g.level==='deep'?(g.links?'Deep + links':'Deep'):'Advanced'
 raw.factors=factors
 delete g.work;delete g.index;g.stage='live'
 return {raw,obj}
}
