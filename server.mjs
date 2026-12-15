// TecnoHN Cloud Etapa 4: exclusively synthetic data, two approved tenants.
// No access to production applications, databases, APIs or credentials.
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const {Pool}=pg;
const org=process.env.F8_ORG;
if(!['etapaqatres','etapaqacuatro'].includes(org))throw Error('E4_FIXTURE_SCOPE');
if(!process.env.DATABASE_URL)throw Error('E4_FIXTURE_DB_REQUIRED');
const url=new URL(process.env.DATABASE_URL);
if(url.protocol!=='postgresql:'||url.hostname!=='db'||url.port!=='5432'||url.username!=='app'||url.pathname!=='/app'||!url.password)throw Error('E4_FIXTURE_DB_IDENTITY');
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:3000,idleTimeoutMillis:5000});
const boot=randomUUID();
async function init(){
 await pool.query('CREATE TABLE IF NOT EXISTS etapa4_proof (id INTEGER PRIMARY KEY CHECK(id=1), org TEXT NOT NULL, proof UUID NOT NULL, hits BIGINT NOT NULL DEFAULT 0)');
 await pool.query('INSERT INTO etapa4_proof(id,org,proof) VALUES(1,$1,$2) ON CONFLICT(id) DO NOTHING',[org,randomUUID()]);
 const {rows}=await pool.query('SELECT org,proof,hits FROM etapa4_proof WHERE id=1');
 if(rows.length!==1||rows[0].org!==org)throw Error('E4_FIXTURE_TENANT_DRIFT');
 return rows[0];
}
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json');
 const send=(code,body)=>{res.writeHead(code);res.end(JSON.stringify(body))};
 if(req.method!=='GET'||!['/','/health','/proof'].includes(req.url))return send(404,{ok:false});
 try{
  let row=await init();
  if(req.url==='/proof'){
   const r=await pool.query('UPDATE etapa4_proof SET hits=hits+1 WHERE id=1 AND org=$1 RETURNING org,proof,hits',[org]);
   if(r.rows.length!==1)throw Error('E4_FIXTURE_TENANT_DRIFT');row=r.rows[0];
  }
  const info=(await pool.query('SELECT current_database() AS db, current_user AS role, pg_database_size(current_database())::text AS bytes')).rows[0];
  if(info.db!=='app'||info.role!=='app')throw Error('E4_FIXTURE_DB_IDENTITY');
  send(200,{ok:true,revisionMarker:'ETAPA5_VERSION_B',org,proof:row.proof,hits:Number(row.hits),boot,db:info.db,role:info.role,bytes:Number(info.bytes)});
 }catch{send(503,{ok:false,code:'E4_FIXTURE_DB_UNAVAILABLE'})}
});
server.listen(3000,'0.0.0.0');
const stop=()=>server.close(()=>pool.end().finally(()=>process.exit(0)));
process.on('SIGTERM',stop);process.on('SIGINT',stop);
