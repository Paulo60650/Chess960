let promptInstall
const install=document.getElementById('install'),state=document.getElementById('state')
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstall=e})
window.addEventListener('appinstalled',()=>install.hidden=true)
install.onclick=async()=>{
 if(promptInstall){let event=promptInstall;promptInstall=null;await event.prompt()}
 else document.getElementById('help').showModal()
}
if(matchMedia('(display-mode:standalone)').matches||navigator.standalone)install.hidden=true
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>state.textContent='✓ Disponible hors connexion').catch(()=>state.textContent='Mode hors connexion indisponible')
}else state.textContent='Accès hors ligne indisponible'
