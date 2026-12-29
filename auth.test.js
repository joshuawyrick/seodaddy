import test from 'node:test'
import assert from 'node:assert/strict'
import {authentication} from './auth.js'
import {database} from './database.js'
import {createServer} from './server.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const pin='0'+String(Math.floor(Math.random()*1000)).padStart(3,'0')
const env={APP_PIN:pin}
test('PIN alone unlocks independent browser sessions',async t=>{
 const db=await database(':memory:'),auth=authentication(db,env)
 for(const bad of ['123','12345','ab12','1111 '])assert.equal(authentication(db,{...env,APP_PIN:bad}).ready,false)
 assert.equal(authentication(db,{}).ready,false)
 const server=createServer(db,{},auth)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>{server.close();db.close()})
 const host='127.0.0.1:'+server.address().port
 const post=(p,x={},cookie='',origin='https://'+host)=>fetch('http://'+host+'/'+p,{method:'POST',headers:{cookie,origin,'content-type':'application/json','x-seodaddy':'1'},body:JSON.stringify(x)})
 const cookies=r=>r.headers.getSetCookie().map(h=>h.split(';')[0]).join('; ')
 assert.equal((await post('dashboard')).status,401)
 assert.equal((await post('run')).status,401)
 assert.equal((await post('login',{pin},'','https://other.example')).status,403)
 const login=await post('login',{pin})
 assert.equal(login.status,200)
 assert.match(login.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/)
 const c=cookies(login),other=cookies(await post('login',{pin}))
 assert.notEqual(c,other)
 for(const cookie of [c,other])assert.equal((await post('dashboard',{},cookie)).status,200)
 assert.equal((await post('logout',{},c)).status,200)
 assert.equal((await post('dashboard',{},c)).status,401)
 assert.equal((await post('dashboard',{},other)).status,200)
 assert.equal(await authentication(db,{APP_PIN:'1'+pin.slice(1)}).owner({headers:{cookie:other}}),false)
})
test('Five failures lock the account across restarts, then expire',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sd-lock-')),file=join(dir,'test.sqlite')
 let db=await database(file),auth=authentication(db,env)
 const req={headers:{}},res={setHeader(){}}
 for(let i=1;i<=5;i++)assert.equal((await auth.login(req,res,{pin:'invalid'})).status,i===5?429:401)
 await db.close();db=await database(file);auth=authentication(db,env)
 assert.equal((await auth.login(req,res,{pin})).status,429)
 await db.query('UPDATE sd_state SET v=? WHERE k=?',[JSON.stringify({until:Date.now()-1}),'sd3-lock'])
 assert.equal((await auth.login(req,res,{pin})).ok,true)
 await db.close();rmSync(dir,{recursive:true})
})
