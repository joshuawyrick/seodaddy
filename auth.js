import {randomBytes,createHash} from 'node:crypto'
const random=()=>randomBytes(32).toString('base64url')
const digest=v=>createHash('sha256').update(v).digest('hex')
const cookie=(req,k)=>req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(k+'='))?.slice(k.length+1)||''
export function authentication(db,env=process.env){
 const {REPL_ID,OWNER_REPLIT_ID,APP_ORIGIN}=env
 const ready=!!(REPL_ID&&OWNER_REPLIT_ID&&/^https:\/\/[a-zA-Z0-9.-]+$/.test(APP_ORIGIN))
 const q=db.query,redirect=APP_ORIGIN+'/api/callback'
 let conf
 async function client(){
  const lib=await import('openid-client')
  conf??=await lib.discovery(new URL('https://replit.com/oidc'),REPL_ID)
  return [lib,conf]
 }
 async function create(res,name,sub,seconds,data={}){
  const token=random()
  await q('DELETE FROM sd_sessions WHERE expires<?',[Date.now()])
  await q('INSERT INTO sd_sessions VALUES(?,?,?,?)',[digest(token),sub,Date.now()+seconds*1000,JSON.stringify(data)])
  res.setHeader('Set-Cookie',name+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+seconds)
 }
 return {ready,async owner(req){
  if(!ready||OWNER_REPLIT_ID==='pending'||req.headers.host!==new URL(APP_ORIGIN).host)return false
  const [s]=await q('SELECT subject FROM sd_sessions WHERE id=? AND expires>?',[digest(cookie(req,'__Host-sd')),Date.now()])
  return !!s&&s.subject===OWNER_REPLIT_ID
 },async handle(path,req,res){
  if(!ready||OWNER_REPLIT_ID==='pending'||req.headers.host!==new URL(APP_ORIGIN).host)throw Error('Set APP_ORIGIN, OWNER_REPLIT_ID and REPL_ID for this deployment.')
  const jump=to=>{res.writeHead(302,{Location:to});res.end()}
  if(path==='/logout'){
   await q('DELETE FROM sd_sessions WHERE id=?',[digest(cookie(req,'__Host-sd'))])
   res.setHeader('Set-Cookie','__Host-sd=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0')
   res.end('{}');return
  }
  const [lib,config]=await client()
  if(path==='/login'){
   const verifier=lib.randomPKCECodeVerifier(),state=lib.randomState(),nonce=lib.randomNonce()
   await create(res,'__Host-flow','pending',600,{verifier,state,nonce})
   return jump(lib.buildAuthorizationUrl(config,{scope:'openid profile',redirect_uri:redirect,response_type:'code',state,nonce,code_challenge_method:'S256',code_challenge:await lib.calculatePKCECodeChallenge(verifier)}).href)
  }
  const [flow]=await q("DELETE FROM sd_sessions WHERE id=? AND subject='pending' AND expires>? RETURNING body",[digest(cookie(req,'__Host-flow')),Date.now()])
  if(!flow)throw Error('Sign-in expired.')
  const {verifier,state,nonce}=JSON.parse(flow.body)
  const token=await lib.authorizationCodeGrant(config,new URL(req.url,APP_ORIGIN),{pkceCodeVerifier:verifier,expectedState:state,expectedNonce:nonce,idTokenExpected:true})
  if(token.claims()?.sub!==OWNER_REPLIT_ID){res.writeHead(403);return res.end('Owner access only.')}
  await create(res,'__Host-sd',OWNER_REPLIT_ID,90*86400)
  jump('/')
 }}
}
