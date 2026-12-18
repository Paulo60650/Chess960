import {createClub} from './club.mjs'
let club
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
// Maia 3 is optional. Only the chosen position and level are processed, locally.
$('heading').insertAdjacentHTML('afterend',`
<div id="maiaOptions">
<div id="maiaChoice"><button id="hotseat" class="on">À deux</button><button id="vsMaia">Maia 3</button></div>
<div id="maiaSettings" hidden>
<div class="row"><label>Niveau indicatif<select id="skill">${[800,1000,1200,1400,1600,1800,2000,2200].map(n=>'<option '+(n===1400?'selected':'')+'>'+n+'</option>').join('')}</select></label>
<label>Ta couleur<select id="human"><option value="white">Blancs</option><option value="black">Noirs</option><option value="any">Hasard</option></select></label></div>
<div id="maiaIntro"><a href="https://github.com/CSSLab/maia3" target="_blank" rel="noopener">Maia 3</a> joue sur cet appareil. Premier chargement d’environ 57 Mo. Niveau indicatif en Chess960.</div>
</div></div>`)
$('status').insertAdjacentHTML('afterend','<div id="maiaBox" hidden><div id="maiaState" role="status"></div><progress id="maiaProgress" max="100" hidden></progress><button id="retryMaia" hidden>Réessayer</button></div>')
let vs=false,engine=null,ready=false,loading=false,thinking=null,issue='',watchdog
const maiaGame=()=>mode==='local'&&!setup&&!!g.bot
const botTurn=()=>maiaGame()&&!g.result&&g.turn===g.bot
function setOpponent(value){
 vs=value
 $('hotseat').classList.toggle('on',!vs);$('vsMaia').classList.toggle('on',vs)
 render()
}
$('maiaProgress').insertAdjacentHTML('afterend','<button id="cancelMaia" hidden>Annuler le chargement</button>')
click('cancelMaia',()=>{resetEngine();if(maiaGame())issue='Chargement interrompu.';render()})
click('hotseat',()=>setOpponent(false))
click('vsMaia',()=>setOpponent(true))
click('retryMaia',()=>{issue='';launchMaia()})
function resetEngine(){
 clearTimeout(watchdog);engine?.terminate();engine=null;ready=false;thinking=null;loading=false
}
function engineError(){
 resetEngine()
 issue='Maia 3 n’a pas pu démarrer. Vérifie la connexion et les ressources du navigateur.'
 render()
}
function launchMaia(){
 if(loading||ready)return
 issue='';loading=true
 if(offline){loading=false;issue='Ouvre la version web de Cavalier 960 pour utiliser Maia.';render();return}
 try{
 const w=engine=new Worker('./maia3-worker.mjs',{type:'module'})
 watchdog=setTimeout(engineError,180000)
 w.onerror=()=>{if(engine===w)engineError()}
 w.onmessage=({data})=>{
 if(engine!==w)return
 if(data.error)return engineError()
 if(data.progress!=null){
 $('maiaProgress').value=data.progress
 txt('maiaState',data.progress===100?'Initialisation de Maia…':'Chargement de Maia · '+data.progress+' %')
 return
 }
 clearTimeout(watchdog)
 if(data.ready){
 ready=true;loading=false;$('start').disabled=false;if(maiaGame())g.stamp=Date.now()
 if(setup&&mode==='local'&&vs)$('start').click()
 else render()
 return
 }
 const task=thinking
 if(!task||!data.scores)return
 setTimeout(()=>{
 if(thinking!==task||engine!==w)return
 thinking=null
 if(!botTurn()||task.game!==g||task.ply!==g.moves.length){render();return}
 try{
 const move=chooseMaia(task.moves,data.scores)
 action(g,g.bot,'move',move);go(g.moves.length)
 }catch(e){engineError()}
 },Math.max(0,480-(performance.now()-task.since)))
 }
 w.postMessage({init:true});$('maiaProgress').value=0
 render()
 }catch{engineError()}
}
// Maia uses a1=0, white to move, 64 x 12 piece channels and 4352 move scores.
// chessops supplies legal moves, including Chess960 king-to-rook castling.
function encodeMaia(board){
 const tokens=new Float32Array(768),moves=[]
 const flipRank=board.turn==='black'?56:0
 for(const [sq,p] of board.board){
 const role=['pawn','knight','bishop','rook','queen','king'].indexOf(p.role)
 tokens[(sq^flipRank)*12+role+(p.color===board.turn?0:6)]=1
 }
 for(const [from,dests] of board.allDests())for(const to of dests){
 const a=from^flipRank,b=to^flipRank,u=makeSquare(from)+makeSquare(to)
 if(board.board.pawn.has(from)&&b>=56){
 for(const [k,suffix] of [...'qrbn'].entries())moves.push([u+suffix,4096+(a%8)*32+(b%8)*4+k])
 }else{
 const castle=board.board.king.has(from)&&board.board[board.turn].has(to)
 // Standard castling logits are proxies for the two Chess960 castles.
 // Keep the true UCI_Chess960 move even if the king does not move.
 moves.push([u,castle?4*64+(b>a?6:2):a*64+b])
 }
 }
 return {tokens,moves}
}
function chooseMaia(moves,scores){
 const peak=Math.max(...moves.map(([,i])=>scores[i]))
 const weights=moves.map(([,i])=>Math.exp(scores[i]-peak))
 let pick=Math.random()*weights.reduce((a,b)=>a+b,0)
 for(let i=0;i<moves.length;i++)if((pick-=weights[i])<=0)return moves[i][0]
 return moves.at(-1)[0]
}
function updateMaia(){
 const preparing=mode==='local'&&setup&&vs
 show('maiaOptions',mode==='local'&&setup)
 show('maiaSettings',vs)
 show('maiaBox',(preparing||maiaGame())&&(loading||!!issue||botTurn()))
 show('maiaProgress',loading);show('cancelMaia',loading)
 show('retryMaia',!!issue&&!offline)
 $('start').disabled=loading
 $('hotseat').disabled=loading
 if(preparing)txt('start',loading?'Chargement…':'Jouer contre Maia')
 if(loading)txt('maiaState','Chargement de Maia…')
 else if(issue)txt('maiaState',issue)
 else if(botTurn())txt('maiaState','Maia réfléchit…')
 if(!botTurn()||thinking||!ready||issue)return
 if(g.claim){action(g,g.bot,'claim');render();return}
 const {tokens,moves}=encodeMaia(load(g.fens.at(-1)))
 thinking={game:g,ply:g.moves.length,moves,since:performance.now()}
 watchdog=setTimeout(engineError,30000)
 engine.postMessage({tokens,level:g.skill},[tokens.buffer])
}

function clocks(){
 for(let [id,c] of [['top',flip?'white':'black'],['bottom',flip?'black':'white']]){
 let t=Math.max(0,Math.ceil((g[c]-(g.turn===c&&!g.result&&!setup?Date.now()-g.stamp:0))/1000)),s=g.t?Math.floor(t/60)+':'+String(t%60).padStart(2,'0'):'∞'
 let label=g.players?.[c==='white'?0:1]||name(c)
 let html='<span>'+(c==='white'?'○ ':'● ')+label+(me&&label===me?' · toi':'')+'</span>'+club.captured(c)+'<span class="clock '+(g.turn===c&&!g.result?'active':'')+'">'+s+'</span>'
 if($(id).innerHTML!==html)$(id).innerHTML=html
 }}
setInterval(()=>{if(!setup&&mode==='local'&&!g.result&&!(maiaGame()&&(loading||issue))){clock(g);if(g.result)render()}clocks()},200)
function board(){
 const b=load(g.fens[ply]),d=sel===null?null:b.dests(sel),last=ply?parseUci(g.uci[ply-1]):null
 $('board').replaceChildren()
 for(let i=0;i<64;i++){
 let k=flip?i^7:i^56,p=b.board.get(k),sq=makeSquare(k),el=document.createElement('button')
 el.className='sq'+((i%8+(i>>3))%2?' dark':'')+(last&&(last.from===k||last.to===k)?' last':'')+(sel===k?' sel':'')+(p?.role==='king'&&p.color===b.turn&&b.isCheck()?' check':'')+(d?.has(k)?' dest'+(p?' take':'')+(p?.color===b.turn?' castle':''):'')
 el.dataset.sq=sq;el.title=sq;el.setAttribute('aria-label',sq+(p?' '+p.role+' '+p.color:''))
 el.innerHTML=(i%8===0?'<i>'+sq[1]+'</i>':'')+(i>=56?'<i class="file">'+sq[0]+'</i>':'')+(p?'<piece class="'+p.role+' '+p.color+'"></piece>':'')
 el.onclick=()=>choose(k,b);$('board').append(el)
 }
 club?.sync()
}
function choose(k,b){
 if(setup){if(mode==='local')toast('Lance la partie ou ouvre Analyse');return}
 if(club?.before(k))return
 if(botTurn())return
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
 try{action(g,maiaGame()&&a==='resign'?other(g.bot):g.turn,a,u);ply=g.moves.length}catch(e){toast(e.message)}
 render()
}
function render(){
 let study=mode==='study',online=mode==='online',auth=!online||!!me
 for(let k of ['local','online','study'])$(k).classList.toggle('on',mode===k)
 connection.hidden=!online||offline
 show('login',online&&!me);show('offline',offline);show('auth',!offline)
 show('setup',setup&&auth&&!(online&&net.q));show('netsettings',online);show('timing',!study);show('lobby',online&&me&&(setup||!!g.result))
 $('rated').disabled=!hosted||net.v!==21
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
 show('draw',!maiaGame())
 if(maiaGame())$('claim').disabled=botTurn()
 $('moves').replaceChildren()
 g.moves.forEach((s,i)=>{
 if(i%2===0){let l=document.createElement('span');l.textContent=(i/2+1)+'.';$('moves').append(l)}
 let e=document.createElement('button');e.textContent=s;e.className=i+1===ply?'on':'';e.onclick=()=>go(i+1);$('moves').append(e)
 })
 let e=$('moves').querySelector('.on');if(e)$('moves').scrollTop=e.offsetTop-$('moves').offsetTop-52
 $('prev').disabled=$('first').disabled=!ply;$('next').disabled=$('last').disabled=ply===g.moves.length
 board();clocks();analyze();updateMaia()
}
function go(i){ply=i;sel=null;claim=false;render()}
function preview(n){if(!Number.isInteger(n)||n<0||n>959)return;g=fresh(n);$('num').value=n;go(0)}
function reset(){setup=true;flip=false;preview(g.n)}
click('flip',()=>{flip=!flip;board();clocks()})
click('first',()=>go(0));click('prev',()=>go(ply-1));click('next',()=>go(ply+1));click('last',()=>go(g.moves.length))
click('minus',()=>preview((g.n+959)%960));click('plus',()=>preview((g.n+1)%960));click('random',()=>preview(Math.floor(Math.random()*960)))
$('num').oninput=()=>{let n=$('num').valueAsNumber;if(Number.isInteger(n)&&n>=0&&n<960){g=fresh(n);go(0)}}
click('new',()=>{if(mode==='local'&&!g.result&&!confirm('Quitter la partie en cours ?'))return;if(mode==='online')hiddenGame=g.id;if(maiaGame())issue='';reset()})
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
 if(mode==='online')return api('create',{rated:!$('rated').disabled&&$('rated').value==='yes',pos:$('pick').value==='random'?-1:g.n,t,inc,side:$('side').value,friend:$('friend').value.trim()})
 if(mode==='local'&&vs&&!ready){launchMaia();return}
 setup=false;g=mode==='study'?fresh(g.n):fresh(g.n,t,inc)
 if(mode==='local')g.localId=gameId()
 if(mode==='local'&&vs){
 const side=$('human').value
 const human=side==='any'?(Math.random()<.5?'white':'black'):side
 g.bot=other(human);g.skill=Number($('skill').value);flip=human==='black'
 g.players=['white','black'].map(c=>c===human?'Toi':'Maia 3 · '+g.skill)
 }
 go(0)
})
for(let tab of ['local','online','study'])click(tab,()=>{
 if(loading)return toast('Chargement de Maia en cours')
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
 const r=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({a,...data,visible:club?.present()}),signal:AbortSignal.timeout(90000),referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error()
 let z=await r.json()
 if(mode!=='online')return
 if(hosted&&z.session){remember(z.session);delete z.session}
 if(z.guest){hiddenGame='';if(hosted)remember('')}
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
 if(setup||redraw&&x.moves.length===0)flip=myColor()==='black'
 setup=false
 if(redraw){sel=null;render()}
 }else if(changed)render()
 txt('logout',me+' · Déconnexion')
 $('waiting').replaceChildren();$('offers').replaceChildren()
 const describe=q=>(q.rated?'Classée':'Amicale')+' · '+(q.t?q.t+' + '+q.inc:'∞')+' · '+(q.pos===-1?'Aléatoire':'N° '+q.pos)+' · '+(q.side==='any'?'Couleur libre':name(q.side))
 if(z.q){let b=document.createElement('button');b.textContent='Annuler';b.onclick=()=>api('cancel');txt('waiting','En attente '+(z.q.friend?'de '+z.q.friend:'')+' · '+describe(z.q)+' ');$('waiting').append(b)}
 txt('offers',z.list.length?'Défis disponibles':'Aucun défi disponible')
 for(let q of z.list){let b=document.createElement('button');b.textContent='Rejoindre '+q.n+' · '+describe(q);b.onclick=()=>api('join',{k:q.n,rated:!!q.rated,key:q.key});$('offers').append(b)}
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
import {appearance} from "./appearance.mjs"
function gameId(){return crypto.randomUUID?.()||Date.now()+'-'+Math.random()}
appearance()
club=createClub(()=>({mode,setup,g,ply,flip,me,session,net,hosted,endpoint,live:live(),busy:loading||pending&&pending!=='state'}),{
 toast,
 drag(a,b){sel=a;choose(b,load(g.fens[ply]))},
 premove(u){claim=false;move(u)},
 review(v){
 if(mode==='local')localGame={g,setup,ply,flip}
 mode='study';setup=false;g=structuredClone(v);g.t=0;flip=!!(me&&g.players?.[1]===me);go(0)
 },
 again(){
 if(!g.result||setup)return
 if(mode==='online'){
 if(g.rated&&!confirm('Proposer une revanche classée avec les couleurs inversées ?'))return
 const conf={pos:g.n,t:g.t,inc:g.inc,friend:g.players.find(n=>n!==me),side:other(myColor()),rated:!!g.rated}
 hiddenGame=g.id;reset();api('create',conf);return
 }
 const prev=g
 g=fresh(prev.n,prev.t,prev.inc);g.localId=gameId()
 if(prev.bot){g.bot=other(prev.bot);g.skill=prev.skill;g.players=[...prev.players].reverse();flip=g.bot==='white'}
 else flip=!flip
 go(0)
 }
})
refresh()
render()
