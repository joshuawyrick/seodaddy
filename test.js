import test from 'node:test'
import assert from 'node:assert/strict'
import {price,usd,remaining,request,target,csv,keyword,score} from './public/engine.js'
const seed={market:2840,domain:'https://www.example.com/page',n:100,query:'boots',city:'Bakersfield,California,United States'}
test('Domain and audit URL handling',()=>{
 assert.equal(target(seed.domain).name,'example.com')
 assert.equal(request({...seed,kind:'audit'})[1].url,seed.domain)
 for(const bad of ['https://me:pass@example.com','localhost','file:///secret','127.0.0.1'])assert.throws(()=>target(bad))
})
test('All keywords count and paging prices',()=>{
 assert.equal(usd(4*price('organic',1)),'$0.04848')
 assert.deepEqual(remaining(2129,1),{calls:3,rows:2128,cost:291360})
 assert.equal(remaining(1001,1).calls,1)
 assert.equal(remaining(0,0).cost,0)
 assert.equal(price('history',100),134400)
 assert.equal(price('audit',100),150)
 assert.equal(price('ai',100),200000)
 assert.equal(price('links',100),27600)
})
test('All report types construct whitelisted endpoints',()=>{
 for(const kind of ['organic','paid','maps','ideas','links','audit','ai','competitors','history']){
 const [route,body]=request({...seed,kind,offset:1001})
 assert.ok(/^(dataforseo_labs|backlinks|serp|on_page|ai_optimization)\//.test(route))
 if(kind==='paid'){assert.equal(body.offset,1001);assert.deepEqual(body.item_types,['paid'])}
 }
 for(const n of [0,1001,-1,1.2])assert.throws(()=>request({...seed,n,kind:'organic'}))
 assert.throws(()=>request({...seed,kind:'ai',platform:'chat_gpt',market:2124}))
 assert.throws(()=>request({...seed,kind:'other'}))
})
test('Exports retain union of columns with CSV escaping and neutralize formulas',()=>{
 const data=csv([{term:'"boots", blue',volume:42},{term:'=1+2',other:'more'}])
 assert.match(data,/""boots""/);assert.match(data,/'=1\+2/);assert.match(data,/"other"/)
})
test('No fabricated rank or difficulty, legitimate zeros preserved',()=>{
 const r=keyword({keyword_data:{keyword:'boots',keyword_properties:{keyword_difficulty:0}}})
 assert.equal(r.kd,0);assert.equal(r.rank,undefined);assert.equal(r.opportunity,null)
 assert.ok(score(4000,12,12,'transactional')>score(4000,70,96,'informational'))
})
test('Session gate, pricing approval and simulated provider response',async t=>{
 process.env.NODE_ENV='test'
 process.env.APP_PASSWORD='unit-test-only-not-real'
 process.env.DATAFORSEO_LOGIN='test'
 process.env.DATAFORSEO_PASSWORD='test'
 const {server}=await import('./server.js')
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const local=fetch
 t.after(()=>{global.fetch=local;server.close()})
 let calls=0
 global.fetch=async(url,opts)=>{
 calls++;assert.equal(url,'https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live')
 assert.equal(JSON.parse(opts.body)[0].target,'example.com')
 return Response.json({status_code:20000,cost:.024,tasks:[{status_code:20000,result:[{total_count:2000,items:[]}]}]})
 }
 const send=(path,data,cookie='')=>local('http://127.0.0.1:'+server.address().port+'/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-SEODaddy':'1',cookie},body:JSON.stringify(data)})
 assert.equal((await send('run',seed)).status,401)
 assert.equal((await send('login',{password:'wrong'})).status,401)
 const cookie=(await send('login',{password:process.env.APP_PASSWORD})).headers.get('set-cookie').split(';')[0]
 const x={...seed,kind:'organic'}
 assert.equal((await send('run',x,cookie)).status,409)
 assert.equal(calls,0)
 const response=await (await send('run',{...x,approved:24000},cookie)).json()
 assert.equal(response.result.total_count,2000)
 assert.equal(response.cost,24000)
 assert.equal(calls,1)
})
