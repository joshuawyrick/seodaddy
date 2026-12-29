import {price,request,target,markets,keyword,score} from './public/engine.js'
export const usd=n=>Math.round(Number(n)*1e6)
export const day=ts=>new Date(ts).toISOString().slice(0,10)
export const types=['domain','ideas','competitors','links','history','rank','maps','audit','crawl','ai']
const integer=(n,max)=>{n=Number(n);if(!Number.isSafeInteger(n)||n<1||n>max)throw Error('Choose a quantity from 1 to '+max);return n}
function clean(v,n=180){return String(v??'').trim().slice(0,n)}
export function prepare(input){
 const mode=input.mode,market=Number(input.market||2840)
 if(!types.includes(mode)||!Object.hasOwn(markets,market))throw Error('Invalid research tool or market.')
 const cfg={mode,market,project:clean(input.project,60),platform:input.platform==='chat_gpt'?'chat_gpt':'google'}
 const keywordOnly=['ideas','maps'].includes(mode)
 const domains=keywordOnly?['']:[...new Set([input.a,input.b].filter(v=>clean(v)).map(v=>mode==='audit'?target(clean(v,1500)).url:target(clean(v,1500)).name))]
 if(!domains.length)throw Error('Website A is required.')
 cfg.a=domains[0];cfg.b=domains[1]||''
 let kinds=[mode],cap=100
 if(mode==='domain'){
  cfg.channel=['organic','paid','lost'].includes(input.channel)?input.channel:'both'
  kinds=cfg.channel==='both'?['organic','paid']:[cfg.channel]
  cap=input.limit==='all'?0:integer(input.limit,10000000);cfg.limit=cap||'all'
 }
 if(mode==='rank')cfg.b=''
 if(mode==='history'){
  const from=String(input.from),to=String(input.to)
  if(day(from)!==from||day(to)!==to||from<'2020-10-01'||to<from||to>day(Date.now()))throw Error('Check history dates.')
  cfg.from=from;cfg.to=to
  cap=(Number(to.slice(0,4))-Number(from.slice(0,4)))*12+Number(to.slice(5,7))-Number(from.slice(5,7))+1
 }
 if(mode==='links')kinds=['summary','linkChanges','links']
 if(mode==='crawl')cfg.pages=cap=integer(input.pages,100000)
 if(mode==='audit')cap=1
 if(mode==='ai'&&input.brand){cfg.brand=clean(input.brand,60);kinds.push('brand')}
 if(mode==='ideas')kinds=['ideas','related']
 if(mode==='maps'){cfg.city=clean(input.city);cfg.business=clean(input.business)}
 if(keywordOnly||mode==='rank'){
  cfg.query=clean(input.query)
  if(!cfg.query||(/\w+:/.test(cfg.query)&&['maps','rank'].includes(mode)))throw Error('Enter a plain search phrase without search operators.')
 }
 const groups=(mode==='rank'?domains.slice(0,1):domains).flatMap((domain,i)=>kinds.filter(k=>!i||k!=='brand').map(kind=>{
  const g={kind,domain,side:i?'B':'A',loaded:0,goal:['summary','linkChanges'].includes(kind)?1:cap||1,done:false}
  payload(cfg,g);return g
 }))
 return {cfg,groups}
}
const batch=g=>Math.min(1000,g.goal-g.loaded)
export function estimate(g,n=g.goal-g.loaded){
 if(g.done||n<=0)return 0
 switch(g.kind){
 case 'history':return 120000+1200*n
 case 'summary':case 'linkChanges':return price('links',1)
 case 'brand':return price('ai',n)
 case 'crawl':return g.task?0:n*150
 case 'rank':return 22000
 case 'related':return price('ideas',n)
 case 'organic':case 'paid':case 'lost':return 12000*Math.ceil(n/1000)+120*n
 default:return price(g.kind,n)
 }
}
export function payload(c,g){
 const {kind,domain,loaded}=g,n=batch(g),base={language_code:'en',location_code:c.market}
 switch(kind){
 case 'history':return ['dataforseo_labs/google/historical_rank_overview/live',{...base,target:domain,date_from:c.from,date_to:c.to}]
 case 'lost':return ['dataforseo_labs/google/ranked_keywords/live',{...base,target:domain,item_types:['organic'],historical_serp_mode:'lost',limit:n,offset:loaded}]
 case 'rank':return ['serp/google/organic/live/advanced',{...base,keyword:c.query,depth:100}]
 case 'summary':return ['backlinks/summary/live',{target:domain}]
 case 'linkChanges':return ['backlinks/bulk_new_lost_backlinks/live',{targets:[domain],date_from:day(Date.now()-30*86400000)}]
 case 'related':return ['dataforseo_labs/google/related_keywords/live',{...base,keyword:c.query,depth:2,limit:n}]
 case 'brand':return ['ai_optimization/llm_mentions/search/live',{...base,platform:c.platform,target:[{keyword:c.brand,search_scope:['answer']}],limit:n}]
 case 'crawl':return g.task?['on_page/pages',{id:g.task,limit:n,offset:loaded}]:['on_page/task_post',{target:domain,max_crawl_pages:g.goal,enable_javascript:false,load_resources:false}]
 default:return request({...c,domain,kind,n,offset:loaded})
 }
}
export async function call(path,body){
 const {DATAFORSEO_LOGIN:u,DATAFORSEO_PASSWORD:p}=process.env
 if(!u||!p)throw Error('Configure DataForSEO API secrets.')
 const response=await fetch('https://api.dataforseo.com/v3/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(u+':'+p).toString('base64'),'Content-Type':'application/json'},body:body?JSON.stringify([body]):undefined,signal:AbortSignal.timeout(125000),redirect:'error'})
 if(!response.ok)throw Error('Provider HTTP '+response.status)
 const j=await response.json(),t=j.tasks?.[0],status=t?.status_code??j.status_code
 return {id:t?.id,cost:usd(j.cost??t?.cost??0),status,error:status===20000||path==='on_page/task_post'&&status===20100?null:'DataForSEO '+status+' · '+clean(t?.status_message||j.status_message),result:t?.result?.[0]||{}}
}
export function interpret(g,c,i){
 const k=g.kind,m=i.metrics||i.full_domain_metrics||{},audit=i.checks||{},meta=i.meta||{}
 if(['organic','paid','lost','ideas','related'].includes(k)){
  const d=i.keyword_data||i,t=i.ranked_serp_element?.serp_item||{},r=keyword(i),ch=t.rank_changes||{}
  const change=r.previousAbsolute!=null&&r.absolute!=null?r.previousAbsolute-r.absolute:null
  return {...r,keyword:r.keyword||i.keyword,change,movement:k==='lost'?'Lost':ch.is_new?'New':ch.is_up||change>0?'Improved':ch.is_down||change<0?'Declined':change===0?'Stable':null,
   competition:d.keyword_info?.competition,longTail:(r.keyword||'').split(/\s+/).length>=3?'Yes':'No',featured:t.is_featured_snippet,title:t.title,copy:t.description}
 }
 if(k==='history')return {month:i.year+'-'+String(i.month).padStart(2,'0'),organic:m.organic?.etv,paid:m.paid?.etv,keywords:m.organic?.count,paidTerms:m.paid?.count,top3:m.organic?.pos_1==null?null:m.organic.pos_1+(m.organic.pos_2_3||0)}
 if(k==='competitors')return {competitor:i.domain,shared:i.intersections,average:i.avg_position,organic:m.organic?.etv,paid:m.paid?.etv,keywords:m.organic?.count}
 if(k==='summary')return {website:g.domain,backlinks:i.backlinks,referringDomains:i.referring_domains,domainRank:i.rank,broken:i.broken_backlinks,nofollow:i.referring_links_attributes?.nofollow}
 if(k==='linkChanges')return {website:g.domain,newLinks:i.new_backlinks,lostLinks:i.lost_backlinks}
 if(k==='links')return {referrer:i.domain_from,anchor:i.anchor,domainRank:i.domain_from_rank,rank:i.rank,follow:i.dofollow==null?null:i.dofollow?'Follow':'Nofollow',firstSeen:i.first_seen,url:i.url_from,destination:i.url_to}
 if(k==='maps')return {business:i.title,rank:i.rank_group,rating:i.rating?.value,reviews:i.rating?.votes_count,category:i.category,address:i.address,phone:i.phone,url:i.url}
 if(k==='rank')return {query:c.query,website:g.domain,rank:i.rank_group,url:i.url,title:i.title,coverage:i.rank_group?'Found':'No observed match in returned results'}
 if(k==='ai'||k==='brand')return {question:i.question,model:i.model_name,volume:i.ai_search_volume,citations:i.sources?.length,url:i.sources?.find(s=>s.domain===g.domain||s.domain?.endsWith('.'+g.domain))?.url,answer:i.answer}
 const urgent=[],fix=[]
 if(i.status_code>=400||audit.is_broken)urgent.push('Repair HTTP error')
 if(audit.no_index||i.is_indexable===false||i.status_code>=400||meta.index===false)urgent.push('Review indexing')
 if(i.broken_links)urgent.push('Repair broken links')
 if(audit.is_redirect)fix.push('Check redirect destination')
 if(!meta.title||i.duplicate_title)fix.push('Write a unique title')
 if(!meta.description||i.duplicate_description)fix.push('Write a unique description')
 if(meta.htags?.h1?.length!==1)fix.push('Use one clear H1')
 if(!meta.canonical||audit.canonical===false)fix.push('Check canonical URL')
 if(audit.has_micromarkup_errors)fix.push('Validate structured data')
 if(audit.no_image_alt||audit.no_image_title||audit.large_image||audit.high_image_size)fix.push('Review image text and size')
 if(audit.high_loading_time||i.page_timing?.duration_time>3000)fix.push('Reduce load time')
 return {page:i.url,priority:urgent.length?'High':fix.length?'Review':'No flags',actions:[...urgent,...fix].join(' · '),status:i.status_code,score:i.onpage_score,title:meta.title,description:meta.description,h1:meta.htags?.h1?.join(' / '),canonical:meta.canonical,indexable:i.is_indexable??meta.index??(i.status_code>=400||audit.no_index||audit.is_redirect?false:null),markup:audit.has_micromarkup,images:meta.images_count,loadMs:i.page_timing?.duration_time,redirect:i.location}
}
export async function insert(q,r,g,items){
 const args=[],values=[]
 for(const [j,i] of items.entries()){
  const obj=interpret(g,r.cfg,i),label=String(Object.values(obj)[0]??'')
  if(['organic','paid','lost'].includes(g.kind)&&!obj.keyword)throw Error('Provider item has no keyword.')
  const row=[r.id,g.kind,g.side,g.loaded+j,(obj.keyword||label).toLowerCase(),label,obj.url||obj.page,obj.rank,obj.volume,obj.kd,obj.intent,obj.cpc,obj.clicks,obj.opportunity,obj.movement,obj.referrer,JSON.stringify({obj,raw:i})]
  args.push(...row.map(v=>v??null));values.push('('+row.map(()=>'?').join(',')+')')
  if(values.length===100||j===items.length-1){
   await q('INSERT INTO entries VALUES '+values.join(',')+' ON CONFLICT DO NOTHING',args.slice())
   values.length=args.length=0
  }
 }
}
