let promptEvent=null;
const install=document.getElementById('install'),state=document.getElementById('offlineState'),retry=document.getElementById('offlineRetry');
let lastMessage=['오프라인 준비 중','Preparing offline use'];
const say=(ko,en)=>{lastMessage=[ko,en];state.textContent=(document.documentElement.lang==='en'?en:ko)};
new MutationObserver(()=>{state.textContent=lastMessage[document.documentElement.lang==='en'?1:0]}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;install.hidden=false});
install.addEventListener('click',async()=>{if(!promptEvent)return;await promptEvent.prompt();await promptEvent.userChoice;promptEvent=null;install.hidden=true});
window.addEventListener('appinstalled',()=>{install.hidden=true;say('앱이 설치되었습니다. 오프라인 준비 상태도 확인해 주세요.','App installed. Please also check offline readiness.')});
async function prepare(){
 retry.hidden=true;
 if(!isSecureContext||!('serviceWorker' in navigator)){say('설치는 HTTPS 웹 주소 또는 localhost에서 가능합니다. 배포 안내를 확인하세요.','Installation requires HTTPS or localhost. See the deployment guide.');return}
 try{
  say('오프라인 사용을 위해 PDF·EPUB·한영 OCR 도구를 저장하고 있습니다. 잠시 기다려 주세요.','Saving PDF, EPUB and Korean/English OCR tools for offline use. Please wait.');
  const registration=await navigator.serviceWorker.register('./sw.js',{scope:'./'});
  const watch=worker=>{if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='redundant'){say('오프라인 준비에 실패했습니다. 연결과 저장 공간을 확인하고 다시 준비해 주세요.','Offline setup failed. Check connectivity and storage, then retry.');retry.hidden=false}})};
  watch(registration.installing);registration.addEventListener('updatefound',()=>watch(registration.installing));
  await navigator.serviceWorker.ready;
  const report=()=>{const controller=navigator.serviceWorker.controller;if(controller)controller.postMessage({type:'CHECK_READY'});else navigator.serviceWorker.addEventListener('controllerchange',report,{once:true})};report();
  registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='redundant'){say('오프라인 준비에 실패했습니다. 인터넷 연결과 저장 공간을 확인하고 다시 준비해 주세요.','Offline setup failed. Check connectivity and storage, then retry.');retry.hidden=false}})});
 }catch(e){say('오프라인 준비 실패: '+e.message,'Offline setup failed: '+e.message);retry.hidden=false}
}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data.type==='OFFLINE_READY')say('오프라인 준비 완료 · 인터넷 없이 PDF 분할·EPUB 추출과 한영 OCR을 사용할 수 있습니다.','Offline ready · PDF splitting, EPUB extraction and Korean/English OCR work without internet.');if(e.data.type==='CACHE_PROGRESS')say(`오프라인 준비 중 ${e.data.done}/${e.data.total}`,`Preparing offline use ${e.data.done}/${e.data.total}`)});
retry.onclick=prepare;prepare();
