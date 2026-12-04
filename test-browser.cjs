'use strict';
// Real browser regression gate. Requires Node >=22 and installed Chromium/Chrome.
// Usage: node test-browser.cjs PATH_TO_V14_BASE [CHROME_EXE]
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
 await wait('V1.4 worker active',()=>old.evaluate('!!navigator.serviceWorker.controller'));
 // Store representative fake records via the application's actual IndexedDB write path.
 await old.evaluate(`(async()=>{db.items.push({id:'qa-rod',name:'QA vara',cat:'Vara',qty:1});db.kits=[{id:'qa-kit',name:'QA conjunto',mode:'Boia',parts:[{id:'qa-rod',qty:1}],reserved:false}];db.plans=normalizePlans([{id:'qa-plan',title:'QA pescaria',notes:'QA nota',tasks:[{id:'qa-task',text:'QA tarefa',group:'Outras tarefas',done:false}]}]);db.fisheries=[fishRecord14({id:'qa-fish',name:'QA pesqueiro',information:{openingHours:'QA horario'},visits:[{id:'qa-visit',date:'2026-12-01',worked:'QA registro'}]})];await save();return true})()`);
 await navigate(old,url+'?utm_source=qa');await appReady(old);assert.equal(await old.evaluate('db.items[0].name'), 'QA vara');
 const before=await inspect(old);console.log('PASS: V1.4 baseline, real IndexedDB and all six navigation modules at four widths.');
 selected=next;await old.evaluate('(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();return true})()');
 await wait('V1.4.1 waiting',()=>old.evaluate('(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)()'));
 assert.equal(await old.evaluate('document.querySelector("script[src*=app]").getAttribute("src")'),'./app.js');
 const outside=await newTab('about:blank');await navigate(outside.c,origin+'/outside');
 // Close only the test's old tab; allow normal service-worker activation.
 const closed=await fetch(`http://127.0.0.1:${port}/json/close/${first.id}`,{signal:AbortSignal.timeout(3000)});assert.ok(closed.ok);await wait('Old tab closed',async()=>!(await json('/json/list')).some(t=>t.id===first.id));
 await wait('New worker active after old tab closes',()=>outside.c.evaluate(`(async()=>{const r=await navigator.serviceWorker.getRegistration(${JSON.stringify(url)});return !!r?.active&&!r.waiting&&!r.installing&&(await caches.keys()).includes('pesca-web-1.4.1')&&!(await caches.keys()).includes('pesca-web-1.4.0')})()`));
 await navigate(outside.c,url+'?utm_source=qa');await appReady(outside.c);
 assert.equal(await outside.c.evaluate('document.querySelector("script[src*=app]").getAttribute("src")'),'./app.js?v=1.4.1');
 assert.ok(await outside.c.evaluate('!!navigator.serviceWorker.controller'));
 const saved=await outside.c.evaluate('({item:db.items[0]?.name,kit:db.kits[0]?.name,note:db.plans[0]?.notes,task:db.plans[0]?.tasks[0]?.text,fish:db.fisheries[0]?.name,visit:db.fisheries[0]?.visits[0]?.worked})');
 assert.deepEqual(saved,{item:'QA vara',kit:'QA conjunto',note:'QA nota',task:'QA tarefa',fish:'QA pesqueiro',visit:'QA registro'});
 const after=await inspect(outside.c);assert.deepEqual(after,before,'Navigation/layout/text differs from V1.4');console.log('PASS: Real worker waits for old tab; coherent version activation; IndexedDB preserved; 24 screen comparisons unchanged.');
 offline=true;await outside.c.send('Network.enable');await outside.c.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await navigate(outside.c,url+'?utm_source=offline');await appReady(outside.c);assert.equal(await outside.c.evaluate('db.fisheries[0].name'),'QA pesqueiro');assert.ok(await outside.c.evaluate('!!navigator.serviceWorker.controller'));
 await inspect(outside.c);assert.equal(outside.c.errors.length,0,outside.c.errors.join('\n'));assert.equal(old.errors.length,0,old.errors.join('\n'));console.log('PASS: Offline query navigation, real storage, all modules, no uncaught JavaScript errors.');
 console.log('BROWSER_QA: PASS');
}
run().catch(e=>{console.error('BROWSER_QA: FAIL - '+e.message);process.exitCode=1;}).finally(async()=>{for(const c of clients)c.close();if(child&&!child.killed)child.kill();if(server){server.closeAllConnections();server.close();}await delay(350);if(profile){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});}catch{console.warn('Temporary test profile remains at: '+profile);}}});
