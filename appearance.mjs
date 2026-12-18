import {parseSquare} from 'chessops'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Solid colours sampled from the original Lichess board images.
// https://github.com/lichess-org/lila/tree/master/public/images/board
const groups=[
 ['Lichess · teintes unies',[
 ['Brun','f0d9b5','b58863'],['Bleu','dee3e6','8ca2ad'],['Vert','ffffdd','86a666'],
 ['Violet','9f90b0','7d4a8d'],['IC','ececec','c1c18e'],['NCF','bbcfff','5477ca']]],
 ['Cavalier 960',[
 ['Original','f6e8cb','77a28c'],['Forêt','f5f2d9','487858'],['Ardoise','e3e5e8','515c69'],['Lavande','eee6ff','9274b5']]],
 ['Lichess · teintes dominantes des textures',[
 ['Vert plastique','f1f6b2','59935d'],['Diagonales','e6dbf1','997db5'],['Pyramide','eff0c2','f27676'],
 ['Gris','a9a9a9','878787'],['Métal','cecece','8f8f8f'],['Olive','ada694','837b68'],
 ['Bois','d8a45b','9c5622'],['Bois 2','997e4f','806536'],['Bois 3','c1b8af','8b6943'],['Bois 4','c5a572','825734'],
 ['Érable','e0bf92','bc7944'],['Érable 2','e1c8a0','ab7358'],['Cuir','cfcfc7','c08c12'],
 ['Marbre','829883','637962'],['Marbre bleu','e7e7df','95a1b1'],['Bleu 2','849db3','647f92'],
 ['Bleu 3','c3cdd7','4c7eaf'],['Toile','d3d6e7','00001c'],['Horsey','f8eddb','8e6547']]]
]

const css=`
body{background:#f8f6f3;color:#201f36}
header h1{display:flex;align-items:center;gap:6px;font:800 26px/1 system-ui,sans-serif;letter-spacing:-1.3px}
header h1 img{border-radius:24%;margin-right:4px}
header h1 b{color:#bc5022}
main>div:first-child{min-width:0}
button:not(.sq),input,select,aside{border-color:#dedbe1}
button:not(.sq):hover,nav,#tag,.clock:not(.active){background:#ebe9ee}
button.primary,button.on,.clock.active,#msg{background:#22213d;color:#fff;border-color:#22213d}
button.primary:hover,button.on:hover{background:#423758;color:white}
nav button.on,#moves button.on{background:#fff;color:#25203a}
#moves,#analysis{background:#f6f2ee}
#moves button.on{background:#f5ddbd}
#quick .on small{color:#ffe7c0}
html:not(.night) :is(label,small,.hint,#moves span,section [role=status]){color:#666074!important}
html:not(.night) #quick button.on small{color:#ffe7c0!important}
a{color:#975023}
#board .sq.dark.last{background:#efb34d}
#board .dest:not(.take):after{background:#271e4880}
#board .take:not(.castle):after{border-color:#372a5499}
#viewTools button[aria-pressed=true]{border:1px solid #d9904c}
#maiaChoice{display:flex;gap:5px;margin:6px 0}
#maiaChoice button{flex:1}
#maiaIntro,#maiaState{font-size:13px;line-height:1.45;margin:8px 0}
#maiaSettings{padding:9px 12px;border-radius:10px;background:#ca85431a}
#maiaSettings label{margin:0}
#maiaSettings select{margin-top:5px}
#maiaProgress{width:100%;accent-color:#c25e30}
@media(max-width:620px){header h1 img{width:28px;height:28px;margin-right:0}header h1{gap:3px;letter-spacing:-.8px}}
@media(max-width:360px){header h1{font-size:15px!important}header .row{gap:2px!important}#tag{padding:5px}#styleBtn,#viewBtn,#flip{padding:6px!important}}

#styleBtn,#viewBtn{padding:9px 11px;white-space:nowrap}
#styleBtn svg{vertical-align:middle}
#preferences{width:min(440px,96vw);max-height:92dvh;background:#fff;padding:0;box-shadow:0 12px 70px #0003}
#preferences .row{margin:0}
#preferences h2{margin:0;font-size:23px}
#preferences .stick{position:sticky;top:0;z-index:2;background:inherit;padding:15px 18px 12px;border-bottom:1px solid #87978e44}
#preferences .body{padding:0 18px 18px}
#preferences .row button,#preferences .tiles button{font-size:13px;padding:8px 3px}
#preferences .row button.fit{padding:7px 12px;width:auto}
#preferences h3{margin:17px 0 8px;font-size:14px}
#preferences small{margin:7px 0}
#preferences button[aria-pressed=true],html.night #preferences button[aria-pressed=true]:hover{background:#ffe6c8;color:#4b2914;border-color:#b6612a;box-shadow:inset 0 0 0 1px #b6612a}
#preferences .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
#preferences .tiles button{display:flex;align-items:center;justify-content:flex-start;gap:6px;padding:6px;font-size:12px;line-height:1.15;text-align:left;overflow-wrap:anywhere}
.swatch{width:26px;height:26px;flex:none;border-radius:5px;border:1px solid #0001;background:conic-gradient(var(--b) 25%,var(--a) 0 50%,var(--b) 0 75%,var(--a) 0)}
#preferences input[type=color]{height:38px;padding:2px;cursor:pointer}
#sample{display:grid;grid-template-columns:repeat(8,1fr);margin:12px 0 6px;overflow:hidden;border-radius:7px}
#sample div{aspect-ratio:1;display:grid;place-items:center}
#sample piece{width:92%;height:92%}
.sq:not(.last,.sel,.check),#sample div{background:var(--light)}
.sq.dark:not(.last,.sel,.check),#sample div.dark{background:var(--dark)}
.sq i{color:var(--lightInk)}.sq.dark i{color:var(--darkInk)}
.sq:is(.last,.sel,.check) i{color:#201f36}
.sq.dest:after{box-shadow:0 0 0 1px #fff8}
#threeView{width:100%;min-width:0;overflow:hidden;position:relative;aspect-ratio:1/1;contain:size;border-radius:12px;touch-action:none;background:radial-gradient(ellipse at 50% 40%,#faf9f2,#d6ccc5)}
#threeView canvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:grab}
#threeView canvas:active{cursor:grabbing}
#viewTools{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:5px 0}
#viewTools button{padding:7px 11px;font-size:15px}
#viewTools small{flex:1;min-width:105px;font-size:12px;line-height:1.3}
html.night{color-scheme:dark;background:#121129}
.night body{color:#f4f3fd;background:#121129}
.night :is(aside,dialog,#preferences,input,select,button:not(.sq,.on,.primary)){background:#201f36;border-color:#494560;color:#f8f6ff}
.night :is(label,small,.hint,#moves span,section [role=status]){color:#ccc6da!important}
.night :is(nav,#tag,.clock:not(.active),#moves,#analysis,#preferences button:not(.on,.primary):hover,button:not(.sq,.on,.primary):hover){background:#302f48}
.night #quick .on small{color:white!important}
.night nav button:not(.on){background:transparent}
.night nav button.on,.night #moves button.on{background:#574969;color:white}
.night .primary,.night button.on,.night .clock.active{background:#a44b22;color:white}
.night a,.night h1 b{color:#fac08b}
.night hr{border-color:#494560}
.night #threeView{background:radial-gradient(ellipse at 50% 40%,#48465e,#151528)}
@media(max-width:620px){#styleBtn span{display:none}#styleBtn,#viewBtn,#flip{padding:7px 9px}header .row{gap:4px}#tag{padding:6px 8px}header h1{font-size:clamp(16px,5vw,23px)}}
@media(max-width:385px){#preferences .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}#tag{font-size:11px}nav button{font-size:12px}}
`

// Original vector silhouettes, all built on the same 48-unit grid.
const shapes={
 pawn:'<circle cx="24" cy="14" r="8"/><path d="M18 22H30L29 27Q29 32 35 36H13Q19 32 19 27Z"/>',
 rook:'<path d="M10 7H17V13H21V7H27V13H31V7H38V18L33 22V31L36 36H12L15 31V22L10 18Z"/><path d="M14 19H34M15 24H33M15 31H33"/>',
 knight:'<path d="M11 36Q12 30 24 23L21 19L13 25L7 21L15 10L20 9L19 4Q38 8 37 36Z"/><path fill="none" d="M26 10Q33 16 32 29M13 21L11 20"/><circle cx="18" cy="14" r="1.4" fill="currentColor"/>',
 bishop:'<circle cx="24" cy="6" r="3"/><path d="M24 8Q6 24 19 28L14 36H34L29 28Q42 24 24 8Z"/><path d="M29 14L22 22M17 28H31"/>',
 queen:'<path d="M7 12L17 21L16 9L22 19L24 6L27 19L32 9L31 21L41 12L34 29L36 36H12L14 29Z"/><path d="M14 28H34M14 32H34"/>'+[[7,11],[16,8],[24,5],[32,8],[41,11]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.3"/>').join(''),
 king:'<path d="M24 3V14M19 7H29" stroke-width="3"/><path d="M24 13C15 7 3 16 14 29L12 36H36L34 29C45 16 33 7 24 13Z"/><path d="M24 14V25M13 27H35M14 31H34"/>'
}
function vectorRules(){
 let rules=''
 for(const [role,shape] of Object.entries(shapes))for(const color of ['white','black'])for(const kind of ['line','brass','ice','ruby']){
 const white=color==='white',accent=kind==='brass'
 const extra=kind==='ice'||kind==='ruby'
 const fill=extra?(kind==='ice'?(white?'#d8fbff':'#103267'):(white?'#fff5cd':'#8c1132')):white?(accent?'#ffe9b7':'#ffffff'):(accent?'#422818':'#162238')
 const ink=white?'#20252a':accent?'#f4c274':'#ecf1f5'
 let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><g fill="'+fill+'" stroke="'+ink+'" color="'+ink+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'+shape+'<path d="M12 36H36L40 42H8Z"/>'+(accent?'<path stroke="#b37c33" d="M13 39H35"/>':'')+'</g></svg>'
 if(extra)svg=svg.replace('<g fill=',(kind==='ice'?'<path fill="'+fill+'" stroke="'+ink+'" d="M24 1L46 24L24 47L2 24Z" opacity=".8"/>':'<circle cx="24" cy="24" r="23" stroke="'+ink+'" fill="'+fill+'"/>')+'<g transform="translate(6 6) scale(.75)" fill=')
 rules+='html[data-men="'+kind+'"] .cg-wrap piece.'+role+'.'+color+'{background-image:url("data:image/svg+xml,'+encodeURIComponent(svg)+'")}'
 }
 return rules
}
const id=s=>document.getElementById(s)
const styleKey='cavalier960.appearance.v1'
const initial={theme:'Érable',light:'#e0bf92',dark:'#bc7944',men:'classic',night:false,volume:false,brand:2}
const contrast=h=>{const [r,g,b]=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b>.33?'#271d24':'#ffffff'}

export function appearance(){
 const root=document.documentElement,board=id('board'),s={...initial}
 try{
 const v=JSON.parse(localStorage.getItem(styleKey))
 if(v&&['classic','line','brass','ice','ruby'].includes(v.men)&&[v.light,v.dark].every(x=>/^#[0-9a-f]{6}$/i.test(x))){
 for(const k in s)if(typeof v[k]===typeof s[k])s[k]=v[k]
 if(!v.brand&&v.theme==='Original')Object.assign(s,{theme:initial.theme,light:initial.light,dark:initial.dark})
 }
 }catch{}
 const title=document.querySelector('header h1')
 if(location.protocol!=='file:')title.innerHTML='<img alt="" src="./knight-192.png" width="38" height="38">Cavalier <b>960</b>'
 const style=document.createElement('style');style.textContent=css+vectorRules();document.head.append(style)
 id('flip').insertAdjacentHTML('beforebegin',`
 <button id="viewBtn" class="fit" title="Changer de dimension">3D</button>
 <button id="styleBtn" class="fit" aria-label="Personnalisation" title="Personnalisation"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 5h4m4 0h8M2 15h8m4 0h4"/><circle cx="8" cy="5" r="2.5"/><circle cx="12" cy="15" r="2.5"/></svg><span> Apparence</span></button>`)
 board.insertAdjacentHTML('afterend',`<div id="threeView" hidden></div>
 <div id="viewTools" hidden><small>Vue libre · Glisse une pièce pour jouer · Case vide pour tourner ou incliner · Molette ou pince pour zoomer · Clic droit ou deux doigts pour déplacer</small>
 <button id="shrink" aria-label="Dézoomer">−</button><button id="grow" aria-label="Zoomer">+</button>
 <button id="resetCam" title="Réinitialiser la caméra">Recentrer</button></div>`)
 document.body.insertAdjacentHTML('beforeend',`
 <dialog id="preferences" aria-labelledby="prefTitle">
 <div class="stick"><div class="row"><h2 id="prefTitle">Personnalisation</h2><button class="fit primary" id="done">Terminé</button></div>
 <div class="cg-wrap" id="sample"></div><small id="selection" aria-live="polite"></small></div>
 <div class="body">
 <h3>Interface</h3><div class="row"><button id="day">Clair</button><button id="night">Sombre</button></div>
 <h3>Style des pièces</h3><div class="row"><button id="classic">Classique</button><button id="line">Graphique</button><button id="brass">Ambre</button></div>
 <div class="row"><button id="ice">Glacier</button><button id="ruby">Rubis</button></div>
 <h3>Mouvement et son</h3><div class="row"><label>Animation<select id="motion"><option value="190">Normale</option><option value="100">Rapide</option><option value="340">Douce</option><option value="0">Aucune</option></select></label>
 <label>Sonorité<select id="toneSet"><option value="sine">Cristal</option><option value="triangle">Bois</option><option value="soft">Velours</option><option value="mute">Silence</option></select></label></div>
 <label>Volume<input id="gain960" type="range" min="0" max="100" step="5"></label><div id="choices"></div>
 <h3>Couleurs personnalisées</h3><div class="row"><label>Cases claires<input id="lightCase" type="color"></label><label>Cases foncées<input id="darkCase" type="color"></label></div>
 <small id="saved">Préférences enregistrées sur cet appareil.</small>
 <button id="factory">Réglages d’origine</button></div></dialog>`)
 const dialog=id('preferences'),sample=id('sample')
 for(let i=0;i<16;i++){
 const node=document.createElement('div')
 node.className=(i%2^(i>>3))?'dark':''
 node.innerHTML='<piece class="'+['rook','knight','bishop','queen','king','bishop','knight','rook'][i%8]+' '+(i<8?'black':'white')+'"></piece>'
 sample.append(node)
 }
 const buttons=new Map()
 for(const [title,group] of groups){
 const heading=document.createElement('h3'),box=document.createElement('div')
 heading.textContent=title;box.className='tiles';id('choices').append(heading,box)
 for(const [n,a,b] of group){
 const el=document.createElement('button');el.title='#'+a+' / #'+b
 el.innerHTML='<span class="swatch" style="--a:#'+a+';--b:#'+b+'"></span>'+n
 el.onclick=()=>{Object.assign(s,{theme:n,light:'#'+a,dark:'#'+b});apply()}
 box.append(el);buttons.set(n,el)
 }
 }
 let scene
 const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on))
 function apply(){
 root.classList.toggle('night',s.night);root.dataset.men=s.men
 for(const k of ['light','dark']){
 root.style.setProperty('--'+k,s[k]);root.style.setProperty('--'+k+'Ink',contrast(s[k]))
 id(k+'Case').value=s[k]
 }
 document.querySelector('meta[name=theme-color]')?.setAttribute('content',s.night?'#121129':'#f8f6f3')
 id('selection').textContent=s.theme+'  ·  '+s.light.toUpperCase()+'  /  '+s.dark.toUpperCase()
 for(const [n,b] of buttons)pressed(b,n===s.theme)
 for(const k of ['classic','line','brass','ice','ruby'])pressed(id(k),s.men===k)
 pressed(id('night'),s.night);pressed(id('day'),!s.night)
 if(s.volume&&!scene){
 try{scene=create3D(board,id('threeView'),s)}
 catch(e){s.volume=false;id('msg').hidden=false;id('msg').textContent='3D indisponible. Active WebGL 2 ou essaie un autre navigateur.';setTimeout(()=>id('msg').hidden=true,5500)}
 }
 board.hidden=s.volume
 id('threeView').hidden=id('viewTools').hidden=!s.volume
 id('viewBtn').textContent=s.volume?'2D':'3D'
 id('viewBtn').setAttribute('aria-label',s.volume?'Passer en 2D':'Passer en 3D')
 if(s.volume)scene.refresh()
 try{localStorage.setItem(styleKey,JSON.stringify(s))}catch{id('saved').textContent='Stockage bloqué. Ces réglages restent actifs pendant la session.'}
 }
 id('viewBtn').onclick=()=>{s.volume=!s.volume;apply()}
 id('styleBtn').onclick=()=>{dialog.showModal();dialog.scrollTop=0}
 id('done').onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}}
 for(const k of ['light','dark'])id(k+'Case').oninput=e=>{s.theme='Personnalisé';s[k]=e.target.value;apply()}
 for(const k of ['classic','line','brass','ice','ruby'])id(k).onclick=()=>{s.men=k;apply()}
 id('night').onclick=()=>{s.night=true;apply()};id('day').onclick=()=>{s.night=false;apply()}
 for(const [k,d] of [['motion','190'],['toneSet','sine'],['gain960','65']]){
 const input=id(k);input.value=d
 try{input.value=localStorage.getItem('c960.'+k)??d}catch{}
 input.oninput=()=>{board[k]=input.value;try{localStorage.setItem('c960.'+k,input.value)}catch{}}
 input.oninput()
 id('factory').addEventListener('click',()=>{input.value=d;input.oninput()})
 }
 id('factory').onclick=()=>{Object.assign(s,initial);scene?.reset();apply()}
 apply()
}

// Pieces are modelled in board-square units. Combine each silhouette into one mesh.
function model(role,facets=32){
 const parts=[]
 const add=(g,x=0,y=0,z=0)=>{g.translate(x,y,z);parts.push(g.index?g.toNonIndexed():g)}
 const turn=pts=>add(new T.LatheGeometry(pts.map(([y,r])=>new T.Vector2(r,y)),facets))
 const bead=(r,y,x=0,z=0)=>add(new T.SphereGeometry(r,Math.min(facets,20),12),x,y,z)
 const box=(w,h,d,x,y,z,angle=0)=>add(new T.BoxGeometry(w,h,d).rotateY(angle),x,y,z)
 const size=role==='pawn'?.83:1
 turn([[0,0],[.01,.31*size],[.04,.36*size],[.11,.36*size],[.145,.32*size],[.16,.27*size],[.19,.3*size],[.22,.28*size],[.25,.225*size],[.25,0]])
 if(role==='rook'){
 turn([[.2,0],[.2,.26],[.32,.22],[.62,.21],[.68,.3],[.79,.31],[.79,0]])
 for(let j=0;j<6;j++){
 const a=j*Math.PI/3
 box(.17,.145,.135,.235*Math.sin(a),.845,.235*Math.cos(a),a)
 }
 }else if(role==='knight'){
 turn([[.22,0],[.22,.24],[.28,.29],[.33,.24],[.33,0]])
 const outline=new T.Shape()
 outline.moveTo(-.25,.29);outline.bezierCurveTo(-.26,.55,-.15,.85,.07,1.02)
 outline.lineTo(.08,.88);outline.lineTo(.2,.82);outline.lineTo(.34,.58)
 outline.lineTo(.26,.51);outline.lineTo(.06,.61);outline.lineTo(-.015,.53)
 outline.quadraticCurveTo(.12,.45,.2,.29);outline.closePath()
 add(new T.ExtrudeGeometry(outline,{depth:.19,bevelSegments:3,bevelSize:.038,bevelThickness:.045,curveSegments:9}),0,0,-.095)
 for(let i=0;i<5;i++)bead(.057,.48+i*.09,-.24+.022*i*i/2,0)
 for(const z of [-.145,.145])bead(.029,.765,.127,z)
 }else{
 const h={king:.96,queen:.92,bishop:.72,pawn:.46}[role]
 turn([[.21,0],[.21,.23*size],[.3,.19*size],[.42,.14*size],[h-.035,.115*size],[h,.22*size],[h+.045,.245*size],[h+.086,.18*size],[h+.086,0]])
 if(role==='pawn')bead(.18,.66)
 if(role==='bishop'){
 turn([[.77,0],[.78,.11],[.87,.19],[.94,.18],[1.06,.105],[1.145,.016],[1.145,0]])
 bead(.053,1.15)
 }
 if(role==='queen'){
 turn([[1,0],[1,.145],[1.19,.265],[1.21,.265],[1.21,0]])
 bead(.091,1.23)
 for(let i=0;i<8;i++){const a=i*Math.PI/4;bead(.04,1.23,.236*Math.sin(a),.236*Math.cos(a))}
 }
 if(role==='king'){
 turn([[1,0],[1,.17],[1.14,.235],[1.2,.22],[1.24,.11],[1.24,0]])
 box(.074,.31,.08,0,1.37,0);box(.244,.072,.08,0,1.415,0)
 }
 }
 const geo=mergeGeometries(parts)
 if(facets<16)geo.computeVertexNormals()
 return geo
}
function create3D(board,host,s){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-5,5,5,-5,.1,80)
 const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<760
 const density=()=>Math.min(window.devicePixelRatio||1,mobile?1.5:2)
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'})
 renderer.setPixelRatio(density())
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 const canvas=renderer.domElement
 canvas.setAttribute('aria-label','Échiquier 3D. Flèches pour tourner, + et − pour zoomer, 0 pour recentrer.')
 canvas.tabIndex=0;host.replaceChildren(canvas)
 const sun=new T.DirectionalLight(0xfff5e1,2.1)
 sun.position.set(-4,10,5);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.1,far:30})
 sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00025;sun.shadow.normalBias=.018;sun.shadow.camera.updateProjectionMatrix()
 const rim=new T.DirectionalLight(0xd0e7ff,1.6);rim.position.set(3,5,-6)
 scene.add(sun,rim,new T.HemisphereLight(0xfafcff,0xe6cfb2,1.45))
 const mat=(color,metalness=.06,roughness=.46)=>new T.MeshStandardMaterial({color,metalness,roughness})
 function mesh(geo,material,x,y,z){
 const m=new T.Mesh(geo,material);m.position.set(x,y,z);scene.add(m);return m
 }
 const block=new T.BoxGeometry(1,1,1)
 function slab(size,h,y,color){const m=mesh(block,mat(color),0,y,0);m.scale.set(size,h,size);m.receiveShadow=true}
 slab(8.42,.21,-.205,0x443329);slab(8.46,.045,-.116,0xc79954);slab(8.38,.1,-.055,0x37291e)
 // Draw coordinates on the outer frame. They follow the board when it is turned.
 const border=document.createElement('canvas')
 border.width=border.height=1536
 const pen=border.getContext('2d')
 const face=new T.CanvasTexture(border)
 face.colorSpace=T.SRGBColorSpace
 const labels=mesh(new T.PlaneGeometry(8.38,8.38),new T.MeshBasicMaterial({map:face,transparent:true,depthWrite:false}),0,.002,0)
 labels.rotation.x=-Math.PI/2
 let corner
 function coordinates(){
 const first=board.children[0].dataset.sq
 if(corner===first)return
 corner=first
 pen.clearRect(0,0,1536,1536)
 pen.save();pen.translate(768,768);pen.scale(1536/8.38,1536/8.38)
 pen.fillStyle='#ffecc7';pen.font='bold 25px sans-serif';pen.textAlign='center';pen.textBaseline='middle'
 for(let i=0;i<8;i++){
 const file=board.children[i].dataset.sq[0],rank=board.children[8*i].dataset.sq[1]
 for(const a of [-4.092,4.092]){
 pen.save();pen.translate(i-3.5,a);if(a<0)pen.rotate(Math.PI);pen.scale(1/183,1/183);pen.fillText(file,0,0);pen.restore()
 pen.save();pen.translate(a,i-3.5);if(a>0)pen.rotate(Math.PI);pen.scale(1/183,1/183);pen.fillText(rank,0,0);pen.restore()
 }
 }
 pen.restore();face.needsUpdate=true
 }
 const cells=[],men=[],dots=[],hits=[],geoCache=new Map()
 const colors=[mat(0xfff4dd),mat(0x232933)]
 const disc=new T.CircleGeometry(.122,32),ringG=new T.RingGeometry(.373,.432,48)
 const dotMat=new T.MeshBasicMaterial({color:0x393053}),castleMat=new T.MeshBasicMaterial({color:0xff9a0a})
 for(let i=0;i<64;i++){
 const x=i%8-3.5,z=(i>>3)-3.5
 const sq=mesh(block,new T.MeshLambertMaterial(),x,.015,z)
 sq.scale.set(.999,.039,.999);sq.receiveShadow=true
 const p=mesh(block,colors[0],x,.035,z);p.castShadow=true;p.visible=false
 const dot=mesh(disc,dotMat,x,.045,z);dot.rotation.x=-Math.PI/2;dot.visible=false
 sq.userData.index=p.userData.index=i
 hits.push(sq,p);cells.push(sq);men.push(p);dots.push(dot)
 }
 const initialTilt=1.06,minTilt=.23,maxTilt=Math.PI/2
 let yaw=0,tilt=initialTilt,zoom=1,panX=0,panY=0,raf=0,side=0
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
 function paint(){
 raf=0
 if(document.hidden||host.hidden||!host.clientWidth)return
 const {width,height}=canvas.getBoundingClientRect()
 if(!width||!height)return
 const dpr=density()
 if(renderer.getPixelRatio()!==dpr)renderer.setPixelRatio(dpr)
 if(side!==width||canvas.height!==Math.floor(height*dpr)){
 side=width;renderer.setSize(width,height,false)
 }
 // Oblique projection. Each ground axis spans the same number of CSS pixels.
 // Bound the apparent height of pieces at low angles so they stay playable.
 const rise=1.16*Math.cos(tilt)
 const sin=1/Math.hypot(1,rise),cos=rise*sin
 const extent=4.23*(Math.abs(Math.cos(yaw))+Math.abs(Math.sin(yaw)))
 const ratio=width/height
 const f=(Math.max(extent,(extent+.94*rise)*ratio)+.12)/zoom
 camera.left=-f;camera.right=f;camera.top=f*sin/ratio;camera.bottom=-camera.top
 camera.position.set(20*Math.sin(yaw)*cos,.59+20*sin,20*Math.cos(yaw)*cos)
 camera.up.set(-Math.sin(yaw)*sin,cos,-Math.cos(yaw)*sin)
 camera.lookAt(0,.59,0)
 camera.translateX(panX);camera.translateY(panY)
 camera.updateProjectionMatrix();renderer.render(scene,camera)
 }
 function draw(){if(!raf)raf=requestAnimationFrame(paint)}
 const reset=()=>{yaw=panX=panY=0;tilt=initialTilt;zoom=1;draw()}
 function scale(v){zoom=clamp(v,.72,2.8);draw()}
 function refresh(){
 if(host.hidden||board.children.length!==64)return
 coordinates()
 const ice=s.men==='ice',ruby=s.men==='ruby',brass=s.men==='brass',flat=s.men==='line'
 colors[0].color.set(ice?0xccfaff:ruby?0xfff0b2:brass?0xffd995:flat?0xffffff:0xfff4df)
 colors[1].color.set(ice?0x184085:ruby?0x9e1234:brass?0x4d2717:flat?0x132448:0x242933)
 for(const m of colors){m.metalness=brass||ruby?.48:.1;m.roughness=brass||ice?.29:.48}
 for(let i=0;i<64;i++){
 const el=board.children[i],has=c=>el.classList.contains(c),elPiece=el.querySelector('piece')
 const tint=has('check')?'#e74747':has('pre')?'#bc89fa':has('sel')?'#ffb239':has('last')?(has('dark')?'#efb34d':'#e9df87'):has('dark')?s.dark:s.light
 cells[i].material.color.set(tint).multiplyScalar(.73)
 const p=men[i],dot=dots[i]
 if(grabbed!==i)p.position.set(i%8-3.5,.035,(i>>3)-3.5)
 p.visible=!!elPiece
 if(elPiece){
 const role=elPiece.classList[0],black=elPiece.classList.contains('black'),key=role+s.men
 if(!geoCache.has(key))geoCache.set(key,model(role,ice?5:ruby?16:flat?8:mobile?18:32).scale(ruby?1.08:1,ruby?.82:1,ruby?1.08:1))
 p.geometry=geoCache.get(key);p.material=colors[+black]
 p.position.y=has('sel')?.145:.035
 p.rotation.y=role==='knight'?(black!==board.children[0].dataset.sq.startsWith('h')?-2.65:.49):0
 }
 dot.visible=has('dest');dot.geometry=elPiece?ringG:disc;dot.material=has('castle')?castleMat:dotMat
 }
 draw()
 }
 const ray=new T.Raycaster(),pointers=new Map()
 let grabbed=null,frameId
 const indexAt=i=>parseSquare(board.children[i].dataset.sq)
 function restore(i){
 if(i==null)return
 men[i].position.set(i%8-3.5,.035,(i>>3)-3.5);draw()
 }
 board.drag960??={}
 board.drag960.animate=shifts=>{
 cancelAnimationFrame(frameId)
 const idx=k=>[...board.children].findIndex(x=>parseSquare(x.dataset.sq)===k)
 const paths=shifts.map(([a,b])=>[idx(a),idx(b)])
 const start=performance.now()
 function tick(){
 const f=Math.max(0,1-(performance.now()-start)/Math.max(1,Number(board.motion||190)))**2
 for(const [a,b] of paths){
 if(grabbed===b)continue
 men[b].position.lerpVectors(cells[b].position,cells[a].position,f)
 men[b].position.y=.035+.15*Math.sin(Math.PI*f)
 }
 draw()
 if(f)frameId=requestAnimationFrame(tick)
 }
 frameId=requestAnimationFrame(tick)
 }
 function hitIndex(x,y,ground=false){
 const r=canvas.getBoundingClientRect()
 ray.setFromCamera(new T.Vector2(2*(x-r.left)/r.width-1,1-2*(y-r.top)/r.height),camera)
 const hit=ray.intersectObjects(ground?cells:hits.filter(m=>m.visible),false)[0]
 return hit?.object.userData.index
 }
 const gap=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
 let moved=false,dist=0
 canvas.onpointerdown=e=>{
 if(e.button!==0&&e.button!==2)return
 canvas.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY})
 moved=pointers.size>1||e.button===2
 if(pointers.size===2)dist=gap()
 restore(grabbed);grabbed=null
 if(!moved&&!e.shiftKey){
 const i=hitIndex(e.clientX,e.clientY)
 if(i!=null&&board.drag960?.movable?.(indexAt(i)))grabbed=i
 }
 }
 canvas.onpointermove=e=>{
 const p=pointers.get(e.pointerId);if(!p)return
 const dx=e.clientX-p.x,dy=e.clientY-p.y
 if(!moved&&Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<6)return
 moved=true;p.x=e.clientX;p.y=e.clientY
 if(grabbed!==null){
 hitIndex(e.clientX,e.clientY,true)
 ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.27),men[grabbed].position)
 draw();return
 }
 if(pointers.size===2){let d=gap();if(dist>5)scale(zoom*d/dist);dist=d}
 if(pointers.size>1||e.buttons===2||e.shiftKey){
 const step=2*camera.right/Math.max(1,side)/pointers.size
 panX=clamp(panX-dx*step,-5,5);panY=clamp(panY+dy*step*camera.top/camera.right*side/Math.max(1,canvas.getBoundingClientRect().height),-5,5)
 }else{yaw-=dx*.009;tilt=clamp(tilt+dy*.008,minTilt,maxTilt)}
 draw()
 }
 canvas.onpointerup=e=>{
 if(!pointers.has(e.pointerId))return
 const p=pointers.get(e.pointerId)
 if(!moved&&Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<6)board.children[hitIndex(e.clientX,e.clientY)]?.click()
 else if(grabbed!==null){
 const to=hitIndex(e.clientX,e.clientY,true)
 if(to!=null)board.drag960.drop(indexAt(grabbed),indexAt(to))
 }
 restore(grabbed);grabbed=null
 pointers.delete(e.pointerId)
 }
 canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(pointers.delete(e.pointerId)){restore(grabbed);grabbed=null}}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.addEventListener('wheel',e=>{e.preventDefault();scale(zoom*Math.exp(-e.deltaY*.0015))},{passive:false})
 canvas.onkeydown=e=>{
 switch(e.key){
 case 'ArrowLeft':yaw+=.15;break
 case 'ArrowRight':yaw-=.15;break
 case 'ArrowUp':tilt=clamp(tilt+.1,minTilt,maxTilt);break
 case 'ArrowDown':tilt=clamp(tilt-.1,minTilt,maxTilt);break
 case '+':scale(zoom*1.12);break
 case '-':scale(zoom/1.12);break
 case '0':reset();break
 default:return
 }
 e.preventDefault();draw()
 }
 id('resetCam').onclick=reset;id('grow').onclick=()=>scale(zoom*1.2);id('shrink').onclick=()=>scale(zoom/1.2)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw()})
 new ResizeObserver(draw).observe(host)
 new MutationObserver(refresh).observe(board,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]})
 canvas.addEventListener('webglcontextrestored',draw)
 return {refresh,reset}
}
