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
async function save(g){await sql('UPDATE chess_games SET state=$1 WHERE id=$2',g,g.id)}
async function join(n,k,side){
 const q=waiting.get(k)
 if(!q||k===n||q.friend&&q.friend!==n.toLowerCase())reject('Défi indisponible')
 const g=fresh(q.pos===-1?randomInt(960):q.pos,q.t,q.inc)
 g.id=token();g.players=[k,n]
 if(q.side==='black'||q.side==='any'&&(side==='white'||side==='any'&&randomInt(2)))g.players.reverse()
 const rows=await sql(`WITH game AS (INSERT INTO chess_games VALUES ($1,$2) RETURNING id)
 UPDATE chess_members SET current_game=game.id FROM game WHERE nick IN ($3,$4) RETURNING nick`,g.id,g,k,n)
 if(rows.length!==2)throw Error()
 waiting.delete(k);waiting.delete(n)
 return g
}
async function request(b,auth,ip){
 const a=b.a,now=Date.now()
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
 let g=user.state
 if(a==='logout'){waiting.delete(n);await sql('DELETE FROM chess_tokens WHERE id=$1',id);return {guest:true}}
 for(const [k,q] of waiting)if(now-q.seen>45000)waiting.delete(k)
 if(a==='cancel')waiting.delete(n)
 if(g&&!g.result){clock(g);if(g.result)await save(g)}
 if(a==='join'||a==='create'){
 if(g&&!g.result)reject('Partie en cours')
 if(a==='join')g=await join(n,b.k,'any')
 else{
 let {t,inc,pos,side,friend}=b
 if(![t,inc,pos].every(Number.isInteger)||t<0||t>180||inc<0||inc>60||(!t&&inc)||pos< -1||pos>959||!['white','black','any'].includes(side)||typeof friend!=='string')reject('Paramètres invalides')
 friend=friend.toLowerCase()
 if(friend&&(!valid.test(friend)||friend===n.toLowerCase()||!(await sql('SELECT nick FROM chess_members WHERE login=$1',friend)).length))reject('Pseudo adverse introuvable')
 const match=[...waiting.values()].find(q=>q.n!==n&&!friend&&!q.friend&&q.t===t&&q.inc===inc&&q.pos===pos&&(q.side==='any'||side==='any'||side!==q.side))
 if(match)g=await join(n,match.n,side)
 else waiting.set(n,{n,t,inc,pos,side,friend,seen:now})
 }}
 if(['move','draw','claim','resign'].includes(a)){
 if(!g||!g.players.includes(n)||g.id!==b.id||g.moves.length!==b.ply)reject('Partie actualisée, réessaie')
 try{action(g,g.players[0]===n?'white':'black',a,b.u)}catch{reject('Coup ou demande non valide')}
 await save(g)
 }
 const q=waiting.get(n)
 if(q)q.seen=now
 return {n,q,g,list:[...waiting.values()].filter(x=>x.n!==n&&(!x.friend||x.friend===n.toLowerCase()))}
}
// One free instance. Serialize game updates so two requests cannot claim the same seat.
let tail=Promise.resolve(),backlog=0
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Type','application/json')
 if(req.method==='GET'&&req.url==='/')return res.end('{"service":"Cavalier 960","ok":true}')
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
