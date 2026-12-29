import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {authentication} from './auth.js'
import {database} from './database.js'
import {createServer} from './server.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const key=randomBytes(32).toString('base64url')
const pin='0'+String(Math.floor(Math.random()*1000)).padStart(3,'0')
const env={APP_PIN:pin,DEVICE_KEY:key}
test('Four digits, browser enrollment, session, lock, single-use invite and revoke',async t=>{
 const db=await database(':memory:'),auth=authentication(db,env)
 for(const bad of ['123','12345','ab12','1111 '])assert.equal(authentication(db,{...env,APP_PIN:bad}).ready,false)
 assert.equal(authentication(db,{APP_PIN:pin}).ready,false)
 const server=createServer(db,{},auth)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>{server.close();db.close()})
 const host='127.0.0.1:'+server.address().port
 const post=(p,x={},cookie='',origin='https://'+host)=>fetch('http://'+host+'/'+p,{method:'POST',headers:{cookie,origin,'content-type':'application/json','x-seodaddy':'1'},body:JSON.stringify(x)})
 const cookies=r=>r.headers.getSetCookie().map(h=>h.split(';')[0]).join('; ')
 assert.equal((await post('login',{pin})).status,401)
 assert.equal((await post('login',{pin,deviceKey:key},'','https://other.example')).status,403)
 const login=await post('login',{pin,deviceKey:key})
 assert.equal(login.status,200)
 assert.match(login.headers.get('set-cookie'),/HttpOnly; Secure/)
 const c=cookies(login),device=c.split('; ')[0]
 assert.equal((await post('dashboard',{},c)).status,200)
 assert.equal((await post('dashboard',{},device)).status,401)
 const invite=await (await post('pair',{},c)).json()
 assert.equal((await post('login',{pin,deviceKey:invite.key})).status,200)
 assert.equal((await post('login',{pin,deviceKey:invite.key})).status,401)
 assert.equal((await post('logout',{},c)).status,200)
 assert.equal((await post('dashboard',{},c)).status,401)
 const relogin=await post('login',{pin},device)
 assert.equal(relogin.status,200)
 const next=cookies(relogin)
 assert.equal(await authentication(db,{...env,DEVICE_KEY:key+'a'}).owner({headers:{cookie:next}}),false)
 await post('logout',{forget:true},next)
 assert.equal((await post('login',{pin},next)).status,401)
})
test('Five failures lock the account across restarts, then expire',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sd-lock-')),file=join(dir,'test.sqlite')
 let db=await database(file),auth=authentication(db,env)
 const req={headers:{}},res={setHeader(){}}
 for(let i=1;i<=5;i++)assert.equal((await auth.login(req,res,{deviceKey:key,pin:'invalid'})).status,i===5?429:401)
 await db.close();db=await database(file);auth=authentication(db,env)
 assert.equal((await auth.login(req,res,{deviceKey:key,pin})).status,429)
 await db.query('UPDATE sd_state SET v=? WHERE k=?',[JSON.stringify({until:Date.now()-1}),'sd3-lock'])
 assert.equal((await auth.login(req,res,{deviceKey:key,pin})).ok,true)
 await db.close();rmSync(dir,{recursive:true})
})
