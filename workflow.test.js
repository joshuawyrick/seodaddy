// No network or real credentials. Simulate the interface's DOM and provider boundary.
import test from 'node:test'
import assert from 'node:assert/strict'
test('Two approvals, full pagination, gaps, stars, report history, CSV and specialty reports',async t=>{
 const fields={mode:'domain',a:'alpha.example',b:'beta.example',market:'2840',channel:'both',limit:'0',scope:'Both domains',q:'',kd:'101',vol:'0',pos:'0',intent:'',platform:'google',city:'Bakersfield,California,United States',query:'boots'}
 const el={},get=id=>el[id]??={value:fields[id]??'',dataset:{},showModal(){this.open=true},close(){this.open=false},click(){this.onclick?.()}}
 let download
 global.document={getElementById:get,createElement:()=>({click(){download=this.href}})}
 global.localStorage={getItem:()=>null,setItem(){}}
 const db=new Map()
 global.indexedDB={open(){const op={result:{transaction(name){
 if(!db.has(name))db.set(name,new Map())
 const rows=db.get(name),tx={objectStore:()=>({put:v=>rows.set(v.id,structuredClone(v)),getAll:()=>({result:[...rows.values()]}),get:k=>({result:rows.get(k)})})}
 queueMicrotask(()=>tx.oncomplete());return tx
 }}};queueMicrotask(()=>op.onsuccess());return op}}
 const real=fetch,calls=[]
 global.fetch=async(path,opts)=>{
 if(path==='/session')return Response.json({ready:true,signed:true})
 const x=JSON.parse(opts.body);calls.push(x)
 const total=x.kind==='paid'?2:x.domain==='alpha.example'?1003:5
 const items=Array.from({length:Math.min(x.n,total-x.offset)},(_,i)=>({
 keyword_data:{keyword:'term'+(x.offset+i),keyword_info:{search_volume:1500-i}},
 ranked_serp_element:{serp_item:{rank_group:2,url:'https://example.com/'}},
 title:'test',domain:'example.com',question:'test',year:2026,month:1,domain_from:'test.example'
 }))
 return Response.json({cost:x.approved,result:{total_count:total,items}})
 }
 await import('./public/app.js')
 get('search').onsubmit({preventDefault(){}})
 assert.equal(calls.length,0)
 const settle=async()=>{while(get('search').inert)await new Promise(resolve=>setImmediate(resolve))}
 get('approve').click();await settle()
 assert.equal(calls.length,4)
 assert.match(get('body').innerHTML,/Pull remaining keywords/)
 get('approve').click();await settle()
 assert.deepEqual(calls.slice(4).map(x=>[x.offset,x.n]),[[1,1000],[1001,2],[1,1],[1,4],[1,1]])
 assert.match(get('coverage').textContent,/1003 \/ 1003/)
 const timer=global.setTimeout
 global.setTimeout=()=>{}
 get('allcsv').click();global.setTimeout=timer
 const file=await (await real(download)).text()
 assert.equal(file.split('\r\n').length,1017)
 await get('rows').onclick({target:{dataset:{star:'0'}}})
 get('tabs').onclick({target:{dataset:{tab:'gaps'}}});get('scope').value='A only';get('scope').oninput()
 assert.match(get('page').textContent,/998 results/)
 get('saved').click();assert.match(get('page').textContent,/1 results/)
 get('archive').click();await get('body').onclick({target:{dataset:{load:'0'}}})
 assert.match(get('coverage').textContent,/1003 \/ 1003/)
 for(const mode of ['competitors','links','maps','ideas','ai','history','audit']){
 get('mode').value=mode;get('mode').onchange()
 get('search').onsubmit({preventDefault(){}});get('approve').click();await settle()
 assert.equal(calls.at(-1).kind,mode)
 }
 global.fetch=real
})
