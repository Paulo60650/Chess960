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
 board();clocks();analyze();updateMaia();school.sync()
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
const school=academy()
refresh()
render()
function academy(){
 const style=document.createElement('style')
 style.textContent=`
 #lab{padding:0;width:min(650px,96vw);max-height:92dvh;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:18px}
 #lab::backdrop{background:#12112aba}
 #lab .strip,#academyBar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:10px 0}
 #lab .tabs{position:sticky;top:0;background:var(--paper);padding:12px;border-bottom:1px solid var(--line);z-index:2;margin:0}
 #lab button:not(.sq),#academyBar button,#report{font-size:13px;padding:9px 10px}
 #lab .strip>*,#academyBar button{flex:1}
 #lab .strip #dismiss{flex:0 0 36px}
 #labBody{padding:16px 18px 22px}
 #labBody h2{font:750 22px system-ui;margin:0 0 10px}
 #labBody p{font-size:14px;line-height:1.55;margin:9px 0}
 #lab small{color:var(--muted);display:block;line-height:1.5}
 #lab button.hot,#academyBar button.hot,#report{background:#a44b22;color:white;border:1px solid #a44b22}
 #lab button.hot:hover,#academyBar button.hot:hover,#report:hover{background:#893815}
 #labBoard{display:grid;grid-template-columns:repeat(8,1fr);margin:12px auto;width:min(100%,45dvh,385px);aspect-ratio:1;border-radius:8px;overflow:hidden}
 #labBoard .sq{padding:0}
 #labBoard .sel{background:#ffaf50}
 #labBoard .answer{box-shadow:inset 0 0 0 4px #a44b22}
 #lab .grid960{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
 #lab .grid960 button{padding:6px 2px;font-size:12px}
 #lab .grid960 span{display:block;font:15px Georgia;letter-spacing:-1px}
 #lab .panel{border-radius:12px;background:var(--shade);padding:12px;margin:10px 0;line-height:1.6}
 #lab progress,#report{width:100%;margin:7px 0;accent-color:#c06128}
 #lab .curve{width:100%;height:94px;background:linear-gradient(#fff 50%,#34314d 50%);border-radius:9px;border:1px solid var(--line);cursor:crosshair}
 #lab .movegrid{display:grid;grid-template-columns:1fr 1fr;gap:5px}
 #lab .movegrid button{text-align:left}
 #lab .loss{border-left:4px solid #dc6531}
 #lab .mist{border-left:4px solid #e8ab41}
 #lab .tabs button{padding:9px 4px}
 #lab select,#lab input{width:100%}
 @media(max-width:440px){#labBody{padding:10px}#lab .grid960{grid-template-columns:1fr 1fr}#lab .tabs{padding:8px;gap:4px}#lab .tabs button{font-size:12px}}
 `
 document.head.append(style)
 $('status').insertAdjacentHTML('beforebegin','<div id="academyBar"><button id="daily" class="hot">Du jour</button><button id="explore">960 positions</button><button id="practice">Entraînement</button></div>')
 $('moves').insertAdjacentHTML('beforebegin','<button id="report" hidden>Bilan Stockfish</button>')
 document.body.insertAdjacentHTML('beforeend','<dialog id="lab" aria-label="Académie Chess960"><div class="strip tabs"><button>Explorer</button><button>Roque</button><button>Puzzles</button><button>Bilan</button><button id="dismiss" aria-label="Fermer">×</button></div><div id="labBody"></div></dialog>')
 const lab=$('lab'),body=$('labBody'),tabs=[...lab.querySelector('.tabs').children]
 const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('c960.'+k))??d}catch{return d}}
 const save=(k,d)=>{try{localStorage.setItem('c960.'+k,JSON.stringify(d))}catch{toast('Espace insuffisant pour la progression.')}}
 const el=(tag,text,cls='',host=body)=>{const a=document.createElement(tag);a.className=cls;if(text!=null)a.textContent=text;host.append(a);return a}
 const btn=(title,f,host=body,cls='')=>{let b=el('button',title,cls,host);b.onclick=f;return b}
 const strip=()=>el('div',null,'strip'),note=t=>el('p',t),small=t=>el('small',t)
 const day=()=>{const d=new Date();return (Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000)*137+17)%960}
 let chosen=day(),tab=-1,pool=read('puzzles',[]),done=new Set(read('done',[])),scores=read('eval10',{}),filter=false
 const figurines=r=>r.replace(/./g,x=>({R:'♖',B:'♗',Q:'♕',K:'♔',N:'♘'})[x])
 const labels=['Excellent','Bon','Imprécision','Erreur','Gaffe']
 const fmt=x=>Math.abs(x)>=99000?(x>0?'Mat blanc':'Mat noir'):(x>0?'+':'')+(x/100).toFixed(2)
 let job=null,last='',summary=null,selected=0,tried='',finishedId='',match=null
 function stop(){
 if(job){job.w.terminate();clearTimeout(job.timer);job=null}
 }
 function evaluate(game,end,fail,progress=()=>{}){
 stop()
 let w
 try{w=new Worker(js)}catch{return fail()}
 const task=job={w},all=[]
 function error(){if(task===job){stop();fail()}}
 function send(cmd){w.postMessage(cmd)}
 function next(){
 clearTimeout(task.timer)
 if(all.length===game.fens.length){stop();end(all);return}
 const i=all.length,b=load(game.fens[i]),sign=b.turn==='white'?1:-1
 if(b.isEnd()){all.push({v:b.isCheckmate()?-sign*100000:0,lines:[]});next();return}
 const lines=[]
 task.timer=setTimeout(error,35000)
 w.onmessage=({data:s})=>{
 if(task!==job||typeof s!=='string')return
 if(s.startsWith('bestmove')){
 if(!lines[0])return error()
 all.push({v:lines[0].v,lines:lines.filter(Boolean)})
 progress(all.length);next();return
 }
 const m=s.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/)
 if(!m)return
 const x=b.clone(),seq=[],moves=[]
 for(const u of m[4].trim().split(' ').slice(0,6)){
 const mv=parseUci(u)
 if(!mv||!x.isLegal(mv))break
 moves.push(san.makeSan(x,mv));seq.push(u);x.play(mv)
 }
 if(seq.length)lines[+m[1]-1]={u:seq[0],text:moves.join(' '),v:sign*(m[2]==='mate'?Math.sign(+m[3])*(100000-Math.abs(+m[3])):+m[3])}
 }
 send('position fen '+initial(game.n)+(i?' moves '+game.uci.slice(0,i).join(' '):''))
 send('go depth 10')
 }
 task.timer=setTimeout(error,35000)
 w.onerror=error
 w.onmessage=({data:s})=>{if(s==='uciok'){
 send('setoption name UCI_Chess960 value true');send('setoption name MultiPV value 2');next()
 }}
 send('uci')
 }
 function boardView(b,act,flip=false,show=[]){
 const grid=el('div',null,'cg-wrap');grid.id='labBoard'
 let from=null
 function draw(){
 grid.replaceChildren()
 for(let i=0;i<64;i++){
 const k=flip?i^7:i^56,p=b.board.get(k),sq=makeSquare(k)
 const cell=btn('',()=>{
 if(!act)return
 if(from===null){if(p?.color===b.turn){from=k;draw()}return}
 const a=from;from=null
 if(a!==k)act(a,k,draw)
 draw()
 },grid,'sq'+((i%8+(i>>3))%2?' dark':'')+(from===k?' sel':'')+(show.includes(k)?' answer':''))
 cell.setAttribute('aria-label',sq+(p?' '+p.role+' '+p.color:''))
 if(p)el('piece',null,p.color+' '+p.role,cell)
 if(i%8===0)el('i',sq[1],'',cell)
 if(i>=56)el('i',sq[0],'file',cell)
 }
 }
 draw();return grid
 }
 function open(n){
 if(live()||net.q||loading||pending&&pending!=='state'||mode==='local'&&!setup&&!g.result)return toast('Termine la partie ou annule la recherche avant l’entraînement.')
 if(tab===0&&job?.preview)stop()
 tab=n;tabs.slice(0,4).forEach((a,i)=>a.className=i===n?'on':'')
 if(!lab.open)lab.showModal()
 body.replaceChildren();lab.scrollTop=0
 ;[explorer,castle,puzzles,report][n]()
 }
 function explorer(){
 const today=day()
 el('h2',(today===chosen?'Position du jour':'Position')+' · N° '+chosen)
 const bar=strip()
 btn('‹',()=>pick((chosen+959)%960),bar)
 const input=el('input',null,'',bar);input.type='number';input.min=0;input.max=959;input.value=chosen;input.setAttribute('aria-label','Position de 0 à 959')
 input.onchange=()=>{if(input.value&&input.checkValidity())pick(Number(input.value))}
 btn('›',()=>pick((chosen+1)%960),bar)
 btn('Du jour',()=>pick(today),bar)
 boardView(load(initial(chosen)))
 const line=el('div',scores[chosen]||'Évaluation du point de vue des Blancs','panel')
 const row=strip()
 btn('Jouer',()=>{
 lab.close()
 if(mode==='study'){
 if(localGame&&!localGame.setup&&!localGame.g.result&&!confirm('Remplacer ta partie locale en cours ?'))return
 mode='local';localGame=null
 }
 reset();preview(chosen)
 if(mode==='online')$('pick').value='chosen'
 $('start').scrollIntoView({block:'center'})
 },row,'hot')
 const ev=btn('Évaluer',()=>{
 ev.disabled=true;line.textContent='Stockfish 17.1 · Calcul…'
 evaluate(fresh(chosen),a=>{
 const t=fmt(a[0].v)+' · '+a[0].lines[0].text
 scores[chosen]=t;save('eval10',scores);line.textContent=t;ev.disabled=false
 },()=>{line.textContent='Calcul indisponible. Réessaie.';ev.disabled=false})
 if(job)job.preview=true
 },row)
 if(job&&!job.preview){ev.disabled=true;ev.id='pendingEval';ev.textContent='Bilan en cours…'}
 btn('Roquer',()=>open(1),row)
 small('Stockfish · profondeur 10. Les positions évaluées sont mémorisées ici.')
 el('h3',done.size+' / 960 positions jouées')
 const p=el('progress');p.max=960;p.value=done.size
 small('Parties terminées sur cet appareil, y compris les parties en ligne ouvertes dans l’historique.')
 const menu=strip()
 btn(filter?'Toutes les positions':'À découvrir',()=>{filter=!filter;open(0)},menu,filter?'on':'')
 const list=Array.from({length:960},(_,i)=>i).filter(i=>!filter||!done.has(i))
 let page=Math.max(0,Math.floor(list.indexOf(chosen)/24))
 const prev=btn('‹',()=>{page--;fill()},menu),index=el('small',null,'',menu),next=btn('›',()=>{page++;fill()},menu)
 const grid=el('div',null,'grid960')
 function fill(){
 grid.replaceChildren();prev.disabled=!page;next.disabled=(page+1)*24>=list.length
 index.textContent=list.length?(page+1)+' / '+Math.ceil(list.length/24):'Terminé'
 for(const n of list.slice(page*24,page*24+24)){
 const b=btn((done.has(n)?'✓ ':'')+'N° '+n+(scores[n]?' '+scores[n].split(' ')[0]:''),()=>pick(n),grid,n===chosen?'on':'')
 el('span',figurines(rank(n)),'',b)
 }
 }
 fill()
 }
 function pick(n){chosen=n;open(0)}
 let right=true,black=false
 function castle(){
 const r=rank(chosen),k=r.indexOf('K'),t=right?r.lastIndexOf('R'):r.indexOf('R'),base=black?56:0
 const pieces=[...r].map((x,i)=>i===t||i===k?x:'1').join('').replace(/1+/g,s=>s.length)
 const fen=(black?pieces.toLowerCase()+'/8/8/8/8/8/PPPPPPPP/4K3 b ':'4k3/pppppppp/8/8/8/8/8/'+pieces+' w ')+(black?'kq':'KQ')[right?0:1]+' - 0 1'
 const b=load(fen)
 el('h2','Roque · N° '+chosen)
 const bar=strip()
 btn('Petit',()=>{right=true;open(1)},bar,right?'on':'')
 btn('Grand',()=>{right=false;open(1)},bar,right?'':'on')
 btn(black?'Noirs':'Blancs',()=>{black=!black;open(1)},bar)
 note('Position simplifiée. Touche le roi, puis la tour du '+(right?'petit':'grand')+' roque.')
 let won=false
 boardView(b,(from,to)=>{
 if(won)return
 const m={from,to}
 if(from!==base+k||to!==base+t||!b.isLegal(m)){msg.textContent='Réessaie en partant du roi vers la tour.';return}
 b.play(m);won=true
 msg.textContent='Bravo ! Roi en '+makeSquare(base+(right?6:2))+', tour en '+makeSquare(base+(right?5:3))+'.'
 },black)
 const msg=el('div','Le roi ne peut pas être en échec ni traverser ou atteindre une case attaquée.','panel')
 btn('Autre exercice',()=>{chosen=Math.floor(Math.random()*960);right=!right;open(1)},body,'hot')
 }
 function puzzleCard(q,next,record=false){
 const b=load(q.fen),target=parseUci(q.u),marks=[]
 let solved=false
 note(name(b.turn)+' au trait · Trouve le premier choix de Stockfish.')
 const grid=boardView(b,(from,to,paint)=>{
 if(solved)return
 const m={from,to}
 if(target.promotion&&target.from===from&&target.to===to){
 $('coachPromo')?.remove();const tray=strip();tray.id='coachPromo'
 for(const [role,title] of [['queen','Dame'],['rook','Tour'],['knight','Cavalier'],['bishop','Fou']])btn(title,()=>{tray.remove();test({...m,promotion:role});paint()},tray)
 return
 }
 test(m)
 },b.turn==='black',marks)
 function test(m){
 if(solved)return
 if(!b.isLegal(m)||!b.dests(m.from).has(m.to)){msg.textContent='Ce coup est illégal. Réessaie.';return}
 if(m.from!==target.from||m.to!==target.to||m.promotion!==target.promotion){msg.textContent=san.makeSan(b,m)+' est légal. Cherche le coup préféré du moteur.';return}
 b.play(m);solved=true;msg.textContent='Bravo ! '+q.line
 if(record){q.solved=true;save('puzzles',pool)}
 }
 const msg=el('div','Sélectionne la pièce puis sa destination. Pour roquer, touche le roi puis la tour.','panel')
 const row=strip()
 btn('Indice',()=>{if(!solved)msg.textContent='Départ en '+makeSquare(target.from)},row)
 btn('Solution',()=>{if(!solved){solved=true;msg.textContent=q.line;for(const k of [target.from,target.to])grid.children[b.turn==='black'?k^7:k^56].classList.add('answer')}},row)
 btn('Suivant',next,row,'hot')
 }
 let pi=0
 function puzzles(){
 el('h2','Mes puzzles')
 if(!pool.length){note('Les imprécisions, erreurs et gaffes de tes parties analysées deviennent des exercices ici. Ouvre une partie terminée dans Historique, puis choisis Bilan Stockfish.');return}
 pi%=pool.length
 const q=pool[pi]
 small(pool.filter(p=>p.solved).length+' résolus sur '+pool.length+' · Exercice '+(pi+1)+' · Position '+q.n)
 puzzleCard(q,()=>{pi++;open(2)},true)
 }
 function summarize(game,a){
 const moves=game.moves.map((s,i)=>{
 const best=a[i].lines[0],sign=i%2?-1:1
 const val=x=>Math.max(-1200,Math.min(1200,x))
 const loss=game.uci[i]===best.u?0:Math.max(0,sign*(val(a[i].v)-val(a[i+1].v)))
 const grade=loss<15?0:loss<50?1:loss<100?2:loss<200?3:4
 return {i,s,grade,loss,accuracy:100*Math.exp(-loss/160),q:{fen:game.fens[i],n:game.n,u:best.u,line:best.text}}
 })
 const side=game.bot?(game.bot==='white'?1:0):game.players?.indexOf(me)??-1
 for(const m of moves)if(m.grade>=2&&(side<0||m.i%2===side)&&!pool.some(x=>x.fen===m.q.fen))pool.unshift(m.q)
 pool=pool.slice(0,100);save('puzzles',pool)
 selected=moves.reduce((x,y)=>x.loss>=y.loss?x:y).i
 return {moves,a,n:game.n,side}
 }
 const status=()=>{if($('pendingEval')){$('pendingEval').disabled=false;$('pendingEval').textContent='Évaluer'};if(lab.open&&tab===3)open(3)}
 function start(game){
 if(!game.moves.length)return
 last=game.id||game.localId||game.uci.join(' ')
 summary=null;tried='Préparation de Stockfish…';selected=0
 const copy=structuredClone(game)
 evaluate(copy,a=>{
 try{summary=summarize(copy,a);tried='';$('report').textContent='Voir le bilan Stockfish'}
 catch{tried='Impossible de lire cette partie.'}
 status()
 },()=>{tried='Calcul interrompu. Tu peux relancer le bilan.';$('report').textContent='Relancer le bilan';status()},i=>{
 tried='Analyse · '+i+' / '+copy.fens.length
 $('report').textContent=tried
 if(lab.open&&tab===3&&$('labProgress'))$('labProgress').textContent=tried
 })
 }
 function report(){
 el('h2','Coach Stockfish')
 if(!summary){
 const line=note(tried||'Termine une partie ou sélectionne une partie dans Historique pour obtenir ton bilan.');line.id='labProgress'
 if(job)btn('Arrêter',()=>{stop();tried='Analyse arrêtée';$('report').textContent='Relancer le bilan';open(3)})
 else if(!setup&&g.moves.length&&(mode==='study'||g.result))btn('Analyser la partie',()=>{start(g);open(3)},body,'hot')
 return
 }
 const {moves,a,n}=summary,m=moves[selected],lines=a[selected].lines
 small('Position '+n+' · Stockfish 17.1 Lite · profondeur 10 · précision estimée')
 const bar=strip()
 for(const side of [0,1]){
 const ms=moves.filter(x=>x.i%2===side)
 const avg=ms.length?Math.round(ms.reduce((v,x)=>v+x.accuracy,0)/ms.length)+' %':'—'
 const card=el('div',null,'panel',bar)
 el('strong',(side?'Noirs':'Blancs')+' · '+avg,'',card)
 el('small',labels.map((l,i)=>l+' × '+ms.filter(x=>x.grade===i).length).join(' · '),'',card)
 }
 const pts=a.map((r,i)=>[i*500/moves.length,50-46*Math.tanh(r.v/400)])
 const chart=el('div')
 chart.innerHTML='<svg class="curve" role="img" aria-label="Évaluation, avantage blanc vers le haut" viewBox="0 0 500 100" preserveAspectRatio="none"><polyline fill="none" stroke="#ea762e" stroke-width="3" points="'+pts.map(p=>p.join(',')).join(' ')+'"/><path stroke="#b37ada" stroke-width="2" d="M'+pts[selected+1][0]+' 0v100"/></svg>'
 chart.onclick=e=>{const r=chart.getBoundingClientRect();selected=Math.min(moves.length-1,Math.max(0,Math.round((e.clientX-r.left)*moves.length/r.width)-1));open(3)}
 small('Avantage blanc en haut, noir en bas. Touche la courbe pour examiner un coup.')
 const card=el('div',null,'panel')
 el('strong',moveName(m)+' · '+labels[m.grade]+' · '+fmt(a[selected].v)+' → '+fmt(a[selected+1].v),'',card)
 lines.forEach((v,i)=>el('div',(i?'Alternative':'Meilleure suite')+' · '+v.text+' ('+fmt(v.v)+')','',card))
 const row=strip()
 btn('Rejouer ce coup',()=>retry(selected),row,'hot')
 const misses=moves.filter(x=>x.grade>=2&&(summary.side<0||x.i%2===summary.side))
 if(misses.length)btn('Corriger mes erreurs',()=>retry(misses[0].i),row)
 function retry(i){
 body.replaceChildren();lab.scrollTop=0
 el('h2','À toi de rejouer · coup '+(1+(i>>1)))
 puzzleCard(moves[i].q,()=>{const next=misses.find(x=>x.i>i);if(next)retry(next.i);else open(3)})
 btn('Retour au bilan',()=>open(3))
 }
 const detail=el('details');el('summary','Comment lire les résultats ?','',detail)
 el('p','La perte estimée est mesurée en centipions, avec évaluations plafonnées à ±12 pions. Seuils de 15, 50, 100 et 200. Le premier choix du moteur compte pour 100 %. Pour les autres coups, la précision est la moyenne des scores 100 × exp(−perte / 160). Cette estimation dépend de la profondeur.','',detail)
 const grid=el('div',null,'movegrid')
 function moveName(x){return (1+(x.i>>1))+(x.i%2?'… ':'. ')+x.s}
 for(const x of moves)btn(moveName(x)+' · '+labels[x.grade],()=>{selected=x.i;open(3)},grid,(x.grade>=3?'loss':x.grade===2?'mist':'')+(x.i===selected?' on':''))
 }
 tabs.slice(0,4).forEach((a,i)=>a.onclick=()=>open(i))
 $('dismiss').onclick=()=>lab.close()
 lab.onclose=()=>{if(lab.open)return;if(job?.preview)stop();tab=-1}
 $('daily').onclick=()=>pick(day())
 $('explore').onclick=()=>pick(g.n)
 $('practice').onclick=()=>{chosen=g.n;open(1)}
 $('report').onclick=()=>{
 if(last!==(g.id||g.localId||g.uci.join(' '))||!job&&!summary)start(g)
 open(3)
 }
 for(const v of read('archive',[]))done.add(v.n)
 const matchNote=el('div',null,'panel',$('game'))
 function result(x){return x.result.startsWith('Nulle')?.5:x.result.includes('Blancs')!==x.result.includes('abandonnent')?1:0}
 function sync(){
 $('academyBar').hidden=!setup&&mode!=='study'&&!g.result||!!net.q
 $('report').hidden=setup||!g.moves.length||!g.result&&mode!=='study'
 matchNote.hidden=true
 const id=g.id||g.localId||g.uci.join(' ')
 if((live()||net.q)&&lab.open)lab.close()
 if(!setup&&mode!=='study'&&!g.result&&job){stop();tried='Analyse suspendue pendant le jeu.'}
 if(!setup&&g.result){
 if((g.localId||g.id)&&!done.has(g.n)){done.add(g.n);save('done',[...done])}
 if(mode!=='study'&&id!==finishedId){
 finishedId=id
 if(g.moves.length)start(g)
 }
 if(mode!=='study'){
 $('again').textContent='Retour · couleurs inversées'
 if(match&&match.n===g.n&&match.id!==id&&match.mode===mode&&match.names===(g.players||[]).join('|')){
 const points=match.score+1-result(g)
 matchNote.hidden=false
 matchNote.textContent='Aller-retour · '+match.label+' '+points+' – '+(2-points)+' '+match.other
 $('again').textContent='Nouvel aller-retour'
 }
 }
 }
 if(!job)$('report').textContent=summary&&last===id?'Voir le bilan Stockfish':'Bilan Stockfish'
 }
 $('again').addEventListener('click',()=>{
 if(!matchNote.hidden){match=null;return}
 match={mode,n:g.n,id:g.id||g.localId,score:result(g),names:[...(g.players||[])].reverse().join('|'),label:g.players?.[0]||'Blancs à l’aller',other:g.players?.[1]||'Noirs à l’aller'}
 },true)
 $('new').addEventListener('click',()=>{match=null})
 $('start').addEventListener('click',()=>{match=null})
 document.querySelectorAll('details summary').forEach(e=>{if(e.textContent.includes('V2.1'))e.textContent='Commandes de jeu · V2.3'})
 return {sync}
}
