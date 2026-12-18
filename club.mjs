import {load,name} from './rules.mjs'
import {makeSquare,parseSquare,parseUci} from 'chessops'
const $=s=>document.getElementById(s)
const data=(k,def)=>{try{return JSON.parse(localStorage.getItem('c960.'+k))??def}catch{return def}}
const put=(k,v)=>{try{localStorage.setItem('c960.'+k,JSON.stringify(v));return true}catch{return false}}
const css=`
body{--paper:#fff;--line:#dedde6;--muted:#696679;--shade:#f3f1f0;--accent:#a2451c;--ink:#212039;--pick:#ffce94;background:radial-gradient(ellipse at 18% 0%,#fff5e7,transparent 58%),#f5f4f6;min-height:100dvh}
html.night body{--paper:#201f36;--line:#47445d;--muted:#c5c1d9;--shade:#302e48;--accent:#ffad6c;--ink:#f7f5fc;--pick:#674122}
main,header{max-width:1120px}
header{height:74px}
main{gap:26px;grid-template-columns:minmax(0,1.52fr) minmax(374px,1fr)}
aside{box-shadow:0 12px 42px #2320390b;border-radius:20px}
section{padding:19px 22px}
aside nav{background:var(--shade);padding:6px;border-bottom:1px solid var(--line)}
#heading{font:750 22px/1.2 system-ui;letter-spacing:-.7px;margin:0 0 15px}
#start.primary{background:#24213f;color:white;box-shadow:0 3px 0 #f19858;font-size:15px;margin-top:5px}
#start.primary:hover{background:#3e355f}
#local.on,aside:has(#local.on) #start.primary{background:#a44b22;border-color:#a44b22;color:#fff}
#local.on:hover,aside:has(#local.on) #start.primary:hover{background:#8c3c17;border-color:#8c3c17}
#board{touch-action:none;user-select:none;-webkit-touch-callout:none;position:relative;box-shadow:0 4px 18px #301a101a}
#board piece{cursor:grab}
#board .sq.pre{box-shadow:inset 0 0 0 5px #724ab9}
#board .sq.pre:before{content:'';position:absolute;inset:0;background:#7756de40}
#board .sq.drop{box-shadow:inset 0 0 0 4px #fff9}
#board .sq.grab piece{opacity:.26}
#ghost{position:fixed;z-index:3000;pointer-events:none;transform:translate(-50%,-55%);filter:drop-shadow(0 6px 6px #0005)}
#ghost piece{width:100%;height:100%}
#marks{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:7}
#playSurface{position:relative}
#deck{display:flex;align-items:center;gap:6px;margin:4px 0 12px;flex-wrap:wrap}
#deck button,.clubTools button{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:13px;font-weight:650;padding:9px 11px;min-height:38px;line-height:1.2}
#deck button[aria-pressed=true]:not(#audio){background:var(--pick);color:var(--ink);border-color:#e48c45}
#deck .grow{flex:1}
#deck svg{width:17px;height:17px;flex:none}
#deck button#profile{background:var(--ink);color:var(--paper)}
#boardForm{display:flex;align-items:center;gap:6px;margin:8px 0}
#boardForm input,#visible{width:auto}
#boardForm label{margin:0}
#ratedNote,#preNote,.clubHelp{font-size:12px;color:var(--muted);line-height:1.5;margin:6px 0}
#preNote{background:var(--pick);border-radius:8px;padding:8px 12px;color:var(--ink);cursor:pointer}
#matchLabel{display:flex;justify-content:space-between;font-size:12px;letter-spacing:.5px;text-transform:uppercase;font-weight:700;color:var(--accent);margin-bottom:8px}
.player{min-width:0;gap:6px;height:48px}
.player>span:first-child{max-width:52%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.player .clock{margin-left:auto}
.clock{font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums}
.taken{display:flex;align-items:center;min-width:0;overflow:hidden;margin:0 5px 0 1px}
.taken piece{height:20px;width:20px;flex:0 0 20px;margin-right:-7px}
.taken b{font-size:12px;margin-left:10px}
#profileBox{padding:0;width:min(520px,96vw);max-height:88dvh;background:var(--paper);color:var(--ink)}
#profileBox .cap{position:sticky;top:0;background:var(--paper);z-index:2;padding:14px;border-bottom:1px solid var(--line)}
#profileBox h2{margin:0;font:750 21px system-ui;letter-spacing:-.5px}
.clubTools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.clubTools .push{margin-left:auto}
#clubTabs{margin-top:12px;flex-wrap:nowrap}
#clubTabs button{flex:1;padding:8px 2px;font-size:13px}
#clubContent{padding:16px}
#clubContent .hero{border-radius:14px;background:linear-gradient(120deg,#17152f,#393253);padding:18px;display:flex;align-items:center;gap:12px;color:#fffbef}
#clubContent .hero strong{display:block;font-size:19px;overflow-wrap:anywhere}
#clubContent .hero em{font-size:13px;color:#ffcd9f;font-style:normal}
#clubContent h3{margin:17px 0 8px;font-size:15px}
#clubContent .badge{font-size:32px;border-radius:15px;background:#ffe4be;color:#252137;display:grid;place-items:center;min-width:48px;height:48px}
#clubContent .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:12px 0}
.stats div{background:var(--shade);padding:12px 4px;text-align:center;border-radius:10px;font-size:12px}
.stats strong{display:block;font-size:21px}
#clubContent .match,#clubContent .rankrow{display:flex;align-items:center;gap:10px;width:100%;padding:12px 4px;border:0;border-bottom:1px solid var(--line);border-radius:0;text-align:left;font-size:14px}
#clubContent .match span,#clubContent .rankrow span{flex:1;overflow-wrap:anywhere}
#clubContent .match small{font-weight:400;font-size:12px}
#clubContent .rankrow.mine{background:var(--pick);border-radius:8px}
#clubContent .match b{font-size:12px;color:var(--accent)}
#clubContent .clubTools button{flex:1}
#clubContent .avatars button{padding:6px;font-size:22px}
#clubContent label{display:flex;align-items:center;gap:5px}
#clubContent #visible{accent-color:#c25e30}
#clubContent button{overflow-wrap:anywhere}
#offers button,#waiting button{margin:5px 0;width:100%;font-size:14px}
#lobby{padding-top:12px}
#moves{position:relative}
#deck button:focus-visible,button:focus-visible{outline:3px solid #d87c39;outline-offset:1px}
#fastBar{display:flex;gap:6px;flex-wrap:wrap;margin:9px 0}
#fastBar button{flex:1;font-size:13px}
#msg{z-index:5000}
.focus960 header,.focus960 aside{display:none}
.focus960 main{display:block;width:min(100%,calc(100dvh - 175px));min-width:min(100%,310px);padding:0;margin:auto}
.focus960 #deck{justify-content:center}
.focus960 #deck .grow{display:none}
@media(max-width:820px){
 main{display:block;max-width:580px}header{height:56px}main,header{padding:0 9px}
 .player{height:37px;font-size:14px}.clock{font-size:16px}
 #deck{gap:4px;margin:4px 0 9px}#deck button{padding:7px 8px;font-size:12px;min-height:35px}
 #deck .toolText{display:none}
 section{padding:15px}aside{margin-bottom:20px}
 .taken piece{width:16px;height:16px;flex-basis:16px}
 #clubTabs button{font-size:12px}#clubContent{padding:12px}
 #clubContent .hero{padding:13px}
 .player>span:first-child{max-width:44%}
}
@media(max-width:380px){#deck button{padding:6px}#deck .grow{display:none}#deck{justify-content:space-between}}
@media(prefers-reduced-motion:no-preference){#profileBox[open]{animation:openClub .16s ease-out}@keyframes openClub{from{transform:translateY(12px);opacity:.2}}}
`
const icons={
 profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-9 16-9 16 0"/>',
 arrow:'<path d="M4 20 20 4M8 4h12v12"/>',
 erase:'<path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6"/>',
 sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
 size:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 close:'<path d="M5 5l14 14m0-14L5 19"/>',
 history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v6l4 2"/>'
}
const icon=n=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[n]+'</svg>'
const avatars=['♞','♜','♚','♛','♝','♟']
const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a}
const button=(text,action,cls)=>{const b=el('button',text,cls);b.onclick=action;return b}
const info=t=>el('div',t,'clubHelp')
const resultScore=r=>r.startsWith('Nulle')?.5:r.includes('Blancs')!==r.includes('abandonnent')?1:0
const delta=d=>d>0?'+'+d:String(d)
const cadence=g=>g.t?g.t+' + '+g.inc:'Sans limite'
const position=s=>s.flip?i=>i^7:i=>i^56
export function createClub(state,ops){
 const board=$('board'),style=el('style',css)
 document.head.append(style)
 const surface=el('div');surface.id='playSurface';board.before(surface);surface.append(board)
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.id='marks';svg.setAttribute('viewBox','0 0 800 800');surface.append(svg)
 $('bottom').insertAdjacentHTML('afterend',`<div id="deck">
 <button id="profile">${icon('profile')}Profil</button><button id="archive" title="Historique" aria-label="Historique">${icon('history')}<span class="toolText">Historique</span></button>
 <span class="grow"></span><button id="annotate" aria-pressed="false" title="Flèches et cercles en 2D">${icon('arrow')}Tracer</button>
 <button id="erase" title="Effacer les tracés" aria-label="Effacer les tracés">${icon('erase')}</button>
 <button id="audio" aria-label="Son"></button><button id="fit" title="Plein écran" aria-label="Plein écran">${icon('size')}</button>
 </div><button hidden id="preNote"></button>`)
 $('netsettings').insertAdjacentHTML('afterbegin','<div id="boardForm"><label for="rated">Partie</label><select id="rated"><option value="no">Amicale</option><option value="yes">Classée · Glicko-2</option></select></div><div hidden id="ratedNote">Partie classée · Ton pseudo, ton avatar et tes points apparaîtront au classement.</div>')
 $('rated').onchange=()=>$('ratedNote').hidden=$('rated').value!=='yes'
 $('status').insertAdjacentHTML('beforebegin','<div id="matchLabel"></div>')
 $('game').insertAdjacentHTML('beforeend','<div id="fastBar" hidden><button id="again">Revanche</button><button id="review">Revoir la partie</button></div>')
 $('hint').insertAdjacentHTML('afterend','<details><summary>Commandes de jeu · V2.1</summary>Glisse une pièce ou touche deux cases. En 2D, utilise Tracer ou le clic droit pour dessiner. Une seule case trace un cercle. Pendant le tour adverse, programme un coup en touchant deux cases. Il sera vérifié puis joué automatiquement si possible. Touche le bandeau pour annuler. Une promotion anticipée donne une dame. En 3D, tourne la caméra depuis une case vide.</details>')
 document.body.insertAdjacentHTML('beforeend',`<dialog id="profileBox" aria-label="Espace joueur">
 <div class="cap"><div class="clubTools"><h2>Espace joueur</h2><button class="push" id="closeClub" aria-label="Fermer">${icon('close')}</button></div>
 <div class="clubTools" id="clubTabs"><button>Profil</button><button>Historique</button><button>Classement</button></div></div><div id="clubContent"></div></dialog>`)
 let sound=data('sound',true),audio,trace=false,marks=[],gesture,ignore=false,pre=null,preFrom=null,preKey='',prev,oldPly=0,previousFlip,previousMode
 const audible=()=>{$('audio').innerHTML=icon(sound?'sound':'mute');$('audio').title=sound?'Couper le son':'Activer le son';$('audio').setAttribute('aria-pressed',String(sound))}
 function unlock(){
 if(!sound)return
 try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
 }
 document.addEventListener('pointerdown',unlock,{passive:true})
 $('audio').onclick=()=>{sound=!sound;put('sound',sound);audible();unlock();tone('e4')}
 audible()
 function tone(s){
 if(!audio||!sound||board.toneSet==='mute'||board.gain960==='0')return
 const seq=s.includes('#')?[390,520,780]:s.includes('+')?[476,635]:s.startsWith('O-O')?[274,364]:s.includes('x')?[170,110]:[332]
 seq.forEach((f,i)=>{
 const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+i*.077
 osc.type=board.toneSet==='triangle'?'triangle':'sine';if(board.toneSet==='soft')f*=.58;osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.62,t+.079)
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.002*Number(board.gain960??65),t+.005);gain.gain.exponentialRampToValueAtTime(.0001,t+.12)
 osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.13)
 })
 }
 const focus=v=>{document.body.classList.toggle('focus960',v);$('fit').innerHTML=icon(v?'close':'size');$('fit').title=v?'Quitter le plein écran':'Plein écran';$('fit').setAttribute('aria-label',$('fit').title)}
 $('fit').onclick=async()=>{
 const v=!document.body.classList.contains('focus960')
 focus(v)
 try{if(v)await document.documentElement.requestFullscreen?.();else if(document.fullscreenElement)await document.exitFullscreen()}catch{}
 }
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)focus(false)})
 function draw(extra){
 const xy=k=>{const i=position(state())(k);return [i%8*100+50,Math.floor(i/8)*100+50]}
 svg.innerHTML=[...marks,...(extra?[extra]:[])].map(([a,b])=>{
 const [x,y]=xy(a),[u,v]=xy(b),angle=Math.atan2(v-y,u-x)*180/Math.PI
 return a===b?'<circle cx="'+x+'" cy="'+y+'" r="41" fill="none" stroke="#9842ce" stroke-width="9" opacity=".85"/>':
 '<g transform="translate('+u+' '+v+') rotate('+angle+')" fill="#7d33c3" opacity=".83"><path d="M0 0L-37 -22V-8H-'+Math.hypot(u-x,v-y)+'V8H-37V22Z"/></g>'
 }).join('')
 }
 $('erase').onclick=()=>{marks=[];draw()}
 $('annotate').onclick=()=>{
 if(board.hidden)$('viewBtn').click()
 trace=!trace;$('annotate').setAttribute('aria-pressed',String(trace))
 if(trace)ops.toast('Touche une case ou glisse pour tracer une flèche')
 }
 const square=(x,y)=>{const r=board.getBoundingClientRect(),a=Math.floor(8*(x-r.left)/r.width),b=Math.floor(8*(y-r.top)/r.height);return a<0||b<0||a>7||b>7?null:position(state())(a+8*b)}
 const node=k=>board.children[position(state())(k)]
 function userSide(s){
 if(s.mode==='online')return s.g.players?.[0]===s.me?'white':'black'
 if(s.mode==='local'&&s.g.bot)return s.g.bot==='white'?'black':'white'
 return null
 }
 const waiting=s=>!s.setup&&!s.g.result&&s.ply===s.g.moves.length&&userSide(s)&&userSide(s)!==s.g.turn
 const movable=k=>{
 const s=state()
 if(s.busy||s.g.startAt>Date.now()&&s.mode!=='study'||s.setup||s.mode!=='study'&&(s.g.result||s.ply!==s.g.moves.length))return false
 const b=load(s.g.fens[s.ply])
 return b.board.get(k)?.color===(userSide(s)||b.turn)
 }
 const cancelPre=()=>{pre=preFrom=null;preKey='';$('preNote').hidden=true;for(const b of board.children)b.classList.remove('pre')}
 $('preNote').onclick=cancelPre
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelPre();focus(false)}})
 function before(k){
 const s=state()
 if(!waiting(s))return false
 if(pre)cancelPre()
 if(preFrom===null){
 if(!movable(k))return true
 preFrom=k;preKey=key(s);node(k).classList.add('pre')
 $('preNote').textContent='Précoup · choisis la destination ou annule ×'
 }else if(k===preFrom){cancelPre();return true}
 else{
 const p=load(s.g.fens[s.ply]).board.get(preFrom)
 pre=makeSquare(preFrom)+makeSquare(k)+(p?.role==='pawn'&&(k>=56||k<8)?'q':'')
 node(k).classList.add('pre')
 $('preNote').textContent='Précoup '+pre+' · Annuler ×'
 }
 $('preNote').hidden=false
 return true
 }
 function drop(a,b){
 if(a===b||!movable(a))return
 if(waiting(state())){cancelPre();before(a);before(b);return}
 ops.drag(a,b)
 }
 board.drag960={...board.drag960,movable,drop}
 board.oncontextmenu=e=>e.preventDefault()
 board.addEventListener('click',e=>{if(ignore&&e.detail){e.preventDefault();e.stopImmediatePropagation();ignore=false}},true)
 function clearDrag(){gesture=null;$('ghost')?.remove();board.querySelectorAll('.drop,.grab').forEach(x=>x.classList.remove('drop','grab'))}
 board.onpointerdown=e=>{
 if(gesture||e.button!==0&&e.button!==2)return
 ignore=false
 const a=square(e.clientX,e.clientY)
 if(a===null)return
 const pen=trace||e.button===2||e.shiftKey
 if(!pen&&!movable(a))return
 gesture={a,pen,id:e.pointerId,x:e.clientX,y:e.clientY,fen:state().g.fens[state().ply]}
 if(pen){board.setPointerCapture(e.pointerId);e.preventDefault()}
 }
 board.onpointermove=e=>{
 const d=gesture;if(!d||d.id!==e.pointerId)return
 if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return
 d.moved=true
 if(!board.hasPointerCapture(e.pointerId))board.setPointerCapture(e.pointerId)
 const k=square(e.clientX,e.clientY)
 if(d.pen){draw(k===null?null:[d.a,k]);return}
 let ghost=$('ghost')
 if(!ghost){
 ghost=el('div',null,'cg-wrap');ghost.id='ghost'
 const pc=node(d.a)?.querySelector('piece');if(!pc){clearDrag();return}
 ghost.append(pc.cloneNode());const n=board.clientWidth/8
 ghost.style.width=ghost.style.height=n+'px';document.body.append(ghost);node(d.a).classList.add('grab')
 }
 ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px'
 board.querySelector('.drop')?.classList.remove('drop');if(k!==null)node(k).classList.add('drop')
 }
 board.onpointerup=e=>{
 const d=gesture;if(!d||d.id!==e.pointerId)return
 const b=square(e.clientX,e.clientY)
 ignore=!!(d.pen||d.moved);clearDrag()
 if(b===null||d.fen!==state().g.fens[state().ply]){draw();return}
 if(d.pen){
 const index=marks.findIndex(([x,y])=>x===d.a&&y===b)
 if(index<0)marks.push([d.a,b]);else marks.splice(index,1)
 draw()
 }else if(d.moved)drop(d.a,b)
 }
 board.onpointercancel=()=>{clearDrag();draw()}
 const key=s=>s.g.id||s.g.localId||s.mode+'-'+s.g.n
 let material={white:'',black:''},lastKey='',previousFen=''
 function materialAt(g,ply){
 const values={pawn:1,knight:3,bishop:3,rook:5,queen:9,king:0}
 const list={white:[],black:[]},points={white:0,black:0}
 for(let i=0;i<ply;i++)if(g.moves[i].includes('x')){
 const q=load(g.fens[i]),p=q.board.get(parseUci(g.uci[i]).to)
 list[q.turn].push(p?.role||'pawn')
 }
 for(const [,p] of load(g.fens[ply]).board)points[p.color]+=values[p.role]
 for(const c of ['white','black']){
 const other=c==='white'?'black':'white',plus=points[c]-points[other]
 material[c]=list[c].sort((a,b)=>values[a]-values[b]).map(r=>'<piece class="'+r+' '+other+'"></piece>').join('')+(plus>0?'<b>+'+plus+'</b>':'')
 }
 }
 const captured=c=>'<span class="taken cg-wrap" aria-label="Pièces prises">'+material[c]+'</span>'
 function animate(s){
 const {g,ply}=s,u=g.uci[ply-1],san=g.moves[ply-1],m=parseUci(u)
 tone(san)
 if(board.motion==='0'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const shifts=san.startsWith('O-O')?[[m.from,(m.from&56)+(san.startsWith('O-O-O')?2:6)],[m.to,(m.from&56)+(san.startsWith('O-O-O')?3:5)]]:[[m.from,m.to]]
 if(board.hidden){board.drag960.animate?.(shifts);return}
 for(const [a,b] of shifts){
 const piece=node(b).querySelector('piece')
 if(!piece||a===b)continue
 const r=node(a).getBoundingClientRect(),t=node(b).getBoundingClientRect()
 piece.animate?.([{transform:'translate('+(r.left-t.left)+'px,'+(r.top-t.top)+'px)'},{transform:'translate(0,0)'}],{duration:Number(board.motion||190),easing:'ease-out'})
 }
 if(san.includes('x')){
 const old=load(g.fens[ply-1]),k=old.board.get(m.to)?m.to:(m.from&56)+(m.to&7),p=old.board.get(k)
 if(p){const ghost=el('piece',null,p.color+' '+p.role);ghost.style.position='absolute';node(k).append(ghost);ghost.animate?.([{opacity:1},{opacity:0,transform:'scale(.42)'}],Number(board.motion||160));setTimeout(()=>ghost.remove(),Number(board.motion||160)+10)}
 }
 }
 const box=$('profileBox'),content=$('clubContent'),tabs=[...$('clubTabs').children]
 let tab=0,source='local',serial=0,account=null
 const history=()=>data('archive',[])
 function storeGame(g){
 if(!g.result||!g.localId||g.stored)return
 const saved={...g,finished:Date.now()}
 if(put('archive',[saved,...history().filter(v=>v.localId!==g.localId)].slice(0,100)))g.stored=true
 else ops.toast('Stockage local plein. Exporte la partie en PGN.')
 }
 const present=()=>data('present.'+state().me,false)
 async function get(a,args={}){
 const x=state()
 if(!x.hosted||!x.session)return null
 const r=await fetch(x.endpoint,{method:'POST',headers:{'X-C960':'1','Content-Type':'application/json',Authorization:'Bearer '+x.session},body:JSON.stringify({a,...args}),referrerPolicy:'no-referrer',signal:AbortSignal.timeout(90000)})
 const v=await r.json()
 if(v.guest)return null
 if(v.error)throw Error(v.error)
 return v
 }
 function playRecord(v){
 const x=state()
 if(x.live||x.net.q||x.busy){content.prepend(info('Termine la partie ou annule la recherche avant la relecture.'));return}
 box.close();ops.review(v)
 }
 function stats(nums,labels=['Victoires','Nulles','Défaites']){
 const wrap=el('div',null,'stats')
 nums.forEach((v,i)=>{const a=el('div');a.append(el('strong',v),labels[i]);wrap.append(a)})
 content.append(wrap)
 }
 function openTab(i,which=source){
 tab=i;source=which
 if(!box.open)box.showModal()
 loadTab()
 }
 function login(){
 content.append(info('Connecte-toi pour retrouver ton profil en ligne, tes parties et le classement.'),button('Ouvrir En ligne',()=>{box.close();$('online').click()},'primary'))
 }
 function drawProfile(p){
 const hero=el('div',null,'hero'),text=el('div'),nick=p?.nick||'Sur cet appareil'
 text.append(el('strong',nick),el('em',p?(Math.round(p.rating.r)+' · Glicko-2'+(p.rating.count<10?' provisoire':'')):'Parties locales et Maia'))
 hero.append(el('span',avatars[p?.avatar||0],'badge'),text)
 content.append(hero)
 if(p){
 stats(p.stats)
 const rated=el('div',null,'clubHelp')
 rated.textContent=p.rating.count+' partie(s) classée(s) · Incertitude ± '+Math.round(p.rating.d)+' (RD) · Départ à 1 500 points'
 content.append(rated,el('h3','Mon avatar'))
 const row=el('div',null,'clubTools avatars')
 avatars.forEach((a,i)=>row.append(button(a,()=>loadTab(0,i),p.avatar===i?'on':'')))
 content.append(row)
 if(state().me===p.nick){
 const label=el('label'),cb=el('input');cb.type='checkbox';cb.id='visible';cb.checked=present()
 cb.onchange=()=>{put('present.'+p.nick,cb.checked);get('profile',{visible:cb.checked}).catch(()=>{})}
 label.append(cb,'Afficher mon pseudo parmi les joueurs connectés')
 content.append(label)
 }
 content.append(el('h3','Joueurs disponibles'))
 if(!p.online.length)content.append(info('Aucun autre joueur visible pour le moment.'))
 for(const n of p.online){
 content.append(button('Défier '+n,()=>{
 if(!state().setup||state().mode!=='online'||state().net.q){content.prepend(info('Ouvre le salon En ligne pour lancer un défi.'));return}
 box.close();$('friend').value=n;$('friend').focus()
 }))
 }
 }else login()
 const games=history(),bots=games.filter(g=>g.bot)
 content.append(el('h3','Sur cet appareil'))
 stats([games.length,bots.length,bots.filter(g=>resultScore(g.result)===(g.bot==='white'?0:1)).length],['Parties','Avec Maia','Gagnées contre Maia'])
 content.append(button('Revoir mes parties',()=>openTab(1,p?'online':'local')))
 }
 function drawHistory(p,page){
 const online=source==='online',bar=el('div',null,'clubTools')
 for(const [src,label] of [['local','Sur cet appareil'],['online','En ligne']])bar.append(button(label,()=>openTab(1,src),source===src?'on':''))
 content.append(bar)
 if(online&&!p){login();return}
 const records=online?p.results:history().slice(page*15,page*15+15),total=online?p.total:history().length
 content.append(info(online?'Parties terminées de ton compte. Sélectionne une partie pour la revoir.':'Les 100 dernières parties terminées sur ce navigateur.'))
 if(!total)content.append(info('Aucune partie terminée ici.'))
 for(const game of records){
 const names=game.players||['Blancs','Noirs'],date=new Date(game.finished||game.stamp)
 const item=button('',async()=>{
 try{const selected=online?(await get('review',{game:game.id}))?.game:game;if(selected)playRecord(selected);else login()}
 catch{content.prepend(info('Relecture indisponible. Réessaie.'))}
 },'match')
 const t=el('span',names.join(' · ')),score=online?game.score:resultScore(game.result)
 t.append(el('small',date.toLocaleDateString('fr-FR')+' · N° '+game.n+' · '+cadence(game)+' · '+(game.rated?'Classée':'Amicale')))
 const index=online?names.indexOf(p.nick):-1
 item.append(t,el('b',(online?['Défaite','Nulle','Victoire']:['0–1','½–½','1–0'])[score*2]+(game.points&&index>=0?' '+delta(game.points[index]):'')+' ›'))
 content.append(item)
 }
 const pages=el('div',null,'clubTools')
 if(page>0)pages.append(button('‹ Précédent',()=>loadTab(page-1)))
 if((page+1)*15<total)pages.append(button('Suivant ›',()=>loadTab(page+1)))
 content.append(pages)
 }
 function ranking(p,band='Général'){
 if(!p){login();return}
 const pick=el('div',null,'clubTools')
 for(const cat of ['Général','Bullet','Blitz','Rapide','Libre'])pick.append(button(cat,async()=>{
 const id=++serial
 try{
 const list=cat==='Général'?account:await get('ladder',{band:cat})
 if(id!==serial)return
 content.replaceChildren();ranking({...account,leaders:list.leaders},cat)
 }catch{if(id===serial)content.append(info('Classement indisponible.'))}
 },band===cat?'on':''))
 content.append(el('h3','Top 100 · '+band),pick)
 const mine=band==='Général'?p.rating:p.bands?.[band]
 content.append(info('Ton classement · '+(mine?Math.round(mine.r):'Aucune partie')+' · ? avant 10 parties.'))
 content.append(info('Durée estimée sur 40 coups. Bullet < 3 min, Blitz < 8 min, Rapide dès 8 min. Libre sans pendule.'))
 if(!p.leaders.length)content.append(info('Le classement s’ouvrira à la première partie classée terminée.'))
 p.leaders.forEach((r,i)=>{
 const row=el('div',null,'rankrow'+(r.nick===p.nick?' mine':''))
 row.append(el('b',i+1),el('span',avatars[r.avatar]+'  '+r.nick),el('strong',Math.round(r.rating.r)+(r.rating.count<10?' ?':'')))
 content.append(row)
 })
 }
 async function loadTab(page=0,avatar){
 const seq=++serial
 tabs.forEach((b,i)=>b.classList.toggle('on',i===tab))
 content.replaceChildren(info('Chargement…'));box.scrollTop=0
 try{
 const p=tab===1&&source==='local'?null:await get(avatar===undefined?'profile':'avatar',{page,icon:avatar})
 if(seq!==serial||!box.open)return
 account=p;content.replaceChildren()
 if(tab===0)drawProfile(p);else if(tab===1)drawHistory(p,page);else ranking(p)
 }catch{if(seq===serial)content.replaceChildren(info('Serveur indisponible. Réessaie dans un instant.'),button('Réessayer',()=>loadTab(page)),button('Historique local',()=>openTab(1,'local')))}
 }
 tabs.forEach((b,i)=>b.onclick=()=>openTab(i,account?'online':'local'))
 $('closeClub').onclick=()=>box.close()
 $('profile').onclick=()=>openTab(0)
 $('archive').onclick=()=>openTab(1,state().session?'online':'local')
 $('again').onclick=()=>ops.again()
 $('review').onclick=()=>playRecord(state().g)
 function sync(){
 const s=state(),{g,ply,mode,setup}=s,k=key(s),fen=g.fens[ply]
 if(k!==lastKey||previousFen!==fen||oldPly!==ply||mode!==previousMode){
 marks=[];clearDrag()
 if(k===lastKey&&oldPly+1===ply&&previousMode===mode&&g.fens[ply-1]===previousFen)animate(s)
 materialAt(g,ply)
 }
 draw()
 if(preKey&&(preKey!==k||g.result||setup||ply!==g.moves.length||!userSide(s)))cancelPre()
 if(preKey&&!waiting(s)){
 const u=pre;cancelPre()
 if(u){
 const b=load(fen),m=parseUci(u)
 if(m&&b.isLegal(m)&&b.dests(m.from).has(m.to))queueMicrotask(()=>{if(state().g===g&&!g.result&&state().g.fens.at(-1)===fen)ops.premove(u)})
 else ops.toast('Précoup annulé · coup impossible')
 }
 }else if(preKey){node(preFrom)?.classList.add('pre');if(pre)node(parseSquare(pre.slice(2,4)))?.classList.add('pre')}
 if(mode==='local'&&!setup)storeGame(g)
 $('fastBar').hidden=setup||!g.result||mode==='study'
 $('matchLabel').hidden=setup
 $('matchLabel').textContent=setup?'':(mode==='study'?'Analyse':g.rated?'Classée':g.bot?'Maia 3':mode==='online'?'Amicale':'À deux')+' · '+cadence(g)+(g.points&&mode==='online'?' · '+delta(g.points[g.players.indexOf(s.me)])+' pts':'')
 oldPly=ply;previousMode=mode;lastKey=k;previousFen=fen
 }
 return {sync,before,captured,present}
}
