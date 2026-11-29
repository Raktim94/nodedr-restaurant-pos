'use strict';
// Étape 3a — caisse : état, ouverture, mouvements et fermeture par le serveur.
// (base : étape 2 — POS sur données réelles : catalogue, clients, fiches et tickets viennent du serveur ;
// l'envoi, le Hold, le lancement et le statut KDS passent par l'API ; rien de la démonstration n'apparaît.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'../public/rms/index.html'),'utf8');
const main=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const nodes=new Map(),node=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},contains(){return false},querySelector(){return node()},querySelectorAll(){return []},appendChild(){},focus(){},remove(){},style:{},dataset:{},innerHTML:'',textContent:'',value:'',checked:false});
const document={querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []},body:node(),createElement:node,addEventListener(){},activeElement:null,title:'',visibilityState:'visible'};
const calls=[];
const reply=(status,body)=>Promise.resolve({ok:status<300,status,json:()=>Promise.resolve(body)});
const round=(no,hold,items)=>({id:'r'+no,no,t:'10:00',srv:'Marie',hold,routed:!hold,orderedAt:'2026-11-29T15:00:00Z',items});
let boot={rates:{usd:130,service:.05,tca:.1},stations:{cuisine:'Cuisine principale',bar:'Bar'},zones:['Plage','Terrasse'],
 menu:[{id:'m1',n:'Poulet grillé',fam:'Restaurant',cat:'Poulet',sub:'Le poulet',p:1000,st:'cuisine',a:'chicken'},{id:'m2',n:'Prestige',fam:'Bar',cat:'Bières',sub:'Bières',p:300,st:'bar',a:'beer'}],
 customers:[{id:'k1',code:'CL-00001',name:'Client Test',phone:'',type:'passage',zone:'Plage',room:'',idm:['Passeport','••••1234'],idMasked:true,limit:0,bal:0}],
 accounts:{k1:{orderId:'o1',opened:'10:00',srv:'Marie',otype:'dine',rounds:[round(4101,false,[{lineId:'l1',pid:'m1',q:2,unitPrice:1000}]),round(4102,true,[{lineId:'r4102:0',pid:'m2',q:1,unitPrice:300}])],cart:[],pays:[],disc:null,ex:null,tip:0,tt:{s:2000,comp:0,disc:0,net:2000,sc:100,tx:210,tip:0,tot:2310,paid:0,due:2310}}},
 cash:{id:'cs1',open:true,cashierId:'w1',by:'Marie',at:'07:00',float:{HTG:5000,USD:100},moves:[{t:'08:00',cur:'HTG',amt:-500,why:'Achat',by:'Marie'}]},paylog:[{t:'09:00',c:'Client Test',m:'Cash USD',cur:'USD',amt:20,htg:2600,by:'Marie'}],
 tickets:[{id:'t1',cid:'k1',no:4101,add:false,st:'cuisine',items:[['m1',2,'',null,'2026-11-29T15:00:00Z','l1']],status:'New',at:Date.now(),srv:'Marie',ot:'dine',orderedAt:'2026-11-29T15:00:00Z',generalNote:''}]};
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'WAITER',permissions:['orders.create']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/rounds/r4102/launch?branchId=b1'))return reply(201,{id:'r4102',no:4102,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/tickets/t1/status?branchId=b1'))return reply(201,{});
 if(url.startsWith('/api/v1/cormier/pos/customers?branchId=b1'))return reply(201,{id:'k2',code:'CL-00002'});
 if(url.startsWith('/api/v1/cormier/pos/cash/close'))return reply(JSON.parse(init.body).countedHtg===4500?201:403,JSON.parse(init.body).countedHtg===4500?{z:{variance:{HTG:0,USD:0}}}:{code:'CASH_VARIANCE_APPROVAL',message:'x'});
 if(url.startsWith('/api/v1/cormier/pos/cash/'))return reply(201,{ok:true});
 return reply(404,{message:'not found '+url})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,CASH,PAYLOG,cashIn,liveCashSubmit,P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick();
 assert.equal(d.CASH.open,true);assert.equal(d.CASH.cashierId,'w1');
 assert.equal(d.PAYLOG.length,1,'journal des paiements de la session (serveur)');
 assert.equal(d.cashIn('HTG'),4500);assert.equal(d.cashIn('USD'),120);
 assert.ok(!JSON.stringify([...data.values()]).includes('cs1'),'caisse absente du stockage local');
 // Fermeture avec écart sans responsable : refus, message clair.
 nodes.set('#kh',{value:'4300'});nodes.set('#ku',{value:'120'});nodes.set('#kr',{value:'Erreur de rendu'});
 await d.liveCashSubmit({id:'fcl'});await tick();
 assert.equal(calls.filter(c=>c.url.includes('/cash/close')).length,1);assert.equal(d.CASH.open,true,'caisse toujours ouverte après refus');
 // Fermeture exacte.
 nodes.set('#kh',{value:'4500'});nodes.set('#kr',{value:''});
 await d.liveCashSubmit({id:'fcl'});await tick();
 const cl=calls.filter(c=>c.url.includes('/cash/close'));
 assert.deepEqual(cl.at(-1).body,{countedHtg:4500,countedUsd:120});
 // Ouverture / assignation.
 nodes.set('#asu',{value:'c9'});nodes.set('#ash',{value:'3000'});nodes.set('#asd',{value:'50'});
 await d.liveCashSubmit({id:'fas'});await tick();
 assert.deepEqual(calls.find(c=>c.url.includes('/cash/open')).body,{cashierId:'c9',floatHtg:3000,floatUsd:50});
 // Sortie d'espèces.
 nodes.set('#mvt',{value:'out'});nodes.set('#mvc',{value:'HTG'});nodes.set('#mva',{value:'200'});nodes.set('#mvr',{value:'Glace'});
 await d.liveCashSubmit({id:'fmv'});await tick();
 assert.deepEqual(calls.find(c=>c.url.includes('/cash/move')).body,{kind:'out',currency:'HTG',amount:200,reason:'Glace'});
 console.log('PASS étape 3a : caisse du serveur (fonds, journal, attendu), écart validé par un responsable, ouverture et mouvements par l’API');
})().catch(e=>{console.error(e);process.exit(1)});
