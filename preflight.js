import {authentication} from './auth.js'
import {access} from 'node:fs/promises'
const required=['APP_PIN','DEVICE_KEY','DATABASE_URL','DATAFORSEO_LOGIN','DATAFORSEO_PASSWORD']
const missing=required.filter(k=>!process.env[k])
if(missing.length)throw Error('Configure '+missing.join(', '))
if(!authentication({query:null}).ready)throw Error('Set APP_PIN to four digits and DEVICE_KEY to 32–128 random URL-safe characters.')
for(const p of ['public/logo.webp','public/index.html','public/app.js','public/style.css'])await access(p)
await import('pg')
console.log('Secrets and static files verified. No SEO requests made.')
await import('./postgres-check.js')
