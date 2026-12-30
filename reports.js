import {cell,score} from './public/engine.js'
import {once} from 'node:events'
const extraNumbers=new Set('coveragePct results domains titleMatches urlMatches h1Matches snapshots score change absolute previousAbsolute value competition organic paid keywords paidTerms top3 shared average backlinks referringDomains domainRank broken nofollow newLinks lostLinks rating reviews citations status images loadMs'.split(' '))
const extraText=new Set('method confidence checked website site keyword question business page referrer query month anchor follow firstSeen destination category address phone title description h1 canonical priority actions redirect competitor model copy features featured longTail markup indexable answer'.split(' '))
function fieldSort(engine,key){
 if(!extraText.has(key)&&!extraNumbers.has(key))return 'e.seq'
 const field=engine==='postgres'?"(e.data::jsonb->'obj'->>'"+key+"')":"json_extract(e.data,'$.obj."+key+"')"
 return extraNumbers.has(key)?'CAST('+field+' AS DOUBLE PRECISION)':field
}
const numeric={rank:'position_n',volume:'vol',kd:'difficulty',cpc:'cpc',clicks:'clicks',opportunity:'points',intent:'intent',movement:'movement',url:'address'}
// Compute at read time so archived reports, paginated sorts and exports agree.
// Only internal SQL aliases enter this function. No query input is interpolated.
function organicScores(alias,suffix=''){
 const rank=alias+'.position_n',kd=alias+'.difficulty',v=alias+'.vol',intent=alias+'.intent'
 const gap='(CASE WHEN '+rank+'<=10 THEN 0 WHEN '+rank+'>=60 THEN 50 ELSE '+rank+'-10 END)'
 const pkd=`(CASE WHEN ${rank}>0 AND ${kd} BETWEEN 0 AND 100 THEN
  CAST(FLOOR(0.5+0.40*${kd}+0.90*${gap}+
  CASE WHEN ${intent}='navigational' AND ${rank}>10 THEN 15 ELSE 0 END) AS INTEGER) END)`
 const kos=`(CASE WHEN ${v}>=0 THEN CAST(FLOOR(0.5+(
  35.0*${v}/(${v}+500.0)+0.30*(100-${pkd})+
  CASE ${intent} WHEN 'transactional' THEN 20 WHEN 'commercial' THEN 17 WHEN 'informational' THEN 11 WHEN 'navigational' THEN 6 ELSE 10 END+
  CASE WHEN ${rank}<=10 THEN 0 WHEN ${rank}<=20 THEN 15 WHEN ${rank}<=40 THEN 9 ELSE 3 END
 )*CASE WHEN ${rank}<=3 THEN 0.25 WHEN ${rank}<=10 THEN 0.65 ELSE 1 END) AS INTEGER) END)`
 return ', '+pkd+' AS sd_pkd'+suffix+', '+kos+' AS sd_kos'+suffix
}
export function viewSQL(r,f={},engine){
 const channel=f.channel||r.groups[0].kind
 if(!r.groups.some(g=>g.kind===channel))throw Error('Invalid channel.')
 const args=[r.id,channel],where=['e.rid=?','e.channel=?'],add=(s,v)=>{where.push(s);args.push(v)}
 let fields='e.*',from='entries e',sorts={seq:'e.seq',side:'e.side',label:'e.label',...Object.fromEntries(Object.entries(numeric).map(([k,v])=>[k,'e.'+v]))}
 let merge=false
 if(f.view==='pages'){
  if(f.side)add('e.side=?',f.side)
  if(f.q)add("LOWER(e.address) LIKE ?",'%'+f.q.toLowerCase()+'%')
  return {sql:'SELECT e.side,e.address,COUNT(*) AS terms,SUM(e.clicks) AS clicks,MIN(e.position_n) AS best FROM entries e WHERE '+where.join(' AND ')+' GROUP BY e.side,e.address',args,order:({terms:'terms',best:'best',url:'address',side:'side'})[f.sort]||'clicks',tie:'side,address',aggregate:true}
 }
 if(['comparison','gaps','overlap'].includes(f.view)||(f.view==='opportunities'&&r.cfg.b)){
  if(!['organic','paid'].includes(channel))throw Error('Select organic or paid keywords.')
  merge=true
  const overlap=f.view==='overlap'
  const sub=side=>"SELECT e.term,MIN(e.seq) seq FROM entries e WHERE e.rid=? AND e.channel=? AND e.side='"+side+"' GROUP BY e.term"
  const right=overlap?'paid':channel
  const union=overlap?'':" UNION ALL SELECT y.term,NULL,y.seq FROM rightset y LEFT JOIN leftset x ON x.term=y.term WHERE x.term IS NULL"
  args.splice(0,args.length,r.id,channel,r.id,right,r.id,channel,r.id,right)
  where.splice(0,where.length,'1=1')
  const cte="WITH leftset AS ("+sub("A")+"), rightset AS ("+sub(overlap?"A":"B")+")"
  const scores=channel==='organic'?organicScores('a')+(overlap?'':organicScores('b','_b')):''
  from="("+cte+", pairs AS (SELECT x.term,x.seq ax,y.seq bx FROM leftset x LEFT JOIN rightset y ON x.term=y.term"+union+") SELECT COALESCE(a.seq,b.seq) seq,COALESCE(a.side,b.side) side,COALESCE(a.data,b.data) data,COALESCE(a.label,b.label) label,p.term,a.position_n ra,b.position_n rb,a.data da,b.data db,p.ax,p.bx"+scores+","+Object.values(numeric).map(k=>'COALESCE(a.'+k+',b.'+k+') '+k).join(',')+" FROM pairs p LEFT JOIN entries a ON a.rid=? AND a.channel=? AND a.side='A' AND a.seq=p.ax LEFT JOIN entries b ON b.rid=? AND b.channel=? AND b.side='"+(overlap?'A':'B')+"' AND b.seq=p.bx) e"
  sorts.rankA='e.ra';sorts.rankB='e.rb';sorts.paidRank='e.rb'
  if(overlap||f.match==='both')where.push('e.ax IS NOT NULL AND e.bx IS NOT NULL')
  else if(f.match==='a')where.push('e.bx IS NULL')
  else if(f.match==='ahead')where.push('e.rb<e.ra')
  else if(f.view==='gaps'||f.match==='b')where.push('e.ax IS NULL')
 }else{
  if(f.side)add('e.side=?',f.side)
  if(f.view==='prospects')where.push("e.side='B' AND e.source IS NOT NULL AND NOT EXISTS(SELECT 1 FROM entries a WHERE a.rid=e.rid AND a.channel=e.channel AND a.side='A' AND a.source=e.source)")
 }
 if(f.q){
  const like='%'+String(f.q).toLowerCase()+'%'
  where.push("(e.term LIKE ? OR LOWER(e.address) LIKE ? OR LOWER(e.data) LIKE ?)")
  args.push(like,like,like)
 }
 if(f.matchURL)add('e.address=?',f.matchURL)
 if(f.intent)add('e.intent=?',f.intent)
 if(f.movement)add('e.movement=?',f.movement)
 if(f.long)where.push("e.term LIKE '% % %'")
 for(const [k,col] of Object.entries({minRank:'position_n>=',maxRank:'position_n<=',volume:'vol>=',difficulty:'difficulty<=',minCpc:'cpc>=',maxCpc:'cpc<='})){
  if(f[k]!==''&&f[k]!=null&&Number.isFinite(+f[k]))add('e.'+col+'?',+f[k])
 }
 if(f.selected?.length){
  const ids=f.selected.filter(s=>/^[AB]:\d+$/.test(s))
  if(!ids.length||ids.length>1000)throw Error('Select up to 1,000 rows or export the filtered view.')
  where.push("(e.side || ':' || CAST(e.seq AS TEXT)) IN ("+ids.map(()=>'?').join(',')+')');args.push(...ids)
 }
 if(channel==='competition')sorts.sdkd='e.points'
 if(channel==='organic'){
  // Match by market and keyword across saved analyses, never by the user's site.
  const market=Number(r.cfg.market)
  if(Number.isSafeInteger(market)){
   from+=" LEFT JOIN entries insight ON insight.channel='competition' AND insight.side='A' AND insight.term=e.term AND insight.rid=(SELECT s.rid FROM entries s JOIN reports z ON z.id=s.rid WHERE s.term=e.term AND s.channel='competition' AND s.source='sdkd:"+market+"' ORDER BY z.created DESC LIMIT 1)"
   fields+=', insight.points AS sd_score, insight.rid AS sd_report, insight.seq AS sd_seq'
   const conf=engine==='postgres'?"(insight.data::jsonb->'obj'->>'confidence')":"json_extract(insight.data,'$.obj.confidence')"
   fields+=', '+conf+' AS sd_confidence'
   sorts.confidence='sd_confidence'
   sorts.sdkd='insight.points'
  }
  if(!merge)fields+=organicScores('e')
  sorts.pkd='sd_pkd';sorts.opportunity='sd_kos'
  if(merge&&f.view!=='overlap'){sorts.pkdB='sd_pkd_b';sorts.opportunityB='sd_kos_b'}
 }
 const sort=Object.hasOwn(sorts,f.sort)?sorts[f.sort]:fieldSort(engine,f.sort)
 return {sql:'SELECT '+fields+' FROM '+from+' WHERE '+where.join(' AND '),args,order:sort,tie:merge?'e.term':'e.side,e.seq',merge,channel}
}
export function unpack(row,aggregate=false,raw=false){
 if(aggregate)return {side:row.side,url:row.address,terms:+row.terms,clicks:row.clicks,best:row.best}
 const {obj,raw:source}=JSON.parse(row.data)
 let out={side:row.side,...obj}
 if(row.ax!==undefined){
  const a=row.da&&JSON.parse(row.da).obj,b=row.db&&JSON.parse(row.db).obj
  out={keyword:obj.keyword,rankA:row.ra,rankB:row.rb,clicksA:a?.clicks,clicksB:b?.clicks,urlA:a?.url,urlB:b?.url,...obj}
  delete out.rank
  out.opportunity=score(obj.volume,obj.kd,row.ra,obj.intent)
 }
 if(row.sd_report!==undefined){
  out.sdkd=row.sd_score
  out.confidence=row.sd_confidence
  if(!raw&&row.sd_report)out.analysisRef={id:row.sd_report,seq:row.sd_seq}
 }
 if(row.sd_pkd!==undefined){
  out.pkd=row.sd_pkd
  out.opportunity=row.sd_kos
  if(row.sd_pkd_b!==undefined){out.pkdB=row.sd_pkd_b;out.opportunityB=row.sd_kos_b}
 }
 return {...out,...(raw?{providerItem:source}:{})}
}
export async function list(q,r,f){
 const {sql,args,order,tie,aggregate}=viewSQL(r,f,q.engine)
 const offset=Math.max(0,Math.floor(+f.offset||0)),n=Math.min(200,Math.max(1,Math.floor(+f.size||50)))
 const [{n:count}]=await q('SELECT COUNT(*) n FROM ('+sql+') counts',args)
 const rows=await q(sql+' ORDER BY '+order+(f.asc?' ASC':' DESC')+' NULLS LAST,'+tie+' LIMIT ? OFFSET ?',[...args,n,offset])
 return {count:+count,rows:rows.map(row=>({key:row.side+':'+row.seq,...unpack(row,aggregate)}))}
}
export async function stream(res,iterator,filename){
 res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="SEODaddy-'+filename.replace(/[^a-z0-9._-]/gi,'-').slice(0,145)+'.csv"'})
 let buf='\ufeff'
 for await(const line of iterator){
  if(res.destroyed)return
  buf+=line.map(cell).join(',')+'\r\n'
  if(buf.length>=65536){
   if(!res.write(buf))await once(res,'drain',{signal:AbortSignal.timeout(30000)})
   buf=''
  }
 }
 res.end(buf)
}
export async function* exportReport(q,r,f){
 const all=f.all,groups=all?r.groups:[{kind:f.channel}]
 const months=new Set(),fields=new Set(['report','domain','market','time','channel','side','coverage','costUSD','record','metadata'])
 const built=groups.map(g=>viewSQL(r,all?{channel:g.kind,side:g.side}:f,q.engine))
 async function* records(scan){
  for(const [i,{sql,args,aggregate,order,tie}] of built.entries()){
   const g=groups[i],base={report:r.id,market:r.cfg.city||r.cfg.market,time:new Date(r.created).toISOString(),channel:g.kind,costUSD:r.reported/1e6,coverage:r.status}
   if(all&&!scan)yield {...base,domain:g.domain,side:g.side,record:'summary',metadata:{settings:r.cfg,group:g}}
   let offset=0,last=-1
   for(;;){
    const rows=all?await q(sql+' AND e.seq>? ORDER BY e.seq ASC LIMIT 500',[...args,last]):await q(sql+' ORDER BY '+order+(f.asc?' ASC':' DESC')+' NULLS LAST,'+tie+' LIMIT 500 OFFSET ?',[...args,offset])
    for(const row of rows){
     const result=unpack(row,aggregate,all&&!scan)
     const out={...base,record:'item',domain:row.side==='B'?r.cfg.b:r.cfg.a,...result}
     for(const [month,n] of result.months||[])months.add(month),out[month]=n
     delete out.analysisRef;delete out.months
     yield out
    }
    if(rows.length<500)break
    last=rows.at(-1).seq;offset+=rows.length
   }
  }
 }
 for await(const row of records(true))for(const k in row)if(!months.has(k))fields.add(k)
 const header=[...fields,...[...months].sort(),...(all?['providerItem']:[])]
 yield header
 for await(const row of records(false))yield header.map(k=>row[k])
}
