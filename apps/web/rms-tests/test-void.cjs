const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const block=h.slice(h.indexOf('function removeTicketQuantity('),h.indexOf('window.addEventListener(\'storage\',e=>{if(e.key===VOID_KDS_KEY)'));
vm.runInNewContext(`const db={},localRead=(k,f)=>db[k]?JSON.parse(db[k]):f,localWrite=(k,v)=>db[k]=JSON.stringify(v),uidPart=()=>String(Math.random()),PB={p:{n:'Riz',st:'cuisine'},b:{n:'Jus',st:'bar'}},T=[],returns=[],prints=[],notices=[],returnOrderStock=(l,n,by)=>returns.push(l.q),enqueuePrint=(...x)=>prints.push(x),notify=(...x)=>notices.push(x),esc=x=>x;`+block+`
const r={no:1,hold:false},x={cid:'c1',no:1,st:'cuisine',status:'New',items:[['p',2,''],['p',1,'sans sel']]},b={cid:'c1',no:1,st:'bar',status:'Preparing',items:[['b',1,'']]};T.push(x,b);
cancelLinePreparation('c1',r,{pid:'p',q:1},'Erreur','Manager');assert.equal(x.items[0][1],1);assert.equal(x.items[1][1],1);assert.equal(returns.length,1);assert.equal(prints.length,1);
cancelLinePreparation('c1',r,{pid:'b',q:1},'Erreur','Manager');assert.equal(b.status,'Cancelled');assert.equal(returns.length,1);
cancelLinePreparation('c1',r,{pid:'p',q:1,note:'sans sel'},'Erreur','Manager');assert.equal(x.items.length,1);assert.equal(x.status,'New');
cancelLinePreparation('c1',r,{pid:'p',q:1},'Erreur','Manager');assert.equal(x.status,'Cancelled');assert.equal(returns.length,3);
cancelLinePreparation('c1',r,{pid:'p',q:1},'Erreur','Manager');assert.equal(prints.length,4);
const fresh={cid:'c1',no:1,st:'cuisine',status:'New',items:[['p',2,''],['p',1,'sans sel']]};T[0]=fresh;applyTicketVoidEvents();assert.equal(fresh.status,'Cancelled');assert.equal(fresh.items.length,0);applyTicketVoidEvents();assert.equal(fresh.items.length,0);
const hold={no:2,hold:true};cancelLinePreparation('c1',hold,{pid:'p',q:1},'Erreur','Manager');assert.equal(prints.length,4);
`,{assert});console.log('PASS void : quantité partielle, notes distinctes, centre indépendant, stock, ticket vide, répétition, propagation et Hold');
