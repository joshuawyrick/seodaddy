import http from 'node:http'
import {readFileSync} from 'node:fs'
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {request,price} from './public/engine.js'
const files=Object.fromEntries(Object.entries({'/':'text/html','/app.js':'text/javascript','/engine.js':'text/javascript','/style.css':'text/css','/logo.webp':'image/webp'}).map(([p,m])=>[p,[m,readFileSync(new URL('./public'+(p==='/'?'/index.html':p),import.meta.url))]]))
const {APP_PASSWORD:pass,DATAFORSEO_LOGIN:user,DATAFORSEO_PASSWORD:secret}=process.env
const ready=!!(pass?.length>=16&&user&&secret)
const mac=v=>createHmac('sha256',pass||'disabled').update('SEODaddy session '+v).digest('hex')
const same=(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
const attempts=new Map()
let active=0
function valid(req){
 const [when,nonce,sig]=(req.headers.cookie?.match(/(?:^|; *)sd=([^;]+)/)?.[1]||'').split('.')
 return Number(when)>Date.now()&&/^[a-f0-9]{64}$/.test(sig)&&same(sig,mac(when+'.'+nonce))
}
export const server=http.createServer(async(req,res)=>{
 const path=req.url.split('?')[0]
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'self' https://replit.com https://*.replit.com; base-uri 'none'; object-src 'none'; form-action 'self'")
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 function send(data,status=200){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 try{
 if(req.method==='GET'&&Object.hasOwn(files,path)){const [m,b]=files[path];res.writeHead(200,{'Content-Type':m+'; charset=utf-8'});return res.end(b)}
 if(req.method==='GET'&&path==='/session')return send({ready,signed:ready&&valid(req)})
 if(!ready)return send({error:'Set the three required Replit Secrets and restart.'},503)
 if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['x-seodaddy']!=='1'||req.headers['sec-fetch-site']==='cross-site')return send({},403)
 let raw=''
 for await(const chunk of req){raw+=chunk;if(raw.length>8192)return send({},413)}
 const x=JSON.parse(raw)
 const cookie=(value,ttl)=>res.setHeader('Set-Cookie','sd='+value+'; HttpOnly; Path=/; SameSite=Strict; Max-Age='+ttl+(/^localhost(:|$)|^127\.0\.0\.1(:|$)/.test(req.headers.host)?'':'; Secure'))
 if(path==='/login'){
 const ip=req.socket.remoteAddress,now=Date.now()
 let recent=(attempts.get(ip)||[]).filter(t=>now-t<60000)
 if(recent.length>=8)return send({error:'Too many attempts. Wait one minute.'},429)
 if(typeof x.password!=='string'||!same(mac(x.password),mac(pass))){attempts.set(ip,[...recent,now]);return send({error:'Incorrect app password.'},401)}
 const token=(now+30*86400000)+'.'+randomBytes(16).toString('hex')
 cookie(token+'.'+mac(token),2592000);return send({ok:true})
 }
 if(path==='/logout'){cookie('',0);return send({ok:true})}
 if(!valid(req))return send({error:'Sign in first.'},401)
 if(path!=='/run')return send({},404)
 const [route,body]=request(x)
 if(x.approved!==price(x.kind,x.n))return send({error:'Review current pricing first.'},409)
 if(active>=3)return send({error:'Three lookups are running. Please wait.'},429)
 active++
 try{
 const upstream=await fetch('https://api.dataforseo.com/v3/'+route,{method:'POST',redirect:'error',signal:AbortSignal.timeout(125000),headers:{Authorization:'Basic '+Buffer.from(user+':'+secret).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify([body])})
 if(!upstream.ok)return send({error:'DataForSEO HTTP '+upstream.status+'. Verify credentials, endpoint access and balance.'},502)
 const data=await upstream.json(),task=data.tasks?.[0],cost=Math.round((data.cost??task?.cost??0)*1e6)
 if(data.status_code!==20000||task?.status_code!==20000)return send({cost,error:'DataForSEO '+(task?.status_code||data.status_code)+' · '+(task?.status_message||data.status_message)},422)
 send({cost,id:task.id,result:task.result?.[0]||{}})
 }catch{send({error:'Provider response interrupted. Check your DataForSEO ledger before retrying. Charges may apply.'},502)}finally{active--}
 }catch(e){send({error:e instanceof SyntaxError?'Invalid input.':e.message},400)}
})
if(process.env.NODE_ENV!=='test')server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('SEODaddy listening. Secrets configured:',ready))
