import {fresh,play,initial,rank,load,action} from './rules.mjs'
import {makeSquare,parseUci} from 'chessops'
import assert from 'node:assert/strict'
let all=new Set(),cases=0
for(let n=0;n<960;n++){
 let r=rank(n);all.add(r);assert.match(r,/R.*K.*R/);assert.equal((r.lastIndexOf('B')-r.indexOf('B'))%2,1)
 let pos=load(initial(n));assert.equal(pos.castles.castlingRights.size(),4)
 for(let color of ['w','b'])for(let right of [true,false]){
 let k=r.indexOf('K'),t=right?r.lastIndexOf('R'):r.indexOf('R'),a=r.split('').map((x,i)=>i===t||i===k?x:'1').join('').replace(/1+/g,s=>s.length)
 let black=color==='b',base=black?56:0
 let f=(black?a.toLowerCase()+'/8/8/8/8/8/PPPPPPPP/4K3':'4k3/pppppppp/8/8/8/8/8/'+a)+' '+color+' '+(black?'kq':'KQ')[right?0:1]+' - 0 1'
 let b=load(f),m={from:k+base,to:t+base};assert(b.isLegal(m));b.play(m);assert.equal(b.board.get(base+(right?6:2)).role,'king');assert.equal(b.board.get(base+(right?5:3)).role,'rook');cases++
 }}
assert.equal(all.size,960);assert.equal(rank(518),'RNBQKBNR')
for(let f of ['4kr2/8/8/8/8/8/8/4K2R w K - 0 1','4k3/8/8/8/8/8/8/4KB1R w K - 0 1','4r1k1/8/8/8/8/8/8/4K2R w K - 0 1','4k1r1/8/8/8/8/8/8/4K2R w K - 0 1'])assert(!load(f).isLegal(parseUci('e1h1')))
assert(!load('4k3/8/8/8/8/8/8/rRK5 w Q - 0 1').isLegal(parseUci('c1b1')))
function run(s){let g=fresh(518);for(let u of s.trim().split(' '))play(g,u);return g}
assert.match(run('f2f3 e7e5 g2g4 d8h4').result,/Mat/)
assert.match(run('g1f3 g8f6 f3g1 f6g8 '.repeat(4)).result,/cinq/)
assert.match(run('g1f3 g8f6 f3g1 f6g8 '.repeat(2)).claim,/répétition/)
assert.equal(run('e2e4 a7a6 e4e5 d7d5 e5d6').moves.at(-1),'exd6')
assert.throws(()=>play(fresh(518),'e2e5'))
assert(load('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').isStalemate())
for(let c of 'qrbn')assert(load('7k/P7/8/8/8/8/8/4K3 w - - 0 1').isLegal(parseUci('a7a8'+c)))
console.log(all.size,'positions,',cases,'roques isolés et tests de règles OK')
