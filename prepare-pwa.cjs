'use strict';
// Run for EVERY new release after editing HTML/CSS/JS, before committing.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const base=__dirname;
const release=process.argv[2];
if(!/^\d+\.\d+\.\d+$/.test(release||'')) throw Error('Usage: node prepare-pwa.cjs X.Y.Z');
const read=f=>fs.readFileSync(path.join(base,f));
const write=(f,s)=>fs.writeFileSync(path.join(base,f),s);
const sri=f=>'sha256-'+crypto.createHash('sha256').update(read(f)).digest('base64');
let html=read('index.html').toString('utf8');
for(const f of ['styles.css','app.js']) {
 const attr=f==='app.js'?'src':'href';
 const re=new RegExp(`${attr}="\\./${f.replace('.','\\.')}(?:\\?v=[^"]*)?"(?: integrity="[^"]*")?`,'g');
 if([...html.matchAll(re)].length!==1) throw Error('Missing or duplicate reference: '+f);
 html=html.replace(re,`${attr}="./${f}?v=${release}" integrity="${sri(f)}"`);
}
for(const f of ['manifest.webmanifest','icon.svg']) {
 const re=new RegExp(`href="\\./${f.replace('.','\\.')}(?:\\?v=[^"]*)?"`,'g');
 if([...html.matchAll(re)].length!==1) throw Error('Missing or duplicate reference: '+f);
 html=html.replace(re,`href="./${f}?v=${release}"`);
}
write('index.html',html);
const files=['index.html','styles.css','app.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'];
const shell=Object.fromEntries(files.map(f=>[f,sri(f)]));
let sw=read('sw.js').toString('utf8');
if(!/const RELEASE = '[^']+';/.test(sw)||!sw.includes('/* BEGIN GENERATED SHELL */')||!sw.includes('/* END GENERATED SHELL */')) throw Error('Invalid worker template');
sw=sw.replace(/const RELEASE = '[^']+';/,`const RELEASE = '${release}';`).replace(/\/\* BEGIN GENERATED SHELL \*\/[\s\S]*?\/\* END GENERATED SHELL \*\//,`/* BEGIN GENERATED SHELL */ ${JSON.stringify(shell,null,2)} /* END GENERATED SHELL */`);
write('sw.js',sw);
console.log('Prepared PWA release '+release);
