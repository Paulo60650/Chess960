import {fresh,load,name,action,clock,rank,initial} from './rules.mjs'
import {makeSquare,parseUci,san} from 'chessops'
const $=s=>document.getElementById(s),show=(s,v)=>$(s).hidden=!v,txt=(s,v)=>$(s).textContent=v,click=(s,f)=>$(s).onclick=f
let mode='local',setup=true,g=fresh(518),ply=0,sel=null,flip=false,me='',net={},pending=false,claim=false,timer,worker,offline=location.protocol==='file:',localGame,hiddenGame=''
const hosted=location.origin==='https://paulo60650.github.io'
const endpoint=hosted?'https://cavalier960-paulo60650.onrender.com/api':'/api'
let session=''
if(hosted)try{session=sessionStorage.getItem('cavalier960.session')||''}catch{}
const connection=document.createElement('small')
connection.setAttribute('role','status')
connection.style.cssText='margin:0 0 10px;color:#22674d'
$('status').before(connection)
if(hosted){
 show('online',true)
 const footer=$('state')?.nextElementSibling
 if(footer)footer.firstChild.textContent='Cavalier 960 · '
}
function remember(v){
 session=v
 try{if(v)sessionStorage.setItem('cavalier960.session',v);else sessionStorage.removeItem('cavalier960.session')}catch{}
}
const live=()=>mode==='online'&&!setup&&!g.result,other=c=>c==='white'?'black':'white',myColor=()=>g.players?.[0]===me?'white':'black'
function toast(s){txt('msg',s);show('msg',true);clearTimeout(timer);timer=setTimeout(()=>show('msg',false),3500)}
function clocks(){
 for(let [id,c] of [['top',flip?'white':'black'],['bottom',flip?'black':'white']]){
 let t=Math.max(0,Math.ceil((g[c]-(g.turn===c&&!g.result&&!setup?Date.now()-g.stamp:0))/1000)),s=g.t?Math.floor(t/60)+':'+String(t%60).padStart(2,'0'):'∞'
 let label=g.players?.[c==='white'?0:1]||name(c)
 let html='<span>'+(c==='white'?'○ ':'● ')+label+(me&&label===me?' · toi':'')+'</span><span class="clock '+(g.turn===c&&!g.result?'active':'')+'">'+s+'</span>'
 if($(id).innerHTML!==html)$(id).innerHTML=html
 }}
setInterval(()=>{if(!setup&&mode==='local'&&!g.result){clock(g);if(g.result)render()}clocks()},200)
function board(){
 const b=load(g.fens[ply]),d=sel===null?null:b.dests(sel),last=ply?parseUci(g.uci[ply-1]):null
 $('board').replaceChildren()
 for(let i=0;i<64;i++){
 let k=flip?i^7:i^56,p=b.board.get(k),sq=makeSquare(k),el=document.createElement('button')
 el.className='sq'+((i%8+(i>>3))%2?' dark':'')+(last&&(last.from===k||last.to===k)?' last':'')+(sel===k?' sel':'')+(p?.role==='king'&&p.color===b.turn&&b.isCheck()?' check':'')+(d?.has(k)?' dest'+(p?' take':'')+(p?.color===b.turn?' castle':''):'')
 el.dataset.sq=sq;el.title=sq;el.setAttribute('aria-label',sq+(p?' '+p.role+' '+p.color:''))
 el.innerHTML=(i%8===0?'<i>'+sq[1]+'</i>':'')+(i>=56?'<i class="file">'+sq[0]+'</i>':'')+(p?'<piece class="'+p.role+' '+p.color+'"></piece>':'')
 el.onclick=()=>choose(k,b);$('board').append(el)
 }}
function choose(k,b){
 if(setup){if(mode==='local')toast('Lance la partie ou ouvre Analyse');return}
 if(mode!=='study'&&(g.result||ply!==g.moves.length||live()&&myColor()!==g.turn))return
 if(sel!==null&&b.dests(sel).has(k)){
 let u=makeSquare(sel)+makeSquare(k),prom=b.board.get(sel).role==='pawn'&&(k<8||k>=56)
 sel=null
 if(prom){
 let r=$('promo').querySelector('.row');r.replaceChildren()
 for(let [letter,s] of Object.entries({q:'Dame',r:'Tour',b:'Fou',n:'Cavalier'})){
 let e=document.createElement('button');e.textContent=s;e.onclick=()=>{$('promo').close();move(u+letter)};r.append(e)}
 $('promo').showModal()
 }else move(u)
 }else{sel=sel!==k&&b.board.get(k)?.color===b.turn?k:null;board()}
}
function move(u){
 if(mode==='study'){
 let x=fresh(g.n);for(let m of g.uci.slice(0,ply))action(x,x.turn,'move',m)
 g=x
 }
 send(claim?'claim':'move',u);claim=false
}
function send(a,u){
 if(mode==='online'){api(a,{id:g.id,ply:g.moves.length,u});return}
 try{action(g,g.turn,a,u);ply=g.moves.length}catch(e){toast(e.message)}
 render()
}
function render(){
 let study=mode==='study',online=mode==='online',auth=!online||!!me
 for(let k of ['local','online','study'])$(k).classList.toggle('on',mode===k)
 connection.hidden=!online||offline
 show('login',online&&!me);show('offline',offline);show('auth',!offline)
 show('setup',setup&&auth&&!(online&&net.q));show('netsettings',online);show('timing',!study);show('lobby',online&&me&&setup)
 show('game',!setup);show('actions',!setup&&!study&&!g.result);show('analysis',study&&!setup)
 txt('heading',study?'Étudier une position':'Créer une partie')
 txt('start',online?'Publier le défi':study?'Analyser avec Stockfish':'Jouer à deux sur cet écran')
 txt('tag','N° '+g.n);txt('rank',rank(g.n).replace(/[RNBQK]/g,x=>({R:'T',N:'C',B:'F',Q:'D',K:'R'})[x]).split('').join('  ·  '))
 txt('status',setup?'':(ply===g.moves.length&&g.result)||((ply%2?'Noirs':'Blancs')+' au trait'+(load(g.fens[ply]).isCheck()?' · Échec !':'')+(ply<g.moves.length?' · Relecture':'')))
 show('status',!setup)
 txt('hint',study?'Évaluation du point de vue des Blancs. Reviens en arrière et joue une autre suite pour explorer une variante.':online?'Entre le pseudo de ton ami pour un défi privé, ou laisse le champ vide pour une partie publique. Reste dans cet onglet pour recevoir les défis.':'Sélectionne une pièce puis sa destination. La position 518 est celle des échecs classiques.')
 txt('new',study?'Autre position':'Nouvelle partie');$('new').disabled=live()
 txt('draw',g.offer?(mode==='local'||g.offer!==myColor()?'Accepter la nulle':'Nulle proposée'):'Nulle')
 $('draw').disabled=live()&&g.offer===myColor()
 txt('claim',g.claim?'Réclamer la nulle':claim?'Annuler':'Réclamer')
 $('claim').disabled=live()&&myColor()!==g.turn
 $('moves').replaceChildren()
 g.moves.forEach((s,i)=>{
 if(i%2===0){let l=document.createElement('span');l.textContent=(i/2+1)+'.';$('moves').append(l)}
 let e=document.createElement('button');e.textContent=s;e.className=i+1===ply?'on':'';e.onclick=()=>go(i+1);$('moves').append(e)
 })
 let e=$('moves').querySelector('.on');if(e)$('moves').scrollTop=e.offsetTop-$('moves').offsetTop-52
 $('prev').disabled=$('first').disabled=!ply;$('next').disabled=$('last').disabled=ply===g.moves.length
 board();clocks();analyze()
}
function go(i){ply=i;sel=null;claim=false;render()}
function preview(n){if(!Number.isInteger(n)||n<0||n>959)return;g=fresh(n);$('num').value=n;go(0)}
function reset(){setup=true;flip=false;preview(g.n)}
click('flip',()=>{flip=!flip;board();clocks()})
click('first',()=>go(0));click('prev',()=>go(ply-1));click('next',()=>go(ply+1));click('last',()=>go(g.moves.length))
click('minus',()=>preview((g.n+959)%960));click('plus',()=>preview((g.n+1)%960));click('random',()=>preview(Math.floor(Math.random()*960)))
$('num').oninput=()=>{let n=$('num').valueAsNumber;if(Number.isInteger(n)&&n>=0&&n<960){g=fresh(n);go(0)}}
click('new',()=>{if(mode==='local'&&!g.result&&!confirm('Quitter la partie en cours ?'))return;if(mode==='online')hiddenGame=g.id;reset()})
click('resign',()=>{if(confirm('Abandonner la partie ?'))send('resign')})
click('draw',()=>send('draw'))
click('claim',()=>{if(g.claim)send('claim');else{claim=!claim;if(claim)toast('Joue le coup prévu pour réclamer une répétition ou les 50 coups.');render()}})
for(let [t,i,label] of [[1,0,'Bullet'],[3,2,'Blitz'],[5,0,'Blitz'],[10,0,'Rapide'],[15,10,'Rapide'],[0,0,'Sans limite']]){
 let b=document.createElement('button');b.innerHTML=(t?t+' + '+i:'∞')+'<small>'+label+'</small>';b.className=t?'':'on'
 b.onclick=()=>{$('minutes').value=t;$('inc').value=i;highlight();b.className='on'};$('quick').append(b)
}
function highlight(){for(let b of $('quick').children)b.className=''}
$('minutes').oninput=$('inc').oninput=highlight
click('start',()=>{
 let t=$('minutes').valueAsNumber,inc=$('inc').valueAsNumber
 if(!$('num').value||!$('num').checkValidity())return toast('Choisis un numéro de 0 à 959')
 if(mode!=='study'&&(!Number.isInteger(t)||!Number.isInteger(inc)||t<0||t>180||inc<0||inc>60||!t&&inc))return toast('Vérifie la cadence. Sans limite = 0 + 0.')
 if(mode==='online')return api('create',{pos:$('pick').value==='random'?-1:g.n,t,inc,side:$('side').value,friend:$('friend').value.trim()})
 setup=false;g=mode==='study'?fresh(g.n):fresh(g.n,t,inc);go(0)
})
for(let tab of ['local','online','study'])click(tab,()=>{
 if(tab===mode){if(tab==='online'&&!offline)api('state');return}
 if(live()||net.q||pending&&pending!=='state')return toast('Termine la partie ou annule la recherche avant de changer de mode.')
 if(mode==='local')localGame={g,setup,ply,flip}
 if(tab==='study'&&!setup){mode=tab;g=structuredClone(g);g.t=0;go(ply);return}
 mode=tab
 if(tab==='local'&&localGame){({g,setup,ply,flip}=localGame);go(ply)}
 else if(tab==='study'){setup=false;go(0)}
 else{reset();if(!offline)api('state')}
})
click('export',()=>{
 let result=g.result.startsWith('Nulle')?'1/2-1/2':!g.result?'*':(g.result.includes('Blancs')!==g.result.includes('abandonnent')?'1-0':'0-1')
 let tags={Event:'Cavalier 960',White:g.players?.[0]||'Blancs',Black:g.players?.[1]||'Noirs',Variant:'Chess960',SetUp:1,FEN:initial(g.n),Result:result}
 let pgn=Object.entries(tags).map(([k,v])=>'['+k+' "'+v+'"]').join('\n')+'\n\n'+g.moves.map((s,i)=>(i%2?'':(i/2+1)+'. ')+s).join(' ')+' '+result
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([pgn],{type:'application/x-chess-pgn'}));a.download='Cavalier-'+g.n+'.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
const js=URL.createObjectURL(new Blob([WORKERDATA],{type:'text/javascript'}))
function analyze(){
 worker?.terminate();worker=null
 if(mode!=='study'||setup)return
 const b=load(g.fens[ply])
 if(b.isEnd()){txt('analysis','Position finale');return}
 txt('analysis','Stockfish 17.1 Lite · Calcul…')
 let w=worker=new Worker(js)
 w.onerror=()=>{if(worker===w)txt('analysis','Moteur indisponible. Essaie Chrome ou Firefox.')}
 w.onmessage=({data:s})=>{
 if(w!==worker)return
 if(s==='uciok'){for(let cmd of ['setoption name UCI_Chess960 value true','position fen '+initial(g.n)+' moves '+g.uci.slice(0,ply).join(' '),'go depth 16'])w.postMessage(cmd)}
 let m=s.match(/depth (\d+).* score (cp|mate) (-?\d+).* pv (.+)/)
 if(!m)return
 let val=Number(m[3])*(b.turn==='white'?1:-1),line=[],x=b.clone()
 for(let u of m[4].trim().split(' ').slice(0,8)){
 let mv=parseUci(u);if(!mv||!x.isLegal(mv))break
 line.push(san.makeSan(x,mv));x.play(mv)}
 $('analysis').innerHTML='<small>Stockfish 17.1 Lite · Profondeur '+m[1]+'</small><b>'+(m[2]==='mate'?'Mat '+val:(val>0?'+':'')+(val/100).toFixed(2))+'</b> &nbsp; '+line.join(' ')
 }
 w.postMessage('uci')
}
async function api(a,data={}){
 if(pending){if(a!=='state')setTimeout(()=>api(a,data),100);return}
 pending=a
 let wait=setTimeout(()=>{connection.textContent='Démarrage du serveur gratuit… Cela peut prendre une minute.'},2000)
 if(!me)connection.textContent=a==='register'?'Création du compte…':'Connexion au serveur…'
 try{
 const headers={'X-C960':'1','Content-Type':'application/json'}
 if(hosted&&session)headers.Authorization='Bearer '+session
 const r=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({a,...data}),signal:AbortSignal.timeout(90000),referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error()
 let z=await r.json()
 if(mode!=='online')return
 if(hosted&&z.session){remember(z.session);delete z.session}
 if(hosted&&z.guest)remember('')
 connection.textContent=z.n?'● Connecté · '+z.n:'● Serveur disponible · Choisis un pseudo unique et un mot de passe dédié.'
 if(z.error)return toast(z.error)
 let changed=me!==(z.n||'')||!!net.q!==!!z.q
 me=z.n||'';net=z
 if(!me){if(!setup||changed)reset();return}
 $('pass').value=''
 if(z.g&&z.g.id!==hiddenGame&&(!z.q||!z.g.result)){
 let x=z.g
 let redraw=setup||x.id!==g.id||x.moves.length!==g.moves.length||x.result!==g.result||x.offer!==g.offer
 if(setup||x.id!==g.id||ply===g.moves.length)ply=x.moves.length
 x.stamp=Date.now();g=x
 if(setup)flip=myColor()==='black'
 setup=false
 if(redraw){sel=null;render()}
 }else if(changed)render()
 txt('logout',me+' · Déconnexion')
 $('waiting').replaceChildren();$('offers').replaceChildren()
 const describe=q=>(q.t?q.t+' + '+q.inc:'∞')+' · '+(q.pos===-1?'Aléatoire':'N° '+q.pos)+' · '+(q.side==='any'?'Couleur libre':name(q.side))
 if(z.q){let b=document.createElement('button');b.textContent='Annuler';b.onclick=()=>api('cancel');txt('waiting','En attente '+(z.q.friend?'de '+z.q.friend:'')+' · '+describe(z.q)+' ');$('waiting').append(b)}
 txt('offers',z.list.length?'Défis disponibles':'Aucun défi disponible')
 for(let q of z.list){let b=document.createElement('button');b.textContent='Rejoindre '+q.n+' · '+describe(q);b.onclick=()=>api('join',{k:q.n});$('offers').append(b)}
 }catch(e){connection.textContent='Connexion interrompue. Touche En ligne pour réessayer.'}finally{clearTimeout(wait);pending=false}
}
$('auth').onsubmit=e=>{e.preventDefault();api('login',{n:$('user').value,p:$('pass').value})}
click('register',()=>api('register',{n:$('user').value,p:$('pass').value}))
click('logout',()=>api('logout'))
async function refresh(){
 if(mode==='online'&&me&&!offline&&!document.hidden)await api('state')
 setTimeout(refresh,live()?850:3500)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='online'&&!offline)api('state')})
refresh()
render()

import {appearance} from "./appearance.mjs"
appearance()
