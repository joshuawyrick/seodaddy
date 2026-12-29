import {randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {get,put} from './database.js'
const random=()=>randomBytes(32).toString('base64url')
const digest=v=>createHash('sha256').update(v).digest('hex')
const same=(a,b)=>timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)))
const cookie=(req,k)=>req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(k+'='))?.slice(k.length+1)||''
const session='__Host-sd'
const seconds=90*86400
const header=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age

export function authentication(db,env=process.env){
 const pin=env.APP_PIN
 const ready=typeof pin==='string'&&/^[0-9]{4}$/.test(pin)
 // Bind sessions to the configured PIN without storing a PIN verifier or raw cookie.
 const id=token=>createHmac('sha256',token).update('SEODaddy/v4/'+pin).digest('hex')
 async function owner(req){
  const token=cookie(req,session)
  if(!ready||!token)return false
  return !!(await db.query("SELECT id FROM sd_sessions WHERE id=? AND subject='sd4-session' AND expires>?",[id(token),Date.now()])).length
 }
 return {ready,owner,
  async login(req,res,input){
   if(!ready)return {status:503,error:'Configure APP_PIN in server secrets first.'}
   return db.transaction(async q=>{
    const now=Date.now()
    const locks=await get(q,'sd3-lock',{})
    if(locks.until>now)return {status:429,error:'Too many attempts. Try again in '+Math.ceil((locks.until-now)/60000)+' minutes.'}
    if(typeof input.pin!=='string'||!same(input.pin,pin)){
     const failures=(locks.until?0:locks.failures||0)+1,locked=failures>=5
     await put(q,'sd3-lock',{failures,until:locked?now+900000:0})
     return locked?{status:429,error:'Too many attempts. Try again in 15 minutes.'}:{status:401,error:'Incorrect PIN.'}
    }
    await put(q,'sd3-lock',{})
    await q('DELETE FROM sd_sessions WHERE expires<=? OR id=?',[now,id(cookie(req,session))])
    const token=random()
    await q('INSERT INTO sd_sessions VALUES(?,?,?,?)',[id(token),'sd4-session',now+seconds*1000,'{}'])
    res.setHeader('Set-Cookie',header(session,token,seconds))
    return {ok:true}
   })
  },
  async logout(req,res){
   await db.query('DELETE FROM sd_sessions WHERE id=?',[id(cookie(req,session))])
   res.setHeader('Set-Cookie',header(session,'',0))
   return {ok:true}
  }
 }
}
