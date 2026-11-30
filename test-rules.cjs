// Tests of business rules, no browser dependency; not full UI QA.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
let app={};let c=vm.createContext({console,document:{querySelector:()=>app,querySelectorAll:()=>[]},window:{},confirm:()=>true,alert:()=>{},setTimeout,clearTimeout});let src=fs.readFileSync(path.join(__dirname,'app.js'),'utf8').replace(/setupPersonalUI\(\);\s*init\(\);\s*$/,'');vm.runInContext(src,c);const run=x=>vm.runInContext(x,c);
(async()=>{run(`askConfirmation=async()=>true`);run(`db={items:[{id:'b',cat:'Boia',name:'Boia',qty:5,weight:20,min:1},{id:'r',cat:'Vara',name:'Vara',qty:1,rodtype:'Carretilha',lbmin:10,lbmax:20,castmax:40},{id:'c',cat:'Carretilha',name:'Carretilha',qty:1},{id:'m',cat:'Molinete',name:'Molinete',qty:1},{id:'l',cat:'Linha',name:'Linha',qty:1,strength:15}],kits:[{id:'k',name:'Montagem',reserved:true,parts:[{id:'b',qty:2}]}],moves:[],categories:[]}`);
assert.equal(run(`available('b')`),3);assert.equal(run(`available('b','k')`),5);assert.equal(run(`checks({id:'new',parts:[{id:'b',qty:2},{id:'b',qty:2}]}).some(c=>c[1].includes('Estoque insuficiente'))`),true);assert.equal(run(`checks({id:'new',parts:[{id:'r',qty:1},{id:'c',qty:1},{id:'l',qty:1},{id:'b',qty:1}]}).filter(c=>c[0]==='ok').length`),3);assert.equal(run(`checks({id:'new',parts:[{id:'r',qty:1},{id:'m',qty:1},{id:'l',qty:1},{id:'b',qty:3}]}).filter(c=>c[0]==='warn').length`),2);assert.equal(await run(`resolveReservations('b',1).then(()=>db.kits[0].reserved)`),false);assert.equal(run(`db.kits[0].parts.length`),1);assert.equal(run(`recordMove(item('b'),5,1,'Perda','');db.moves[0].delta`),-4);assert.equal(run(`db.moves[0].after`),1);assert.equal(run(`db.categories.push('Ferramenta');syncCats();cats.includes('Ferramenta')`),true);assert.equal(run(`esc('<script>')`),'&lt;script&gt;');console.log('PASS: 11 assertions covering stock, reservation, duplicate parts, compatibility, loss, movement, category and escaping.');
// v1.1 planner and backwards compatibility tests
assert.equal(run(`normalizePlans(undefined).length`),0);
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',notes:'levar água',tasks:[{id:'t',text:'ração',group:'Comprar iscas',done:true}]}])[0].tasks[0].done`),true);
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',tasks:[{id:'t',text:'x',group:'inválido',done:'false'}]}])[0].tasks[0].group`),'Outras tarefas');
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',tasks:[{id:'t',text:'x',group:'inválido',done:'false'}]}])[0].tasks[0].done`),false);
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',tasks:[{id:'t',text:'x'},{id:'t',text:'y'}]},{id:'p',title:'Duplicada',tasks:[]}]).length`),1);
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',tasks:[{id:'t',text:'x'},{id:'t',text:'y'}]}])[0].tasks.length`),1);
assert.equal(run(`wrapCanvas({measureText:s=>({width:s.length})},'123456789  abc',4).join('|')`),'1234|5678|9|abc');
assert.equal(run(`wrapCanvas({measureText:s=>({width:s.length})},'a\\nb',4).join('|')`),'a|b');
assert.equal(run(`planImageRows({measureText:s=>({width:s.length*10})},{title:'Pescaria',date:'2026-12-01',place:'Lago',notes:'Lembrar água',tasks:[{text:'Ração',group:'Comprar iscas',done:true}]}).some(r=>r.text?.startsWith('[x] Ração'))`),true);
assert.equal(run(`planImageRows({measureText:s=>({width:s.length*10})},{title:'Pescaria',date:'2026-12-01',place:'Lago',notes:'Lembrar água',tasks:[]}).some(r=>r.text==='Lembrar água')`),true);
assert.equal(run(`db.items[0].qty`),5);
console.log('PASS: 11 additional assertions covering planner migration, normalization, checklist, export text wrapping and inventory preservation.');
// v1.2 regression tests — optional links, guided slots and export filtering
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',notes:'levar água',tasks:[],kitIds:['k','k','<bad>']}])[0].kitIds.join(',')`),'k');
assert.equal(run(`normalizePlans([{id:'p',title:'Pescaria',tasks:[]}])[0].kitIds.length`),0);
assert.equal(run(`slotsFor('Boia').some(s=>s[1].includes('Boia'))`),true);
assert.equal(run(`slotsFor('Fundo').some(s=>s[1].includes('Boia'))`),false);
assert.equal(run(`slotsFor('Isca artificial').some(s=>s[1].includes('Isca artificial'))`),true);
assert.equal(run(`slotIndexes([{id:'r',qty:1},{id:'c',qty:1},{id:'l',qty:1}],slotsFor('Boia')).slice(0,3).join(',')`),'0,1,2');
assert.equal(run(`slotIndexes([{id:'r',qty:1},{id:'r',qty:1}],slotsFor('Boia'))[0]`),0);
assert.equal(run(`planImageRows({measureText:s=>({width:s.length*10})},{title:'Teste',tasks:[{text:'Concluída',group:'Comprar iscas',done:true},{text:'Pendente',group:'Comprar iscas',done:false}]},true).some(r=>r.text?.includes('Concluída'))`),false);
assert.equal(run(`planImageRows({measureText:s=>({width:s.length*10})},{title:'Teste',tasks:[],kitIds:['k']}).some(r=>r.text?.includes('Montagem'))`),true);
assert.equal(run(`planImageRows({measureText:s=>({width:s.length*10})},{title:'Teste',tasks:[],notes:'Lembrete'}).some(r=>r.text==='Lembrete')`),true);
assert.equal(run(`planImageRows({measureText:s=>({width:s.length*10})},{title:'Teste',tasks:[],notes:'Lembrete'}).some(r=>r.text?.includes('0 de 0'))`),false);
assert.equal(run(`categoryIcon('Vara').includes('<svg')`),true);
console.log('PASS: 12 additional assertions covering kit links, guided slots, optional modalities, export filtering and category icons.');

assert.equal(run(`orderedTasks([{text:'a',done:true},{text:'b',done:false},{text:'c',done:false}]).map(t=>t.text).join(',')`),'b,c,a');
assert.equal(run(`orderedTasks([{text:'x',group:'Comprar iscas',done:false}])[0].group`),'Comprar iscas');
run(`db.kits[0].reserved=true;askConfirmation=async()=>false`);assert.equal(await run(`resolveReservations('b',1)`),false);assert.equal(run(`db.kits[0].reserved`),true);
console.log('PASS: 4 additional assertions covering unified checklist and cancellation safety.');
})().catch(e=>{console.error(e);process.exitCode=1});
