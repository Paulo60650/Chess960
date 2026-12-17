import { mkdirSync as directory } from 'node:fs'
directory('Cavalier960',{recursive:true})
import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
const root='node_modules/stockfish/src/stockfish-17.1-lite-single-03e3232.'
let src=read('client.mjs','utf8').replace('WORKERDATA',()=>JSON.stringify(read(root+'js','utf8').replace('u=function(n){r={locateFile:',()=>`u=function(n){r={wasmBinary:Uint8Array.from(atob("${read(root+'wasm').toString('base64')}"),x=>x.charCodeAt(0)),locateFile:`)))
let out=await build({stdin:{contents:src,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'})
write('Cavalier960/Cavalier960.html',read('page','utf8').replace('PIECES',()=>read('node_modules/@lichess-org/chessground/assets/chessground.cburnett.css','utf8')).replace('MAINJS',()=>out.outputFiles[0].text.replaceAll('</script','<\\/script')))
await build({entryPoints:['server.mjs'],bundle:true,platform:'node',format:'esm',outfile:'Cavalier960/serveur.mjs'})
import {mkdirSync,copyFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
mkdirSync('dist',{recursive:true})
const html=read('Cavalier960/Cavalier960.html','utf8')
 .replace('<title>',`<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#121129"><link rel="apple-touch-icon" href="./knight-180.png"><link rel="icon" href="./knight-192.png"><title>`)
 .replace('<button id="online">En ligne</button>','<button id="online" hidden>En ligne</button><button id="install">Installer</button>')
 .replace('</section>',`<hr><small id="state">Préparation du mode hors ligne…</small><small>Jeu local · <a href="https://github.com/Paulo60650/Chess960">Sources et serveur multijoueur</a></small></section>`)
 .replace('</main>',`</main><dialog id="help"><h2>Installer Cavalier 960</h2><p>Sur iPhone ou iPad, ouvre cette page dans Safari, touche Partager puis Sur l’écran d’accueil.</p><p>Sur Android ou ordinateur, ouvre le menu du navigateur et choisis Installer l’application ou Ajouter à l’écran d’accueil.</p><p>Attends la confirmation du mode hors connexion avant de couper Internet.</p><form method="dialog"><button class="primary">Fermer</button></form></dialog><script>${read('install.js','utf8')}</script>`)
write('dist/index.html',html)
const manifest=JSON.parse(read('manifest.webmanifest','utf8'))
manifest.theme_color='#121129'
manifest.background_color='#f8f6f3'
manifest.description='Chess960 en 2D et 3D, jeu en ligne, Maia 3 et analyse Stockfish.'
for(const icon of manifest.icons)icon.src='knight-'+icon.src
write('dist/manifest.webmanifest',JSON.stringify(manifest,null,2))


// Lazy Maia 3 runtime. The model stays separate from the offline chess application.
// CSSLab, University of Toronto. https://github.com/CSSLab/maia-platform-frontend
const revision='df1a120d51bd57a613139d6929b0b28f7c78f141'
const modelURL='https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/'+revision+'/public/maia3/maia3_simplified.onnx'
const checksum='47172964fecdc8ee8018e15059dc679baef550766bc7adacec227ada1288624b'
const valid=buf=>createHash('sha256').update(buf).digest('hex')===checksum
let weights
try{weights=read('dist/maia-v3.onnx')}catch{}
if(!weights||!valid(weights)){
 for(let i=0;i<3;i++){
 try{
 const r=await fetch(modelURL,{signal:AbortSignal.timeout(100000)})
 if(r.ok){weights=Buffer.from(await r.arrayBuffer());if(valid(weights))break}
 }catch(e){console.warn('Maia download retry',i+1)}
 }
 if(!weights||!valid(weights))throw Error('Invalid Maia 3 model')
 write('dist/maia-v3.onnx',weights)
}
for(const file of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']){
 copyFileSync('node_modules/onnxruntime-web/dist/'+file,'dist/'+file)
}
copyFileSync('node_modules/onnxruntime-web/README.md','dist/onnx-runtime.txt')
write('dist/maia3-worker.mjs',`
import * as ort from './ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',self.location.href).href
let session
self.onmessage=async({data})=>{
 try{
 if(data.init){
 const r=await fetch('./maia-v3.onnx')
 if(!r.ok)throw Error('Maia 3 download')
 const bytes=new Uint8Array(45683801)
 const stream=r.body.getReader()
 let n=0,last=-1
 while(true){
 const {done,value}=await stream.read()
 if(done)break
 bytes.set(value,n);n+=value.length
 const progress=Math.floor(n*100/bytes.length)
 if(progress!==last){last=progress;postMessage({progress})}
 }
 if(n!==bytes.length)throw Error('Incomplete model')
 session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']})
 postMessage({ready:true})
 }else{
 const elo=new ort.Tensor('float32',Float32Array.of(data.level),[1])
 const result=await session.run({tokens:new ort.Tensor('float32',data.tokens,[1,64,12]),elo_self:elo,elo_oppo:elo})
 const scores=new Float32Array(result.logits_move.data)
 if(scores.length!==4352||!scores.every(Number.isFinite))throw Error('Invalid Maia output')
 postMessage({scores},[scores.buffer])
 }
 }catch(e){console.error(e);postMessage({error:true})}
}
`)

// Keep Maia out of the installation download. Cache only the optional files actually used.
const version=createHash('sha256').update(html+JSON.stringify(manifest)+read('icons.py')+read('dist/maia3-worker.mjs')).digest('hex').slice(0,16)
const sw=read('sw.js','utf8').replace('BUILDID',version).replace("'192.png','512.png','mask.png','180.png'","'knight-192.png','knight-512.png','knight-mask.png','knight-180.png'")
write('dist/sw.js',sw+`
self.addEventListener('fetch',e=>{
 const urls=['maia3-worker.mjs','maia-v3.onnx','ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']
 if(e.request.method!=='GET'||!urls.some(f=>e.request.url===self.registration.scope+f))return
 const task=(async()=>{
 const store=await caches.open(e.request.url.endsWith('maia3-worker.mjs')?version:'maia960-47172964-ort1220')
 const cached=await store.match(e.request)
 if(cached)return {response:cached}
 const response=await fetch(e.request)
 const saved=response.ok?store.put(e.request,response.clone()).catch(()=>{}):null
 return {response,saved}
 })()
 e.respondWith(task.then(r=>r.response))
 e.waitUntil(task.then(r=>r.saved).catch(()=>{}))
})
`)
