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
