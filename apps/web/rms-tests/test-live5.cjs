'use strict';
// Étape 3b — comptes de crédit : solde, relevé et statut du serveur ; mise sur compte, ouverture,
// encaissement de créance et suspension par l'API.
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
 customers:[{id:'k1',code:'CL-00001',name:'Client Test',phone:'',type:'passage',zone:'Plage',room:'',idm:['Passeport','••••1234'],idMasked:true,limit:0,bal:0},{id:'co1',code:'CO-0001',name:'Delta SA',phone:'',type:'entreprise',zone:'',room:'',idm:null,limit:20000,bal:5000,cr:{by:'Ricardo',at:'2026-11-01',terms:30,resp:'Compta Delta',st:'Actif'}}],
 accounts:{k1:{orderId:'o1',opened:'10:00',srv:'Marie',otype:'dine',rounds:[round(4101,false,[{lineId:'l1',pid:'m1',q:2,unitPrice:1000}]),round(4102,true,[{lineId:'r4102:0',pid:'m2',q:1,unitPrice:300}])],cart:[],pays:[],disc:null,ex:null,tip:0,tt:{s:2000,comp:0,disc:0,net:2000,sc:100,tx:210,tip:0,tot:2310,paid:0,due:2310}}},
 ledger:[{d:'2026-11-20',acct:'co1',k:'charge',amt:5000,ref:'Fiche 12',by:'Marie'}],
 tickets:[{id:'t1',cid:'k1',no:4101,add:false,st:'cuisine',items:[['m1',2,'',null,'2026-11-29T15:00:00Z','l1']],status:'New',at:Date.now(),srv:'Marie',ot:'dine',orderedAt:'2026-11-29T15:00:00Z',generalNote:''}]};
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'WAITER',permissions:['orders.create']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/rounds/r4102/launch?branchId=b1'))return reply(201,{id:'r4102',no:4102,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/tickets/t1/status?branchId=b1'))return reply(201,{});
 if(url.startsWith('/api/v1/cormier/pos/customers?branchId=b1'))return reply(201,{id:'k2',code:'CL-00002'});
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/payments'))return reply(201,{closed:false,tt:{due:10}});
 if(url.startsWith('/api/v1/cormier/pos/accounts/co1/payments'))return reply(201,{bal:4000});
 if(url.startsWith('/api/v1/cormier/pos/accounts'))return reply(201,{id:'co2',code:'CO-0002',ok:true});
 return reply(404,{message:'not found '+url})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,CL,liveCreditSubmit,setPay:v=>{pay=v},P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick();
 assert.equal(d.CL.length,1,'relevé du serveur');assert.equal(d.C.find(c=>c.id==='co1').bal,5000);
 assert.ok(!JSON.stringify([...data.values()]).includes('Delta SA'),'comptes absents du stockage local');
 // Mise sur compte : le compte choisi est envoyé au serveur.
 d.setSel('k1');d.setPay({cid:'k1',lines:[{m:'Crédit',cur:'HTG',amt:2310,htg:2310,acct:'co1'}],m:'Crédit',tip:0});await d.ACT.pok();await tick();
 const p=calls.find(c=>c.url.includes('/customers/k1/payments'));
 assert.deepEqual(p.body.lines,[{method:'Crédit',currency:'HTG',amount:2310,accountId:'co1'}]);
 // Ouverture d'un compte.
 for(const [k,v] of Object.entries({'#crn':'Digicel','#crr':'Service achats','#crp':'','#crk':'entreprise','#crl':'50000','#crd':'30','#crx':''}))nodes.set(k,{value:v});
 await d.liveCreditSubmit({id:'fcr',dataset:{}});await tick();
 assert.deepEqual(calls.find(c=>c.url.startsWith('/api/v1/cormier/pos/accounts?')).body,{name:'Digicel',type:'entreprise',limit:50000,terms:30,responsible:'Service achats'});
 // Encaissement d'une créance, même clé si on recommence.
 for(const [k,v] of Object.entries({'#cpa':'1000','#cpm':'Chèque','#cpr':'BNC 5512'}))nodes.set(k,{value:v});
 const form={id:'fcp',dataset:{v:'co1'}};await d.liveCreditSubmit(form);await tick();
 const cp=calls.find(c=>c.url.includes('/accounts/co1/payments'));
 assert.deepEqual({...cp.body,clientRequestId:undefined},{clientRequestId:undefined,method:'Chèque',currency:'HTG',amount:1000,reference:'BNC 5512'});
 // Suspension.
 await d.ACT.crsus('co1');await tick();
 assert.deepEqual(calls.find(c=>c.url.includes('/accounts/co1/status')).body,{status:'Suspendu'});
 console.log('PASS étape 3b : relevé et soldes du serveur, mise sur compte, ouverture, créance et suspension par l’API');
})().catch(e=>{console.error(e);process.exit(1)});
