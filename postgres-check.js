// No external SEO requests. Roll back test data in the configured database.
import {database} from './database.js'
import {insert} from './provider.js'
import {list} from './reports.js'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const db=await database()
try{
 const probe=randomUUID(),end=new Error('Probe finished')
 try{
  await db.transaction(async q=>{
   const r={id:probe,cfg:{mode:'domain',market:2840},groups:[{kind:'organic',side:'A',loaded:0},{kind:'organic',side:'B',loaded:0}]}
   for(const g of r.groups)await insert(q,r,g,[{keyword_data:{keyword:'integration probe',keyword_properties:{keyword_difficulty:0},keyword_info:{search_volume:300}},ranked_serp_element:{serp_item:{rank_group:g.side==='A'?12:60}}}])
   const view=await list(q,r,{channel:'organic',view:'comparison',sort:'opportunity'})
   assert.equal(view.rows[0].rankB,60)
   assert.equal(view.rows[0].pkd,2)
   assert.equal(view.rows[0].pkdB,45)
   assert.ok(view.rows[0].opportunity>view.rows[0].opportunityB)
   assert.equal(view.count,1)
   const scores=await list(q,r,{channel:'organic',sort:'sdkd'})
   assert.equal(scores.count,2)
   throw end
  })
 }catch(e){if(e!==end)throw e}
 assert.equal((await db.query('SELECT rid FROM entries WHERE rid=?',[probe])).length,0)
 console.log('PostgreSQL migrations, insert, comparison and rollback passed.')
}finally{await db.close()}
