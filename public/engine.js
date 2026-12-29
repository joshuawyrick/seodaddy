// Prices in millionths of a US dollar. No binary floating point accumulation.
export const modes={domain:'Domain research',competitors:'Competitor discovery',links:'Backlink intelligence',history:'Historical rankings',maps:'Google Maps',audit:'Technical audit',ai:'AI visibility',ideas:'Keyword ideas'}
export const markets={2840:'US',2124:'CA',2826:'UK',2036:'AU'}
export const usd=n=>'$'+(n/1e6).toFixed(6).replace(/0{1,3}$/,'')
export function price(kind,n){
 if(kind==='links')return 24000+36*n
 if(kind==='history')return 120000+1200*12
 if(kind==='maps')return 2000
 if(kind==='audit')return 150
 if(kind==='ai')return 100000+1000*n
 return 12000+120*n
}
export function remaining(total,loaded){
 const n=Math.max(0,total-loaded)
 return {rows:n,calls:Math.ceil(n/1000),cost:Math.ceil(n/1000)*12000+n*120}
}
export function target(raw){
 const url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw)
 const name=url.hostname.replace(/^www\./,'')
 if(url.username||url.password||url.port||!/^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/.test(name)||name.length>253)throw Error('Enter a valid public domain.')
 url.hash=''
 return {name,url:url.href}
}
export function request(x){
 const {kind,n,offset=0,market,domain,query,city,platform}=x
 if(!Object.hasOwn(markets,market)||!Number.isSafeInteger(n)||n<1||n>1000||!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid request size or market.')
 const base={language_code:'en',location_code:+market}
 const labs=(p,d)=>['dataforseo_labs/google/'+p+'/live',{...base,...d}]
 const text=s=>{if(typeof s!=='string'||!s.trim()||s.length>200)throw Error('Enter a keyword and any required location.');return s.trim()}
 if(kind==='maps')return ['serp/google/maps/live/advanced',{keyword:text(query),location_name:text(city),language_code:'en',depth:100}]
 if(kind==='ideas')return labs('keyword_ideas',{keywords:[text(query)],limit:n})
 const {name:t,url}=target(domain)
 switch(kind){
 case 'organic':case 'paid':
 return labs('ranked_keywords',{target:t,item_types:[kind],limit:n,offset,order_by:['keyword_data.keyword_info.search_volume,desc','keyword_data.keyword,asc']})
 case 'competitors':return labs('competitors_domain',{target:t,limit:n})
 case 'links':return ['backlinks/backlinks/live',{target:t,mode:'as_is',limit:n}]
 case 'history':{
 const d=new Date(),start=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-11,1))
 return labs('historical_rank_overview',{target:t,date_from:start.toISOString().slice(0,10),date_to:d.toISOString().slice(0,10)})}
 case 'audit':return ['on_page/instant_pages',{url,enable_javascript:false,load_resources:false}]
 case 'ai':if(platform==='chat_gpt'&&+market!==2840)throw Error('ChatGPT mentions require the US English market.');return ['ai_optimization/llm_mentions/search/live',{...base,target:[{domain:t,search_scope:['sources']}],platform:platform==='chat_gpt'?'chat_gpt':'google',limit:n}]
 default:throw Error('Unknown report.')
 }
}
export function score(volume,kd,rank,intent){
 if(volume==null||kd==null)return null
 const purchase=({transactional:1,commercial:.85,informational:.55,navigational:.3})[intent]??.5
 const reach=rank==null?.55:rank<=3?.15:rank<=10?.8:rank<=20?1:.45
 return Math.round(35*Math.min(1,Math.log10(1+volume)/5)+30*(1-kd/100)+20*purchase+15*reach)
}
export function keyword(item){
 const d=item.keyword_data||item,k=d.keyword_info||{},s=item.ranked_serp_element||{},t=s.serp_item||{},r=t.rank_group,intent=d.search_intent_info?.main_intent,kd=d.keyword_properties?.keyword_difficulty
 return {keyword:d.keyword,rank:r,volume:k.search_volume,kd,cpc:k.cpc,intent,clicks:t.etv,value:t.estimated_paid_traffic_cost,url:t.url,updated:s.last_updated_time,absolute:t.rank_absolute,previousAbsolute:t.rank_changes?.previous_rank_absolute,features:d.serp_info?.serp_item_types?.join(', '),opportunity:score(k.search_volume,kd,r,intent),months:(k.monthly_searches||[]).map(m=>[m.year+'-'+String(m.month).padStart(2,'0'),m.search_volume]).sort()}
}
export function cell(v){
 let s=typeof v==='object'&&v!=null?JSON.stringify(v):String(v??'')
 if(typeof v==='string'&&/^\s*[=+@-]/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
}
export function csv(rows){
 const keys=[...new Set(rows.flatMap(Object.keys))]
 return '\ufeff'+[keys.map(cell).join(','),...rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n')
}
