import {Chess,fen,parseUci,san} from 'chessops'
export function rank(n){
 if(!Number.isInteger(n)||n<0||n>959)throw Error('Numéro de 0 à 959')
 let a=Array(8).fill(''),free=()=>a.flatMap((p,i)=>p?[]:[i])
 a[2*(n%4)+1]='B';n>>=2;a[2*(n%4)]='B';n>>=2
 a[free()[n%6]]='Q';n=Math.floor(n/6)
 let [i,j]=['01','02','03','04','12','13','14','23','24','34'][n],f=free()
 a[f[i]]=a[f[j]]='N';free().forEach((x,k)=>a[x]='RKR'[k])
 return a.join('')
}
export function initial(n){
 const r=rank(n)
 return r.toLowerCase()+'/pppppppp/8/8/8/8/PPPPPPPP/'+r+' w KQkq - 0 1'
}
export const load=f=>Chess.fromSetup(fen.parseFen(f).unwrap()).unwrap()
export const key=f=>f.split(' ').slice(0,4).join(' ')
export const name=c=>c==='white'?'Blancs':'Noirs'
export function fresh(n,t=0,inc=0){
 return {n,t,inc,fens:[initial(n)],moves:[],uci:[],turn:'white',white:t*60000,black:t*60000,stamp:Date.now(),result:'',offer:'',claim:''}
}
export function clock(g,now=Date.now()){
 if(!g.t||g.result)return
 let c=g.turn
 g[c]-=Math.max(0,now-g.stamp);g.stamp=now
 if(g[c]<=0){
 g[c]=0;let opp=c==='white'?'black':'white'
 g.result=load(g.fens.at(-1)).hasInsufficientMaterial(opp)?'Nulle au temps':name(opp)+' gagnent au temps'
 }
}
export function play(g,u,claim=false){
 if(g.result)throw Error('Partie terminée')
 let b=load(g.fens.at(-1)),m=typeof u==='string'&&parseUci(u)
 if(!m||'role'in m||!b.isLegal(m)||!b.dests(m.from).has(m.to))throw Error('Coup illégal')
 let s=san.makeSan(b,m);b.play(m)
 let f=fen.makeFen(b.toSetup()),k=key(f),reps=1+g.fens.filter(x=>key(x)===k).length
 let reason=reps>=3?'répétition':b.halfmoves>=100?'50 coups':''
 if(claim&&reason){g.result='Nulle par '+reason;return}
 if(claim)throw Error('Ce coup ne permet pas de réclamer la nulle')
 g.claim=reason;g.moves.push(s);g.uci.push(u);g.fens.push(f)
 if(g.t)g[g.turn]+=g.inc*1000
 g.turn=b.turn;if(g.offer===g.turn)g.offer=''
 if(b.isCheckmate())g.result='Mat · '+name(b.turn==='white'?'black':'white')+' gagnent'
 else if(b.isStalemate())g.result='Nulle · pat'
 else if(b.isInsufficientMaterial())g.result='Nulle · matériel insuffisant'
 else if(reps>=5||b.halfmoves>=150)g.result='Nulle · '+(reps>=5?'cinq répétitions':'75 coups')
}
export function action(g,c,a,u){
 clock(g);if(g.result)return
 if(a==='resign'){g.result=name(c)+' abandonnent';return}
 if(a==='draw'){
 if(g.offer&&(!g.players||g.offer!==c))g.result='Nulle par accord'
 else g.offer=c
 return}
 if(c!==g.turn)throw Error('Au tour des '+name(g.turn))
 if(a==='claim'&&g.claim)g.result='Nulle par '+g.claim
 else if(a==='move'||a==='claim')play(g,u,a==='claim')
 else throw Error('Action inconnue')
}
