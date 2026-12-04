'use strict';
// Deterministic tests of the release manifest and worker protocol. Not browser QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const read=f=>fs.readFileSync(path.join(__dirname,f));
const src=read('sw.js').toString('utf8'), html=read('index.html').toString('utf8');
const release=src.match(/const RELEASE = '([^']+)';/)[1];
const manifest=JSON.parse(src.match(/\/\* BEGIN GENERATED SHELL \*\/([\s\S]*?)\/\* END GENERATED SHELL \*\//)[1]);
const sri=b=>'sha256-'+crypto.createHash('sha256').update(b).digest('base64');
const files=['index.html','styles.css','app.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'];
function fixture(){
 const base='https://example.test/pesca-manager/', buckets=new Map(),handlers={},requests=[];
 const cacheName='pesca-web-'+release,old='pesca-web-1.4.0';
 const oldCache=new Map([[base+'styles.css',new Response('old CSS')]]);
 buckets.set(old,oldCache);buckets.set('other-app',new Map());
 let corrupt=null,offline=false;
 const key=x=>typeof x==='string'?x:x.url;
 const caches={keys:async()=>[...buckets.keys()],delete:async k=>buckets.delete(k),open:async k=>{
  if(!buckets.has(k))buckets.set(k,new Map());const b=buckets.get(k);
  return {match:async x=>b.get(key(x))?.clone(),put:async(x,r)=>b.set(key(x),r.clone())};
 }};
 const self={location:{href:base+'sw.js'},addEventListener:(n,f)=>handlers[n]=f,skipWaiting:()=>{throw Error('Unsafe skipWaiting')},clients:{claim:()=>{throw Error('Unsafe claim')}}};
 async function fetch(request){requests.push(request);if(offline)throw Error('offline');const file=new URL(request.url).pathname.split('/').pop();const data=corrupt===file?Buffer.from('bad'):read(file);if(request.integrity!==sri(data))throw Error('Integrity mismatch');return new Response(data);}
 vm.runInNewContext(src,{self,caches,URL,Request,Response,fetch,console});
 const lifecycle=n=>{let p;handlers[n]({waitUntil:x=>p=x});return p;};
 const request=(relative,mode='same-origin',method='GET')=>{let p;handlers.fetch({request:{url:new URL(relative,base).href,mode,method},respondWith:x=>p=x});return p;};
 return {base,buckets,requests,cacheName,old,lifecycle,request,setCorrupt:x=>corrupt=x,setOffline:x=>offline=x};
}
async function run(){
 assert.deepEqual(Object.keys(manifest).sort(),files.slice().sort());
 for(const f of files)assert.equal(manifest[f],sri(read(f)),`Release hash mismatch: ${f}; run prepare-pwa.cjs with a NEW release`);
 for(const f of ['styles.css','app.js'])assert.ok(html.includes(`./${f}?v=${release}" integrity="${manifest[f]}"`));
 let x=fixture();await x.lifecycle('install');
 assert.equal(x.requests.length,files.length);assert.ok(x.requests.every(r=>r.cache==='no-store'&&r.integrity));
 assert.ok(x.buckets.has(x.old));assert.equal(x.buckets.get(x.cacheName).size,files.length);
 await x.lifecycle('activate');assert.ok(!x.buckets.has(x.old));assert.ok(x.buckets.has('other-app'));
 x.setOffline(true);
 for(const suffix of ['', '?utm_source=chatgpt.com','index.html?x=1'])assert.equal(await (await x.request(suffix,'navigate')).text(),html);
 assert.equal(await (await x.request('styles.css?v='+release)).text(),read('styles.css').toString('utf8'));
 assert.equal(await (await x.request('app.js?v='+release)).text(),read('app.js').toString('utf8'));
 assert.equal((await x.request('icon-192.png')).status,200);
 assert.equal(x.request('styles.css?v=9.9.9'),undefined);assert.equal(x.request('styles.css'),undefined);
 assert.equal(x.request('https://other.example/tiles/1.png'),undefined);assert.equal(x.request('/other-app/index.html','navigate'),undefined);assert.equal(x.request('index.html','same-origin','POST'),undefined);
 x.buckets.get(x.cacheName).delete(x.base+'index.html?v='+release);
 assert.equal((await x.request('?utm_source=chatgpt.com','navigate')).status,503);
 x.setOffline(false);assert.equal(await (await x.request('','navigate')).text(),html);
 x=fixture();x.setCorrupt('styles.css');await assert.rejects(x.lifecycle('install'),/Integrity mismatch/);assert.ok(x.buckets.has(x.old));assert.ok(!x.buckets.has(x.cacheName));
 x=fixture();x.setOffline(true);await assert.rejects(x.lifecycle('install'),/offline/);assert.ok(x.buckets.has(x.old));assert.ok(!x.buckets.has(x.cacheName));
 console.log('PASS: PWA manifest hashes, atomic fetch verification, failed installs, cache isolation, navigation query, offline shell and recovery (simulated worker).');
}
module.exports={run};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
