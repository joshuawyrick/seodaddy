// PostgreSQL in deployments. SQLite exercises the same schema and queries in offline tests.
export async function database(testFile) {
 let pool,lite
 if(testFile){
  const {DatabaseSync}=await import('node:sqlite')
  lite=new DatabaseSync(testFile)
  lite.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA temp_store=FILE')
 }else{
  if(!process.env.DATABASE_URL)throw Error('Provision PostgreSQL and set DATABASE_URL')
  const {Pool}=await import('pg')
  pool=new Pool({connectionString:process.env.DATABASE_URL,max:6})
  pool.on('error',()=>console.error('PostgreSQL connection interrupted'))
 }
 const connect=client=>async(sql,params=[])=>{
  if(lite){const stmt=lite.prepare(sql);return stmt.all(...params)}
  let index=0
  return (await client.query(sql.replace(/\?/g,()=>'$'+(++index)),params)).rows
 }
 const query=connect(pool)
 query.engine=pool?'postgres':'sqlite'
 let tail=Promise.resolve()
 function transaction(fn){
  async function run(){
   const client=pool?await pool.connect():lite,q=connect(client)
   q.engine=query.engine
   try{
    await q('BEGIN')
    if(pool)await q('SELECT pg_advisory_xact_lock(7395216)')
    const result=await fn(q);await q('COMMIT');return result
   }catch(e){await q('ROLLBACK');throw e}finally{client.release?.()}
  }
  const op=tail.then(run);tail=op.catch(()=>{});return op
 }
 await transaction(async q=>{
  await q('CREATE TABLE IF NOT EXISTS sd_versions (version INTEGER PRIMARY KEY)')
  const steps=[
   [`CREATE TABLE IF NOT EXISTS sd_state (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, created BIGINT, status TEXT, fingerprint TEXT, body TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, rid TEXT, created BIGINT, kind TEXT, estimate BIGINT, actual BIGINT, outcome TEXT, provider TEXT)`,
    `CREATE TABLE IF NOT EXISTS entries (rid TEXT, channel TEXT, side TEXT, seq INTEGER, term TEXT, label TEXT, address TEXT, position_n INTEGER, vol BIGINT, difficulty REAL, intent TEXT, cpc REAL, clicks DOUBLE PRECISION, points INTEGER, movement TEXT, source TEXT, data TEXT, PRIMARY KEY(rid,channel,side,seq))`,
    `CREATE TABLE IF NOT EXISTS sd_sessions (id TEXT PRIMARY KEY, subject TEXT, expires BIGINT, body TEXT)`,
    `CREATE TABLE IF NOT EXISTS plans (id TEXT PRIMARY KEY, due BIGINT, body TEXT)`],
   ['CREATE INDEX IF NOT EXISTS sd_term ON entries(rid,channel,term,side)','CREATE INDEX IF NOT EXISTS sd_rank ON entries(rid,channel,vol)','CREATE INDEX IF NOT EXISTS sd_history ON entries(term,channel,rid)','CREATE INDEX IF NOT EXISTS sd_cost ON ledger(created)','CREATE INDEX IF NOT EXISTS sd_job ON reports(status,created)','CREATE INDEX IF NOT EXISTS sd_cache ON reports(fingerprint,created)','CREATE INDEX IF NOT EXISTS sd_ref ON entries(rid,channel,source,side)']
  ]
  for(const [i,step] of steps.entries())if(!(await q('SELECT version FROM sd_versions WHERE version=?',[i+1])).length){
   for(const s of step)await q(s)
   await q('INSERT INTO sd_versions VALUES (?)',[i+1])
  }
 })
 return {query,transaction,close:()=>pool?pool.end():lite.close()}
}
export async function get(q,k,initial=null){
 const [row]=await q('SELECT v FROM sd_state WHERE k=?',[k])
 return row?JSON.parse(row.v):initial
}
export const put=(q,k,v)=>q('INSERT INTO sd_state VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',[k,JSON.stringify(v)])
export async function read(q,id){
 const [r]=await q('SELECT body FROM reports WHERE id=?',[id]);if(!r)throw Error('Report unavailable')
 return JSON.parse(r.body)
}
export const write=(q,r)=>q('INSERT INTO reports VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,status=excluded.status',[r.id,r.created,r.status,r.key,JSON.stringify(r)])
