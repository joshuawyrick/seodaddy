import {randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {get,put} from './database.js'
const random=()=>randomBytes(32).toString('base64url')
const digest=v=>createHash('sha256').update(v).digest('hex')
const same=(a,b)=>timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)))
const cookie=(req,k)=>req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(k+'='))?.slice(k.length+1)||''
const device='__Host-sd-browser',session='__Host-sd'
const seconds=90*86400
const header=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age

export function authentication(db,env=process.env){
 const pin=env.APP_PIN||'',key=env.DEVICE_KEY||''
 const ready=/^[0-9]{4}$/.test(pin)&&/^[a-zA-Z0-9_-]{32,128}$/.test(key)
 // Rotating either secret invalidates old sessions and device enrollments.
 const tag=createHmac('sha256',key).update('SEODaddy/device/v1/'+pin).digest('hex')
 const subject=type=>'sd3:'+type+':'+tag
 async function known(req,name,type){
  if(!ready||!cookie(req,name))return false
  return !!(await db.query('SELECT id FROM sd_sessions WHERE id=? AND subject=? AND expires>?',[digest(cookie(req,name)),subject(type),Date.now()])).length
 }
 const paired=req=>known(req,device,'device')
 const owner=async req=>await paired(req)&&await known(req,session,'session')
 async function issue(q,type,age){
  const value=random()
  await q('INSERT INTO sd_sessions VALUES(?,?,?,?)',[digest(value),subject(type),Date.now()+age*1000,'{}'])
  return value
 }
 return {ready,owner,paired,
  async login(req,res,input){
   if(!ready)return {status:503,error:'Configure APP_PIN and DEVICE_KEY in server secrets first.'}
   const trusted=await paired(req),provided=String(input.deviceKey||'').trim()
   const master=same(provided,key)
   return db.transaction(async q=>{
    const now=Date.now()
    const invite=!trusted&&!master&&provided.length>=32&&(await q('SELECT id FROM sd_sessions WHERE id=? AND subject=? AND expires>?',[digest(provided),subject('invite'),now])).length
    if(!trusted&&!master&&!invite)return {status:401,error:'Check the device key and PIN.'}
    const locks=await get(q,'sd3-lock',{})
    if(locks.until>now)return {status:429,error:'Too many attempts. Try again in '+Math.ceil((locks.until-now)/60000)+' minutes.'}
    if(typeof input.pin!=='string'||!same(input.pin,pin)){
     const failures=(locks.until?0:locks.failures||0)+1,locked=failures>=5
     await put(q,'sd3-lock',{failures,until:locked?now+900000:0})
     return locked?{status:429,error:'Too many attempts. Try again in 15 minutes.'}:{status:401,error:'Check the device key and PIN.'}
    }
    await put(q,'sd3-lock',{})
    if(invite)await q('DELETE FROM sd_sessions WHERE id=?',[digest(provided)])
    await q('DELETE FROM sd_sessions WHERE expires<=? OR id IN (?,?)',[now,digest(cookie(req,session)),digest(cookie(req,device))])
    const browser=await issue(q,'device',365*86400),sid=await issue(q,'session',seconds)
    res.setHeader('Set-Cookie',[header(device,browser,365*86400),header(session,sid,seconds)])
    return {ok:true}
   })
  },
  async invite(){return {key:await issue(db.query,'invite',600)}},
  async logout(req,res,forget){
   const remove=[session,...(forget?[device]:[])]
   for(const name of remove)await db.query('DELETE FROM sd_sessions WHERE id=?',[digest(cookie(req,name))])
   res.setHeader('Set-Cookie',remove.map(name=>header(name,'',0)))
   return {ok:true}
  }
 }
}
