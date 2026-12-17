import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scrypt,timingSafeEqual,randomInt,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync} from 'node:fs'
import {fresh,action,clock} from './rules.mjs'
const html=readFileSync(new URL('./Cavalier960.html',import.meta.url)),db=new DatabaseSync('joueurs.sqlite'),id=()=>randomBytes(24).toString('hex'),hash=x=>createHash('sha256').update(x).digest('hex')
db.exec('CREATE TABLE IF NOT EXISTS users(n TEXT PRIMARY KEY COLLATE NOCASE,s TEXT,h BLOB); CREATE TABLE IF NOT EXISTS sessions(k TEXT PRIMARY KEY,n TEXT,e INTEGER); CREATE TABLE IF NOT EXISTS games(i TEXT PRIMARY KEY,g TEXT)')
const sql=q=>db.prepare(q),queue=new Map(),active=new Map(),limits=new Map()
function save(g){sql('INSERT OR REPLACE INTO games VALUES (?,?)').run(g.id,JSON.stringify(g))}
function fetchGame(i){let r=sql('SELECT g FROM games WHERE i=?').get(i);if(r)return JSON.parse(r.g)}
for(let {g} of sql('SELECT g FROM games ORDER BY rowid').all()){let x=JSON.parse(g);for(let n of x.players)active.set(n,x.id)}
function fail(s){throw Error(s)}
const safe=/^[A-Za-z0-9_-]{3,20}$/
function current(n){
 let g=fetchGame(active.get(n)||'');if(!g)return null
 if(!g.result){clock(g);if(g.result)save(g)}
 return g
}
function lobby(n){
 let q=queue.get(n)
 if(q)q.seen=Date.now()
 for(let [k,v] of queue)if(Date.now()-v.seen>45000)queue.delete(k)
 return {n,q:queue.get(n),list:[...queue.values()].filter(x=>x.n!==n&&(!x.friend||x.friend===n.toLowerCase())),g:current(n)}
}
function join(n,k,side){
 let q=queue.get(k)
 if(!q||Date.now()-q.seen>45000||k===n||q.friend&&q.friend!==n.toLowerCase())fail('Défi indisponible')
 let g=fresh(q.pos===-1?randomInt(960):q.pos,q.t,q.inc)
 g.id=id();g.players=[k,n]
 if(q.side==='black'||q.side==='any'&&(side==='white'||side==='any'&&randomInt(2)))g.players.reverse()
 save(g);for(let p of g.players){queue.delete(p);active.set(p,g.id)}
}
async function request(req,res,b){
 const a=b.a
 if(a==='login'||a==='register'){
 let ip=req.socket.remoteAddress,now=Date.now(),l=limits.get(ip)||[]
 l=l.filter(x=>x>now-60000);if(l.length>=30)fail('Réessaie dans une minute')
 l.push(now);limits.set(ip,l)
 if(typeof b.n!=='string'||!safe.test(b.n)||typeof b.p!=='string'||b.p.length<8||b.p.length>128)fail('Pseudo de 3 à 20 caractères simples, mot de passe de 8 à 128 caractères')
 let r=sql('SELECT * FROM users WHERE n=?').get(b.n),s=r?.s||id(),h=await promisify(scrypt)(b.p,s,64)
 if(a==='register'){
 if(!sql('INSERT OR IGNORE INTO users VALUES (?,?,?)').run(b.n,s,h).changes)fail('Pseudo déjà pris')
 }else if(!r||!timingSafeEqual(h,r.h))fail('Identifiants incorrects')
 let token=id(),n=r?.n||b.n
 sql('INSERT INTO sessions VALUES (?,?,?)').run(hash(token),n,now+604800000)
 res.setHeader('Set-Cookie','c960='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800'+(process.env.SECURE==='1'?'; Secure':''))
 return lobby(n)
 }
 const token=hash(req.headers.cookie?.match(/(?:^|; *)c960=([a-f0-9]+)/)?.[1]||'')
 let n=sql('SELECT n FROM sessions WHERE k=? AND e>?').get(token,Date.now())?.n
 if(!n)return {guest:true}
 if(a==='logout'){queue.delete(n);sql('DELETE FROM sessions WHERE k=?').run(token);return {guest:true}}
 if(a==='cancel')queue.delete(n)
 if(a==='join'||a==='create'){
 let g=current(n);if(g&&!g.result)fail('Partie en cours')
 if(a==='join')join(n,b.k,'any')
 else{
 let {t,inc,pos,side,friend}=b
 if(![t,inc,pos].every(Number.isInteger)||t<0||t>180||inc<0||inc>60||pos< -1||pos>959||!['white','black','any'].includes(side)||typeof friend!=='string')fail('Paramètres invalides')
 friend=friend.toLowerCase()
 if(friend&&(!safe.test(friend)||friend===n.toLowerCase()||!sql('SELECT n FROM users WHERE n=?').get(friend)))fail('Pseudo adverse introuvable')
 const match=[...queue.values()].find(q=>Date.now()-q.seen<45000&&q.n!==n&&!friend&&!q.friend&&q.t===t&&q.inc===inc&&q.pos===pos&&(q.side==='any'||side==='any'||side!==q.side))
 if(match)join(n,match.n,side)
 else queue.set(n,{n,t,inc,pos,side,friend,seen:Date.now()})
 }}
 if(['move','draw','claim','resign'].includes(a)){
 let g=current(n)
 if(!g||g.id!==b.id||g.moves.length!==b.ply)fail('Partie actualisée, réessaie')
 action(g,g.players[0]===n?'white':'black',a,b.u);save(g)
 }
 return lobby(n)
}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY')
 if(req.url==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html)}
 if(req.url!=='/api'||req.method!=='POST'||req.headers['x-c960']!=='1'||(req.headers.origin&&new URLSafe(req.headers.origin).host!==req.headers.host)){res.writeHead(403);return res.end()}
 res.setHeader('Content-Type','application/json')
 try{let s='';for await(let c of req){s+=c;if(s.length>4096)fail('Requête trop longue')}
 res.end(JSON.stringify(await request(req,res,JSON.parse(s))))}
 catch(e){res.end(JSON.stringify({error:e.code?'Erreur du serveur':e.message}))}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('Cavalier 960 prêt sur le port '+(process.env.PORT||3000)))
function URLSafe(x){try{return new URL(x)}catch{return {host:null}}}
