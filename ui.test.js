// Drive the actual frontend controller through a small DOM fixture against the real local HTTP API.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {database} from './database.js'
import {createServer} from './server.js'
import {jobs} from './jobs.js'
test('Dashboard, approved quote, page retrieval and result rendering',async t=>{
 const db=await database(':memory:')
 let charges=0
 const jobsApi=jobs(db,async(path,x)=>{
  if(!x)return {result:{money:{balance:100}}}
  charges++
  if(path.startsWith('serp/'))return {cost:4000,result:{items:Array.from({length:10},(_,i)=>({rank_group:i+1,type:'organic',title:'Boots 0',url:'https://store'+i+'.test/boots-0'}))}}
  if(path.includes('historical_serps'))return {cost:0,result:{items:[]}}
  return {cost:12120,result:{total_count:2,metrics:{organic:{count:2,etv:38}},items:[{keyword_data:{keyword:'boots '+x.offset,keyword_properties:{keyword_difficulty:0},keyword_info:{search_volume:250}},ranked_serp_element:{serp_item:{rank_group:1}}}]}}
 })
 const s=createServer(db,jobsApi,{ready:true,owner:async()=>true})
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve))
 const root='http://127.0.0.1:'+s.address().port
 const real=fetch
 t.after(()=>{s.close();db.close();global.fetch=real})
 global.fetch=(path,opts)=>real(root+path,opts)
 const nodes={}
 function make(id){
 const classes=new Set()
 const node={id,insertAdjacentHTML(position,s){this.html=(this.html||'')+s},classList:{toggle(k){if(classes.delete(k))return false;classes.add(k);return true}},setAttribute(k,v){this[k]=v},focus(){},hidden:false,value:'',style:{},dataset:{},showModal(){this.open=true},close(){this.open=false},
 set innerHTML(s){this.html=s;for(const m of s.matchAll(/\sid=["']?([a-zA-Z0-9_-]+)/g))make(m[1])},get innerHTML(){return this.html||''}}
 nodes[id]=node;return node
 }
 make('document').innerHTML=readFileSync('public/index.html','utf8')
 global.window={addEventListener(){}}
 global.document={getElementById:k=>nodes[k],addEventListener(){}}
 for(const [k,value] of Object.entries({mode:'domain',limit:'all',channel:'organic',market:'2840',size:'50',a:'example.com'}))nodes[k].value=value
 await import('./public/app.js')
 assert.match(nodes.cards.innerHTML,/Recent reports/)
 assert.equal(nodes.bbox.hidden,true)
 assert.equal(nodes.b.disabled,true)
 nodes.compare.onclick()
 assert.equal(nodes.bbox.hidden,false)
 nodes.b.value='other.example.com'
 nodes.compare.onclick()
 assert.equal(nodes.b.value,'')
 assert.equal(nodes.b.disabled,true)
 nodes.b.value='stale.example.com'
 const wait=async fn=>{for(let i=0;i<120;i++){if(fn())return;await new Promise(r=>setTimeout(r,25))}assert.fail(nodes.error.textContent||nodes.warning?.textContent||'UI timeout')}
 nodes.search.onsubmit({preventDefault(){}})
 await wait(()=>nodes.approve)
 assert.match(nodes.body.innerHTML,/0.01212/)
 assert.ok(nodes.body.innerHTML.includes('$0.00 extra'))
 assert.doesNotMatch(nodes.body.innerHTML,/stale.example.com/)
 assert.equal(charges,0)
 await nodes.approve.onclick()
 await jobsApi.tick()
 await wait(()=>nodes.resume)
 assert.equal(charges,1)
 assert.match(nodes.resume.textContent,/1 more/)
 await nodes.resume.onclick()
 assert.match(nodes.body.innerHTML,/2 available/)
 assert.ok(nodes.body.innerHTML.includes('$0.00 extra'))
 await nodes.approve.onclick()
 await jobsApi.tick()
 await wait(()=>nodes.rows.innerHTML.includes('boots 1'))
 assert.equal(charges,2)
 assert.doesNotMatch(nodes.tabs.innerHTML,/Keyword gaps|>Compare</)
 assert.equal(nodes.side.hidden,true)
 assert.match(nodes.page.textContent,/of 2/)
 assert.match(nodes.rows.innerHTML,/data-label="Rank"/)
 assert.match(nodes.rows.innerHTML,/data-label="PKD"/)
 assert.match(nodes.rows.innerHTML,/data-label="Opportunity"/)
 assert.equal(nodes.scoreGuide.hidden,false)
 assert.match(nodes.rows.innerHTML,/class="rowPick"/)
 for(const [metric,name] of [['kd','Keyword difficulty'],['pkd','Personalized keyword difficulty'],['opportunity','Keyword opportunity score'],['volume','Monthly search volume']]){
  assert.ok(nodes.rows.innerHTML.includes('data-metric="'+metric+'"'))
  assert.ok(nodes.head.innerHTML.includes('data-metric="'+metric+'"'))
  const target={closest:s=>s==='tr'?{dataset:{row:0}}:s==='[data-metric]'?{dataset:{metric}}:null}
  await nodes.rows.onclick({target})
  assert.ok(nodes.body.innerHTML.includes(name))
  assert.match(nodes.body.innerHTML,/boots 0/)
  if(metric==='kd')assert.ok(nodes.body.innerHTML.includes('>0</b> / 100'))
  nodes.close.onclick()
  nodes.head.onclick({target})
  assert.ok(nodes.body.innerHTML.includes(name))
  assert.doesNotMatch(nodes.body.innerHTML,/boots 0/)
  nodes.close.onclick()
 }
 assert.equal(charges,2)
 assert.match(nodes.sortField.innerHTML,/Sort by Volume/)
 nodes.switchView.onclick()
 assert.equal(nodes.switchView.textContent,"Cards")
 nodes.switchView.onclick()
 assert.equal(nodes.switchView.textContent,"Table")
 nodes.tools.onclick()
 assert.equal(nodes.tools["aria-expanded"],"true")
 assert.match(nodes.rows.innerHTML,/data-label="SDKD"/)
 const tap={target:{dataset:{evidence:1},closest:s=>s==='tr'?{dataset:{row:0}}:null}}
 await nodes.rows.onclick(tap)
 assert.match(nodes.body.innerHTML,/Keyword competition/)
 await nodes.priceCompetition.onclick()
 assert.match(nodes.body.innerHTML,/0.00436/)
 assert.equal(charges,2)
 await nodes.approve.onclick()
 await jobsApi.tick();await jobsApi.tick()
 await wait(()=>nodes.tabs.innerHTML.includes('Keyword competition')&&nodes.rows.innerHTML.includes('Low'))
 await nodes.rows.onclick(tap)
 assert.match(nodes.body.innerHTML,/Ranking pages/)
 assert.match(nodes.body.innerHTML,/store0.test/)
 assert.equal(charges,4)
})
