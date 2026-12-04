'use strict';
// Real browser regression gate. Requires Node >=22 and installed Chromium/Chrome.
// Usage: node test-browser.cjs PATH_TO_V150_BASE [CHROME_EXE]
// Uses only temporary Chrome profile + loopback server, never user's real site/data.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const base=path.resolve(process.argv[2]||'');const next=__dirname;
const chrome=process.argv[3]||process.env.PESCA_CHROME||[
 process.env.ProgramFiles&&path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),
 process.env['ProgramFiles(x86)']&&path.join(process.env['ProgramFiles(x86)'],'Google/Chrome/Application/chrome.exe'),
 process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe'),
 '/usr/bin/chromium','/usr/bin/google-chrome'
].find(p=>p&&fs.existsSync(p));
const files=['index.html','styles.css','app.js','sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'];
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
let selected=base,offline=false,child,profile,server,port,chromeError,clients=[],requests=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(label,fn,ms=15000){const end=Date.now()+ms;let error;while(Date.now()<end){try{const v=await fn();if(v)return v;}catch(e){error=e;}await delay(150);}throw Error(label+' (timeout)'+(error?': '+error.message:''));}
async function cdp(url){const ws=new WebSocket(url);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',()=>no(Error('CDP connection failed')),{once:true});});let n=0;const pending=new Map();const errors=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));});
 ws.addEventListener('close',()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('CDP disconnected'));}pending.clear();});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},16000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const client={send,evaluate,errors,close:()=>ws.close()};clients.push(client);return client;
}
async function json(endpoint,method='GET'){const r=await fetch(`http://127.0.0.1:${port}${endpoint}`,{method,signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error(endpoint+': '+r.status);return r.json();}
async function navigate(c,url){const r=await c.send('Page.navigate',{url});if(r.errorText)throw Error('Navigation blocked: '+r.errorText);await wait('Page load '+url,()=>c.evaluate('location.href==='+JSON.stringify(url)+' && document.readyState==="complete"'));}
async function appReady(c){await wait('App initialization (real IndexedDB)',()=>c.evaluate('typeof ready!=="undefined" && ready && !!store && !storageError'));}
async function newTab(url){const t=await json('/json/new?'+encodeURIComponent(url),'PUT');const c=await cdp(t.webSocketDebuggerUrl);await c.send('Runtime.enable');await c.send('Page.enable');return {t,c};}
const widths=[1280,960,390,320];
const nav=['home','inventory','kits','plans','fisheries','backup'];
async function inspect(c){const result=[];for(const w of widths){await c.send('Emulation.setDeviceMetricsOverride',{width:w,height:850,deviceScaleFactor:1,mobile:false});for(const p of nav){const data=await c.evaluate(`(()=>{document.querySelector('[data-page=${p}]').click();const b=document.querySelector('[data-page=${p}]');const svg=b.querySelector('svg');const r=svg.getBoundingClientRect(),s=getComputedStyle(svg);return {page,heading:document.querySelector('#app h2')?.textContent,active:b.classList.contains('active'),width:Math.round(r.width),height:Math.round(r.height),fill:s.fill,stroke:s.stroke,nav:document.querySelector('aside').getBoundingClientRect().width,overflow:document.documentElement.scrollWidth-innerWidth,body:document.querySelector('#app').innerText}})()`);assert.equal(data.page,p);assert.ok(data.heading&&data.active);assert.ok(data.width>0&&data.width<65&&data.height>0&&data.height<65,`Icon distorted at ${w}: ${p}`);result.push({w,p,...data});}}return result;}
async function run(){
 if(!chrome||!fs.existsSync(chrome))throw Error('Chrome nao encontrado. Informe o caminho do executavel.');
 for(const f of files){assert.ok(fs.existsSync(path.join(base,f)),`Base file missing: ${f}`);assert.ok(fs.existsSync(path.join(next,f)),`Candidate file missing: ${f}`);}
 profile=fs.mkdtempSync(path.join(os.tmpdir(),'pesca-qa-profile-'));
 server=http.createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1');requests.push(url.pathname);res.setHeader('Cache-Control','no-store');if(url.pathname==='/outside'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Isolated test</title>');return;}if(offline){res.writeHead(503);res.end('Offline test');return;}const f=url.pathname==='/pesca-manager/'?'index.html':url.pathname.replace(/^\/pesca-manager\//,'');if(!files.includes(f)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(path.join(selected,f)));});
 await new Promise((ok,no)=>{server.on('error',no);server.listen(0,'127.0.0.1',ok);});const origin=`http://127.0.0.1:${server.address().port}`, url=origin+'/pesca-manager/';
 child=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank',...(process.platform==='linux'&&process.getuid?.()===0?['--no-sandbox']:[])],{stdio:'ignore'});child.on('error',e=>chromeError=e);
 port=await wait('Chrome DevTools port',()=>{if(chromeError)throw chromeError;const f=path.join(profile,'DevToolsActivePort');return fs.existsSync(f)&&Number(fs.readFileSync(f,'utf8').split('\n')[0]);});
 const first=(await json('/json/list')).find(t=>t.type==='page');assert.ok(first);const old=await cdp(first.webSocketDebuggerUrl);await old.send('Runtime.enable');await old.send('Page.enable');await navigate(old,url);await appReady(old);
 await wait('Baseline worker active',()=>old.evaluate('(async()=>!!(await navigator.serviceWorker.getRegistration())?.active)()'));
 await navigate(old,url+'?baseline=1');await appReady(old);await wait('Baseline controlled',()=>old.evaluate('!!navigator.serviceWorker.controller'));
 // Store representative fake records via the application's actual IndexedDB write path.
 await old.evaluate(`(async()=>{db.items.push({id:'qa-rod',name:'QA vara',cat:'Vara',qty:1});db.kits=[{id:'qa-kit',name:'QA conjunto',mode:'Boia',parts:[{id:'qa-rod',qty:1}],reserved:false}];db.plans=normalizePlans([{id:'qa-plan',title:'QA pescaria',notes:'QA nota',tasks:[{id:'qa-task',text:'QA tarefa',group:'Outras tarefas',done:false}]}]);db.fisheries=[fishRecord14({id:'qa-fish',name:'QA pesqueiro',information:{openingHours:'QA horario'},visits:[{id:'qa-visit',date:'2026-12-01',worked:'QA registro'}]})];await save();return true})()`);
 const privateFile=process.env.PESCA_RESEARCH_QA;const privateBatch=privateFile?fs.readFileSync(privateFile,'utf8'):null;
 if(privateBatch){await old.evaluate(`(async()=>{const batch=parseResearch15(${JSON.stringify(privateBatch)});const fish=batch.map((r,i)=>fishRecord14({id:'qa-saved-'+i,name:r.name,source:{mapsReference:r.ref},information:{notes:'QA pessoal preservado'},visits:[{id:'qa-visit-'+i,worked:'QA visita'}]}));const choices=batch.flatMap(r=>r.proposals.map(p=>({ref:r.ref,id:p.id,text:p.text,apply:false})));const saved=researchPlan15(fish,batch,choices);if(saved.accepted!==149||saved.applied!==0)throw Error('Invalid baseline research');db.fisheries.push(...saved.records);await save();return true})()`);}
 await navigate(old,url+'?utm_source=qa');await appReady(old);assert.equal(await old.evaluate('db.items[0].name'), 'QA vara');
 const before=await inspect(old);console.log('PASS: V1.5.0 baseline, real IndexedDB and all six navigation modules at four widths.');
 selected=next;await old.evaluate('(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();return true})()');
 await wait('V1.5.1 waiting',()=>old.evaluate('(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)()'));
 assert.equal(await old.evaluate('document.querySelector("script[src*=app]").getAttribute("src")'),'./app.js?v=1.5.0');
 const outside=await newTab('about:blank');await navigate(outside.c,origin+'/outside');
 // Close only the test's old tab; allow normal service-worker activation.
 const closed=await fetch(`http://127.0.0.1:${port}/json/close/${first.id}`,{signal:AbortSignal.timeout(3000)});assert.ok(closed.ok);await wait('Old tab closed',async()=>!(await json('/json/list')).some(t=>t.id===first.id));
 await wait('New worker active after old tab closes',()=>outside.c.evaluate(`(async()=>{const r=await navigator.serviceWorker.getRegistration(${JSON.stringify(url)});return !!r?.active&&!r.waiting&&!r.installing&&(await caches.keys()).includes('pesca-web-1.5.1')&&!(await caches.keys()).includes('pesca-web-1.5.0')})()`));
 await navigate(outside.c,url+'?utm_source=qa');await appReady(outside.c);
 assert.equal(await outside.c.evaluate('document.querySelector("script[src*=app]").getAttribute("src")'),'./app.js?v=1.5.1');
 assert.ok(await outside.c.evaluate('!!navigator.serviceWorker.controller'));
 const saved=await outside.c.evaluate('({item:db.items[0]?.name,kit:db.kits[0]?.name,note:db.plans[0]?.notes,task:db.plans[0]?.tasks[0]?.text,fish:db.fisheries[0]?.name,visit:db.fisheries[0]?.visits[0]?.worked})');
 assert.deepEqual(saved,{item:'QA vara',kit:'QA conjunto',note:'QA nota',task:'QA tarefa',fish:'QA pesqueiro',visit:'QA registro'});
 const after=await inspect(outside.c);assert.deepEqual(after.filter(x=>x.p!=='fisheries'),before.filter(x=>x.p!=='fisheries'),'Unrelated navigation/layout/text differs from V1.5.0');for(const x of after.filter(x=>x.p==='fisheries')){const b=before.find(y=>y.w===x.w&&y.p===x.p);for(const k of ['page','heading','active','width','height','fill','stroke','nav'])assert.equal(x[k],b[k]);assert.ok(x.overflow<=0,'Fishery overflow at '+x.w);assert.ok(x.body.includes('Importar pesquisa'));}console.log('PASS: 20 unrelated screen comparisons unchanged; 4 fishery list layouts checked; worker and data migration.');

 if(privateBatch){const c=outside.c;
  await c.evaluate(`go('fisheries')`);
  assert.equal(await c.evaluate('db.fisheries.slice(1).reduce((n,r)=>n+r.research.length,0)'),149);
  assert.equal(await c.evaluate('db.fisheries.filter(fishLocated14).length'),0);
  const oldSaved=await c.evaluate('JSON.stringify(db.fisheries)');
  await c.evaluate(`document.querySelector('button[onclick="openSavedResearch151(false)"]').click()`);
  assert.ok(await c.evaluate('modal.innerText.includes("49 campos/preços em 5 pesqueiro(s)")'));
  await c.evaluate('modal.close()');assert.equal(await c.evaluate('JSON.stringify(db.fisheries)'),oldSaved);
  await c.evaluate(`document.querySelector('button[onclick="openSavedResearch151(false)"]').click()`);
  await c.evaluate('document.querySelector("#editor").requestSubmit()');
  await wait('Previously accepted research saved',()=>c.evaluate('db.fisheries.filter(fishLocated14).length===5&&!!document.querySelector(".app-confirm[open] [data-yes]")'));
  await c.evaluate('document.querySelector(".app-confirm[open] [data-yes]").click()');await c.evaluate('writeQueue.then(()=>true)');
  assert.equal(await c.evaluate('db.fisheries.slice(1).flatMap(r=>r.information.prices).length'),10);
  assert.equal(await c.evaluate('db.fisheries.slice(1).every(r=>r.information.notes==="QA pessoal preservado"&&r.visits[0].worked==="QA visita"&&r.lakes.length===0)'),true);
  assert.equal(await c.evaluate('db.fisheries.slice(1).reduce((n,r)=>n+r.research.filter(researchApplied151).length,0)'),49);
  await c.evaluate(`fishOpen14('qa-saved-0');fishSetTab14('strategy')`);assert.ok(await c.evaluate('document.querySelector("#fishDetail14").innerText.includes("Estratégias e observações pesquisadas")'));
  await c.evaluate(`fishSetTab14('lakes')`);assert.ok(await c.evaluate('document.querySelector("#fishDetail14").innerText.includes("Informações pesquisadas sobre os lagos")'));
  for(const w of widths){await c.send('Emulation.setDeviceMetricsOverride',{width:w,height:850,deviceScaleFactor:1,mobile:false});assert.ok(await c.evaluate('document.documentElement.scrollWidth<=innerWidth'),'Lake references overflow '+w);}
  await navigate(c,url+'?qa=saved');await appReady(c);assert.equal(await c.evaluate('db.fisheries.filter(fishLocated14).length'),5);assert.equal(await c.evaluate('researchSavedPlan151(db.fisheries,db.fisheries.map(r=>r.id)).applied'),0);
  console.log('PASS: V1.5.0 saved-only recovery through actual UI, 149 proposals retained, 49 fields/prices, 5 pins, 10 prices, cancel, personal data, no reimport and real reload.');
 }
 const fixture={format:'pesca-manager-research-review',schemaVersion:1,records:[{name:'QA',mapsReference:'0x1234:0xabcd',proposals:[{id:'r15-000000000000000000000001',title:'Coordenadas QA',text:'-22.1, -47.2',status:'Referência pendente',date:'',accessedAt:'2026-12-04',sources:[{url:'https://example.test/',detail:'QA'}],target:'coordinates'},{id:'r15-000000000000000000000002',title:'Horário QA',text:'Novo horário',status:'QA',date:'',accessedAt:'2026-12-04',sources:[],target:'openingHours'}]}]};
 const c=outside.c;await c.evaluate(`(async()=>{db.fisheries[0].source.mapsReference='0x1234:0xabcd';await save();go('fisheries');return true})()`);
 async function loadResearch(){await c.evaluate(`(async()=>{const f=new File([${JSON.stringify(JSON.stringify(fixture))}],'qa.json',{type:'application/json'});const dt=new DataTransfer();dt.items.add(f);const input=document.querySelector('#researchImport15');input.files=dt.files;input.dispatchEvent(new Event('change'));return true})()`);await wait('Research review opens',()=>c.evaluate('modal.open&&!!document.querySelector("#editor")'));}
 await loadResearch();assert.equal(await c.evaluate('document.querySelectorAll("[data-review-choice]:checked").length'),0);await c.evaluate('modal.close()');assert.equal(await c.evaluate('db.fisheries[0].research?.length||0'),0);
 await loadResearch();assert.equal(await c.evaluate('document.querySelectorAll("[data-review-apply]:disabled").length'),1);await c.evaluate(`(()=>{document.querySelector('[data-bulk-fill151]').click();if(document.querySelectorAll('[data-review-choice]:checked').length!==2||document.querySelectorAll('[data-review-apply]:checked').length!==1)throw Error('Bulk selection mismatch');document.querySelector('[data-review-text="r15-000000000000000000000002"]').value='Texto revisado QA';document.querySelector('#editor').requestSubmit();return true})()`);await wait('Accepted research saved',()=>c.evaluate('!modal.open&&db.fisheries[0].research?.length===2'));await c.evaluate('writeQueue.then(()=>true)');await wait('Import summary opens',()=>c.evaluate('!!document.querySelector(".app-confirm[open] [data-yes]")'));await c.evaluate('document.querySelector(".app-confirm[open] [data-yes]").click()');
 assert.equal(await c.evaluate('db.fisheries[0].location.latitude'),-22.1);assert.equal(await c.evaluate('db.fisheries[0].information.openingHours'),'QA horario');assert.equal(await c.evaluate('db.fisheries[0].visits[0].worked'),'QA registro');
 await loadResearch();assert.equal(await c.evaluate('document.querySelectorAll("[data-review-choice]").length'),0);await c.evaluate('modal.close()');
 await c.evaluate(`(()=>{fishOpen14('qa-fish');fishSetTab14('research');return true})()`);assert.ok(await c.evaluate('document.querySelector("#fishDetail14").innerText.includes("Texto revisado QA")'));
 for(const w of widths){await c.send('Emulation.setDeviceMetricsOverride',{width:w,height:850,deviceScaleFactor:1,mobile:false});assert.ok(await c.evaluate('document.documentElement.scrollWidth<=innerWidth'),'Research tab overflow '+w);}

 const backup=await c.evaluate(`(async()=>{let captured;const originalURL=URL.createObjectURL,originalClick=HTMLAnchorElement.prototype.click;URL.createObjectURL=b=>{captured=b;return 'blob:qa'};HTMLAnchorElement.prototype.click=()=>{};try{exportDB();return await captured.text()}finally{URL.createObjectURL=originalURL;HTMLAnchorElement.prototype.click=originalClick}})()`);
 assert.equal(JSON.parse(backup).version,6);assert.equal(JSON.parse(backup).fisheries[0].research.length,2);
 await c.evaluate(`(async()=>{db.fisheries[0].research=[];await save();go('backup');const input=document.querySelector('#import');const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(backup)}],'qa-backup.json'));input.files=dt.files;input.dispatchEvent(new Event('change'));return true})()`);
 await wait('Backup confirmation',()=>c.evaluate('!!document.querySelector(".app-confirm[open] [data-yes]")'));await c.evaluate('document.querySelector(".app-confirm[open] [data-yes]").click()');await wait('Backup restored',()=>c.evaluate('db.fisheries[0].research.length===2'));await c.evaluate('writeQueue.then(()=>true)');console.log('PASS: Exported backup v6 and restored accepted research through actual backup UI.');
 await navigate(c,url+'?qa=research');await appReady(c);assert.equal(await c.evaluate('db.fisheries[0].research.length'),2);assert.equal(await c.evaluate('db.fisheries[0].research[1].editedText'),'Texto revisado QA');console.log('PASS: Research file input, cancel, explicit selection, edit, no overwrite, coordinates, duplicate prevention, responsive detail and IndexedDB reload.');
 offline=true;await outside.c.send('Network.enable');await outside.c.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await navigate(outside.c,url+'?utm_source=offline');await appReady(outside.c);assert.equal(await outside.c.evaluate('db.fisheries[0].name'),'QA pesqueiro');assert.equal(await outside.c.evaluate('db.fisheries[0].research.length'),2);assert.ok(await outside.c.evaluate('!!navigator.serviceWorker.controller'));
 await inspect(outside.c);assert.equal(outside.c.errors.length,0,outside.c.errors.join('\n'));assert.equal(old.errors.length,0,old.errors.join('\n'));console.log('PASS: Offline query navigation, real storage, all modules, no uncaught JavaScript errors.');
 console.log('BROWSER_QA: PASS');
}
run().catch(e=>{console.error('BROWSER_QA: FAIL - '+e.message);process.exitCode=1;}).finally(async()=>{for(const c of clients)c.close();if(child&&!child.killed)child.kill();if(server){server.closeAllConnections();server.close();}await delay(350);if(profile){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});}catch{console.warn('Temporary test profile remains at: '+profile);}}});
