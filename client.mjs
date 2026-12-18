import {studio,coach,learn,strategy,fromRoot,safeLabel} from './studio.mjs'
let app32,fish=false
const firstBlack=x=>x.fens[0].split(' ')[1]==='b'
const mover=(x,i)=>(i+Number(firstBlack(x)))%2
const numberAt=(x,i)=>(Number(x.fens[0].split(' ')[5])||1)+Math.floor((i+Number(firstBlack(x)))/2)
import {createClub} from './club.mjs'
let club
import {fresh,load,name,action,clock,rank,initial} from './rules.mjs'
import {makeSquare,parseUci,san} from 'chessops'
const $=s=>document.getElementById(s),show=(s,v)=>$(s).hidden=!v,txt=(s,v)=>$(s).textContent=v,click=(s,f)=>$(s).onclick=f
let mode='local',setup=true,g=fresh(518),ply=0,sel=null,flip=false,me='',net={},pending=false,claim=false,timer,worker,offline=location.protocol==='file:',localGame,hiddenGame=''
const hosted=location.origin==='https://paulo60650.github.io'
const endpoint=hosted?'https://cavalier960-paulo60650.onrender.com/api':'/api'
const accountKey='cavalier960.session'
let session='',paintAccount
if(hosted){try{session=sessionStorage.getItem(accountKey)||''}catch{}
 if(!session)try{session=localStorage.getItem(accountKey)||''}catch{}}
let preEnabled=true,haptics=false,lastFeedback=''
const connection=document.createElement('small')
connection.setAttribute('role','status')
connection.style.cssText='margin:0 0 10px;color:#22674d'
$('status').before(connection)
if(hosted){
 show('online',true)
 const footer=$('state')?.nextElementSibling
 if(footer)footer.firstChild.textContent='Cavalier 960 · '
}
function remember(v,keep=true){
 const old=session;session=v
 try{sessionStorage.removeItem(accountKey)}catch{}
 try{
 if(keep&&v){localStorage.setItem(accountKey,v);return true}
 if(localStorage.getItem(accountKey)===old)localStorage.removeItem(accountKey)
 }catch{}
 if(v)try{sessionStorage.setItem(accountKey,v)}catch{}
 return false
}
const live=()=>mode==='online'&&!setup&&!g.result,other=c=>c==='white'?'black':'white',myColor=()=>g.players?.[0]===me?'white':'black'
function toast(s){txt('msg',s);show('msg',true);clearTimeout(timer);timer=setTimeout(()=>show('msg',false),3500)}
// Maia 3 is optional. Only the chosen position and level are processed, locally.
$('heading').insertAdjacentHTML('afterend',`
<div id="maiaOptions">
<div id="maiaChoice"><button id="hotseat" class="on">À deux</button><button id="vsMaia">Maia 3</button><button id="vsFish">Stockfish</button></div>
<div id="maiaSettings" hidden>
<div class="row"><label>Niveau indicatif<select id="skill">${[800,1000,1200,1400,1600,1800,2000,2200].map(n=>'<option '+(n===1400?'selected':'')+'>'+n+'</option>').join('')}</select></label>
<label id="sfBox" hidden>Force de Stockfish<select id="sfLevel">${[0,3,6,9,12,15,18,20].map(n=>'<option value="'+n+'">'+n+' / 20</option>').join('')}</select></label>
<label>Ta couleur<select id="human"><option value="white">Blancs</option><option value="black">Noirs</option><option value="any">Hasard</option></select></label></div>
<div id="maiaIntro"><a href="https://github.com/CSSLab/maia3" target="_blank" rel="noopener">Maia 3</a> joue sur cet appareil. Premier chargement d’environ 57 Mo. Niveau indicatif en Chess960.</div>
</div></div>`)
$('status').insertAdjacentHTML('afterend','<div id="maiaBox" hidden><div id="maiaState" role="status"></div><progress id="maiaProgress" max="100" hidden></progress><button id="retryMaia" hidden>Réessayer</button></div>')
let vs=false,engine=null,ready=false,loading=false,thinking=null,issue='',watchdog
const maiaGame=()=>mode==='local'&&!setup&&!!g.bot
const botTurn=()=>maiaGame()&&!g.result&&g.turn===g.bot
function setOpponent(value,stock=false){
 fish=stock
 vs=value
 $('hotseat').classList.toggle('on',!vs);$('vsMaia').classList.toggle('on',vs&&!fish);$('vsFish').classList.toggle('on',fish)
 render()
}
$('maiaProgress').insertAdjacentHTML('afterend','<button id="cancelMaia" hidden>Annuler le chargement</button>')
click('cancelMaia',()=>{resetEngine();if(maiaGame())issue='Chargement interrompu.';render()})
click('hotseat',()=>setOpponent(false))
click('vsMaia',()=>setOpponent(true));click('vsFish',()=>setOpponent(true,true))
click('retryMaia',()=>{issue='';if(g.fish)render();else launchMaia()})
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
 show('sfBox',fish);$('skill').parentElement.hidden=fish;show('maiaIntro',!fish)
 $('vsFish').disabled=loading;$('vsMaia').disabled=loading
 if(preparing&&fish)txt('start','Jouer contre Stockfish')
 show('maiaBox',(preparing||maiaGame())&&(loading||!!issue||botTurn()))
 show('maiaProgress',loading);show('cancelMaia',loading)
 show('retryMaia',!!issue&&!offline)
 $('start').disabled=loading
 $('hotseat').disabled=loading
 if(preparing&&!fish)txt('start',loading?'Chargement…':'Jouer contre Maia')
 if(loading)txt('maiaState','Chargement de Maia…')
 else if(issue)txt('maiaState',issue)
 else if(botTurn())txt('maiaState','Maia réfléchit…')
 if(maiaGame()&&g.fish&&botTurn()&&!issue)txt('maiaState',g.startAt>Date.now()?'Observation…':'Stockfish réfléchit…')
 if(g.startAt>Date.now()||!botTurn()||thinking||!ready&&!g.fish||issue)return
 if(g.claim){action(g,g.bot,'claim');render();return}
 if(g.fish){app32.sf();return}
 const {tokens,moves}=encodeMaia(load(g.fens.at(-1)))
 thinking={game:g,ply:g.moves.length,moves,since:performance.now()}
 watchdog=setTimeout(engineError,30000)
 engine.postMessage({tokens,level:g.skill},[tokens.buffer])
}

function clocks(){
 for(let [id,c] of [['top',flip?'white':'black'],['bottom',flip?'black':'white']]){
 let t=Math.max(0,Math.ceil((g[c]-(g.turn===c&&!g.result&&!setup?Math.max(0,Date.now()-g.stamp):0))/1000)),s=g.t?Math.floor(t/60)+':'+String(t%60).padStart(2,'0'):'∞'
 app32?.clock(c,t)
 const j=c==='white'?0:1
 let label=g.players?.[j]||name(c)
 let html='<span>'+(c==='white'?'○ ':'● ')+safeLabel((app32?.face(g.faces?.[j])||'')+label)+(me&&label===me?' · toi':'')+'</span>'+club.captured(c)+'<span class="clock '+(g.turn===c&&!g.result?'active':'')+'">'+s+'</span>'
 if($(id).innerHTML!==html)$(id).innerHTML=html
 }}
setInterval(()=>{if(!hub.prep()&&!setup&&mode==='local'&&!g.result&&!(maiaGame()&&(loading||issue))){clock(g);if(g.result)render()}clocks()},200)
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
 if(mode!=='study'&&g.startAt>Date.now())return
 if(setup){if(mode==='local')toast('Lance la partie ou ouvre Analyse');return}
 if(!preEnabled&&(botTurn()||live()&&myColor()!==g.turn))return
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
 let x=fromRoot(g.fens[0]);for(let m of g.uci.slice(0,ply))action(x,x.turn,'move',m)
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
 show('login',online&&!me);show('offline',offline);show('auth',!offline&&!hosted)
 show('setup',setup&&auth&&!(online&&net.q));show('netsettings',online);show('timing',!study);show('lobby',online&&me&&(setup||!!g.result))
 $('rated').disabled=!hosted||net.v!==21
 show('game',!setup);show('actions',!setup&&!study&&!g.result);show('analysis',study&&!setup)
 txt('heading',study?'Étudier une position':'Créer une partie')
 txt('start',online?'Publier le défi':study?'Analyser avec Stockfish':'Jouer à deux sur cet écran')
 txt('tag','N° '+g.n);txt('rank',rank(g.n).replace(/[RNBQK]/g,x=>({R:'T',N:'C',B:'F',Q:'D',K:'R'})[x]).split('').join('  ·  '))
 txt('status',setup?'':(ply===g.moves.length&&g.result)||((mover(g,ply)?'Noirs':'Blancs')+' au trait'+(load(g.fens[ply]).isCheck()?' · Échec !':'')+(ply<g.moves.length?' · Relecture':'')))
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
 if(!mover(g,i)||!i){let l=document.createElement('span');l.textContent=numberAt(g,i)+'.';$('moves').append(l);if(!i&&firstBlack(g))$('moves').append(document.createElement('span'))}
 let e=document.createElement('button');e.textContent=s;e.className=i+1===ply?'on':'';e.onclick=()=>go(i+1);$('moves').append(e)
 })
 let e=$('moves').querySelector('.on');if(e)$('moves').scrollTop=e.offsetTop-$('moves').offsetTop-52
 $('prev').disabled=$('first').disabled=!ply;$('next').disabled=$('last').disabled=ply===g.moves.length
 board();clocks();feedback34();analyze();school.sync();hub.sync();app32?.render();updateMaia()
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
 if(mode==='online')return api('create',{...(net.release===27?hub.options():{}),rated:!$('rated').disabled&&$('rated').value==='yes',pos:$('pick').value==='random'?-1:g.n,t,inc,side:$('side').value,friend:$('friend').value.trim()})
 if(mode==='local'&&vs&&!fish&&!ready){launchMaia();return}
 if(mode==='local'&&$('resume32')&&!$('resume32').hidden&&!confirm('Remplacer la partie locale sauvegardée ?'))return
 issue='';setup=false;g=mode==='study'?fresh(g.n):fresh(g.n,t,inc)
 if(mode==='local'){g.localId=gameId();hub.begin()}
 if(mode==='local'&&vs){
 const side=$('human').value
 const human=side==='any'?(Math.random()<.5?'white':'black'):side
 g.bot=other(human);g.fish=fish;g.skill=Number($(fish?'sfLevel':'skill').value);flip=human==='black'
 g.players=['white','black'].map(c=>c===human?'Toi':(fish?'Stockfish · ':'Maia 3 · ')+g.skill)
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
 if(tab==='local'&&localGame){({g,setup,ply,flip}=localGame);if(g.bot){vs=true;fish=!!g.fish}go(ply)}
 else if(tab==='study'){setup=false;go(0)}
 else{reset();if(!offline)api('state')}
})
click('export',()=>{
 let result=g.result.startsWith('Nulle')?'1/2-1/2':!g.result?'*':(g.result.includes('Blancs')!==g.result.includes('abandonnent')?'1-0':'0-1')
 let tags={Event:'Cavalier 960',White:g.players?.[0]||'Blancs',Black:g.players?.[1]||'Noirs',Variant:'Chess960',SetUp:1,FEN:g.fens[0],Result:result}
 let pgn=Object.entries(tags).map(([k,v])=>'['+k+' "'+v+'"]').join('\n')+'\n\n'+g.moves.map((s,i)=>(mover(g,i)?i?'':numberAt(g,i)+'... ':numberAt(g,i)+'. ')+s).join(' ')+' '+result
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([pgn],{type:'application/x-chess-pgn'}));a.download='Cavalier-'+g.n+'.pgn';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
const js=URL.createObjectURL(new Blob([WORKERDATA],{type:'text/javascript'}))
function analyze(){
 worker?.terminate();worker=null
 if(mode!=='study'||setup)return
 const b=load(g.fens[ply])
 hub.evaluate(0,'Calcul…')
 if(b.isEnd()){hub.evaluate(b.isCheckmate()?(b.turn==='white'?-10000:10000):0,b.isCheckmate()?'Mat':'Nulle');txt('analysis','Position finale');return}
 txt('analysis','Stockfish 17.1 Lite · Calcul…')
 let w=worker=new Worker(js)
 w.onerror=()=>{if(worker===w)txt('analysis','Moteur indisponible. Essaie Chrome ou Firefox.')}
 w.onmessage=({data:s})=>{
 if(w!==worker)return
 if(s==='uciok'){for(let cmd of ['setoption name UCI_Chess960 value true','position fen '+g.fens[0]+' moves '+g.uci.slice(0,ply).join(' '),'go depth 16'])w.postMessage(cmd)}
 let m=s.match(/depth (\d+).* score (cp|mate) (-?\d+).* pv (.+)/)
 if(!m)return
 let val=Number(m[3])*(b.turn==='white'?1:-1),line=[],x=b.clone()
 for(let u of m[4].trim().split(' ').slice(0,8)){
 let mv=parseUci(u);if(!mv||!x.isLegal(mv))break
 line.push(san.makeSan(x,mv));x.play(mv)}
 hub.evaluate(m[2]==='mate'?Math.sign(val)*10000:val,m[2]==='mate'?'· mat en '+Math.abs(val):(val>0?'+':'')+(val/100).toFixed(2))
 $('analysis').innerHTML='<small>Stockfish 17.1 Lite · Profondeur '+m[1]+'</small><b>'+(m[2]==='mate'?'Mat '+val:(val>0?'+':'')+(val/100).toFixed(2))+'</b> &nbsp; '+line.join(' ')
 }
 w.postMessage('uci')
}
function rematch34(list){
 const rival=g.players?.find(p=>p!==me)
 return rival&&list?.find(q=>q.n===rival&&q.friend===me.toLowerCase()&&q.pos===g.n&&q.t===g.t&&q.inc===g.inc&&q.rated===!!g.rated&&q.side===myColor()&&!q.open&&!q.mirror&&!q.daily&&q.prep===(g.prep||0))
}
let failures=0
async function api(a,data={}){
 if(hosted&&!navigator.onLine){connection.textContent='Hors connexion · reprise au retour du réseau';if(a!=='state')toast('Hors connexion. Action non envoyée.');return}
 if(pending){if(a!=='state')setTimeout(()=>api(a,data),100);return}
 pending=a
 const sent=performance.now()
 let wait=setTimeout(()=>{connection.textContent='Démarrage du serveur gratuit… Cela peut prendre une minute.'},2000)
 if(!me)connection.textContent=a==='register'?'Création du compte…':'Connexion au serveur…'
 try{
 const headers={'X-C960':'1','Content-Type':'application/json'}
 if(hosted&&session)headers.Authorization='Bearer '+session
 const r=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({a,...data,visible:club?.present()}),signal:AbortSignal.timeout(a==='state'&&live()?8000:90000),referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error()
 let z=await r.json();if(z.error==='Service temporairement indisponible')throw Error();failures=0;app32?.ping(performance.now()-sent)
 if(mode!=='online')return
 if(hosted&&z.session){remember(z.session);delete z.session}
 if(z.guest){hiddenGame='';if(hosted)remember('')}
 connection.textContent=z.n?'● Connecté · '+z.n:'● Serveur disponible · Choisis un pseudo unique et un mot de passe dédié.'
 if(z.error)return toast(z.error)
 let changed=me!==(z.n||'')||!!net.q!==!!z.q
 me=z.n||'';net=z;paintAccount?.()
 if(!me){if(!setup||changed)reset();return}
 hub.notify(z)
 $('pass').value=''
 if(z.g&&z.g.id!==hiddenGame&&(!z.q||!z.g.result)){
 let x=z.g
 let redraw=setup||x.id!==g.id||x.moves.length!==g.moves.length||x.result!==g.result||x.offer!==g.offer
 if(setup||x.id!==g.id||ply===g.moves.length)ply=x.moves.length
 x.startAt=x.startAt?Date.now()+Math.max(0,x.startAt-z.server):0;x.stamp=Math.max(Date.now(),x.startAt);g=x
 if(setup||redraw&&x.moves.length===0)flip=myColor()==='black'
 setup=false
 if(redraw){sel=null;render()}
 }else if(changed)render()
 txt('logout',me+' · Déconnexion')
 $('waiting').replaceChildren();$('offers').replaceChildren()
 const describe=q=>(q.daily?'Défi mondial · ':'')+(q.mirror?'Fischer × '+(q.rounds||2)+' · ':'')+(q.open?'Spectateurs · ':'')+(q.prep?q.prep+' s de préparation · ':'')+(q.rated?'Classée':'Amicale')+' · '+(q.t?q.t+' + '+q.inc:'∞')+' · '+(q.pos===-1?'Aléatoire':'N° '+q.pos)+' · '+(q.side==='any'?'Couleur libre':name(q.side))
 const invitation=g.result&&rematch34(z.list)
 if(invitation&&!setup)txt('again','Accepter la revanche'+(invitation.rated?' classée':''))
 else if(!setup&&g.result)txt('again','Proposer la revanche')
 if(z.q){let b=document.createElement('button');b.textContent='Annuler';b.onclick=()=>api('cancel');txt('waiting','En attente '+(z.q.friend?'de '+z.q.friend:'')+' · '+describe(z.q)+' ');$('waiting').append(b)}
 txt('offers',z.list.length?'Défis disponibles':'Aucun défi disponible')
 for(let q of z.list){let b=document.createElement('button');b.textContent='Rejoindre '+q.n+' · '+describe(q);b.onclick=()=>api('join',{k:q.n,rated:!!q.rated,key:q.key});$('offers').append(b)}
 }catch(e){failures++;if(a!=='state')toast('Envoi incertain. Vérifie la position après reconnexion.');app32?.ping(null);connection.textContent='Connexion interrompue. Reconnexion automatique…'}finally{clearTimeout(wait);pending=false}
}
$('auth').onsubmit=e=>{e.preventDefault();api('login',{n:$('user').value,p:$('pass').value})}
click('register',()=>api('register',{n:$('user').value,p:$('pass').value}))
click('logout',()=>api('logout'))
async function refresh(){
 if(mode==='online'&&(me||session)&&!offline&&(!document.hidden||live()||net.q||document.getElementById('alerts')?.textContent==='Alertes activées'))await api('state')
 setTimeout(refresh,failures?Math.min(live()?5000:15000,900*2**Math.min(5,failures)):live()?850:3500)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='online'&&!offline)api('state')})
import {appearance} from "./appearance.mjs"
function gameId(){return crypto.randomUUID?.()||Date.now()+'-'+Math.random()}
appearance()
club=createClub(()=>({mode,setup,g,ply,flip,me,session,net,hosted,endpoint,live:live(),busy:loading||pending&&pending!=='state'||!preEnabled&&(botTurn()||live()&&myColor()!==g.turn)}),{
 toast,
 drag(a,b){sel=a;choose(b,load(g.fens[ply]))},
 premove(u){if(preEnabled){claim=false;move(u)}},
 review(v){
 if(mode==='local')localGame={g,setup,ply,flip}
 mode='study';setup=false;g=structuredClone(v);g.t=0;flip=!!(me&&g.players?.[1]===me);go(0)
 },
 again(){
 if(!g.result||setup)return
 if(mode==='online'){
 const invite=rematch34(net.list)
 if(g.rated&&!confirm((invite?'Accepter':'Proposer')+' une revanche classée avec les couleurs inversées ?'))return
 if(invite)return api('join',{k:invite.n,key:invite.key,rated:!!invite.rated})
 const conf={pos:g.n,t:g.t,inc:g.inc,prep:g.prep||0,friend:g.players.find(n=>n!==me),side:other(myColor()),rated:!!g.rated}
 hiddenGame=g.id;reset();api('create',conf);return
 }
 const prev=g
 g=fresh(prev.n,prev.t,prev.inc);g.localId=gameId()
 if(prev.bot){g.bot=other(prev.bot);g.skill=prev.skill;g.fish=prev.fish;g.players=[...prev.players].reverse();flip=g.bot==='white'}
 else flip=!flip
 go(0)
 }
})
const school=academy()
const hub=createHub()
try{if(hosted&&session&&sessionStorage.getItem('c960.resume')==='true'){mode='online';hub.home(false)}}catch{}
window.addEventListener('pagehide',()=>{try{sessionStorage.setItem('c960.resume',String(mode==='online'&&!!session))}catch{}})
paintAccount=welcome281()
app32=studio(()=>({g,mode,setup,js,me,session,endpoint,hosted,ply,flip,live:live(),queued:!!net.q}),{
 toast,
 study(x){
 if(live()||net.q||loading||pending&&pending!=='state')throw Error('Termine la partie ou annule la recherche.')
 if(mode==='local')localGame={g,setup,ply,flip}
 mode='study';setup=false;g=x;flip=firstBlack(g);hub.home(false);go(g.moves.length)
 },
 exercise(i){hub.home(false);school.open(i)},
 stock(){if(hub.route('local')!==false)setOpponent(true,true)},
 reply(u){if(botTurn()&&g.fish){action(g,g.bot,'move',u);go(g.moves.length)}},
 loseEngine(){issue='Stockfish indisponible. Réessaie.';render()},
 resume(x,flipped){
 if(live()||net.q||loading)return
 mode='local';setup=false;g=x;flip=flipped;fish=!!x.fish;vs=!!x.bot;issue='';hub.home(false)
 if(g.bot&&!g.fish&&!ready)launchMaia()
 go(g.moves.length)
 },
 daily(n){
 if(!me){$('access960').click();return}
 if(live()||net.q)return
 if(mode==='local')localGame={g,setup,ply,flip}
 mode='online';hub.home(false);hiddenGame=net.g?.id||'';setup=true;preview(n)
 api('create',{daily:true,side:'any',friend:'',t:5,inc:3,prep:30,pos:n,rated:true,rounds:1})
 },
 deleted(){remember('')},
 login(v){if(v.session){remember(v.session,$('stay960').checked);location.reload()}}
})
installPlayOptions()
refresh()
render()
import {attacks} from 'chessops'
function threats34(b){
 const hits=[]
 for(const [a,p] of b.board)if(p.color!==b.turn){
 for(const z of attacks(p,a,b.board.occupied).intersect(b.board[b.turn]))hits.push([a,z])
 }
 return hits
}
function drawArrows34(grid,hits,flip){
 const center=k=>{const i=flip?k^7:k^56;return [10*(i%8)+5,10*(i>>3)+5]}
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 80 80');svg.setAttribute('aria-hidden','true')
 svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5'
 for(const [a,z] of hits){
 const [x,y]=center(a),[u,v]=center(z),l=Math.hypot(u-x,v-y),dx=(u-x)/l,dy=(v-y)/l
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d','M'+(x+2*dx)+' '+(y+2*dy)+'L'+(u-2*dx)+' '+(v-2*dy)+'m'+(-2*dx+1.5*dy)+' '+(-2*dy-1.5*dx)+'L'+(u-2*dx)+' '+(v-2*dy)+'l'+(-2*dx-1.5*dy)+' '+(-2*dy+1.5*dx))
 path.setAttribute('style','fill:none;stroke:#e32924;stroke-width:1.05;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 .22px white)')
 svg.append(path)
 }
 grid.style.position='relative';grid.append(svg)
}
function installPlayOptions(){
 const prefs=$('choices')
 const option=(key,label,initial,change)=>{
 const wrap=document.createElement('label'),input=document.createElement('input')
 input.type='checkbox';input.checked=initial;input.style.width='auto'
 try{const val=localStorage.getItem(key);if(val!==null)input.checked=val==='true'}catch{}
 change(input.checked)
 input.onchange=()=>{change(input.checked);try{localStorage.setItem(key,String(input.checked))}catch{}}
 wrap.append(input,' '+label);prefs.before(wrap)
 }
 option('c960.pre34','Précoups · promotion en dame',true,v=>{preEnabled=v;if(!v)$('preNote').click()})
 if(navigator.vibrate)option('c960.haptic34','Vibrations en partie',false,v=>{haptics=v})
 const res=$('resume32')
 try{
 const saved=JSON.parse(localStorage.getItem('c960.unfinished'))
 if(saved?.g&&!res.hidden)res.textContent='Reprendre · '+(saved.g.bot?saved.g.fish?'Stockfish':'Maia':'À deux')+' · N° '+saved.g.n+' · '+Math.ceil(saved.g.moves.length/2)+' coups'
 }catch{}
 // Periodic checkpoint for mobile processes that never receive pagehide.
 setInterval(()=>{if(!document.hidden&&mode==='local'&&!setup&&!g.result&&g.t)app32.save()},5000)
}
function feedback34(){
 if(setup||mode==='study'){lastFeedback='';return}
 const id=g.id||g.localId
 const key=[id,g.moves.length,g.result].join('|')
 if(lastFeedback!==key&&lastFeedback.startsWith(id+'|')&&haptics&&!document.hidden&&ply===g.moves.length){
 try{navigator.vibrate(g.result?[60,70,100]:/[+#]/.test(g.moves.at(-1))?[35,40,35]:g.moves.at(-1)?.includes('x')?42:16)}catch{}
 }
 lastFeedback=key
 txt('again',mode==='online'?'Proposer la revanche':'Revanche · inverser les couleurs')
}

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
 send('position fen '+game.fens[0]+(i?' moves '+game.uci.slice(0,i).join(' '):''))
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
 let from=null,arrows=false
 const perspective=b.turn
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
 if(act&&show.length===0&&tab!==1){
 const toggle=btn('Voir les menaces',()=>{
 arrows=!arrows;toggle.textContent=arrows?'Masquer les menaces':'Voir les menaces'
 toggle.setAttribute('aria-pressed',String(arrows));draw()
 })
 const info=small('')
 const redraw=draw
 draw=()=>{redraw();info.textContent=''
 if(arrows&&b.turn===perspective){
 const hits=threats34(b)
 info.textContent=hits.length?'Attaques adverses · '+hits.map(([a,z])=>makeSquare(a)+' → '+makeSquare(z)).join(' · '):'Aucune pièce attaquée.'
 drawArrows34(grid,hits,flip)
 }}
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
 for(const t of strategy(chosen))small(t)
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
 btn('Solution',()=>{if(!solved){solved=true;msg.textContent=q.line;marks.push(target.from,target.to);for(const k of marks)grid.children[b.turn==='black'?k^7:k^56].classList.add('answer')}},row)
 btn('Suivant',next,row,'hot')
 }
 let pi=0
 function puzzles(){
 el('h2','Mes puzzles')
 if(!pool.length){
 note('Exercice découverte · Le cavalier noir attaque la dame. Trouve le mat en un coup.')
 puzzleCard({fen:'6k1/5ppp/8/8/2n5/8/3Q1PPP/4R1K1 w - - 0 1',u:'e1e8',line:'Te8# · Les trois pions bloquent le roi.'},()=>open(1))
 small('Analyse tes parties terminées pour créer tes propres puzzles.')
 return
 }
 pi%=pool.length
 const q=pool[pi]
 small(pool.filter(p=>p.solved).length+' résolus sur '+pool.length+' · Exercice '+(pi+1)+' · Position '+q.n)
 puzzleCard(q,()=>{pi++;open(2)},true)
 }
 function summarize(game,a){
 const moves=game.moves.map((s,i)=>{
 const best=a[i].lines[0],sign=mover(game,i)?-1:1
 const val=x=>Math.max(-1200,Math.min(1200,x))
 const loss=game.uci[i]===best.u?0:Math.max(0,sign*(val(a[i].v)-val(a[i+1].v)))
 const grade=loss<15?0:loss<50?1:loss<100?2:loss<200?3:4
 return {i,s,grade,loss,reply:a[i+1].lines[0]?.text.split(' ')[0],who:mover(game,i),num:numberAt(game,i),accuracy:100*Math.exp(-loss/160),q:{fen:game.fens[i],n:game.n,u:best.u,line:best.text}}
 })
 const side=game.bot?(game.bot==='white'?1:0):game.players?.indexOf(me)??-1
 learn(game,moves,side)
 for(const m of moves)if(m.grade>=2&&(side<0||m.i%2===side)&&!pool.some(x=>x.fen===m.q.fen))pool.unshift(m.q)
 pool=pool.slice(0,100);save('puzzles',pool)
 selected=moves.reduce((x,y)=>x.loss>=y.loss?x:y).i
 return {moves,a,n:game.n,side}
 }
 const status=()=>{if($('pendingEval')){$('pendingEval').disabled=false;$('pendingEval').textContent='Évaluer'};if(lab.open&&tab===3)open(3)}
 function start(game){
 if(!game.moves.length)return
 last=game.id||game.localId||game.fens[0]+' '+game.uci.join(' ')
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
 const ms=moves.filter(x=>x.who===side)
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
 el('p',coach(m,lines),'',card)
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
 function moveName(x){return x.num+(x.who?'… ':'. ')+x.s}
 for(const x of moves)btn(moveName(x)+' · '+labels[x.grade],()=>{selected=x.i;open(3)},grid,(x.grade>=3?'loss':x.grade===2?'mist':'')+(x.i===selected?' on':''))
 }
 tabs.slice(0,4).forEach((a,i)=>a.onclick=()=>open(i))
 $('dismiss').onclick=()=>lab.close()
 lab.onclose=()=>{if(lab.open)return;if(job?.preview)stop();tab=-1}
 $('daily').onclick=()=>pick(day())
 $('explore').onclick=()=>pick(g.n)
 $('practice').onclick=()=>{chosen=g.n;open(1)}
 $('report').onclick=()=>{
 if(last!==(g.id||g.localId||g.fens[0]+' '+g.uci.join(' '))||!job&&!summary)start(g)
 open(3)
 }
 for(const v of read('archive',[]))done.add(v.n)
 const matchNote=el('div',null,'panel',$('game'))
 function result(x){return x.result.startsWith('Nulle')?.5:x.result.includes('Blancs')!==x.result.includes('abandonnent')?1:0}
 function sync(){
 $('academyBar').hidden=!setup&&mode!=='study'&&!g.result||!!net.q
 $('report').hidden=setup||!g.moves.length||!g.result&&mode!=='study'
 matchNote.hidden=true
 const id=g.id||g.localId||g.fens[0]+' '+g.uci.join(' ')
 if((live()||net.q)&&lab.open)lab.close()
 if(!setup&&mode!=='study'&&!g.result&&job){stop();tried='Analyse suspendue pendant le jeu.'}
 if(!setup&&g.result){
 if((g.localId||g.id)&&!done.has(g.n)){done.add(g.n);save('done',[...done])}
 if(mode!=='study'&&id!==finishedId){
 finishedId=id
 if(g.moves.length&&(!g.mirror||g.leg===(g.rounds||2)))start(g)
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
 document.querySelectorAll('details summary').forEach(e=>{if(e.textContent.includes('V2.1'))e.textContent='Commandes de jeu · V3.4'})
 return {sync,open}
}
function createHub(){
 const style=document.createElement('style')
 style.textContent=`
 #landing{max-width:1080px;padding:12px 20px;margin:auto;color:var(--ink)}
 #welcome{position:relative;overflow:hidden;border-radius:26px;background:radial-gradient(circle at 81% 42%,#564262,transparent 54%),#201d38;color:white;display:grid;grid-template-columns:1fr 44%;align-items:center;gap:28px;padding:36px 6%}
 #welcome h2{color:#fff;font:700 clamp(32px,4vw,54px)/1.07 Georgia;letter-spacing:-1.6px;margin:12px 0}
 #welcome p{color:#e6dceb;line-height:1.55;max-width:390px}
 #welcome strong{color:#ffb77d;font-size:12px;letter-spacing:2px;text-transform:uppercase}
 #welcome button,#hubDialog .hot{background:#ffab66;color:#211832;border:0;padding:13px 19px;font-weight:750}
 #welcome button:hover,#hubDialog .hot:hover{background:#ffc490}
 #welcome .mini{width:min(100%,310px);margin:auto;box-shadow:0 10px 0 #74462b,0 24px 44px #0e0a245c;transform:perspective(900px) rotateX(17deg) rotateZ(-7deg);border:7px solid #98623c}
 .mini{display:grid;grid-template-columns:repeat(8,1fr);aspect-ratio:1;border-radius:8px;overflow:hidden;width:min(100%,46dvh);margin:12px auto}
 .mini div{background:var(--light);display:grid;place-items:center;min-height:0}
 .mini div.deep{background:var(--dark)}
 #launchpad{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}
 #launchpad button{padding:18px;text-align:left;border-radius:16px;border:1px solid var(--line);background:var(--paper);color:var(--ink);box-shadow:0 4px 14px #23104306}
 #launchpad button:hover{border-color:#d58048;box-shadow:0 6px 16px #b57c501f}
 #launchpad b{display:block;font:700 19px system-ui;margin:9px 0 3px}
 #launchpad span{color:var(--muted);font:400 13px/1.35 system-ui}
 #launchpad svg{stroke:var(--accent);width:25px;height:25px;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
 .hubrow{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin:8px 0}
 .hubrow>*{flex:1}
 #jumpBar button,#hubDialog button,#friends,#alerts{font-size:13px;padding:9px 11px}
 #hubDialog{background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:18px;width:min(96vw,740px);padding:0;max-height:92dvh}
 #hubDialog::backdrop{background:#151129aa}
 #hubTitle{position:sticky;top:0;padding:14px 18px;background:var(--paper);border-bottom:1px solid var(--line);z-index:3;display:flex;align-items:center;justify-content:space-between}
 #hubTitle h2{font:750 20px system-ui;margin:0}
 #hubBody{padding:12px 18px 20px}
 #hubBody p{font-size:14px;line-height:1.5;margin:8px 0}
 #hubBody h3{margin:14px 0 5px}
 #matrix{display:grid;grid-template-columns:repeat(24,1fr);gap:3px}
 #matrix button{padding:0;aspect-ratio:1;border-radius:4px;font-size:10px;border:none;background:var(--shade);color:var(--ink)}
 #matrix .won{background:#196555;color:white}
 #matrix .lost{background:#953346;color:white}
 #matrix .even{background:#eeb369;color:#231937}
 #matrix .current,#matrix button:hover{outline:2px solid #ee7827;outline-offset:1px}
 #hubDetail{background:var(--shade);border-radius:13px;padding:8px 14px;line-height:1.5;margin:10px 0}
 #hubDetail .mini{width:128px;margin:0}
 #hubBody progress{accent-color:#ce7028;width:100%}
 #academyBar button{padding:8px 5px;flex:auto}
 header #goHome{display:grid;place-items:center;flex:0 0 44px;height:44px;padding:0;margin-left:-8px;background:transparent;border:0;border-radius:0;box-shadow:none;color:var(--ink);-webkit-tap-highlight-color:transparent}
 header #goHome:hover:not(:disabled){color:var(--accent)}
 header #goHome:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}
 header #goHome:disabled{opacity:.5}
 body:not(.atHome) header h1{margin-right:auto}
 body.atHome :is(main,#goHome,#viewBtn,#flip,#tag){display:none}
 body:not(.atHome) #landing{display:none}
 #prepNote,#notify{background:var(--shade);color:var(--ink);padding:10px;border-radius:10px;font-weight:650;margin-bottom:8px}
 #preGame label,#social label{display:flex;align-items:center;gap:6px;margin:8px 0}
 #preGame input,#social input{width:auto;accent-color:#a44b22}
 #messages{overflow:auto;max-height:140px;font-size:14px;overflow-wrap:anywhere;line-height:1.5}
 #chat{border-top:1px solid var(--line);margin-top:12px;padding-top:8px}
 #chat input{flex:4}
 .player .taken{flex:1;justify-content:flex-start;overflow:visible}
 .player .taken piece{min-width:0;flex-shrink:1;background-position:center}
 .player .taken b{flex:none;color:var(--accent);font-weight:800}
 .player>span:first-child{max-width:40%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
 #fastBar #again{background:#a44b22;color:white}
 #barEval:after{content:'';position:absolute;left:50%;top:0;height:100%;border-left:1px solid #d87b42}
 #barEval{height:26px;border-radius:6px;overflow:hidden;position:relative;background:#282937;box-shadow:0 0 0 1px var(--line);margin:7px 0}
 #barEval div{height:100%;background:#fff;transition:width .25s}
 #barEval span{position:absolute;inset:0;text-align:center;color:#fff;mix-blend-mode:difference;font:bold 13px/26px system-ui;z-index:1}
 #compactExit{display:none}
 body.focus960 #deck>:not(#fit){display:none}
 body.focus960 #deck{justify-content:flex-end}
 body.focus960:has(#prepNote:not([hidden])) main{width:min(100%,calc(100dvh - 235px))}
 body.focus960 #fit:after{content:" Quitter"}
 body.focus960 #fit{width:auto}
 body.focus960 #compactExit{display:block;position:fixed;left:8px;top:8px}
 @media(max-width:820px){
 #landing{padding:6px 10px}#welcome{padding:20px;gap:9px;border-radius:18px;grid-template-columns:1fr 40%}
 #welcome strong{font-size:10px;letter-spacing:1px}
 #welcome h2{font-size:clamp(23px,5.6vw,35px);letter-spacing:-.7px}
 #welcome p{font-size:13px}#welcome button{font-size:13px;padding:10px}
 #welcome .mini{border-width:3px}
 #launchpad{grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}
 #launchpad button{padding:12px}#launchpad b{font-size:16px;margin:5px 0}
 main{padding:0}main aside{margin:10px 6px}#deck,.player{padding:0 5px}
 #matrix{grid-template-columns:repeat(12,1fr)}
 #hubBody{padding:10px}
 body:not(.atHome) header h1{display:none}
 }
 @media(max-width:425px){#welcome p{display:none}#tag{display:none}#academyBar button{font-size:12px}#welcome{padding:17px 13px}#hubDetail .mini{width:90px}#deck{padding:0 2px}}
 `
 document.head.append(style)
 const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('c960.'+k))??d}catch{return d}}
 const write=(k,v)=>{try{localStorage.setItem('c960.'+k,JSON.stringify(v))}catch{}}
 const add=(parent,tag,t,cls='')=>{let b=document.createElement(tag);b.className=cls;if(t!==null)b.textContent=t;parent.append(b);return b}
 const btn=(p,t,f,c='')=>{const b=add(p,'button',t,c);b.onclick=f;return b}
 const row=p=>add(p,'div',null,'hubrow')
 const day=()=>{const d=new Date();return (Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000)*137+17)%960}
 const result=r=>r.startsWith('Nulle')?.5:r.includes('Blancs')!==r.includes('abandonnent')?1:0
 const card=(p,f)=>{
 const b=load(f),grid=add(p,'div',null,'mini cg-wrap')
 for(let i=0;i<64;i++){
 const cell=add(grid,'div',null,((i>>3)+i%8)%2?'deep':''),v=b.board.get(i^56)
 if(v)add(cell,'piece',null,v.color+' '+v.role)
 }
 return grid
 }
 const main=document.querySelector('main')
 main.insertAdjacentHTML('beforebegin',`<div id="landing"><div id="welcome"><div><strong>Défi du jour · N° <span id="todayN"></span></strong><h2>Une position,<br>à toi de jouer.</h2><p>Découvre le départ du jour et joue les deux couleurs face à Maia.</p><button id="dailyPlay">Jouer le défi →</button></div></div><div id="launchpad"></div><div class="hubrow" id="jumpBar"></div></div>`)
 const back=btn(document.createDocumentFragment(),'',()=>home(true))
 back.id='goHome'
 back.setAttribute('aria-label','Retour à l’accueil')
 back.innerHTML='<svg aria-hidden="true" width="29" height="29" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>'
 document.querySelector('header').prepend(back)
 $('playSurface').insertAdjacentHTML('beforebegin','<div id="barEval" hidden><div></div><span></span></div>')
 $('bottom').insertAdjacentHTML('afterend','<div id="prepNote" hidden></div>')
 $('timing').insertAdjacentHTML('beforeend',`<div id="preGame"><label>Observation avant le départ<select id="observe"><option value="0">Immédiat</option><option value="15">15 s</option><option value="30">30 s</option><option value="60">1 min</option><option value="120">2 min</option></select></label><label><input id="mirror" type="checkbox"> Miroir · deux parties, couleurs inversées</label><small id="mirrorHelp" hidden>Retour automatique après 15 secondes sur la même position. Chaque manche classée compte.</small><label id="shareLabel"><input id="shareGame" type="checkbox"> Autoriser les spectateurs connectés</label></div>`)
 $('mirror').onchange=()=>$('mirrorHelp').hidden=!$('mirror').checked
 $('lobby').insertAdjacentHTML('afterbegin','<div id="social"><div class="hubrow"><button id="friends">Amis et directs</button><button id="alerts">Notifications</button></div><div id="notify" hidden role="status"></div></div>')
 $('game').insertAdjacentHTML('beforeend',`<details id="chat" hidden><summary>Discussion privée</summary><div id="messages" role="log"></div><form class="hubrow"><input aria-label="Message" maxlength="200" placeholder="Écrire à ton adversaire…" required><button>Envoyer</button></form><small>30 derniers messages, effacés en fin de partie ou au redémarrage du serveur.</small></details>`)
 document.body.insertAdjacentHTML('beforeend','<dialog id="hubDialog" aria-labelledby="hubHeading"><div id="hubTitle"><h2 id="hubHeading"></h2><button id="closeHub" aria-label="Fermer">×</button></div><div id="hubBody"></div></dialog>')
 const dialog=$('hubDialog'),body=$('hubBody')
 let shownBoard='',ticket=0,watchTimer,previous='',notifyKey='',observing=false,cycle=null
 function close(){clearTimeout(watchTimer);ticket++;if(dialog.open)dialog.close()}
 dialog.onclose=()=>{if(!dialog.open){ticket++;clearTimeout(watchTimer)}}
 $('closeHub').onclick=close
 function open(t){
 clearTimeout(watchTimer);ticket++
 $('hubHeading').textContent=t;body.replaceChildren()
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0;return ticket
 }
 function home(on){
 if(on&&(live()||net.q||loading||!setup&&!g.result&&mode==='local'))return toast('Termine la partie ou annule la recherche pour revenir à l’accueil.')
 document.body.classList.toggle('atHome',on)
 if(on){
 $('todayN').textContent=day()
 $('welcome').querySelector('.mini')?.remove()
 card($('welcome'),initial(day()))
 }
 if(window.scrollY)window.scrollTo(0,0)
 }
 function route(tab,maia=false,n){
 if(tab==='local'&&mode!=='local'&&localGame&&!localGame.setup&&!localGame.g.result&&!confirm('Remplacer ta partie locale en cours ?'))return false
 close();home(false)
 if(mode!==tab)$(tab).click()
 if(mode!==tab)return
 if(tab==='local'){
 if(!setup)reset()
 setOpponent(maia)
 $('mirror').checked=false;$('mirror').onchange();$('observe').value='0'
 }
 if(n!==undefined){preview(n);$('pick').value='chosen'}
 if(tab==='study'&&setup){setup=false;go(0)}
 if(tab!=='study'&&setup&&window.innerWidth<821)document.querySelector('aside').scrollIntoView?.({block:'start'})
 }
 const cards=[
 ['À deux','Sur le même écran','M3 21h18M5 18h14L17 9H7ZM12 3v6M9 5h6',()=>route('local')],
 ['Maia 3','Adversaire IA · 8 niveaux','M4 6h16v13H4zM12 3v3M8 11v2M16 11v2M9 16h6M1 10v5M23 10v5',()=>route('local',true)],
 ['En ligne','Défis, amis et directs','M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M2 12h20M12 2Q3 12 12 22Q21 12 12 2',()=>route('online')],
 ['Analyse','Étudier avec Stockfish','M3 20V4M3 20h18M7 15l4-5 4 2 6-8M16 4h5v5',()=>route('study')],
 ['Carte des 960','Résultats et trophées','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',()=>atlas(day())],
 ['Explorateur','Choisir une position','M17 17l5 5M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0',()=>{home(false);$('explore').click()}],
 ['Entraînement','Roque et puzzles','M12 2v5M12 17v5M2 12h5M17 12h5M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M11 12h2',()=>{home(false);$('practice').click()}],
 ['Historique','Revoir et corriger','M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v6l4 2',()=>{home(false);$('archive').click()}]]
 for(const [title,sub,path,fn] of cards){
 const a=btn($('launchpad'),'',fn)
 a.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
 add(a,'b',title);add(a,'span',sub)
 }
 btn($('jumpBar'),'Mon profil',()=>{home(false);$('profile').click()})
 btn($('jumpBar'),'Échiquier',()=>home(false))
 btn($('jumpBar'),'Position du jour',()=>{home(false);$('daily').click()})
 btn($('academyBar'),'Carte',()=>atlas(g.n))
 $('dailyPlay').onclick=()=>{
 if(route('local',true,day())===false)return;$('rounds32').value='2';$('mirror').checked=true;$('mirror').onchange()
 $('human').value='white';$('observe').value='30'
 toast('Défi du jour · Choisis ton niveau puis lance le match miroir.')
 }
 async function remote(a,data={}){
 if(!hosted)throw Error('Disponible sur la version en ligne.')
 const headers={'X-C960':'1','Content-Type':'application/json'}
 if(session&&a!=='totals')headers.Authorization='Bearer '+session
 const r=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({a,...data}),signal:AbortSignal.timeout(60000)})
 const v=await r.json()
 if(v.guest)throw Error('Connecte-toi pour continuer.')
 if(v.error)throw Error(v.error)
 return v
 }
 const localStats=read('scores27',{})
 function record(v){
 if(!v.localId||!v.result||localStats[v.localId])return
 const white=result(v.result),personal=v.bot==='white'?1-white:white
 localStats[v.localId]=[v.n,personal,white]
 write('scores27',localStats)
 }
 for(const v of read('archive',[]))record(v)
 function atlas(n){
 const id=open('Défi des 960'),map=Array.from({length:960},()=>[0,0,0]),known=new Set(read('done',[]))
 const total=Array.from({length:960},()=>[0,0,0]),local=Array.from({length:960},()=>[0,0,0])
 for(const [k,s,w] of Object.values(localStats)){map[k][2-2*s]++;local[k][2-2*w]++;known.add(k)}
 const count=add(body,'strong',''),bar=add(body,'progress',null),badges=add(body,'p',''),info=add(body,'small','')
 bar.max=960
 const detail=add(body,'div',null);detail.id='hubDetail'
 const action=row(body)
 const number=add(action,'input',null);number.type='number';number.min=0;number.max=959;number.value=n;number.setAttribute('aria-label','Position')
 number.onchange=()=>{if(number.value&&number.checkValidity())select(+number.value)}
 btn(action,'Inédite',()=>{const k=map.findIndex((_,i)=>!known.has(i));if(k>=0)select(k);else info.textContent='Toutes les positions jouées !'})
 btn(action,'Jouer',()=>route('local',false,n),'hot')
 add(body,'p','Vert · plus de victoires. Orange · équilibre. Rouge · plus de défaites. Neutre · aucun résultat connu. À deux, le score est celui des blancs.')
 const grid=add(body,'div',null);grid.id='matrix'
 const tiles=map.map((_,k)=>btn(grid,String(k),()=>select(k)))
 let state=hosted?'Chargement des statistiques…':'Hors connexion',personal=''
 const describe=a=>{const c=a.reduce((s,x)=>s+x,0);return !c?'aucune partie':c+' partie(s) · '+a.map((x,i)=>['Blancs','Nulles','Noirs'][i]+' '+Math.round(x*100/c)+' %').join(' · ')}
 function select(k){
 tiles[n].classList.remove('current');n=k;number.value=k;tiles[n].classList.add('current')
 detail.replaceChildren()
 const line=row(detail);card(line,initial(k)).style.flex='none'
 const text=add(line,'div',null);add(text,'strong','N° '+k+' · '+rank(k))
 add(text,'p','Mon bilan · '+map[k].join(' / ')+' (V / N / D)')
 add(detail,'p','Sur cet appareil · '+describe(local[k]))
 add(detail,'p','En ligne · '+(state||describe(total[k])))
 }
 function refreshMap(){
 count.textContent=known.size+' / 960 positions jouées';bar.value=known.size
 badges.textContent=[1,10,50,100,250,500,960].map((k,i)=>(known.size>=k?'🏆 ':'○ ')+['Départ','10','50','100','250','500','Maîtrise'][i]).join('   ')
 info.textContent='Progression de cet appareil'+personal+' · Les anciennes positions sans résultat conservé restent neutres.'
 tiles.forEach((b,k)=>{const a=map[k];b.className=a[0]>a[2]?'won':a[0]<a[2]?'lost':a.some(Boolean)?'even':'';b.title='N° '+k+' · '+a.join(' / ');b.setAttribute('aria-label',b.title)})
 select(n)
 }
 refreshMap()
 if(hosted)remote('totals').then(v=>{if(id!==ticket)return;for(const x of v.rows)total[x.n][2-2*result(x.result)]+=x.total;state='';select(n)}).catch(()=>{if(id===ticket){state='statistiques indisponibles';select(n)}})
 if(session)remote('atlas').then(v=>{if(id!==ticket)return;for(const x of v.rows){const w=result(x.result);map[x.n][2-2*(x.white?w:1-w)]+=x.total;known.add(x.n)}personal=' et de ton compte';refreshMap()}).catch(()=>{if(id===ticket){personal=' · compte indisponible';refreshMap()}})
 }
 async function contacts(op,to){
 const id=open('Amis et parties en direct')
 const msg=add(body,'p','Chargement…')
 try{
 const v=await remote(op?'link':'contacts',op?{op,to}:{})
 if(ticket!==id)return
 msg.textContent='Ajoute un ami par son pseudo. Les invitations sont réciproques après acceptation.'
 const form=add(body,'form',null,'hubrow'),nick=add(form,'input',null)
 nick.placeholder='Pseudo';nick.required=true;nick.maxLength=20
 add(form,'button','Inviter','hot')
 form.onsubmit=e=>{e.preventDefault();contacts('invite',nick.value.trim())}
 for(const link of v.links){
 const incoming=link.recipient===me,friend=incoming?link.sender:link.recipient
 const r=row(body);add(r,'strong',friend)
 if(link.accepted)btn(r,'Défier',()=>{
 if(net.q){msg.textContent='Annule ta recherche en cours.';return}
 close();if(!setup){hiddenGame=g.id;reset()}
 $('friend').value=friend;$('friend').focus();toast('Choisis la cadence et publie le défi privé.')
 },'hot')
 else if(incoming)btn(r,'Accepter',()=>contacts('accept',friend),'hot')
 else add(r,'small','En attente')
 btn(r,link.accepted?'Retirer':incoming?'Refuser':'Annuler',()=>contacts('remove',friend))
 }
 add(body,'h3','Directs')
 if(!v.games.length)add(body,'p','Aucune partie ouverte aux spectateurs actuellement.')
 for(const game of v.games)btn(row(body),game.players.join(' – ')+' · N° '+game.n,()=>watch(game.id))
 btn(body,'Actualiser',()=>contacts())
 }catch(e){if(id===ticket){msg.textContent=e.message;btn(body,'Retour',()=>contacts())}}
 }
 function watch(key){
 const id=open('Spectateur · lecture seule'),stage=add(body,'div','Connexion au direct…')
 btn(body,'Retour aux directs',()=>contacts())
 async function poll(){
 if(ticket!==id||!dialog.open)return
 try{
 const v=await remote('watch',{game:key})
 if(ticket!==id)return
 stage.replaceChildren()
 add(stage,'strong',v.players.join(' – ')+' · N° '+v.n)
 card(stage,v.board)
 add(stage,'p',v.result||name(v.turn)+' au trait')
 add(stage,'small',v.moves.slice(-12).join(' '))
 if(v.result)return
 }catch(e){if(ticket!==id)return;stage.textContent=e.message+' Nouvelle tentative…'}
 watchTimer=setTimeout(poll,2300)
 }
 poll()
 }
 $('friends').onclick=()=>contacts()
 function alerts(){
 $('alerts').textContent=read('alerts',false)?'Alertes activées':'Activer les alertes'
 }
 alerts()
 $('alerts').onclick=async()=>{
 const yes=!read('alerts',false)
 if(yes&&'Notification' in window&&Notification.permission==='default')try{await Notification.requestPermission()}catch{}
 write('alerts',yes);alerts()
 toast(yes?'Défis signalés dans le salon ouvert.':'Notifications système désactivées.')
 }
 function notify(v){
 const incoming=v.list.filter(q=>q.friend)
 const key=incoming.map(q=>q.key).join()
 $('notify').hidden=!incoming.length
 $('notify').textContent=incoming.map(q=>q.n+' te défie').join(' · ')
 if(key&&key!==notifyKey){
 toast($('notify').textContent)
 if(read('alerts',false)&&'Notification' in window&&Notification.permission==='granted'){
 const options={body:$('notify').textContent,tag:'c960-invite'}
 if(navigator.serviceWorker?.controller)navigator.serviceWorker.ready.then(r=>r.showNotification('Cavalier 960',options)).catch(()=>{})
 else try{new Notification('Cavalier 960',options)}catch{}
 }
 }
 notifyKey=key
 const messages=v.messages||[],signature=JSON.stringify(messages)
 if(previous!==signature){
 previous=signature
 const box=$('messages');box.replaceChildren()
 for(const m of messages)add(box,'div',m.n+' · '+m.text)
 box.scrollTop=box.scrollHeight
 $('chat').querySelector('summary').textContent='Discussion privée'+(messages.length?' ('+messages.length+')':'')
 }
 }
 const form=$('chat').querySelector('form'),input=form.querySelector('input')
 form.onsubmit=async e=>{
 e.preventDefault();if(!live()||!input.value.trim())return
 const id=g.id,text=input.value
 input.disabled=true
 try{const v=await remote('talk',{id,text});if(g.id===id){input.value='';notify(v)}}catch(e){toast(e.message)}finally{input.disabled=false;input.focus()}
 }
 function options(){return {mirror:$('mirror').checked,rounds:$('mirror').checked?Number($('rounds32').value):1,prep:Number($('observe').value),open:$('shareGame').checked}}
 function begin(){
 const o=options()
 g.mirror=o.mirror;g.rounds=o.rounds;g.prep=o.prep;g.startAt=Date.now()+1000*g.prep;g.stamp=g.startAt
 }
 function prep(){
 const left=mode!=='study'&&!setup&&!g.result&&g.startAt?Math.max(0,Math.ceil((g.startAt-Date.now())/1000)):0
 if(left){
 observing=true
 $('prepNote').hidden=false
 $('prepNote').textContent=(g.leg>1?'Manche '+g.leg+' · '+g.first+' · ':'')+'Observation · '+left+' s'
 }else if(observing){
 observing=false
 $('prepNote').hidden=true
 if(!setup&&!g.result)queueMicrotask(()=>{if(!setup&&!g.result)render()})
 }
 return left
 }
 function evaluate(v,label){
 const p=50+49*Math.tanh(v/400)
 const desc=label.includes('Calcul')||label==='Nulle'?label:label==='Mat'?'Mat · '+(v>0?'Blancs':'Noirs'):v===0?'Égalité · 0,00':(v>0?'Blancs ':'Noirs ')+label.replace('.',',')
 const bar=$('barEval')
 bar.setAttribute('role','meter');bar.setAttribute('aria-label','Évaluation Stockfish')
 bar.setAttribute('aria-valuenow',String(Math.round(p)));bar.setAttribute('aria-valuetext',desc)
 label=desc
 $('barEval').firstChild.style.width=p+'%'
 $('barEval').lastChild.textContent=label
 }
 function sync(){
 const surface=setup?'':mode==='study'?'study':g.id||g.localId||mode
 if(surface&&shownBoard!==surface&&window.innerWidth<821){
 requestAnimationFrame(()=>{
 if(!setup&&!document.body.classList.contains('atHome'))window.scrollTo(0,0)
 })
 }
 shownBoard=surface
 if(live()||net.q||!setup&&mode==='local'&&!g.result){
 if(dialog.open)close()
 document.body.classList.remove('atHome')
 }
 
 $('preGame').hidden=mode==='online'&&net.release!==27
 $('shareLabel').hidden=mode!=='online'
 $('social').hidden=net.release!==27
 $('chat').hidden=!live()||net.release!==27
 $('barEval').hidden=setup||mode!=='study'
 $('goHome').disabled=!!(live()||net.q||loading||mode==='local'&&!setup&&!g.result)
 if(prep()){$('claim').disabled=true;$('draw').disabled=true}
 if(!setup&&mode!=='study'){
 if(g.mirror) {
 $('matchLabel').textContent+=' · Miroir '+(g.leg||1)+'/'+(g.rounds||2)
 if(g.leg===(g.rounds||2)&&g.result){
 const score=[...(g.previous||[g.first]),g.result].reduce((sum,r,i)=>sum+(i%2?1-result(r):result(r)),0)
 $('matchLabel').textContent+=' · '+(g.players?.[1]||'Blancs à l’aller')+' '+score+' – ' +((g.rounds||2)-score)+' '+(g.players?.[0]||'Noirs à l’aller')
 }
 }
 if(g.result&&mode==='local'){
 record(g)
 if(g.mirror&&(g.leg||1)<(g.rounds||2)&&cycle!==g.localId){
 cycle=g.localId
 const prev=g
 queueMicrotask(()=>{
 if(g!==prev||mode!=='local')return
 g=fresh(prev.n,prev.t,prev.inc);g.localId=gameId();g.mirror=true;g.rounds=prev.rounds||2;g.leg=(prev.leg||1)+1;g.previous=[...(prev.previous||[]),prev.result];g.first=prev.result;g.prep=prev.prep
 g.startAt=Date.now()+15000+g.prep*1000;g.stamp=g.startAt
 if(prev.bot){g.bot=other(prev.bot);g.skill=prev.skill;g.fish=prev.fish;g.players=[...prev.players].reverse();flip=g.bot==='white'}
 else flip=!flip
 go(0)
 })
 }
 }
 }
 }
 if($('install')){
 const install=btn($('jumpBar'),'Installer',()=>$('install').click())
 const update=()=>install.hidden=$('install').hidden
 new MutationObserver(update).observe($('install'),{attributes:true,attributeFilter:['hidden']})
 update()
 }
 window.addEventListener('online',()=>{if(mode==='online')api('state')})
 home(true)
 return {sync,prep,evaluate,notify,options,begin,home,route}
}
function welcome281(){
 if(!hosted)return
 const style=document.createElement('style')
 style.textContent=`
 #entry960{width:min(440px,94vw);max-height:94dvh;padding:0;border:none;border-radius:24px;color:var(--ink);background:var(--paper);box-shadow:0 20px 90px #130e2944}
 #entry960::backdrop{background:#151329dc;backdrop-filter:blur(8px)}
 #entry960 .crest{padding:25px 20px 20px;text-align:center;background:radial-gradient(ellipse at 70% 0%,#574065,transparent 75%),#211d37;color:white}
 #entry960 img{border-radius:20px;display:block;margin:auto auto 10px}
 #entry960 h2{color:white;font:700 33px Georgia;margin:5px 0;letter-spacing:-1px}
 #entry960 h2 span{color:#ffac6e}
 #entry960 p{font-size:14px;line-height:1.45;margin:6px 0 0;color:#e5dce9}
 #entry960 .inner{padding:20px 26px 23px}
 #entry960 button,#accountLinks button{display:block;width:100%;margin:7px 0;padding:12px;border-radius:12px}
 #entry960 .orange,#accountLinks .orange{background:#a44b22;color:white;border:1px solid #a44b22}
 #entry960 .orange:hover,#accountLinks .orange:hover{background:#883916}
 #entry960 .bare{background:transparent;color:var(--accent);border:0;font-size:14px;margin:0}
 #entry960 label{display:block;color:var(--ink);font-size:14px;margin:0 0 12px}
 #entry960 input{width:100%;margin-top:5px;padding:11px;font-size:16px}
 #entry960 label.stay{display:flex;align-items:center;gap:8px;font-size:13px}
 #entry960 input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:#a44b22}
 #entry960 small{font-size:12px;color:var(--muted);line-height:1.45;display:block}
 #entry960 h3{margin:0 0 15px}
 #entryNote:not(:empty){font-size:14px;padding:10px 12px;margin:8px 0;background:var(--shade);border-left:3px solid #e28241;border-radius:6px}
 #entry960 fieldset{margin:0;padding:0;border:0;min-width:0}
 aside:has(#online.on) #start.primary{background:#a44b22;border-color:#a44b22;color:#fff}
 aside:has(#online.on) #start.primary:hover{background:#8c3c17;border-color:#8c3c17}
 #access960{font-size:13px;color:var(--ink);background:var(--paper);padding:9px 12px;max-width:43vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 body:not(.atHome) #access960{display:none}
 @media(max-width:480px){#entry960 .inner{padding:16px 18px}#entry960 .crest{padding:17px}#entry960 h2{font-size:29px}#access960{max-width:33vw;padding:8px;font-size:12px}}
 @media(max-height:700px){#entry960 img,#entry960 .crest p{display:none}#entry960 .crest{padding:9px}#entry960 .inner{padding-top:12px}}
 `
 document.head.append(style)
 $('styleBtn').insertAdjacentHTML('beforebegin','<button id="access960">Mon compte</button>')
 $('auth').hidden=true
 $('auth').insertAdjacentHTML('afterend','<div id="accountLinks"><button id="enter960" class="orange">Se connecter</button><button id="create960">Créer un compte</button></div>')
 document.body.insertAdjacentHTML('beforeend',`<dialog id="entry960" aria-labelledby="entryTitle">
 <div class="crest"><img alt="" width="68" height="68" src="./knight-192.png"><h2 id="entryTitle">Cavalier <span>960</span></h2><p id="entrySub">960 positions de départ. À toi de jouer.</p></div>
 <div class="inner">
 <div id="entryChoice"><button class="orange" id="signup960">Créer un compte</button><button id="signin960">Se connecter</button></div>
 <form id="form960" hidden><fieldset id="fields960">
 <h3 id="formTitle"></h3>
 <label>Pseudo<input id="nick960" name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="20" pattern="[A-Za-z0-9_\\-]{3,20}"></label>
 <small id="nickRule">3 à 20 caractères · lettres non accentuées, chiffres, tiret ou _</small>
 <label>Mot de passe<input id="secret960" name="password" type="password" required minlength="8" maxlength="128" placeholder="8 caractères minimum" autocomplete="current-password"></label>
 <label id="repeatLabel">Confirmer le mot de passe<input id="repeat960" type="password" autocomplete="new-password" maxlength="128"></label>
 <label class="stay"><input id="stay960" type="checkbox" checked>Rester connecté 30 jours sur cet appareil · renouvelé automatiquement</label>
 <button class="orange" id="submit960" type="submit">Se connecter</button>
 <button type="button" class="bare" id="switch960"></button></fieldset></form>
 <div id="account960" hidden><h3 id="identity960"></h3><button id="openProfile960" class="orange">Mon profil</button><button id="end960">Se déconnecter</button></div>
 <div role="status" id="entryNote"></div>
 <button id="guest960" class="bare">Continuer comme invité</button>
 <small id="guestHint">En invité, joue à deux ou contre Maia et accède à l’entraînement. Un compte est nécessaire pour jouer en ligne.</small>
 </div></dialog>`)
 const dialog=$('entry960'),form=$('form960'),pass=$('secret960'),repeat=$('repeat960')
 let busy=false,register=false
 function seen(){try{localStorage.setItem('c960.welcome','1')}catch{}}
 function clear(){pass.value='';repeat.value='';txt('entryNote','')}
 function done(){clear();form.reset();dialog.close()}
 function display(page){
 clear()
 const account=page==='account',sign=page==='login'||page==='register'
 register=page==='register'
 show('entryChoice',page==='welcome');show('form960',sign);show('account960',account)
 show('guestHint',!account);show('repeatLabel',register);show('nickRule',register)
 repeat.disabled=!register;repeat.required=register
 pass.autocomplete=register?'new-password':'current-password'
 txt('entrySub',account?'Espace joueur':'960 positions de départ. À toi de jouer.')
 txt('identity960',me||'Session enregistrée')
 txt('guest960',account?'Fermer':'Continuer comme invité')
 txt('formTitle',register?'Créer un compte':'Se connecter')
 txt('submit960',register?'Créer mon compte':'Se connecter')
 txt('switch960',register?'Déjà un compte ? Se connecter':'Créer un compte')
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 if(sign)$('nick960').focus()
 }
 function paint(){
 txt('access960',session?(me||'Mon compte'):'Connexion')
 $('access960').title=session?'Mon compte et déconnexion':'Se connecter ou créer un compte'
 $('auth').hidden=true
 }
 function lock(v){
 busy=v;$('fields960').disabled=v;$('guest960').disabled=v;$('end960').disabled=v;$('openProfile960').disabled=v
 }
 async function request(a,data={},token=''){
 const headers={'Content-Type':'application/json','X-C960':'1'}
 if(token)headers.Authorization='Bearer '+token
 const r=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({a,...data}),signal:AbortSignal.timeout(90000),referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error()
 return r.json()
 }
 function forget(){
 remember('');me='';net={};hiddenGame=''
 $('messages').replaceChildren();$('offers').replaceChildren();$('waiting').replaceChildren()
 $('chat').querySelector('input').value='';$('friend').value=''
 if(mode==='online'){connection.textContent='';reset()}
 paint()
 }
 async function logout(){
 if(busy||live())return
 if(pending){toast('Une synchronisation est en cours. Réessaie dans un instant.');return}
 const old=session
 lock(true);pending='logout'
 let revoked=false
 try{
 forget();done();seen()
 if(old)revoked=!!(await request('logout',{},old)).guest
 }catch{}finally{
 pending=false;lock(false)
 toast(revoked?'Déconnexion réussie.':'Session effacée sur cet appareil. Serveur injoignable.')
 }
 }
 click('end960',logout);click('logout',logout)
 click('access960',()=>display(session?'account':'welcome'))
 click('openProfile960',()=>{done();$('profile').click()})
 for(const id of ['enter960','signin960'])click(id,()=>display('login'))
 for(const id of ['create960','signup960'])click(id,()=>display('register'))
 click('switch960',()=>display(register?'login':'register'))
 click('guest960',()=>{seen();done();if(mode==='online'&&!session&&!live()&&!net.q)hub.home(true)})
 dialog.oncancel=e=>{if(busy)e.preventDefault();else{seen();clear();form.reset()}}
 form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 if(register&&pass.value!==repeat.value){txt('entryNote','Les mots de passe ne correspondent pas.');repeat.focus();return}
 if(!navigator.onLine){txt('entryNote','Connexion Internet nécessaire. Tu peux continuer comme invité.');return}
 const n=$('nick960').value.trim(),keep=$('stay960').checked
 lock(true);txt('entryNote',register?'Création du compte…':'Connexion…')
 const timer=setTimeout(()=>txt('entryNote','Le serveur démarre. Cela peut prendre une minute.'),3500)
 try{
 const v=await request(register?'register':'login',{n,p:pass.value})
 if(v.error){txt('entryNote',v.error);return}
 if(!v.session||!v.n)throw Error()
 const saved=remember(v.session,keep)
 me=v.n;net={v:v.v,release:v.release};hiddenGame='';seen();done();paint()
 if(mode==='online'||v.q||v.g&&!v.g.result){
 if(mode==='local')localGame={g,setup,ply,flip}
 mode='online';hub.home(false);reset();api('state')
 }
 toast(keep&&!saved?'Connecté pour cette session seulement. Stockage indisponible.':'Bienvenue, '+me+' !')
 }catch{txt('entryNote','Serveur indisponible. Réessaie ou continue comme invité.')}
 finally{clearTimeout(timer);lock(false)}
 }
 let restoring=false,retry,attempts=0
 async function restore(){
 if(restoring||!session||me||busy||mode==='online'||!navigator.onLine)return
 restoring=true;clearTimeout(retry)
 const old=session
 try{
 const v=await request('state',{},old)
 if(session!==old||mode==='online'||busy)return
 if(v.guest){forget();toast('Session expirée. Reconnecte-toi pour jouer en ligne.');return}
 if(!v.n)throw Error()
 if(v.n){attempts=0;me=v.n;paint();if((v.q||v.g&&!v.g.result)&&setup&&document.body.classList.contains('atHome')&&!document.querySelector('dialog[open]'))$('online').click()}
 }catch{
 if(session===old)retry=setTimeout(restore,Math.min(30000,1200*2**Math.min(5,attempts++)))
 }finally{restoring=false}
 }
 window.addEventListener('online',restore)
 window.addEventListener('pageshow',restore)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)restore()})
 window.addEventListener('storage',e=>{
 if(e.key!==accountKey||!e.oldValue||e.oldValue!==session)return
 forget();toast('Session fermée dans un autre onglet.')
 })
 paint()
 if(session){seen();if(mode!=='online')restore()}
 else{let first=true;try{first=!localStorage.getItem('c960.welcome')}catch{}if(first)display('welcome')}
 return paint
}

// Keep browser Back in sync with the visible layers, including native dialog closes.
function phoneNavigation(){
 const h=window.history
 if(!h?.pushState)return
 const atHome=()=>document.body.classList.contains('atHome')
 const sections=()=>Array.from(document.querySelectorAll('#home32 details[open]'))
 let dialogs=[],moving=false,previous=0
 function depth(){
 dialogs=dialogs.filter(d=>d.open&&d.isConnected)
 for(const d of document.querySelectorAll('dialog[open]'))if(!dialogs.includes(d))dialogs.push(d)
 return dialogs.length+Number(!atHome())+sections().length
 }
 function syncBack(){
 if(moving||location.hash.startsWith('#game='))return
 const target=depth()
 let level=h.state?.c960Depth||0
 previous=target
 try{
 if(level>target){moving=true;h.go(target-level);return}
 while(level<target)h.pushState({c960Depth:++level},'',location.href)
 }catch{moving=false}
 }
 function dismiss(){
 const d=dialogs.at(-1)
 if(d){
 if(d.requestClose)d.requestClose()
 else if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()
 }else if(!atHome())hub.home(true)
 else {const s=sections().at(-1);if(s)s.open=false}
 }
 window.addEventListener('popstate',e=>{
 const level=e.state?.c960Depth||0
 if(!moving&&level<previous){
 for(let i=previous;i>level;i--){
 const before=depth()
 dismiss()
 if(depth()>=before)break
 }
 }
 moving=false
 syncBack()
 })
 const observer=new MutationObserver(syncBack)
 observer.observe(document.body,{attributes:true,attributeFilter:['class']})
 observer.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['open']})
 window.addEventListener('pageshow',syncBack)
 queueMicrotask(syncBack)
}
phoneNavigation()
