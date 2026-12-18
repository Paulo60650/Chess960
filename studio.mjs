import {fen,parseUci,makeUci,makeSquare,parseSquare,san,pgn} from 'chessops'
import {load,rank,initial,fresh,play,name} from './rules.mjs'
const $=id=>document.getElementById(id)
const storage=(k,d)=>{try{return JSON.parse(localStorage.getItem('c960.'+k))??d}catch{return d}}
const keep=(k,v)=>{try{localStorage.setItem('c960.'+k,JSON.stringify(v));return true}catch{return false}}
const code=n=>Number.isInteger(n)&&n>=0&&n<960
const plain=s=>String(s).replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';')
export const safeLabel=plain
const roots=new Map(Array.from({length:960},(_,i)=>[initial(i).split(' ')[0],i]))
export function fromRoot(f){
 const b=load(f),root=fen.makeFen(b.toSetup()),n=roots.get(root.split(' ')[0])
 const x=fresh(n??518)
 x.fens=[root];x.turn=b.turn;x.root=root;x.custom=n===undefined||root!==fen.makeFen(load(initial(x.n)).toSetup())
 return x
}
export function imported(value){
 const t=value.trim()
 if(!t||t.length>150000)throw Error('Indique un PGN ou une FEN de moins de 150 000 caractères.')
 if(/^[prnbqk1-8]+\//i.test(t))return fromRoot(t)
 const list=pgn.parsePgn(t)
 if(list.length!==1)throw Error('Importe une seule partie à la fois.')
 const data=list[0],x=fromRoot(data.headers.get('FEN')||initial(518))
 for(const m of data.moves.mainline()){
 const b=load(x.fens.at(-1)),move=san.parseSan(b,m.san)
 if(!move||x.uci.length>=600)throw Error('Coup invalide ou limite de 600 demi-coups atteinte au coup '+(x.moves.length+1))
 play(x,makeUci(move))
 }
 if(!x.moves.length&&!data.headers.has('FEN'))throw Error('Aucun coup reconnu.')
 return x
}
export function replay(f,uci){
 if(!Array.isArray(uci)||uci.length>600)throw Error('Partie trop longue.')
 const x=fromRoot(f)
 for(const u of uci)play(x,u)
 return x
}
const ico=['♞','♜','♚','♛','♝','♟']
const emblems=['','🦊','🐺','🐯','🦉','🐉','🦁','🦅','🐼','🚀','🌙','⚡','🎯']
const flag=c=>/^[A-Z]{2}$/.test(c)?String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt(0))):''
const face=p=>p?flag(p.country)+(emblems.includes(p.emblem)&&p.emblem||ico[p.avatar]||'♞')+' ':''
const movesTitle=x=>x.custom?'Position importée':'N° '+x.n
 export const strategy=n=>{
 const r=rank(n),k=r.indexOf('K'),a=r.indexOf('R'),b=r.lastIndexOf('R')
 const files='abcdefgh'
 const path=(t,u,v)=>[...new Set([...[...r].keys()].filter(i=>i>=Math.min(t,v)&&i<=Math.max(t,v)||i>=Math.min(k,u)&&i<=Math.max(k,u)))].filter(i=>i!==t&&i!==k).map(i=>files[i]+'1')
 const soon=(t,u,v)=>path(t,u,v).join(', ')||'aucune case à libérer'
 const start=load(initial(n)),weak=[]
 for(let i=8;i<16;i++)if(start.kingAttackers(i,'white',start.board.occupied).isEmpty())weak.push(makeSquare(i))
 const knights=[...r].flatMap((p,i)=>p==='N'?[files[i]+'1']:[])
 return ['Roi en '+files[k]+'1. Cases à dégager pour le petit roque · '+soon(b,6,5)+'. Pour le grand roque · '+soon(a,2,3)+'. Vérifie aussi les cases attaquées.',
 'Cavaliers en '+knights.join(' et ')+'. '+(weak.length?'Surveille les pions sans défense au départ · '+weak.join(', ')+'.':'Toutes les cases de la deuxième rangée sont défendues au départ.')]
}
export function coach(m,lines){
 const b=load(m.q.fen),best=parseUci(m.q.u),capture=b.board.get(best.to),color=b.turn
 const reason=lines[0].text.split(' ')[0]
 let why=reason.includes('#')?'force le mat':reason.startsWith('O-O')?'met le roi à l’abri par le roque':capture&&capture.color!==color?'prend '+({pawn:'un pion',queen:'la dame',knight:'un cavalier',bishop:'un fou',rook:'une tour'}[capture.role]||'une pièce')+' en '+makeSquare(best.to):reason.includes('+')?'donne échec':b.isCheck()?'sort de l’échec':'place '+({pawn:'un pion',knight:'un cavalier',bishop:'un fou',rook:'une tour',queen:'la dame',king:'le roi'}[b.board.get(best.from)?.role]||'une pièce')+' en '+makeSquare(best.to)
 const risk=m.reply?.includes('#')?'permet un mat immédiat':m.reply?.includes('x')?'permet une prise':m.reply?.includes('+')?'permet un échec':'donne à l’adversaire la réponse'
 const note=m.loss>=50&&m.reply?m.s+' '+risk+' ('+m.reply+'). ':''
 return note+(m.loss?'Perte estimée · '+(m.loss/100).toFixed(2)+' pion(s). ':'')+reason+' '+why+'.'+(lines[0].text.split(' ')[1]?' Réponse à examiner · '+lines[0].text.split(' ')[1]+'.':'')
}
const phases=['Début de partie','Milieu de partie','Finale']
export function learn(game,moves,side){
 const key=game.id||game.localId
 if(!key)return
 const old=storage('lessons',[]).filter(r=>r.id!==key)
 const phasesData=[[0,0],[0,0],[0,0]]
 for(const m of moves){
 if(side>=0&&m.i%2!==side)continue
 const i=load(m.q.fen).board.occupied.size()<=12?2:m.i<20?0:1
 phasesData[i][0]++;if(m.grade>=2)phasesData[i][1]++
 }
 keep('lessons',[{id:key,phasesData},...old].slice(0,100))
}
export function studio(state,ops){
 const style=document.createElement('style')
 style.textContent=`
 #studio{width:min(94vw,630px);border:1px solid var(--line);border-radius:20px;max-height:92dvh;background:var(--paper);color:var(--ink);padding:0}
 #studio::backdrop{background:#121127b5;backdrop-filter:blur(4px)}
 #studioHead{display:flex;position:sticky;top:0;padding:14px 18px;align-items:center;justify-content:space-between;background:var(--paper);z-index:2;border-bottom:1px solid var(--line)}
 #studioHead h2{margin:0;font:750 21px system-ui}
 #studioMain{padding:10px 20px 20px;overflow-wrap:anywhere}
 #studioMain input,#studioMain textarea,#studioMain select{width:100%;margin:5px 0;padding:10px;font-size:16px;border:1px solid var(--line);border-radius:9px;color:var(--ink);background:var(--paper)}
 #studioMain textarea{min-height:145px;font:14px monospace;resize:vertical}
 #studioMain p,#studioMain label{line-height:1.55;font-size:14px;margin:9px 0}
 #studioMain .tile,#note32{background:var(--shade);padding:12px;border-radius:12px}
 #studioMain h3{margin:16px 0 6px;font-size:17px}
 .tools32{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
 .tools32 button,#studio button{padding:10px;font-size:13px;flex:auto}
 #studioHead button{flex:none}
 #studio .copper,.tools32 .copper{background:#a44b22;color:white;border:1px solid #a44b22}
 #studio .danger{color:#fff;background:#a03939}
 #studioMain img{display:block;width:min(100%,340px);margin:12px auto;image-rendering:pixelated}
 #studioAlert{position:sticky;bottom:0;background:var(--paper);color:var(--accent);font-weight:bold;padding:10px 18px}
 #studioAlert:empty{display:none}
 #resume32{width:100%;margin-top:12px;background:#ffab66;color:#211832}
 #home32{border:1px solid var(--line);border-radius:16px;background:var(--paper);margin-bottom:20px}
 #home32 details+details{border-top:1px solid var(--line)}
 #home32 summary{cursor:pointer;list-style:none;padding:16px 19px;display:flex;align-items:center;gap:12px;font:650 16px system-ui}
 #home32 summary::-webkit-details-marker{display:none}
 #home32 summary::after{content:"";width:8px;height:8px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);margin:-4px 3px 0 auto}
 #home32 details[open] summary::after{transform:rotate(225deg);margin-top:4px}
 #home32 summary:hover,#home32 details[open] summary{color:var(--accent)}
 #home32 summary:focus-visible{outline-offset:-4px}
 #home32 .links32{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(158px,100%),1fr));gap:7px;padding:0 14px 14px}
 #home32 button{background:var(--shade);color:var(--ink);border:1px solid transparent;padding:12px 8px;min-height:46px;font:600 14px system-ui;white-space:normal}
 #home32 button:hover{border-color:var(--accent)}
 #home32 summary svg{width:21px;height:21px;fill:none;stroke:var(--accent);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
 @media(max-width:600px){#home32 .links32{grid-template-columns:repeat(2,minmax(0,1fr));padding:0 9px 10px}#home32 summary{padding:15px 13px;font-size:15px}}
 #ping32{font-size:12px;margin:6px 0;color:var(--muted)}
 #boardTools button{font-size:12px}
 .focus960 #deck #audio,.focus960 #deck #erase{display:inline-flex!important}
 .focus960 #clock32{display:block}
 #clock32{display:none;text-align:center;font-size:13px;color:var(--ink)}
 #studioMain .mini{max-width:230px}
 @media(max-width:480px){#studioMain{padding:8px 13px 15px}.tools32 button{padding:9px 7px}}
 `
 document.head.append(style)
 document.body.insertAdjacentHTML('beforeend','<dialog id="studio" aria-labelledby="name32"><div id="studioHead"><h2 id="name32"></h2><button aria-label="Fermer">×</button></div><div id="studioMain"></div><div id="studioAlert" role="status"></div></dialog>')
 const box=$('studio'),root=$('studioMain')
 let serial=0,config={},sound=null,alarm='',last='',running=null,desk=null
 const err=e=>{$('studioAlert').textContent=e?.message||String(e)}
 const add=(p,k,t,c='')=>{const x=document.createElement(k);x.className=c;if(t!==null)x.textContent=t;p.append(x);return x}
 const text=(s,c='')=>add(root,'p',s,c),title=s=>add(root,'h3',s),row=(p=root)=>add(p,'div',null,'tools32')
 const btn=(p,label,fn,c='')=>{
 const b=add(p,'button',label,c);b.type='button'
 b.onclick=async()=>{if(b.disabled)return;b.disabled=true
 try{err('');await fn()}catch(e){if(box.open)err(e);else ops.toast(e.message||'Action indisponible')}finally{b.disabled=false}}
 return b
 }
 function field(label,type='text',value=''){
 const l=add(root,'label',label),x=add(l,type==='textarea'||type==='select'?type:'input',null)
 if(x.tagName==='INPUT')x.type=type
 x.value=value;return x
 }
 const close=()=>{box.close();serial++;root.replaceChildren()}
 $('studioHead').lastChild.onclick=close
 box.onclose=()=>{if(!box.open){root.replaceChildren();serial++}}
 function show(s){
 const x=state()
 if(x.live&&s!=='Signaler ou bloquer')throw Error('Termine la partie en ligne.')
 serial++;root.replaceChildren();err('');$('name32').textContent=s;if(!box.open)box.showModal();box.scrollTop=0;return serial
 }
 async function remote(a,b={},auth=true){
 const x=state()
 if(!x.hosted||auth&&!x.session)throw Error('Connexion au compte nécessaire.')
 const headers={'Content-Type':'application/json','X-C960':'1'}
 if(auth)headers.Authorization='Bearer '+x.session
 const r=await fetch(x.endpoint,{method:'POST',headers,body:JSON.stringify({a,...b}),signal:AbortSignal.timeout(60000),referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error('Serveur temporairement indisponible.')
 const v=await r.json()
 if(v.guest&&a!=='erase')throw Error('Reconnecte-toi pour continuer.')
 if(v.error)throw Error(v.error)
 return v
 }
 const linkData=(f,u)=>btoa(JSON.stringify([f,u])).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
 function shared(hash){
 const s=hash.slice(6).replaceAll('-','+').replaceAll('_','/')
 if(s.length>12000)throw Error('Lien trop long.')
 const [f,u]=JSON.parse(atob(s))
 if(typeof f!=='string'||f.length>160||!Array.isArray(u)||u.some(x=>typeof x!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x)))throw Error('Lien invalide')
 return replay(f,u)
 }
 function share(){
 show('Partager une partie')
 const {g,ply}=state()
 text('Le lien contient la position et les coups jusqu’au diagramme affiché. Les pseudos et la discussion restent privés.')
 const base=location.href.split(/[?#]/)[0]+'#game='
 const url=base+linkData(g.fens[0],g.uci.slice(0,ply))
 const input=field('Lien de relecture','text',url);input.readOnly=true
 btn(row(),'Copier le lien',async()=>{input.select();await navigator.clipboard.writeText(url);err('Lien copié.')},'copper')
 if(url.length<2100){
 const qr=qrcode(0,'M');qr.addData(url);qr.make()
 const image=add(root,'img',null);image.src=qr.createDataURL(5,20);image.alt='QR code de la partie'
 }else text('Partie trop longue pour un QR code. Copie son lien.')
 }
 function importGame(){
 show('Importer un PGN ou une FEN')
 text('Une partie à la fois. Seule la ligne principale est importée.')
 const f=field('Fichier','file');f.accept='.pgn,.fen,.txt'
 const t=field('Ou colle ta partie ou ta position','textarea')
 f.onchange=async()=>{const file=f.files[0];if(file&&file.size<=150000)t.value=await file.text();else err('Fichier trop volumineux.')}
 btn(row(),'Ouvrir en analyse',()=>{
 let game
 try{game=imported(t.value)}catch(e){throw Error('Import impossible · '+e.message)}
 close();ops.study(game)
 },'copper')
 }
 function repertoire(){
 show('Mes ouvertures')
 const books=storage('book',[]),s=state()
 if(!s.setup){
 const nom=field('Nom de la variante','text',movesTitle(s.g)+' · '+s.ply+' demi-coups')
 btn(row(),'Enregistrer jusqu’à ce coup',()=>{
 if(!nom.value.trim())throw Error('Donne un nom à ta variante.')
 const item={id:Date.now(),label:nom.value.trim().slice(0,72),f:s.g.fens[0],u:s.g.uci.slice(0,s.ply)}
 if(!keep('book',[item,...books].slice(0,100)))throw Error('Stockage local plein.')
 repertoire()
 },'copper')
 }
 if(!books.length)text('Ouvre une analyse, joue des coups puis choisis Ouvertures pour enregistrer ta ligne.')
 for(const b of books){
 const r=row()
 btn(r,b.label,()=>{const x=replay(b.f,b.u);close();ops.study(x)})
 btn(r,'Retirer',()=>{if(confirm('Retirer cette ligne ?')){keep('book',books.filter(x=>x.id!==b.id));repertoire()}})
 }
 }
 function plan(){
 show('Mon entraînement')
 const lessons=storage('lessons',[]),q=storage('puzzles',[]),arr=phases.map((p,i)=>{
 const [count,errors]=lessons.reduce(([a,b],l)=>[a+l.phasesData[i][0],b+l.phasesData[i][1]],[0,0])
 return {p,count,errors,rate:errors/Math.max(1,count),i}
 })
 title('Mes 100 derniers bilans au maximum')
 if(!lessons.length)text('Termine une partie et laisse le bilan Stockfish se terminer pour personnaliser ton programme.')
 for(const x of arr)text(x.p+' · '+x.errors+' imprécisions ou erreurs sur '+x.count+' coups')
 const worst=arr.filter(x=>x.count>=5).sort((a,b)=>b.rate-a.rate)[0]
 const focus=worst?.i??0
 title('Aujourd’hui · 15 minutes')
 text(['5 min · Choisis la position du jour et vérifie les pions sans défense avant de développer tes cavaliers.','5 min · Rejoue une position du milieu de partie. Cherche les échecs, prises et menaces des deux camps.','5 min · Reprends une finale de ton historique. Compare deux trajets de roi avec Stockfish.'][focus],'tile')
 text('5 min · '+(q.length?'Résous '+Math.min(3,q.length)+' exercices tirés de tes parties.':'Entraîne-toi au petit et au grand roque.'))
 text('5 min · Rejoue une erreur de ton dernier bilan sans consulter la solution.')
 const r=row()
 btn(r,'Position du jour',()=>{close();$('daily').click()})
 btn(r,q.length?'Puzzles':'Roque',()=>{close();ops.exercise(q.length?2:1)})
 btn(r,'Historique',()=>{close();$('archive').click()})
 title('Maia 3 · mesures locales')
 text('166 parties de calibration, dont une arrêtée après 300 demi-coups. Les niveaux voisins restent difficiles à départager.')
 text('42 parties entre les niveaux 1400 et 1800, couleurs inversées. Le niveau 1800 obtient 32 victoires, 2 nulles et 8 défaites. Les niveaux restent indicatifs.')
 }
 async function world(){
 const id=show('Défi mondial')
 text('Chargement…')
 const v=await remote('world',{},false)
 if(id!==serial)return
 root.replaceChildren()
 title('Aujourd’hui · position '+v.n+' · 5 + 3')
 text('30 secondes de préparation. Une victoire vaut 1 point, une nulle ½. Seule la première partie terminée contre chaque adversaire compte. Renouvellement à minuit UTC.')
 btn(row(),state().me?'Jouer en classé':'Se connecter',()=>{close();ops.daily(v.n)},'copper')
 title('Classement du jour')
 if(!v.daily.length)text('Aucune partie terminée aujourd’hui.')
 v.daily.forEach(([n,s],i)=>text((i+1)+'. '+n+' · '+s+' pt'))
 title('Maîtrise des 960')
 text('Nombre de positions différentes jouées en classé sur au moins dix demi-coups.')
 v.mastery.forEach((v,i)=>text((i+1)+'. '+v.player+' · '+v.score+' / 960'))
 }
 function recover(){
 show('Mot de passe oublié')
 const n=field('Pseudo')
 if(config.email)btn(row(),'Envoyer un code par e-mail',async()=>{await remote('recover',{n:n.value.trim()},false);err('Si ton adresse est vérifiée, consulte tes messages.')})
 text(config.email?'Saisis ton code de secours ou le code reçu par e-mail.':'Utilise le code de secours créé dans ton compte. L’envoi par e-mail n’est pas encore activé.')
 const val=field('Code à usage unique'),p=field('Nouveau mot de passe','password'),c=field('Confirmation','password')
 btn(row(),'Remplacer le mot de passe',async()=>{
 if(p.value.length<8||p.value!==c.value)throw Error('Minimum 8 caractères et confirmation identique.')
 await remote('replace',{n:n.value.trim(),p:p.value,code:val.value.trim()},false)
 close();$('signin960').click();$('entryNote').textContent='Mot de passe modifié. Reconnecte-toi.'
 },'copper')
 }
 function googleButton(target,client,fn){
 if(!client)return
 const start=()=>{
 if(!window.google?.accounts?.id)return
 google.accounts.id.initialize({client_id:client,callback:async r=>{try{await fn(r.credential)}catch(e){if(box.open)err(e);else $('entryNote').textContent=e.message}}})
 google.accounts.id.renderButton(target,{theme:'outline',size:'large',locale:'fr'})
 }
 if(window.google?.accounts?.id)start()
 else{
 let script=$('google32')
 if(!script){script=add(document.head,'script',null);script.id='google32';script.src='https://accounts.google.com/gsi/client';script.async=true}
 script.addEventListener('load',start,{once:true})
 }
 }
 async function settings(){
 if(!state().session){$('access960').click();return}
 const id=show('Mon compte')
 text('Chargement du compte…')
 const v=await remote('desk')
 if(id!==serial)return
 desk=v;root.replaceChildren()
 title(face(v)+' '+v.nick)
 const r=row()
 btn(r,'Synchroniser',()=>syncPage(v),'copper');btn(r,'Sécurité',()=>security(v));btn(r,'Blocages',()=>moderate('',v.blocked))
 if(v.owner)btn(row(),'Administration',admin,'copper')
 title('Identité de jeu')
 const country=field('Pays facultatif · code à deux lettres','text',v.country||'')
 country.placeholder='FR, BE, CA…';country.maxLength=2
 const region=new Intl.DisplayNames(['fr'],{type:'region'}),preview=text('')
 country.oninput=()=>{const c=country.value.toUpperCase();preview.textContent=/^[A-Z]{2}$/.test(c)?flag(c)+' '+region.of(c):''}
 country.oninput()
 const mark=field('Avatar','select')
 for(const e of emblems)mark.add(new Option(e||'Pièce du profil',e))
 mark.value=v.emblem||''
 btn(row(),'Enregistrer le profil',async()=>{
 const countryCode=country.value.toUpperCase()
 if(countryCode&&!/^[A-Z]{2}$/.test(countryCode))throw Error('Utilise deux lettres.')
 await remote('identity',{country:countryCode,emblem:mark.value});await settings();err('Profil enregistré.')
 },'copper')
 text('Ton avatar et ton drapeau sont visibles par ton adversaire lors des nouvelles parties en ligne.')
 }
 function security(v){
 show('Sécurité du compte')
 const p=field('Mot de passe actuel','password')
 title('Récupération')
 text(v.backup?'Un code existe déjà. En recréer un invalide le précédent.':'Crée un code à usage unique et conserve-le dans un endroit sûr.')
 btn(row(),'Générer un code de secours',async()=>{
 if(v.backup&&!confirm('Invalider le code actuel et en générer un nouveau ?'))return
 const z=await remote('safety',{p:p.value,op:'rescue'});p.value=''
 show('Ton code de secours')
 text('Ce code n’est affiché qu’une fois. Ne le communique à personne.','tile')
 const f=field('Code de récupération','text',z.code);f.readOnly=true
 btn(row(),'Copier',async()=>{f.select();await navigator.clipboard.writeText(z.code);err('Copié.')})
 },'copper')
 const email=field('Adresse e-mail facultative','email',v.mail||'')
 text(v.verified?'Adresse vérifiée.':v.email?'Une vérification sera nécessaire.':'Envoi d’e-mails non configuré. Seul le code de secours fonctionne.')
 btn(row(),'Enregistrer l’adresse',async()=>{
 const z=await remote('safety',{p:p.value,op:'mail',mail:email.value.trim()})
 err(z.delivery?'Consulte ton e-mail pour le code de validation.':'Adresse mise à jour.')
 })
 if(v.email){
 const value=field('Code reçu')
 btn(row(),'Vérifier',async()=>{await remote('verifyMail',{code:value.value});err('Adresse vérifiée.')})
 }
 if(v.google){
 title('Compte Google')
 if(v.linked)btn(row(),'Dissocier Google',async()=>{await remote('linkGoogle',{p:p.value,unlink:true});settings()})
 else googleButton(row(),v.google,async credential=>{await remote('linkGoogle',{p:p.value,credential});await settings()})
 }
 title('Supprimer mon compte')
 text('Les sessions et liens d’amitié seront supprimés. Les parties de tes adversaires conserveront un nom anonymisé. Les fichiers locaux restent sur cet appareil.')
 const name=field('Ressaisis ton pseudo')
 btn(row(),'Supprimer définitivement',async()=>{
 if(name.value!==v.nick||!p.value)throw Error('Saisis ton pseudo et ton mot de passe actuel.')
 if(!confirm('Supprimer définitivement le compte '+v.nick+' ?'))return
 await remote('erase',{p:p.value,confirm:name.value});ops.deleted();location.reload()
 },'danger')
 }
 function syncPage(v){
 show('Synchronisation')
 const keys=['cavalier960.appearance.v1','c960.motion','c960.toneSet','c960.gain960','c960.sound']
 const local=()=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]))
 text('Transfert manuel entre tes appareils. Les positions jouées sont fusionnées. Les réglages, les exercices et les ouvertures sont remplacés dans la destination choisie.')
 text(v.prefs.updated?'Dernière sauvegarde · '+new Date(v.prefs.updated).toLocaleString('fr-FR'):'Aucune sauvegarde de ce compte.')
 btn(row(),'Sauvegarder sur mon compte',async()=>{
 if(v.prefs.updated&&!confirm('Remplacer les réglages, exercices et ouvertures du compte ?'))return
 const data={done:storage('done',[]),settings:local(),puzzles:storage('puzzles',[]),book:storage('book',[]),lessons:storage('lessons',[])}
 if(JSON.stringify(data).length>105000)throw Error('Sauvegarde trop volumineuse. Retire quelques variantes longues.')
 const z=await remote('sync32',{version:v.prefs.updated,data});err('Sauvegarde effectuée.');v.prefs={...data,updated:z.updated,done:[...new Set([...(v.prefs.done||[]),...data.done])]}
 },'copper')
 btn(row(),'Récupérer sur cet appareil',async()=>{
 const x=(await remote('desk')).prefs
 if(!x.updated)throw Error('Aucune sauvegarde.')
 if(!confirm('Appliquer la sauvegarde et recharger l’application ?'))return
 for(const k of keys)if(typeof x.settings?.[k]==='string')localStorage.setItem(k,x.settings[k])
 keep('done',[...new Set([...storage('done',[]),...x.done])])
 for(const k of ['book','lessons','puzzles'])if(Array.isArray(x[k]))keep(k,x[k])
 location.reload()
 })
 }
 function moderate(n='',blocked=[]){
 show('Signaler ou bloquer')
 const user=field('Pseudo du joueur','text',n)
 const reason=field('Motif du signalement','textarea');reason.maxLength=320
 const r=row()
 btn(r,'Envoyer le signalement',async()=>{await remote('report',{to:user.value.trim(),reason:reason.value});reason.value='';err('Signalement transmis.')})
 btn(r,'Bloquer',async()=>{await remote('block',{to:user.value.trim()});err('Joueur bloqué. La partie en cours se poursuit.')})
 for(const to of blocked)btn(row(),'Débloquer '+to,async()=>{await remote('block',{to,undo:true});await settings()})
 }
 async function admin(){
 const id=show('Administration')
 const v=await remote('admin')
 if(id!==serial)return
 text(v.counts.members+' inscrits · '+v.online+' actifs sur le serveur en 90 s · '+v.counts.games+' parties dont '+v.counts.playing+' en cours','tile')
 title('Fréquentation · ouvertures de la PWA')
 for(const x of v.visits)text(x.day+' · '+x.visits+' ouverture(s)')
 title('Copies quotidiennes · même base')
 text(v.backups.map(x=>x.day).join(' · ')||'Pas encore de copie')
 title('Signalements à examiner')
 text('Les alertes de régularité des temps de jeu sont des indices. Aucune sanction automatique.')
 for(const f of v.flags){
 const p=text(f.author+' → '+f.subject+' · '+new Date(+f.created).toLocaleDateString('fr-FR')+' · '+f.reason,'tile')
 btn(p,'Classer',async()=>{await remote('resolve',{id:f.id});await admin()})
 }
 }
 function save(){
 const {mode,setup,g,flip}=state()
 if(mode!=='local'||setup||!g.localId)return
 if(g.result){if(storage('unfinished',null)?.g.localId===g.localId)keep('unfinished',null)}
 else keep('unfinished',{g,flip,remaining:Math.max(0,(g.startAt||0)-Date.now()),at:Date.now()})
 $('resume32').hidden=!storage('unfinished',null)
 }
 function resume(){
 const data=storage('unfinished',null)
 if(!data||!code(data.g?.n))throw Error('Sauvegarde introuvable.')
 const x=data.g
 const trial=replay(initial(x.n),x.uci)
 if(trial.result||x.result)throw Error('Cette partie est terminée.')
 x.moves=trial.moves;x.fens=trial.fens;x.turn=trial.turn
 x.stamp=x.startAt=Date.now()+data.remaining
 ops.resume(x,data.flip)
 }
 function sf(){
 if(running)return
 const {g,js}=state()
 const w=new Worker(js)
 running=w
 const fail=()=>{if(running!==w)return;w.terminate();running=null;ops.loseEngine()}
 const timer=setTimeout(fail,18000)
 w.onerror=fail
 w.onmessage=({data})=>{
 if(w!==running||state().g!==g)return
 if(data==='uciok'){
 for(const c of ['setoption name UCI_Chess960 value true','setoption name Skill Level value '+g.skill,'position fen '+g.fens[0]+' moves '+g.uci.join(' '),'go depth '+(6+Math.floor(g.skill/2))+' movetime '+(250+g.skill*60)])w.postMessage(c)
 }
 if(String(data).startsWith('bestmove ')){
 clearTimeout(timer)
 const u=data.split(' ')[1],m=parseUci(u)
 if(!m||!load(g.fens.at(-1)).isLegal(m))return fail()
 w.terminate();running=null;ops.reply(u)
 }
 }
 w.postMessage('uci')
 }
 function clock(c,t){
 const {g,mode,setup,me}=state()
 if(setup||mode==='study'||!g.t||g.result||t>10||t<=0||g.turn!==c||g.bot===c||mode==='online'&&g.players[c==='white'?0:1]!==me)return
 const k=(g.localId||g.id)+c
 if(alarm===k||!storage('sound',true)||$('board').toneSet==='mute')return
 alarm=k
 if(!sound)return
 const o=sound.createOscillator(),gain=sound.createGain(),now=sound.currentTime
 o.frequency.value=820;gain.gain.setValueAtTime(.0015*Number($('board').gain960??65),now);gain.gain.exponentialRampToValueAtTime(.0001,now+.4)
 o.connect(gain);gain.connect(sound.destination);o.start();o.stop(now+.4)
 }
 document.addEventListener('pointerdown',()=>{try{sound??=new AudioContext();if(sound.state==='suspended')sound.resume().catch(()=>{})}catch{}},{passive:true})
 // Keep the original handlers and install visibility observer when regrouping shortcuts.
 const pad=$('launchpad'),jump=$('jumpBar'),hero=$('welcome')
 hero.querySelector('strong').firstChild.textContent='Position du jour · N° '
 hero.querySelector('p').textContent='Où placerais-tu tes pièces après les premiers coups ?'
 const resumeButton=btn($('landing'),'Reprendre la partie',resume)
 resumeButton.id='resume32';resumeButton.hidden=!storage('unfinished',null)
 pad.before(resumeButton)
 const home=add($('landing'),'div',null);home.id='home32';home.setAttribute('role','navigation')
 home.setAttribute('aria-label','Autres activités')
 function section(label,path){
 const group=add(home,'details',null)
 group.setAttribute('name','sections960')
 const head=add(group,'summary',null)
 head.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'
 head.append(label)
 return add(group,'div',null,'links32')
 }
 const practice=section('Défis et entraînement','M8 3h8v7a4 4 0 0 1-8 0ZM8 5H3q0 7 5 7m8-7h5q0 7-5 7m-4 2v6m-5 1h10')
 const study=section('Analyse et bibliothèque','M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15')
 const account=section('Profil et réglages','M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0Z')
 const shortcuts=new Map([...pad.children,...jump.children].map(b=>[b.querySelector('b')?.textContent||b.textContent,b]))
 function move(target,...labels){
 for(const label of labels){
 const item=shortcuts.get(label)
 if(item){item.textContent=label;target.append(item)}
 }
 }
 if(state().hosted)btn(practice,'Défi mondial',world)
 const mirror=$('dailyPlay')
 mirror.textContent='Match miroir · Maia'
 practice.append(mirror)
 move(practice,'Entraînement')
 btn(practice,'Programme',plan)
 move(study,'Analyse','Explorateur')
 btn(study,'Ouvertures',repertoire)
 btn(study,'Importer PGN / FEN',importGame)
 move(study,'Historique','Carte des 960')
 move(account,'Mon profil','Échiquier')
 if(state().hosted)btn(account,'Réglages du compte',settings)
 move(account,'Installer')
 jump.remove()
 const stock=btn(pad,'',ops.stock)
 stock.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM9 8h6v8H9zM2 9h3m-3 6h3m14-6h3m-3 6h3M9 1v3m6-3v3M9 20v3m6-3v3"/></svg><b>Stockfish</b><span>Force réglable</span>'
 const tools=row();tools.id='boardTools';$('game').prepend(tools)
 btn(tools,'Partager',share);btn(tools,'Ouvertures',repertoire);btn(tools,'Importer',importGame)
 $('chat').insertAdjacentHTML('beforebegin','<button id="safety32" hidden>Signaler ou bloquer</button>')
 $('safety32').onclick=()=>moderate(state().g.players.find(p=>p!==state().me))
 $('status').insertAdjacentHTML('beforebegin','<div id="ping32" hidden></div>')
 $('bottom').insertAdjacentHTML('afterend','<div id="clock32"></div>')
 $('mirrorHelp').insertAdjacentHTML('afterend','<label id="format32" hidden>Match Fischer<select id="rounds32"><option value="2">2 manches</option><option value="4">4 manches</option><option value="6">6 manches</option></select></label>')
 const update=()=>{$('format32').hidden=!$('mirror').checked}
 $('mirror').addEventListener('change',update)
 new MutationObserver(update).observe($('mirrorHelp'),{attributes:true,attributeFilter:['hidden']})
 if($('account960')){
 btn($('account960'),'Réglages et sécurité',()=>{$('entry960').close();return settings()})
 const forgot=btn($('fields960'),'Mot de passe oublié ?',recover,'bare')
 const google=add($('fields960'),'div',null)
 const adjust=()=>{google.hidden=forgot.hidden=!$('repeat960').disabled}
 new MutationObserver(adjust).observe($('repeat960'),{attributes:true,attributeFilter:['disabled']});adjust()
 if(state().hosted)remote('visit',{},false).then(v=>{
 config=v
 if(v.google)googleButton(google,v.google,async credential=>{const r=await remote('googleLogin',{credential},false);ops.login(r)})
 }).catch(()=>{})
 }
 function render(){
 const {mode,setup,g,live}=state()
 if(running&&(g.result||setup||mode!=='local'||!g.fish||g.turn!==g.bot)){running.terminate();running=null}
 if((live||state().queued)&&box.open)close()
 tools.hidden=setup||mode!=='study'&&!g.result
 $('ping32').hidden=mode!=='online'
 $('safety32').hidden=mode!=='online'||setup||!g.players
 $('clock32').textContent=$('status').textContent
 if(mode==='study'&&g.custom)$('tag').textContent='FEN'
 if(mode==='local'&&g.fish&&!setup)$('matchLabel').textContent=$('matchLabel').textContent.replace('Maia 3','Stockfish')
 if(!setup&&mode==='local'){
 const key=[g.localId,g.moves.length,g.result,g.offer,state().flip].join('|')
 if(last!==key){last=key;save()}
 }
 update()
 }
 const ping=ms=>{$('ping32').textContent=ms===null?'Hors connexion · reconnexion…':(ms<300?'Bonne connexion':ms<900?'Connexion moyenne':'Connexion lente')+' · '+Math.round(ms)+' ms'}
 window.addEventListener('pagehide',save)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save()})
 const fs=btn($('deck'),'Retourner',()=>$('flip').click());fs.id='turn32'
 const zoom=btn($('deck'),'Recentrer',()=>$('resetCam').click());zoom.id='zoom32'
 style.textContent+=`
 #turn32,#zoom32{display:none!important}
 .focus960 #deck #turn32,.focus960:has(#threeView:not([hidden])) #deck #zoom32{display:inline-flex!important}
 body.focus960 #deck{flex-wrap:wrap}
 body.focus960 #deck button{font-size:12px;padding:7px}
 body.focus960 main{width:min(100%,calc(100dvh - 215px))}
 #maiaChoice button{padding-inline:5px}
 #format32[hidden]{display:none!important}
 `

 function openLink(){
 if(!location.hash.startsWith('#game='))return
 try{
 const game=shared(location.hash)
 if(state().live||state().queued)return
 if($('entry960')?.open)$('entry960').close()
 ops.study(game)
 history.replaceState(null,'',location.pathname+location.search)
 }catch{ops.toast('Lien de partie invalide.')}
 }
 window.addEventListener('hashchange',openLink)
 if(location.hash.startsWith('#game='))queueMicrotask(openLink)
 return {render,save,clock,sf,ping,face,settings}
}

// QR Code Generator 1.4.4 by Kazuhiko Arase, bundled for offline use.
// Copyright (c) 2009 Kazuhiko Arase
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
var qrcode=(function(){var N=function(x,w){var g=236,l=17,n=x,s=O[w],t=null,r=0,h=null,i=[],v={},_=function(a,f){r=n*4+17,t=(function(e){for(var u=new Array(e),o=0;o<e;o+=1){u[o]=new Array(e);for(var d=0;d<e;d+=1)u[o][d]=null}return u})(r),B(0,0),B(r-7,0),B(0,r-7),E(),b(),m(a,f),n>=7&&I(a),h==null&&(h=nr(n,s,i)),U(h,f)},B=function(a,f){for(var e=-1;e<=7;e+=1)if(!(a+e<=-1||r<=a+e))for(var u=-1;u<=7;u+=1)f+u<=-1||r<=f+u||(0<=e&&e<=6&&(u==0||u==6)||0<=u&&u<=6&&(e==0||e==6)||2<=e&&e<=4&&2<=u&&u<=4?t[a+e][f+u]=!0:t[a+e][f+u]=!1)},y=function(){for(var a=0,f=0,e=0;e<8;e+=1){_(!0,e);var u=k.getLostPoint(v);(e==0||a>u)&&(a=u,f=e)}return f},b=function(){for(var a=8;a<r-8;a+=1)t[a][6]==null&&(t[a][6]=a%2==0);for(var f=8;f<r-8;f+=1)t[6][f]==null&&(t[6][f]=f%2==0)},E=function(){for(var a=k.getPatternPosition(n),f=0;f<a.length;f+=1)for(var e=0;e<a.length;e+=1){var u=a[f],o=a[e];if(t[u][o]==null)for(var d=-2;d<=2;d+=1)for(var A=-2;A<=2;A+=1)d==-2||d==2||A==-2||A==2||d==0&&A==0?t[u+d][o+A]=!0:t[u+d][o+A]=!1}},I=function(a){for(var f=k.getBCHTypeNumber(n),e=0;e<18;e+=1){var u=!a&&(f>>e&1)==1;t[Math.floor(e/3)][e%3+r-8-3]=u}for(var e=0;e<18;e+=1){var u=!a&&(f>>e&1)==1;t[e%3+r-8-3][Math.floor(e/3)]=u}},m=function(a,f){for(var e=s<<3|f,u=k.getBCHTypeInfo(e),o=0;o<15;o+=1){var d=!a&&(u>>o&1)==1;o<6?t[o][8]=d:o<8?t[o+1][8]=d:t[r-15+o][8]=d}for(var o=0;o<15;o+=1){var d=!a&&(u>>o&1)==1;o<8?t[8][r-o-1]=d:o<9?t[8][15-o-1+1]=d:t[8][15-o-1]=d}t[r-8][8]=!a},U=function(a,f){for(var e=-1,u=r-1,o=7,d=0,A=k.getMaskFunction(f),p=r-1;p>0;p-=2)for(p==6&&(p-=1);;){for(var T=0;T<2;T+=1)if(t[u][p-T]==null){var C=!1;d<a.length&&(C=(a[d]>>>o&1)==1);var c=A(u,p-T);c&&(C=!C),t[u][p-T]=C,o-=1,o==-1&&(d+=1,o=7)}if(u+=e,u<0||r<=u){u-=e,e=-e;break}}},H=function(a,f){for(var e=0,u=0,o=0,d=new Array(f.length),A=new Array(f.length),p=0;p<f.length;p+=1){var T=f[p].dataCount,C=f[p].totalCount-T;u=Math.max(u,T),o=Math.max(o,C),d[p]=new Array(T);for(var c=0;c<d[p].length;c+=1)d[p][c]=255&a.getBuffer()[c+e];e+=T;var P=k.getErrorCorrectPolynomial(C),R=K(d[p],P.getLength()-1),j=R.mod(P);A[p]=new Array(P.getLength()-1);for(var c=0;c<A[p].length;c+=1){var X=c+j.getLength()-A[p].length;A[p][c]=X>=0?j.getAt(X):0}}for(var Z=0,c=0;c<f.length;c+=1)Z+=f[c].totalCount;for(var J=new Array(Z),Q=0,c=0;c<u;c+=1)for(var p=0;p<f.length;p+=1)c<d[p].length&&(J[Q]=d[p][c],Q+=1);for(var c=0;c<o;c+=1)for(var p=0;p<f.length;p+=1)c<A[p].length&&(J[Q]=A[p][c],Q+=1);return J},nr=function(a,f,e){for(var u=Y.getRSBlocks(a,f),o=G(),d=0;d<e.length;d+=1){var A=e[d];o.put(A.getMode(),4),o.put(A.getLength(),k.getLengthInBits(A.getMode(),a)),A.write(o)}for(var p=0,d=0;d<u.length;d+=1)p+=u[d].dataCount;if(o.getLengthInBits()>p*8)throw"code length overflow. ("+o.getLengthInBits()+">"+p*8+")";for(o.getLengthInBits()+4<=p*8&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=p*8||(o.put(g,8),o.getLengthInBits()>=p*8));)o.put(l,8);return H(o,u)};v.addData=function(a,f){f=f||"Byte";var e=null;switch(f){case"Numeric":e=$(a);break;case"Alphanumeric":e=W(a);break;case"Byte":e=V(a);break;case"Kanji":e=q(a);break;default:throw"mode:"+f}i.push(e),h=null},v.isDark=function(a,f){if(a<0||r<=a||f<0||r<=f)throw a+","+f;return t[a][f]},v.getModuleCount=function(){return r},v.make=function(){if(n<1){for(var a=1;a<40;a++){for(var f=Y.getRSBlocks(a,s),e=G(),u=0;u<i.length;u++){var o=i[u];e.put(o.getMode(),4),e.put(o.getLength(),k.getLengthInBits(o.getMode(),a)),o.write(e)}for(var d=0,u=0;u<f.length;u++)d+=f[u].dataCount;if(e.getLengthInBits()<=d*8)break}n=a}_(!1,y())},v.createTableTag=function(a,f){a=a||2,f=typeof f>"u"?a*4:f;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+f+"px;",e+='">',e+="<tbody>";for(var u=0;u<v.getModuleCount();u+=1){e+="<tr>";for(var o=0;o<v.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+a+"px;",e+=" height: "+a+"px;",e+=" background-color: ",e+=v.isDark(u,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>",e},v.createSvgTag=function(a,f,e,u){var o={};typeof arguments[0]=="object"&&(o=arguments[0],a=o.cellSize,f=o.margin,e=o.alt,u=o.title),a=a||2,f=typeof f>"u"?a*4:f,e=typeof e=="string"?{text:e}:e||{},e.text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,u=typeof u=="string"?{text:u}:u||{},u.text=u.text||null,u.id=u.text?u.id||"qrcode-title":null;var d=v.getModuleCount()*a+f*2,A,p,T,C,c="",P;for(P="l"+a+",0 0,"+a+" -"+a+",0 0,-"+a+"z ",c+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',c+=o.scalable?"":' width="'+d+'px" height="'+d+'px"',c+=' viewBox="0 0 '+d+" "+d+'" ',c+=' preserveAspectRatio="xMinYMin meet"',c+=u.text||e.text?' role="img" aria-labelledby="'+F([u.id,e.id].join(" ").trim())+'"':"",c+=">",c+=u.text?'<title id="'+F(u.id)+'">'+F(u.text)+"</title>":"",c+=e.text?'<description id="'+F(e.id)+'">'+F(e.text)+"</description>":"",c+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',c+='<path d="',T=0;T<v.getModuleCount();T+=1)for(C=T*a+f,A=0;A<v.getModuleCount();A+=1)v.isDark(T,A)&&(p=A*a+f,c+="M"+p+","+C+P);return c+='" stroke="transparent" fill="black"/>',c+="</svg>",c},v.createDataURL=function(a,f){a=a||2,f=typeof f>"u"?a*4:f;var e=v.getModuleCount()*a+f*2,u=f,o=e-f;return er(e,e,function(d,A){if(u<=d&&d<o&&u<=A&&A<o){var p=Math.floor((d-u)/a),T=Math.floor((A-u)/a);return v.isDark(T,p)?0:1}else return 1})},v.createImgTag=function(a,f,e){a=a||2,f=typeof f>"u"?a*4:f;var u=v.getModuleCount()*a+f*2,o="";return o+="<img",o+=' src="',o+=v.createDataURL(a,f),o+='"',o+=' width="',o+=u,o+='"',o+=' height="',o+=u,o+='"',e&&(o+=' alt="',o+=F(e),o+='"'),o+="/>",o};var F=function(a){for(var f="",e=0;e<a.length;e+=1){var u=a.charAt(e);switch(u){case"<":f+="&lt;";break;case">":f+="&gt;";break;case"&":f+="&amp;";break;case'"':f+="&quot;";break;default:f+=u;break}}return f},ar=function(a){var f=1;a=typeof a>"u"?f*2:a;var e=v.getModuleCount()*f+a*2,u=a,o=e-a,d,A,p,T,C,c={"\u2588\u2588":"\u2588","\u2588 ":"\u2580"," \u2588":"\u2584","  ":" "},P={"\u2588\u2588":"\u2580","\u2588 ":"\u2580"," \u2588":" ","  ":" "},R="";for(d=0;d<e;d+=2){for(p=Math.floor((d-u)/f),T=Math.floor((d+1-u)/f),A=0;A<e;A+=1)C="\u2588",u<=A&&A<o&&u<=d&&d<o&&v.isDark(p,Math.floor((A-u)/f))&&(C=" "),u<=A&&A<o&&u<=d+1&&d+1<o&&v.isDark(T,Math.floor((A-u)/f))?C+=" ":C+="\u2588",R+=a<1&&d+1>=o?P[C]:c[C];R+=`
`}return e%2&&a>0?R.substring(0,R.length-e-1)+Array(e+1).join("\u2580"):R.substring(0,R.length-1)};return v.createASCII=function(a,f){if(a=a||1,a<2)return ar(f);a-=1,f=typeof f>"u"?a*2:f;var e=v.getModuleCount()*a+f*2,u=f,o=e-f,d,A,p,T,C=Array(a+1).join("\u2588\u2588"),c=Array(a+1).join("  "),P="",R="";for(d=0;d<e;d+=1){for(p=Math.floor((d-u)/a),R="",A=0;A<e;A+=1)T=1,u<=A&&A<o&&u<=d&&d<o&&v.isDark(p,Math.floor((A-u)/a))&&(T=0),R+=T?C:c;for(p=0;p<a;p+=1)P+=R+`
`}return P.substring(0,P.length-1)},v.renderTo2dContext=function(a,f){f=f||2;for(var e=v.getModuleCount(),u=0;u<e;u++)for(var o=0;o<e;o++)a.fillStyle=v.isDark(u,o)?"black":"white",a.fillRect(u*f,o*f,f,f)},v};N.stringToBytesFuncs={default:function(x){for(var w=[],g=0;g<x.length;g+=1){var l=x.charCodeAt(g);w.push(l&255)}return w}},N.stringToBytes=N.stringToBytesFuncs.default,N.createStringToBytes=function(x,w){var g=(function(){for(var n=rr(x),s=function(){var b=n.read();if(b==-1)throw"eof";return b},t=0,r={};;){var h=n.read();if(h==-1)break;var i=s(),v=s(),_=s(),B=String.fromCharCode(h<<8|i),y=v<<8|_;r[B]=y,t+=1}if(t!=w)throw t+" != "+w;return r})(),l=63;return function(n){for(var s=[],t=0;t<n.length;t+=1){var r=n.charCodeAt(t);if(r<128)s.push(r);else{var h=g[n.charAt(t)];typeof h=="number"?(h&255)==h?s.push(h):(s.push(h>>>8),s.push(h&255)):s.push(l)}}return s}};var D={MODE_NUMBER:1,MODE_ALPHA_NUM:2,MODE_8BIT_BYTE:4,MODE_KANJI:8},O={L:1,M:0,Q:3,H:2},L={PATTERN000:0,PATTERN001:1,PATTERN010:2,PATTERN011:3,PATTERN100:4,PATTERN101:5,PATTERN110:6,PATTERN111:7},k=(function(){var x=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],w=1335,g=7973,l=21522,n={},s=function(t){for(var r=0;t!=0;)r+=1,t>>>=1;return r};return n.getBCHTypeInfo=function(t){for(var r=t<<10;s(r)-s(w)>=0;)r^=w<<s(r)-s(w);return(t<<10|r)^l},n.getBCHTypeNumber=function(t){for(var r=t<<12;s(r)-s(g)>=0;)r^=g<<s(r)-s(g);return t<<12|r},n.getPatternPosition=function(t){return x[t-1]},n.getMaskFunction=function(t){switch(t){case L.PATTERN000:return function(r,h){return(r+h)%2==0};case L.PATTERN001:return function(r,h){return r%2==0};case L.PATTERN010:return function(r,h){return h%3==0};case L.PATTERN011:return function(r,h){return(r+h)%3==0};case L.PATTERN100:return function(r,h){return(Math.floor(r/2)+Math.floor(h/3))%2==0};case L.PATTERN101:return function(r,h){return r*h%2+r*h%3==0};case L.PATTERN110:return function(r,h){return(r*h%2+r*h%3)%2==0};case L.PATTERN111:return function(r,h){return(r*h%3+(r+h)%2)%2==0};default:throw"bad maskPattern:"+t}},n.getErrorCorrectPolynomial=function(t){for(var r=K([1],0),h=0;h<t;h+=1)r=r.multiply(K([1,M.gexp(h)],0));return r},n.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case D.MODE_NUMBER:return 10;case D.MODE_ALPHA_NUM:return 9;case D.MODE_8BIT_BYTE:return 8;case D.MODE_KANJI:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case D.MODE_NUMBER:return 12;case D.MODE_ALPHA_NUM:return 11;case D.MODE_8BIT_BYTE:return 16;case D.MODE_KANJI:return 10;default:throw"mode:"+t}else if(r<41)switch(t){case D.MODE_NUMBER:return 14;case D.MODE_ALPHA_NUM:return 13;case D.MODE_8BIT_BYTE:return 16;case D.MODE_KANJI:return 12;default:throw"mode:"+t}else throw"type:"+r},n.getLostPoint=function(t){for(var r=t.getModuleCount(),h=0,i=0;i<r;i+=1)for(var v=0;v<r;v+=1){for(var _=0,B=t.isDark(i,v),y=-1;y<=1;y+=1)if(!(i+y<0||r<=i+y))for(var b=-1;b<=1;b+=1)v+b<0||r<=v+b||y==0&&b==0||B==t.isDark(i+y,v+b)&&(_+=1);_>5&&(h+=3+_-5)}for(var i=0;i<r-1;i+=1)for(var v=0;v<r-1;v+=1){var E=0;t.isDark(i,v)&&(E+=1),t.isDark(i+1,v)&&(E+=1),t.isDark(i,v+1)&&(E+=1),t.isDark(i+1,v+1)&&(E+=1),(E==0||E==4)&&(h+=3)}for(var i=0;i<r;i+=1)for(var v=0;v<r-6;v+=1)t.isDark(i,v)&&!t.isDark(i,v+1)&&t.isDark(i,v+2)&&t.isDark(i,v+3)&&t.isDark(i,v+4)&&!t.isDark(i,v+5)&&t.isDark(i,v+6)&&(h+=40);for(var v=0;v<r;v+=1)for(var i=0;i<r-6;i+=1)t.isDark(i,v)&&!t.isDark(i+1,v)&&t.isDark(i+2,v)&&t.isDark(i+3,v)&&t.isDark(i+4,v)&&!t.isDark(i+5,v)&&t.isDark(i+6,v)&&(h+=40);for(var I=0,v=0;v<r;v+=1)for(var i=0;i<r;i+=1)t.isDark(i,v)&&(I+=1);var m=Math.abs(100*I/r/r-50)/5;return h+=m*10,h},n})(),M=(function(){for(var x=new Array(256),w=new Array(256),g=0;g<8;g+=1)x[g]=1<<g;for(var g=8;g<256;g+=1)x[g]=x[g-4]^x[g-5]^x[g-6]^x[g-8];for(var g=0;g<255;g+=1)w[x[g]]=g;var l={};return l.glog=function(n){if(n<1)throw"glog("+n+")";return w[n]},l.gexp=function(n){for(;n<0;)n+=255;for(;n>=256;)n-=255;return x[n]},l})();function K(x,w){if(typeof x.length>"u")throw x.length+"/"+w;var g=(function(){for(var n=0;n<x.length&&x[n]==0;)n+=1;for(var s=new Array(x.length-n+w),t=0;t<x.length-n;t+=1)s[t]=x[t+n];return s})(),l={};return l.getAt=function(n){return g[n]},l.getLength=function(){return g.length},l.multiply=function(n){for(var s=new Array(l.getLength()+n.getLength()-1),t=0;t<l.getLength();t+=1)for(var r=0;r<n.getLength();r+=1)s[t+r]^=M.gexp(M.glog(l.getAt(t))+M.glog(n.getAt(r)));return K(s,0)},l.mod=function(n){if(l.getLength()-n.getLength()<0)return l;for(var s=M.glog(l.getAt(0))-M.glog(n.getAt(0)),t=new Array(l.getLength()),r=0;r<l.getLength();r+=1)t[r]=l.getAt(r);for(var r=0;r<n.getLength();r+=1)t[r]^=M.gexp(M.glog(n.getAt(r))+s);return K(t,0).mod(n)},l}var Y=(function(){var x=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],w=function(n,s){var t={};return t.totalCount=n,t.dataCount=s,t},g={},l=function(n,s){switch(s){case O.L:return x[(n-1)*4+0];case O.M:return x[(n-1)*4+1];case O.Q:return x[(n-1)*4+2];case O.H:return x[(n-1)*4+3];default:return}};return g.getRSBlocks=function(n,s){var t=l(n,s);if(typeof t>"u")throw"bad rs block @ typeNumber:"+n+"/errorCorrectionLevel:"+s;for(var r=t.length/3,h=[],i=0;i<r;i+=1)for(var v=t[i*3+0],_=t[i*3+1],B=t[i*3+2],y=0;y<v;y+=1)h.push(w(_,B));return h},g})(),G=function(){var x=[],w=0,g={};return g.getBuffer=function(){return x},g.getAt=function(l){var n=Math.floor(l/8);return(x[n]>>>7-l%8&1)==1},g.put=function(l,n){for(var s=0;s<n;s+=1)g.putBit((l>>>n-s-1&1)==1)},g.getLengthInBits=function(){return w},g.putBit=function(l){var n=Math.floor(w/8);x.length<=n&&x.push(0),l&&(x[n]|=128>>>w%8),w+=1},g},$=function(x){var w=D.MODE_NUMBER,g=x,l={};l.getMode=function(){return w},l.getLength=function(t){return g.length},l.write=function(t){for(var r=g,h=0;h+2<r.length;)t.put(n(r.substring(h,h+3)),10),h+=3;h<r.length&&(r.length-h==1?t.put(n(r.substring(h,h+1)),4):r.length-h==2&&t.put(n(r.substring(h,h+2)),7))};var n=function(t){for(var r=0,h=0;h<t.length;h+=1)r=r*10+s(t.charAt(h));return r},s=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-48;throw"illegal char :"+t};return l},W=function(x){var w=D.MODE_ALPHA_NUM,g=x,l={};l.getMode=function(){return w},l.getLength=function(s){return g.length},l.write=function(s){for(var t=g,r=0;r+1<t.length;)s.put(n(t.charAt(r))*45+n(t.charAt(r+1)),11),r+=2;r<t.length&&s.put(n(t.charAt(r)),6)};var n=function(s){if("0"<=s&&s<="9")return s.charCodeAt(0)-48;if("A"<=s&&s<="Z")return s.charCodeAt(0)-65+10;switch(s){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+s}};return l},V=function(x){var w=D.MODE_8BIT_BYTE,g=x,l=N.stringToBytes(x),n={};return n.getMode=function(){return w},n.getLength=function(s){return l.length},n.write=function(s){for(var t=0;t<l.length;t+=1)s.put(l[t],8)},n},q=function(x){var w=D.MODE_KANJI,g=x,l=N.stringToBytesFuncs.SJIS;if(!l)throw"sjis not supported.";(function(t,r){var h=l(t);if(h.length!=2||(h[0]<<8|h[1])!=r)throw"sjis not supported."})("\u53CB",38726);var n=l(x),s={};return s.getMode=function(){return w},s.getLength=function(t){return~~(n.length/2)},s.write=function(t){for(var r=n,h=0;h+1<r.length;){var i=(255&r[h])<<8|255&r[h+1];if(33088<=i&&i<=40956)i-=33088;else if(57408<=i&&i<=60351)i-=49472;else throw"illegal char at "+(h+1)+"/"+i;i=(i>>>8&255)*192+(i&255),t.put(i,13),h+=2}if(h<r.length)throw"illegal char at "+(h+1)},s},S=function(){var x=[],w={};return w.writeByte=function(g){x.push(g&255)},w.writeShort=function(g){w.writeByte(g),w.writeByte(g>>>8)},w.writeBytes=function(g,l,n){l=l||0,n=n||g.length;for(var s=0;s<n;s+=1)w.writeByte(g[s+l])},w.writeString=function(g){for(var l=0;l<g.length;l+=1)w.writeByte(g.charCodeAt(l))},w.toByteArray=function(){return x},w.toString=function(){var g="";g+="[";for(var l=0;l<x.length;l+=1)l>0&&(g+=","),g+=x[l];return g+="]",g},w},z=function(){var x=0,w=0,g=0,l="",n={},s=function(r){l+=String.fromCharCode(t(r&63))},t=function(r){if(!(r<0)){if(r<26)return 65+r;if(r<52)return 97+(r-26);if(r<62)return 48+(r-52);if(r==62)return 43;if(r==63)return 47}throw"n:"+r};return n.writeByte=function(r){for(x=x<<8|r&255,w+=8,g+=1;w>=6;)s(x>>>w-6),w-=6},n.flush=function(){if(w>0&&(s(x<<6-w),x=0,w=0),g%3!=0)for(var r=3-g%3,h=0;h<r;h+=1)l+="="},n.toString=function(){return l},n},rr=function(x){var w=x,g=0,l=0,n=0,s={};s.read=function(){for(;n<8;){if(g>=w.length){if(n==0)return-1;throw"unexpected end of file./"+n}var r=w.charAt(g);if(g+=1,r=="=")return n=0,-1;if(r.match(/^\s$/))continue;l=l<<6|t(r.charCodeAt(0)),n+=6}var h=l>>>n-8&255;return n-=8,h};var t=function(r){if(65<=r&&r<=90)return r-65;if(97<=r&&r<=122)return r-97+26;if(48<=r&&r<=57)return r-48+52;if(r==43)return 62;if(r==47)return 63;throw"c:"+r};return s},tr=function(x,w){var g=x,l=w,n=new Array(x*w),s={};s.setPixel=function(i,v,_){n[v*g+i]=_},s.write=function(i){i.writeString("GIF87a"),i.writeShort(g),i.writeShort(l),i.writeByte(128),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(255),i.writeByte(255),i.writeByte(255),i.writeString(","),i.writeShort(0),i.writeShort(0),i.writeShort(g),i.writeShort(l),i.writeByte(0);var v=2,_=r(v);i.writeByte(v);for(var B=0;_.length-B>255;)i.writeByte(255),i.writeBytes(_,B,255),B+=255;i.writeByte(_.length-B),i.writeBytes(_,B,_.length-B),i.writeByte(0),i.writeString(";")};var t=function(i){var v=i,_=0,B=0,y={};return y.write=function(b,E){if(b>>>E)throw"length over";for(;_+E>=8;)v.writeByte(255&(b<<_|B)),E-=8-_,b>>>=8-_,B=0,_=0;B=b<<_|B,_=_+E},y.flush=function(){_>0&&v.writeByte(B)},y},r=function(i){for(var v=1<<i,_=(1<<i)+1,B=i+1,y=h(),b=0;b<v;b+=1)y.add(String.fromCharCode(b));y.add(String.fromCharCode(v)),y.add(String.fromCharCode(_));var E=S(),I=t(E);I.write(v,B);var m=0,U=String.fromCharCode(n[m]);for(m+=1;m<n.length;){var H=String.fromCharCode(n[m]);m+=1,y.contains(U+H)?U=U+H:(I.write(y.indexOf(U),B),y.size()<4095&&(y.size()==1<<B&&(B+=1),y.add(U+H)),U=H)}return I.write(y.indexOf(U),B),I.write(_,B),I.flush(),E.toByteArray()},h=function(){var i={},v=0,_={};return _.add=function(B){if(_.contains(B))throw"dup key:"+B;i[B]=v,v+=1},_.size=function(){return v},_.indexOf=function(B){return i[B]},_.contains=function(B){return typeof i[B]<"u"},_};return s},er=function(x,w,g){for(var l=tr(x,w),n=0;n<w;n+=1)for(var s=0;s<x;s+=1)l.setPixel(s,n,g(s,n));var t=S();l.write(t);for(var r=z(),h=t.toByteArray(),i=0;i<h.length;i+=1)r.writeByte(h[i]);return r.flush(),"data:image/gif;base64,"+r};return N})();(function(){qrcode.stringToBytesFuncs["UTF-8"]=function(N){function D(O){for(var L=[],k=0;k<O.length;k++){var M=O.charCodeAt(k);M<128?L.push(M):M<2048?L.push(192|M>>6,128|M&63):M<55296||M>=57344?L.push(224|M>>12,128|M>>6&63,128|M&63):(k++,M=65536+((M&1023)<<10|O.charCodeAt(k)&1023),L.push(240|M>>18,128|M>>12&63,128|M>>6&63,128|M&63))}return L}return D(N)}})();
