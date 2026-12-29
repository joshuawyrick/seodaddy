import {authentication} from './auth.js'
import {access} from 'node:fs/promises'
const required=['OWNER_REPLIT_ID','REPL_ID','APP_ORIGIN','DATABASE_URL','DATAFORSEO_LOGIN','DATAFORSEO_PASSWORD']
const missing=required.filter(k=>!process.env[k])
if(missing.length)throw Error('Configure '+missing.join(', '))
if(!authentication({query:null}).ready)throw Error('APP_ORIGIN must be one exact https origin, no trailing slash.')
if(process.env.OWNER_REPLIT_ID==='pending')throw Error('Set the verified account subject.')
for(const p of ['public/logo.webp','public/index.html','public/app.js','public/style.css'])await access(p)
await import('pg')
const oidc=await import('openid-client')
const config=await oidc.discovery(new URL('https://replit.com/oidc'),process.env.REPL_ID)
if(!config.serverMetadata().authorization_endpoint)throw Error('Check Replit Auth discovery')
console.log('Secrets present, deployment origin parsed, OIDC discovery completed. No API spending.')
await import('./postgres-check.js')
