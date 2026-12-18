import http from 'node:http'
import {verify,createPublicKey,randomBytes,randomInt,createHash,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {Pool} from 'pg'
import {fresh,clock,action} from './rules.mjs'
const origin='https://paulo60650.github.io'
const sessionLife=30*86400000
const token=()=>randomBytes(32).toString('hex')
const digest=x=>createHash('sha256').update(x).digest('hex')
const valid=/^[A-Za-z0-9_-]{3,20}$/
const limits=new Map(),waiting=new Map()
class Notice extends Error {}
function reject(s){throw new Notice(s)}
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL missing')
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:3,idleTimeoutMillis:15000,connectionTimeoutMillis:15000})
pool.on('error',()=>console.error('PostgreSQL connection interrupted'))
const sql=async(q,...v)=>(await pool.query(q,v)).rows
// Static DDL in one round trip on cold starts.
const schema=[]
schema.push(`CREATE TABLE IF NOT EXISTS chess_members(
 login text primary key, nick text unique not null, salt text not null, pass bytea not null, current_game text)`)
schema.push('CREATE TABLE IF NOT EXISTS chess_tokens(id text primary key,nick text not null,expires bigint not null)')
schema.push('CREATE TABLE IF NOT EXISTS chess_games(id text primary key,state jsonb not null)')
function throttle(k,max){
 const now=Date.now(),bucket=limits.get(k)
 if(!bucket||bucket.end<now)limits.set(k,{count:1,end:now+60000})
 else if(++bucket.count>max)reject('Trop de requêtes. Réessaie dans une minute.')
}
setInterval(()=>{for(const [k,v] of limits)if(v.end<Date.now())limits.delete(k)},60000).unref()
// One rated game per Glicko-2 period, tau=0.5. Both ratings use the pre-game values.
const debut={r:1500,d:350,s:0.06,count:0}
function glicko(p,games){
 const scale=173.7178,mu=(p.r-1500)/scale,phi=p.d/scale
 let sum=0,precision=0
 for(const [opponent,score] of games){
  const k=1/Math.sqrt(1+3*(opponent.d/scale/Math.PI)**2)
  const E=1/(1+Math.exp(k*((opponent.r-1500)/scale-mu)))
  sum+=k*(score-E);precision+=k*k*E*(1-E)
 }
 const v=1/Math.max(precision,1e-12),delta=sum*v,a=Math.log(p.s*p.s),tau=.5
 const f=x=>Math.exp(x)*(delta**2-phi**2-v-Math.exp(x))/(2*(phi**2+v+Math.exp(x))**2)-(x-a)/tau**2
 let A=a,B=a-tau
 if(delta**2>phi**2+v)B=Math.log(delta**2-phi**2-v)
 else while(f(B)<0)B-=tau
 let fa=f(A),fb=f(B)
 for(let j=0;j<90&&Math.abs(B-A)>1e-7;j++){
  const C=A+(A-B)*fa/(fb-fa),fc=f(C)
  if(fc*fb<=0){A=B;fa=fb}else fa/=2
  B=C;fb=fc
 }
 const s=Math.exp(A/2),D=1/Math.sqrt(1/(phi**2+s*s)+precision)
 return {r:1500+scale*(mu+D*D*sum),d:Math.min(350,scale*D),s,count:p.count+games.length}
}
function outcome(result){
 if(result.startsWith('Nulle'))return .5
 return result.includes('Blancs')!==result.includes('abandonnent')?1:0
}
schema.push("ALTER TABLE chess_members ADD COLUMN IF NOT EXISTS rating jsonb, ADD COLUMN IF NOT EXISTS avatar integer NOT NULL DEFAULT 0")
schema.push("CREATE INDEX IF NOT EXISTS chess_players_idx ON chess_games USING gin ((state->'players'))")
schema.push(`ALTER TABLE chess_members ADD COLUMN IF NOT EXISTS bands jsonb NOT NULL DEFAULT '{}'::jsonb`)
schema.push(`CREATE TABLE IF NOT EXISTS chess_links (sender text NOT NULL,recipient text NOT NULL,accepted boolean DEFAULT false,PRIMARY KEY(sender,recipient))`)
const present=new Map(),chat=new Map()
const category=g=>!g.t?'Libre':g.t*60+40*g.inc<180?'Bullet':g.t*60+40*g.inc<480?'Blitz':'Rapide'
schema.push(`ALTER TABLE chess_members ADD COLUMN IF NOT EXISTS owner boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS prefs jsonb NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS country text DEFAULT '',
 ADD COLUMN IF NOT EXISTS emblem text DEFAULT '', ADD COLUMN IF NOT EXISTS mail text, ADD COLUMN IF NOT EXISTS verified boolean DEFAULT false,
 ADD COLUMN IF NOT EXISTS google text UNIQUE, ADD COLUMN IF NOT EXISTS rescue text, ADD COLUMN IF NOT EXISTS code text,
 ADD COLUMN IF NOT EXISTS deadline bigint, ADD COLUMN IF NOT EXISTS purpose text`)
schema.push(`CREATE TABLE IF NOT EXISTS c960_install (id integer primary key)`)
schema.push(`WITH first_run AS (INSERT INTO c960_install VALUES (32) ON CONFLICT DO NOTHING RETURNING id)
 UPDATE chess_members SET owner=true WHERE login='polo' AND EXISTS (SELECT 1 FROM first_run)`)
schema.push(`CREATE TABLE IF NOT EXISTS c960_blocks (who text,other text,PRIMARY KEY(who,other))`)
schema.push(`CREATE TABLE IF NOT EXISTS c960_flags (id serial PRIMARY KEY,author text,subject text,reason text,created bigint,closed boolean DEFAULT false)`)
schema.push(`CREATE TABLE IF NOT EXISTS c960_traffic (day date PRIMARY KEY,visits int DEFAULT 0)`)
schema.push(`CREATE TABLE IF NOT EXISTS c960_backups(day date PRIMARY KEY,data jsonb)`)
await pool.query(schema.join(';\n'))
console.log((await sql('SELECT 1 FROM chess_members WHERE owner LIMIT 1')).length?'Dashboard assigned':'Dashboard disabled')
const active=new Map(),blocked=new Map(),config={google:process.env.GOOGLE_CLIENT_ID||'',email:!!(process.env.RESEND_API_KEY&&process.env.MAIL_FROM)}
const today=()=>Math.floor(Date.now()/86400000)
const dailyN=()=> (today()*137+17)%960
const banned=(n,m)=>blocked.get(n)?.has(m)||blocked.get(m)?.has(n)
async function blocks(){
 const all=await sql('SELECT * FROM c960_blocks')
 blocked.clear()
 for(const {who,other} of all){if(!blocked.has(who))blocked.set(who,new Set());blocked.get(who).add(other)}
}
await blocks()
let lastCopy=''
async function snapshot(){
 const day=new Date().toISOString().slice(0,10)
 if(day===lastCopy)return
 await sql(`INSERT INTO c960_backups SELECT current_date,jsonb_build_object(
 'members',(SELECT jsonb_agg(to_jsonb(m)-'code'-'rescue'-'deadline'-'purpose') FROM chess_members m),
 'games',(SELECT jsonb_agg(to_jsonb(g)) FROM chess_games g),
 'friends',(SELECT jsonb_agg(to_jsonb(f)) FROM chess_links f),
 'blocks',(SELECT jsonb_agg(to_jsonb(b)) FROM c960_blocks b),
 'flags',(SELECT jsonb_agg(to_jsonb(r)) FROM c960_flags r),
 'traffic',(SELECT jsonb_agg(to_jsonb(t)) FROM c960_traffic t))
 WHERE NOT EXISTS (SELECT 1 FROM c960_backups WHERE day=current_date) ON CONFLICT DO NOTHING`)
 await sql('DELETE FROM c960_backups WHERE day<current_date-2')
 lastCopy=day
}
snapshot().catch(()=>console.error('Snapshot unavailable'))
setInterval(()=>snapshot().catch(()=>console.error('Snapshot unavailable')),3600000).unref()
async function tx(fn){
 const db=await pool.connect()
 try{await db.query('BEGIN');await fn(db);await db.query('COMMIT')}
 catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
}
async function prove(n,p){
 throttle('prove'+n,8)
 const [m]=await sql('SELECT * FROM chess_members WHERE nick=$1',n)
 if(typeof p!=='string'||p.length>128||!timingSafeEqual(m.pass,await promisify(scrypt)(p,m.salt,64)))reject('Mot de passe incorrect')
 return m
}
async function mailCode(m,purpose){
 if(!config.email)reject('Envoi par e-mail indisponible. Utilise ton code de secours.')
 if(!m?.mail||purpose==='recover'&&!m.verified)return
 const value=randomBytes(12).toString('hex')
 await sql('UPDATE chess_members SET code=$1,deadline=$2,purpose=$3 WHERE nick=$4',digest(value),Date.now()+900000,purpose,m.nick)
 fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MAIL_FROM,to:[m.mail],subject:'Cavalier 960 · '+(purpose==='verify'?'Validation':'Récupération'),text:'Ton code pour '+m.nick+' est '+value+'. Il expire dans 15 minutes. Ne le partage pas.'}),signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)console.error('Mail rejected')}).catch(()=>console.error('Mail unavailable'))
}
let keys=[],keyTime=0
async function googleId(value){
 if(!config.google||typeof value!=='string')reject('Google indisponible')
 try{
 const [h,d,s]=value.split('.'),header=JSON.parse(Buffer.from(h,'base64url')),payload=JSON.parse(Buffer.from(d,'base64url'))
 if(Date.now()>keyTime){
 const response=await fetch('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(5000)})
 keys=(await response.json()).keys;keyTime=Date.now()+1800000
 }
 const key=keys.find(k=>k.kid===header.kid)
 if(header.alg==='RS256'&&key&&payload.sub&&payload.aud===config.google&&['https://accounts.google.com','accounts.google.com'].includes(payload.iss)&&payload.exp>Date.now()/1000&&verify('RSA-SHA256',Buffer.from(h+'.'+d),createPublicKey({key,format:'jwk'}),Buffer.from(s,'base64url')))return payload.sub
 }catch{}
 reject('Identité Google invalide')
}
async function issue(n,ip){
 const secret=token()
 await sql('DELETE FROM chess_tokens WHERE expires<$1',Date.now())
 await sql('INSERT INTO chess_tokens VALUES ($1,$2,$3)',digest(secret),n,Date.now()+sessionLife)
 return {...await request({a:'state'},secret,ip),session:secret}
}
async function public32(b,ip){
 const {a}=b
 if(a==='capabilities')return config
 if(a==='visit'){
 throttle('visit'+ip,90)
 await sql('INSERT INTO c960_traffic VALUES(current_date,1) ON CONFLICT(day) DO UPDATE SET visits=c960_traffic.visits+1')
 return config
 }
 if(a==='googleLogin'){
 throttle('ga'+ip,12)
 const [m]=await sql('SELECT nick FROM chess_members WHERE google=$1',await googleId(b.credential))
 if(!m)reject('Associe d’abord Google depuis ton compte Cavalier 960.')
 return issue(m.nick,ip)
 }
 if(a==='recover'||a==='replace'){
 throttle('recovery'+ip,10)
 if(typeof b.n!=='string'||!valid.test(b.n))reject('Pseudo invalide')
 const [m]=await sql('SELECT * FROM chess_members WHERE login=$1',b.n.toLowerCase())
 if(a==='recover'){
 throttle('letter'+b.n.toLowerCase(),2)
 await mailCode(m,'recover');return {ok:true}
 }
 const hash=digest(String(b.code||'').trim())
 if(!m||!(m.rescue===hash||m.code===hash&&m.purpose==='recover'&&Number(m.deadline)>Date.now()))reject('Code expiré ou incorrect')
 if(typeof b.p!=='string'||b.p.length<8||b.p.length>128)reject('Mot de passe invalide')
 const salt=token(),pass=await promisify(scrypt)(b.p,salt,64)
 await tx(async db=>{
 await db.query('UPDATE chess_members SET salt=$1,pass=$2,rescue=NULL,code=NULL WHERE nick=$3',[salt,pass,m.nick])
 await db.query('DELETE FROM chess_tokens WHERE nick=$1',[m.nick])
 })
 return {ok:true}
 }
 if(a==='world'){
 throttle('world'+ip,40)
 const mastery=await sql(`SELECT player,count(DISTINCT state->>'n')::int AS score FROM chess_games CROSS JOIN LATERAL jsonb_array_elements_text(state->'players') AS p(player) WHERE state->>'result'<>'' AND state->>'rated'='true' AND jsonb_array_length(state->'moves')>=10 AND player NOT LIKE 'deleted:%' GROUP BY player ORDER BY score DESC,player LIMIT 100`)
 const games=await sql(`SELECT state->'players' AS players,state->>'result' AS result FROM chess_games WHERE state->>'daily'=$1 AND state->>'result'<>'' ORDER BY state->'finished'`,String(today()))
 const table=new Map(),seen=new Set()
 for(const x of games){
 if(x.players.some(n=>n.startsWith('deleted:')))continue
 const key=[...x.players].sort().join(':')
 if(seen.has(key))continue
 seen.add(key)
 x.players.forEach((n,i)=>{const s=outcome(x.result);table.set(n,(table.get(n)||0)+(i?1-s:s))})
 }
 return {mastery,daily:[...table].sort((a,b)=>b[1]-a[1]).slice(0,100),n:dailyN()}
 }
}
const validCode=(m,b)=>m.code===digest(String(b.code||'').trim())&&m.purpose==='verify'&&Number(m.deadline)>Date.now()
async function private32(n,b,current){
 const {a}=b
 if(!['desk','sync32','identity','safety','verifyMail','linkGoogle','block','report','admin','resolve','erase'].includes(a))return
 const [m]=await sql('SELECT * FROM chess_members WHERE nick=$1',n)
 if(a==='desk')return {nick:n,owner:m.owner,country:m.country,emblem:m.emblem,avatar:m.avatar,mail:m.mail,verified:m.verified,linked:!!m.google,backup:!!m.rescue,prefs:m.prefs,blocked:[...(blocked.get(n)||[])],...config}
 if(a==='sync32'){
 const p=b.data
 if(!p||typeof p!=='object'||Array.isArray(p)||JSON.stringify(p).length>110000||!Array.isArray(p.done)||p.done.some(x=>!Number.isInteger(x)||x<0||x>959))reject('Données de progression invalides')
 const merged={...p,done:[...new Set([...(m.prefs?.done||[]),...p.done])],updated:Date.now()}
 if(m.prefs.updated&&b.version!==m.prefs.updated)reject('Une version plus récente existe. Récupère-la avant de synchroniser.')
 await sql('UPDATE chess_members SET prefs=$1 WHERE nick=$2',merged,n);return {updated:merged.updated}
 }
 if(a==='identity'){
 if(!/^(?:[A-Z]{2})?$/.test(b.country)||!['','🦊','🐺','🐯','🦉','🐉','🦁','🦅','🐼','🚀','🌙','⚡','🎯'].includes(b.emblem))reject('Profil invalide')
 await sql('UPDATE chess_members SET country=$1,emblem=$2 WHERE nick=$3',b.country,b.emblem,n);return {ok:true}
 }
 if(a==='safety'||a==='linkGoogle'||a==='erase'){
 await prove(n,b.p)
 if(a==='safety'){
 const code=randomBytes(16).toString('hex')
 if(b.op==='rescue'){await sql('UPDATE chess_members SET rescue=$1 WHERE nick=$2',digest(code),n);return {code}}
 if(typeof b.mail!=='string'||b.mail.length>254||b.mail&&!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(b.mail))reject('Adresse e-mail invalide')
 const mail=b.mail.toLowerCase()||null
 await sql('UPDATE chess_members SET mail=$1,verified=false,code=NULL WHERE nick=$2',mail,n)
 if(mail&&config.email)await mailCode({mail,nick:n},'verify')
 return {ok:true,delivery:!!mail&&config.email}
 }
 if(a==='linkGoogle'){
 const sub=b.unlink?null:await googleId(b.credential)
 await sql('UPDATE chess_members SET google=$1 WHERE nick=$2',sub,n);return {ok:true}
 }
 if(current&&!current.result||b.confirm!==n)reject('Termine tes parties et confirme le pseudo exact.')
 const alias='deleted:'+token().slice(0,12)
 await tx(async db=>{
 for(const q of ['DELETE FROM chess_tokens WHERE nick=$1','DELETE FROM chess_links WHERE sender=$1 OR recipient=$1','DELETE FROM c960_blocks WHERE who=$1 OR other=$1','DELETE FROM c960_flags WHERE author=$1 OR subject=$1','DELETE FROM chess_members WHERE nick=$1'])await db.query(q,[n])
 await db.query(`UPDATE chess_games SET state=jsonb_set(state-'faces','{players}',CASE WHEN state->'players'->>0=$1 THEN jsonb_build_array($2::text,state->'players'->>1) ELSE jsonb_build_array(state->'players'->>0,$2::text) END) WHERE state->'players' @> jsonb_build_array($1::text)`,[n,alias])
 const copies=await db.query('SELECT day::text,data FROM c960_backups FOR UPDATE')
 for(const copy of copies.rows){
 const z=copy.data
 z.members=z.members?.filter(x=>x.nick!==n)||[]
 z.friends=z.friends?.filter(x=>x.sender!==n&&x.recipient!==n)||[]
 z.blocks=z.blocks?.filter(x=>x.who!==n&&x.other!==n)||[]
 z.flags=z.flags?.filter(x=>x.author!==n&&x.subject!==n)||[]
 for(const x of z.games||[])if(x.state.players.includes(n)){x.state.players=x.state.players.map(p=>p===n?alias:p);delete x.state.faces}
 await db.query('UPDATE c960_backups SET data=$1 WHERE day=$2',[z,copy.day])
 }
 })
 await blocks();present.delete(n);active.delete(n);waiting.delete(n)
 return {ok:true,guest:true}
 }
 if(a==='verifyMail'){
 if(!validCode(m,b))reject('Code invalide')
 await sql('UPDATE chess_members SET verified=true,code=NULL WHERE nick=$1',n);return {ok:true}
 }
 if(a==='block'||a==='report'){
 throttle('safe'+n,12)
 if(typeof b.to!=='string'||!valid.test(b.to))reject('Pseudo invalide')
 const [r]=await sql('SELECT nick FROM chess_members WHERE login=$1',b.to.toLowerCase())
 if(!r||r.nick===n)reject('Pseudo introuvable')
 if(a==='report'){
 const reason=String(b.reason||'').trim().slice(0,320)
 if(!reason)reject('Précise le motif.')
 await sql('INSERT INTO c960_flags(author,subject,reason,created) VALUES($1,$2,$3,$4)',n,r.nick,reason,Date.now())
 }else{
 if(b.undo)await sql('DELETE FROM c960_blocks WHERE who=$1 AND other=$2',n,r.nick)
 else{
 await sql('INSERT INTO c960_blocks VALUES($1,$2) ON CONFLICT DO NOTHING',n,r.nick)
 await sql('DELETE FROM chess_links WHERE sender=$1 AND recipient=$2 OR sender=$2 AND recipient=$1',n,r.nick)
 }
 await blocks()
 }
 return {ok:true}
 }
 if(!m.owner)reject('Accès réservé')
 if(a==='resolve'){await sql('UPDATE c960_flags SET closed=true WHERE id=$1',b.id);return {ok:true}}
 const [counts]=await sql(`SELECT (SELECT count(*) FROM chess_members) AS members,count(*) AS games,count(*) FILTER(WHERE state->>'result'='') AS playing FROM chess_games`)
 return {counts,online:[...active.values()].filter(t=>Date.now()-t<90000).length,visits:await sql("SELECT day::text,visits FROM c960_traffic ORDER BY day DESC LIMIT 14"),backups:await sql('SELECT day::text FROM c960_backups ORDER BY day DESC'),flags:await sql('SELECT * FROM c960_flags WHERE NOT closed ORDER BY created DESC LIMIT 100')}
}

function tick(g){
 if(g.startAt>Date.now())return
 clock(g)
}
function configure(g,q){
 g.mirror=q.mirror;g.rounds=q.rounds||(g.mirror?2:1);g.daily=q.daily||null;g.open=q.open;g.prep=q.prep||0;g.band=category(g)
 g.startAt=Date.now()+1000*g.prep;g.stamp=g.startAt
 return g
}
async function contacts(n,b){
 if(b.a==='link'){
 throttle('link'+n,20)
 if(typeof b.to!=='string'||!valid.test(b.to))reject('Pseudo invalide')
 const [r]=await sql('SELECT nick FROM chess_members WHERE login=$1',b.to.toLowerCase())
 if(!r||r.nick===n)reject('Pseudo introuvable')
 const m=r.nick
 if(banned(n,m))reject('Joueur indisponible')
 if(b.op==='remove')await sql('DELETE FROM chess_links WHERE (sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)',n,m)
 else if(b.op==='accept')await sql('UPDATE chess_links SET accepted=true WHERE sender=$1 AND recipient=$2',m,n)
 else if(b.op==='invite'){
 const rows=await sql('SELECT 1 FROM chess_links WHERE sender=$1 AND recipient=$2',m,n)
 if(rows.length)reject('Consulte tes invitations reçues.')
 await sql('INSERT INTO chess_links(sender,recipient) VALUES ($1,$2) ON CONFLICT DO NOTHING',n,m)
 }else reject('Action inconnue')
 }
 const links=await sql('SELECT * FROM chess_links WHERE sender=$1 OR recipient=$1',n)
 const games=await sql(`SELECT id,state->'players' AS players,state->'n' AS n FROM chess_games WHERE state->>'open'='true' AND state->>'result'='' ORDER BY state->'stamp' DESC LIMIT 50`)
 return {links,games:games.filter(x=>!x.players.some(p=>banned(n,p)))}
}
async function watch(n,b){
 if(typeof b.game!=='string')reject('Partie indisponible')
 const [r]=await sql("SELECT state FROM chess_games WHERE id=$1 AND state->>'open'='true'",b.game)
 if(!r||r.state.players.some(p=>banned(n,p)))reject('Partie indisponible')
 const g=r.state
 if(!g.result){tick(g);if(g.result)await save(g)}
 return {board:g.fens.at(-1),players:g.players,n:g.n,result:g.result,moves:g.moves,turn:g.turn}
}

async function save(g){
 if(!g.result){await sql("UPDATE chess_games SET state=$1 WHERE id=$2 AND state->>'result'=''",g,g.id);return}
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  const locked=await db.query("SELECT id FROM chess_games WHERE id=$1 AND state->>'result'='' FOR UPDATE",[g.id])
  if(locked.rows.length){
   g.finished=Date.now()
   if(g.rated){
    const {rows}=await db.query('SELECT nick,rating,bands FROM chess_members WHERE nick IN ($1,$2) ORDER BY nick FOR UPDATE',g.players)
    const old=g.players.map(n=>rows.find(x=>x.nick===n).rating||debut)
    const score=outcome(g.result)
    const updated=old.map((p,i)=>glicko(p,[[old[1-i],i?1-score:score]]))
    g.points=updated.map((p,i)=>Math.round(p.r)-Math.round(old[i].r))
    g.ratings=updated.map(p=>Math.round(p.r))
    const band=category(g),by=g.players.map(n=>rows.find(x=>x.nick===n).bands[band]||debut)
    for(const i of [0,1]){
     const ratings=rows.find(x=>x.nick===g.players[i]).bands
     ratings[band]=glicko(by[i],[[by[1-i],i?1-score:score]])
     await db.query('UPDATE chess_members SET rating=$1,bands=$2 WHERE nick=$3',[updated[i],ratings,g.players[i]])
    }
   }
   if(g.rated&&g.times){
 for(let side=0;side<2;side++){
 const t=g.times.filter((v,i)=>i%2===side&&i>=12&&v>0)
 if(t.length<22)continue
 const avg=t.reduce((a,b)=>a+b)/t.length
 const sd=Math.sqrt(t.reduce((v,x)=>v+(x-avg)**2,0)/t.length)
 if(avg>1200&&avg<18000&&sd/avg<.065)await db.query('INSERT INTO c960_flags(author,subject,reason,created) VALUES($1,$2,$3,$4)',['Système',g.players[side],'Régularité inhabituelle sur '+t.length+' coups, écart type '+Math.round(sd)+' ms. Vérifier manuellement. Partie '+g.id.slice(0,10),Date.now()])
 }}
 if(g.mirror&&(g.leg||1)<(g.rounds||2)){
    const ret=configure(fresh(g.n,g.t,g.inc),g)
    ret.id=token();ret.players=[...g.players].reverse();ret.rated=g.rated;ret.leg=(g.leg||1)+1;ret.first=g.result
    ret.faces=g.faces?[...g.faces].reverse():null
    ret.previous=[...(g.previous||[]),g.result]
    ret.startAt+=15000;ret.stamp=ret.startAt
    g.next=ret.id
    await db.query('INSERT INTO chess_games VALUES ($1,$2)',[ret.id,ret])
    await db.query('UPDATE chess_members SET current_game=$1 WHERE current_game=$2',[ret.id,g.id])
   }
   chat.delete(g.id)
   await db.query('UPDATE chess_games SET state=$1 WHERE id=$2',[g,g.id])
  }
  await db.query('COMMIT')
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
}
async function profile(n,b){
 if(b.a==='avatar'){
  if(!Number.isInteger(b.icon)||b.icon<0||b.icon>5)reject('Avatar inconnu')
  await sql('UPDATE chess_members SET avatar=$1 WHERE nick=$2',b.icon,n)
 }
 const [account]=await sql('SELECT avatar,rating,bands FROM chess_members WHERE nick=$1',n)
 const leaders=await sql("SELECT nick,avatar,rating FROM chess_members WHERE rating IS NOT NULL ORDER BY (rating->>'r')::float DESC,nick LIMIT 100")
 const results=await sql(`SELECT id,state->'players' AS players,state->>'result' AS result,state->'n' AS n,
 state->'rated' AS rated,state->'points' AS points,state->'t' AS t,state->'inc' AS inc,
 jsonb_array_length(state->'moves') AS ply,coalesce(state->'finished',state->'stamp') AS stamp
 FROM chess_games WHERE state->'players' @> $1::jsonb AND state->>'result'<>''
 ORDER BY coalesce(state->'finished',state->'stamp') DESC,id`,JSON.stringify([n]))
 const stats=[0,0,0]
 for(const r of results){
 const white=outcome(r.result)
 r.score=r.players[0]===n?white:1-white
 stats[2-2*r.score]++
 }
 const page=Number.isSafeInteger(b.page)&&b.page>0?b.page:0
 return {bands:account.bands,nick:n,avatar:account.avatar,rating:account.rating||debut,stats,leaders,total:results.length,page,results:results.slice(page*15,page*15+15),online:[...present.keys()].filter(k=>k!==n&&!banned(n,k))}
}
async function join(n,k,side){
 const q=waiting.get(k)
 if(!q||banned(n,k)||k===n||q.friend&&q.friend!==n.toLowerCase())reject('Défi indisponible')
 const g=fresh(q.pos===-1?randomInt(960):q.pos,q.t,q.inc)
 configure(g,q);g.rated=!!q.rated;g.id=token();g.players=[k,n]
 if(q.side==='black'||q.side==='any'&&(side==='white'||side==='any'&&randomInt(2)))g.players.reverse()
 const people=await sql('SELECT nick,avatar,country,emblem FROM chess_members WHERE nick=$1 OR nick=$2',k,n)
 g.faces=g.players.map(p=>{const x=people.find(v=>v.nick===p);return {avatar:x.avatar,emblem:x.emblem,country:x.country}})
 const rows=await sql(`WITH game AS (INSERT INTO chess_games VALUES ($1,$2) RETURNING id)
 UPDATE chess_members SET current_game=game.id FROM game WHERE nick IN ($3,$4) RETURNING nick`,g.id,g,k,n)
 if(rows.length!==2)throw Error()
 waiting.delete(k);waiting.delete(n)
 return g
}
async function request(b,auth,ip){
 const a=b.a,now=Date.now()
 if(a!=='sync32'&&JSON.stringify(b).length>6000)reject('Requête trop longue')
 const pub=await public32(b,ip);if(pub)return pub
 if(a==='totals'){
 throttle('totals'+ip,30)
 return {rows:await sql(`SELECT state->'n' AS n,state->>'result' AS result,count(*)::int AS total FROM chess_games WHERE state->>'result'<>'' GROUP BY 1,2`)}
 }
 if(a==='login'||a==='register'){
 throttle('auth'+ip,20)
 if(typeof b.n!=='string'||!valid.test(b.n)||typeof b.p!=='string'||b.p.length<8||b.p.length>128)reject('Pseudo de 3 à 20 caractères simples, mot de passe de 8 à 128 caractères')
 const key=b.n.toLowerCase(),[row]=await sql('SELECT nick,salt,pass FROM chess_members WHERE login=$1',key)
 const salt=row?.salt||token(),pass=await promisify(scrypt)(b.p,salt,64)
 if(a==='register'){
 if(row)reject('Pseudo déjà pris')
 await sql('INSERT INTO chess_members(login,nick,salt,pass) VALUES ($1,$2,$3,$4)',key,b.n,salt,pass)
 }else if(!row||!timingSafeEqual(pass,row.pass))reject('Identifiants incorrects')
 const secret=token()
 await sql('DELETE FROM chess_tokens WHERE expires<$1',now)
 await sql('INSERT INTO chess_tokens VALUES ($1,$2,$3)',digest(secret),row?.nick||b.n,now+sessionLife)
 return {...await request({a:'state'},secret,ip),session:secret}
 }
 if(!/^[a-f0-9]{64}$/.test(auth))return {guest:true}
 const id=digest(auth)
 const [user]=await sql(`SELECT t.nick,t.expires,g.state FROM chess_tokens t JOIN chess_members m ON m.nick=t.nick
 LEFT JOIN chess_games g ON g.id=m.current_game WHERE t.id=$1 AND t.expires>$2`,id,now)
 if(!user)return {guest:true}
 // Refresh active sessions at most once per hour, never resurrect expired tokens.
 if(a==='state'&&Number(user.expires)<now+sessionLife-3600000)
 await sql('UPDATE chess_tokens SET expires=$1 WHERE id=$2 AND expires>$3',now+sessionLife,id,now)
 const n=user.nick
 active.set(n,now)
 for(const [k,v] of active)if(now-v>90000)active.delete(k)
 if(a==='logout')active.delete(n)
 const extra=await private32(n,b,user.state);if(extra)return extra
 for(const [who,ts] of present)if(now-ts>30000)present.delete(who)
 if(b.visible===true)present.set(n,now)
 if(b.visible===false||a==='logout')present.delete(n)
 if(a==='contacts'||a==='link')return contacts(n,b)
 if(a==='watch')return watch(n,b)
 if(a==='ladder'){
 if(!['Bullet','Blitz','Rapide','Libre'].includes(b.band))reject('Cadence inconnue')
 const leaders=await sql(`SELECT nick,avatar,bands->$1::text AS rating FROM chess_members WHERE bands ? $1::text ORDER BY (bands->$1::text->>'r')::float DESC,nick LIMIT 100`,b.band)
 return {leaders}
 }
 if(a==='atlas'){
 const rows=await sql(`SELECT state->'n' AS n,state->>'result' AS result,state->'players'->>0=$1 AS white,count(*)::int AS total FROM chess_games WHERE state->'players' @> $2::jsonb AND state->>'result'<>'' GROUP BY 1,2,3`,n,JSON.stringify([n]))
 return {rows}
 }
 if(a==='profile'||a==='avatar')return profile(n,b)
 if(a==='review'){
  if(typeof b.game!=='string')reject('Partie inconnue')
  const [record]=await sql("SELECT state FROM chess_games WHERE id=$1 AND state->'players' @> $2::jsonb AND state->>'result'<>''",b.game,JSON.stringify([n]))
  if(!record)reject('Partie indisponible')
  return {game:record.state}
 }
 let g=user.state
 if(a==='logout'){waiting.delete(n);await sql('DELETE FROM chess_tokens WHERE id=$1',id);return {guest:true}}
 for(const [k,q] of waiting)if(now-q.seen>45000||q.daily&&q.daily!==today())waiting.delete(k)
 if(a==='cancel')waiting.delete(n)
 if(g&&!g.result){tick(g);if(g.result)await save(g)}
 if(g?.next)g=(await sql('SELECT state FROM chess_games WHERE id=$1',g.next))[0].state
 if(a==='talk'){
 if(g?.players.some(p=>banned(n,p)))reject('Discussion indisponible')
 if(!g||g.result||g.id!==b.id||!g.players.includes(n)||typeof b.text!=='string'||!b.text.trim()||b.text.length>200)reject('Message non envoyé')
 throttle('msg'+n,20)
 chat.set(g.id,[...(chat.get(g.id)||[]),{n,text:b.text.trim()}].slice(-30))
 }
 if(a==='join'||a==='create'){
 if(g&&!g.result)reject('Partie en cours')
 if(a==='join'){
 const offer=waiting.get(b.k)
 if(!offer||offer.daily&&offer.daily!==today()||offer.rated!==(b.rated===true)||(offer.rated||offer.open||offer.mirror||offer.daily||offer.prep)&&offer.key!==b.key)reject('Vérifie les conditions du défi')
 g=await join(n,b.k,'any')
 }
 else{
 let {t,inc,pos,side,friend}=b
 const rated=b.rated===true,rounds=b.rounds??(b.mirror?2:1),mirror=rounds>1,open=b.open===true,prep=b.prep||0
 if(![1,2,4,6].includes(rounds))reject('Format invalide')
 const daily=b.daily?today():null
 if(daily&&(!rated||pos!==dailyN()||friend||mirror||t!==5||inc!==3||side!=='any'||prep!==30))reject('Défi quotidien expiré ou incorrect')
 if(![0,15,30,60,120].includes(prep))reject('Délai invalide')
 if(![t,inc,pos].every(Number.isInteger)||t<0||t>180||inc<0||inc>60||(!t&&inc)||pos< -1||pos>959||!['white','black','any'].includes(side)||typeof friend!=='string')reject('Paramètres invalides')
 friend=friend.toLowerCase()
 if(friend&&(await sql('SELECT 1 FROM c960_blocks WHERE (who=$1 AND lower(other)=$2) OR (other=$1 AND lower(who)=$2)',n,friend)).length)reject('Défi indisponible')
 if(friend&&(!valid.test(friend)||friend===n.toLowerCase()||!(await sql('SELECT nick FROM chess_members WHERE login=$1',friend)).length))reject('Pseudo adverse introuvable')
 const match=[...waiting.values()].find(q=>q.n!==n&&!banned(n,q.n)&&q.daily===daily&&q.rounds===rounds&&((!friend&&!q.friend)||(friend===q.n.toLowerCase()&&q.friend===n.toLowerCase()))&&q.rated===rated&&q.mirror===mirror&&q.open===open&&q.prep===prep&&q.t===t&&q.inc===inc&&q.pos===pos&&(q.side==='any'||side==='any'||side!==q.side))
 if(match)g=await join(n,match.n,side)
 else waiting.set(n,{n,t,inc,rated,key:token(),pos,side,friend,mirror,open,prep,rounds,daily,seen:now})
 }}
 if(['move','draw','claim','resign'].includes(a)){
 if(!g||!g.players.includes(n)||g.id!==b.id||g.moves.length!==b.ply)reject('Partie actualisée, réessaie')
 if(g.startAt>Date.now()&&a!=='resign')reject('Observation en cours')
 if(g.startAt>Date.now())g.stamp=Date.now()
 const before=g.moves.length,elapsed=Date.now()-(g.lastPlayed||g.startAt||Date.now())
 try{action(g,g.players[0]===n?'white':'black',a,b.u)}catch{reject('Coup ou demande non valide')}
 if(g.moves.length>before){g.times??=[];g.times.push(Math.max(0,elapsed));g.lastPlayed=Date.now()}
 await save(g)
 }
 if(g?.next)g=(await sql('SELECT state FROM chess_games WHERE id=$1',g.next))[0].state
 const q=waiting.get(n)
 if(q)q.seen=now
 return {v:21,release:27,server:Date.now(),messages:g?.players.some(p=>banned(n,p))?[]:chat.get(g?.id)||[],n,q,g,list:[...waiting.values()].filter(x=>x.n!==n&&!banned(n,x.n)&&(!x.daily||x.daily===today())&&(!x.friend||x.friend===n.toLowerCase()))}
}
// One free instance. Serialize game updates so two requests cannot claim the same seat.
let tail=Promise.resolve(),backlog=0
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Type','application/json')
 if(req.method==='GET'&&req.url==='/')return res.end('{"service":"Cavalier 960","ok":true,"version":34}')
 if(req.url!=='/api'||req.headers.origin!==origin){res.writeHead(403);return res.end()}
 res.setHeader('Access-Control-Allow-Origin',origin)
 res.setHeader('Access-Control-Allow-Headers','Content-Type, X-C960, Authorization')
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
 res.setHeader('Access-Control-Max-Age','86400')
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 if(req.method!=='POST'||req.headers['x-c960']!=='1'){res.writeHead(403);return res.end()}
 try{
 const ip=req.headers['x-forwarded-for']?.split(',').at(-1).trim()||req.socket.remoteAddress
 throttle('api'+ip,600)
 let raw='';req.setEncoding('utf8')
 for await(const part of req){raw+=part;if(raw.length>125000)reject('Requête trop longue')}
 const data=JSON.parse(raw),auth=req.headers.authorization?.replace(/^Bearer /,'')||''
 if(backlog>=50)reject('Serveur occupé')
 backlog++
 const work=tail.then(()=>request(data,auth,ip))
 tail=work.catch(()=>{}).finally(()=>{backlog--})
 res.end(JSON.stringify(await work))
 }catch(e){if(!(e instanceof Notice))console.error('API error',e.code||e.name)
 res.end(JSON.stringify({error:e instanceof Notice?e.message:'Service temporairement indisponible'}))}
}).listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Cavalier 960 prêt'))
