import http from 'node:http'
import {randomBytes,randomInt,createHash,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {Pool} from 'pg'
import {fresh,clock,action} from './rules.mjs'
const origin='https://paulo60650.github.io'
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
await sql(`CREATE TABLE IF NOT EXISTS chess_members(
 login text primary key, nick text unique not null, salt text not null, pass bytea not null, current_game text)`)
await sql('CREATE TABLE IF NOT EXISTS chess_tokens(id text primary key,nick text not null,expires bigint not null)')
await sql('CREATE TABLE IF NOT EXISTS chess_games(id text primary key,state jsonb not null)')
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
await sql("ALTER TABLE chess_members ADD COLUMN IF NOT EXISTS rating jsonb, ADD COLUMN IF NOT EXISTS avatar integer NOT NULL DEFAULT 0")
await sql("CREATE INDEX IF NOT EXISTS chess_players_idx ON chess_games USING gin ((state->'players'))")
await sql(`ALTER TABLE chess_members ADD COLUMN IF NOT EXISTS bands jsonb NOT NULL DEFAULT '{}'::jsonb`)
await sql(`CREATE TABLE IF NOT EXISTS chess_links (sender text NOT NULL,recipient text NOT NULL,accepted boolean DEFAULT false,PRIMARY KEY(sender,recipient))`)
const present=new Map(),chat=new Map()
const category=g=>!g.t?'Libre':g.t*60+40*g.inc<180?'Bullet':g.t*60+40*g.inc<480?'Blitz':'Rapide'
function tick(g){
 if(g.startAt>Date.now())return
 clock(g)
}
function configure(g,q){
 g.mirror=q.mirror;g.open=q.open;g.prep=q.prep||0;g.band=category(g)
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
 return {links,games}
}
async function watch(n,b){
 if(typeof b.game!=='string')reject('Partie indisponible')
 const [r]=await sql("SELECT state FROM chess_games WHERE id=$1 AND state->>'open'='true'",b.game)
 if(!r)reject('Partie indisponible')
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
   if(g.mirror&&!g.leg){
    const ret=configure(fresh(g.n,g.t,g.inc),g)
    ret.id=token();ret.players=[...g.players].reverse();ret.rated=g.rated;ret.leg=2;ret.first=g.result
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
 return {bands:account.bands,nick:n,avatar:account.avatar,rating:account.rating||debut,stats,leaders,total:results.length,page,results:results.slice(page*15,page*15+15),online:[...present.keys()].filter(k=>k!==n)}
}
async function join(n,k,side){
 const q=waiting.get(k)
 if(!q||k===n||q.friend&&q.friend!==n.toLowerCase())reject('Défi indisponible')
 const g=fresh(q.pos===-1?randomInt(960):q.pos,q.t,q.inc)
 configure(g,q);g.rated=!!q.rated;g.id=token();g.players=[k,n]
 if(q.side==='black'||q.side==='any'&&(side==='white'||side==='any'&&randomInt(2)))g.players.reverse()
 const rows=await sql(`WITH game AS (INSERT INTO chess_games VALUES ($1,$2) RETURNING id)
 UPDATE chess_members SET current_game=game.id FROM game WHERE nick IN ($3,$4) RETURNING nick`,g.id,g,k,n)
 if(rows.length!==2)throw Error()
 waiting.delete(k);waiting.delete(n)
 return g
}
async function request(b,auth,ip){
 const a=b.a,now=Date.now()
 if(a==='totals'){
 throttle('totals'+ip,30)
 return {rows:await sql(`SELECT state->'n' AS n,state->>'result' AS result,count(*)::int AS total FROM chess_games WHERE state->>'result'<>'' GROUP BY 1,2`)}
 }
 if(a==='login'||a==='register'){
 throttle('auth'+ip,20)
 if(typeof b.n!=='string'||!valid.test(b.n)||typeof b.p!=='string'||b.p.length<8||b.p.length>128)reject('Pseudo de 3 à 20 caractères simples, mot de passe de 8 à 128 caractères')
 const key=b.n.toLowerCase(),[row]=await sql('SELECT * FROM chess_members WHERE login=$1',key)
 const salt=row?.salt||token(),pass=await promisify(scrypt)(b.p,salt,64)
 if(a==='register'){
 if(row)reject('Pseudo déjà pris')
 await sql('INSERT INTO chess_members(login,nick,salt,pass) VALUES ($1,$2,$3,$4)',key,b.n,salt,pass)
 }else if(!row||!timingSafeEqual(pass,row.pass))reject('Identifiants incorrects')
 const secret=token()
 await sql('DELETE FROM chess_tokens WHERE expires<$1',now)
 await sql('INSERT INTO chess_tokens VALUES ($1,$2,$3)',digest(secret),row?.nick||b.n,now+604800000)
 return {...await request({a:'state'},secret,ip),session:secret}
 }
 if(!/^[a-f0-9]{64}$/.test(auth))return {guest:true}
 const id=digest(auth)
 const [user]=await sql(`SELECT t.nick,g.state FROM chess_tokens t JOIN chess_members m ON m.nick=t.nick
 LEFT JOIN chess_games g ON g.id=m.current_game WHERE t.id=$1 AND t.expires>$2`,id,now)
 if(!user)return {guest:true}
 const n=user.nick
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
 for(const [k,q] of waiting)if(now-q.seen>45000)waiting.delete(k)
 if(a==='cancel')waiting.delete(n)
 if(g&&!g.result){tick(g);if(g.result)await save(g)}
 if(g?.next)g=(await sql('SELECT state FROM chess_games WHERE id=$1',g.next))[0].state
 if(a==='talk'){
 if(!g||g.result||g.id!==b.id||!g.players.includes(n)||typeof b.text!=='string'||!b.text.trim()||b.text.length>200)reject('Message non envoyé')
 throttle('msg'+n,20)
 chat.set(g.id,[...(chat.get(g.id)||[]),{n,text:b.text.trim()}].slice(-30))
 }
 if(a==='join'||a==='create'){
 if(g&&!g.result)reject('Partie en cours')
 if(a==='join'){
 const offer=waiting.get(b.k)
 if(!offer||offer.rated!==(b.rated===true)||(offer.rated||offer.open||offer.mirror||offer.prep)&&offer.key!==b.key)reject('Vérifie les conditions du défi')
 g=await join(n,b.k,'any')
 }
 else{
 let {t,inc,pos,side,friend}=b
 const rated=b.rated===true,mirror=b.mirror===true,open=b.open===true,prep=b.prep||0
 if(![0,15,30,60,120].includes(prep))reject('Délai invalide')
 if(![t,inc,pos].every(Number.isInteger)||t<0||t>180||inc<0||inc>60||(!t&&inc)||pos< -1||pos>959||!['white','black','any'].includes(side)||typeof friend!=='string')reject('Paramètres invalides')
 friend=friend.toLowerCase()
 if(friend&&(!valid.test(friend)||friend===n.toLowerCase()||!(await sql('SELECT nick FROM chess_members WHERE login=$1',friend)).length))reject('Pseudo adverse introuvable')
 const match=[...waiting.values()].find(q=>q.n!==n&&!friend&&!q.friend&&q.rated===rated&&q.mirror===mirror&&q.open===open&&q.prep===prep&&q.t===t&&q.inc===inc&&q.pos===pos&&(q.side==='any'||side==='any'||side!==q.side))
 if(match)g=await join(n,match.n,side)
 else waiting.set(n,{n,t,inc,rated,key:token(),pos,side,friend,mirror,open,prep,seen:now})
 }}
 if(['move','draw','claim','resign'].includes(a)){
 if(!g||!g.players.includes(n)||g.id!==b.id||g.moves.length!==b.ply)reject('Partie actualisée, réessaie')
 if(g.startAt>Date.now()&&a!=='resign')reject('Observation en cours')
 if(g.startAt>Date.now())g.stamp=Date.now()
 try{action(g,g.players[0]===n?'white':'black',a,b.u)}catch{reject('Coup ou demande non valide')}
 await save(g)
 }
 if(g?.next)g=(await sql('SELECT state FROM chess_games WHERE id=$1',g.next))[0].state
 const q=waiting.get(n)
 if(q)q.seen=now
 return {v:21,release:27,server:Date.now(),messages:chat.get(g?.id)||[],n,q,g,list:[...waiting.values()].filter(x=>x.n!==n&&(!x.friend||x.friend===n.toLowerCase()))}
}
// One free instance. Serialize game updates so two requests cannot claim the same seat.
let tail=Promise.resolve(),backlog=0
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Type','application/json')
 if(req.method==='GET'&&req.url==='/')return res.end('{"service":"Cavalier 960","ok":true,"version":27}')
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
 for await(const part of req){raw+=part;if(raw.length>4096)reject('Requête trop longue')}
 const data=JSON.parse(raw),auth=req.headers.authorization?.replace(/^Bearer /,'')||''
 if(backlog>=50)reject('Serveur occupé')
 backlog++
 const work=tail.then(()=>request(data,auth,ip))
 tail=work.catch(()=>{}).finally(()=>{backlog--})
 res.end(JSON.stringify(await work))
 }catch(e){if(!(e instanceof Notice))console.error('API error',e.code||e.name)
 res.end(JSON.stringify({error:e instanceof Notice?e.message:'Service temporairement indisponible'}))}
}).listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Cavalier 960 prêt'))
