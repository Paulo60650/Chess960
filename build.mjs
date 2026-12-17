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
 .replace('<title>',`<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#193e35"><link rel="apple-touch-icon" href="./180.png"><link rel="icon" href="./192.png"><title>`)
 .replace('<button id="online">En ligne</button>','<button id="online" hidden>En ligne</button><button id="install">Installer</button>')
 .replace('</section>',`<hr><small id="state">Préparation du mode hors ligne…</small><small>Jeu local · <a href="https://github.com/Paulo60650/Chess960">Sources et serveur multijoueur</a></small></section>`)
 .replace('</main>',`</main><dialog id="help"><h2>Installer Cavalier 960</h2><p>Sur iPhone ou iPad, ouvre cette page dans Safari, touche Partager puis Sur l’écran d’accueil.</p><p>Sur Android ou ordinateur, ouvre le menu du navigateur et choisis Installer l’application ou Ajouter à l’écran d’accueil.</p><p>Attends la confirmation du mode hors connexion avant de couper Internet.</p><form method="dialog"><button class="primary">Fermer</button></form></dialog><script>${read('install.js','utf8')}</script>`)
write('dist/index.html',html)
copyFileSync('manifest.webmanifest','dist/manifest.webmanifest')
write('dist/sw.js',read('sw.js','utf8').replace('BUILDID',createHash('sha256').update(html+read('manifest.webmanifest')+read('icons.py')).digest('hex').slice(0,16)))
