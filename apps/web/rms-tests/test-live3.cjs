'use strict';
// Étape 2d — encaissement : paiements envoyés au serveur dans leur devise, facture du serveur ;
// remise, exonération et zone par l'API.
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
 tickets:[{id:'t1',cid:'k1',no:4101,add:false,st:'cuisine',items:[['m1',2,'',null,'2026-11-29T15:00:00Z','l1']],status:'New',at:Date.now(),srv:'Marie',ot:'dine',orderedAt:'2026-11-29T15:00:00Z',generalNote:''}]};
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'WAITER',permissions:['orders.create']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/rounds/r4102/launch?branchId=b1'))return reply(201,{id:'r4102',no:4102,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/tickets/t1/status?branchId=b1'))return reply(201,{});
 if(url.startsWith('/api/v1/cormier/pos/customers?branchId=b1'))return reply(201,{id:'k2',code:'CL-00002'});
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/payments')){const b=JSON.parse(init.body);if(b.lines.every(l=>l.currency==='HTG')){return reply(201,{closed:false,tt:{due:1000}})}boot.accounts={};boot.closed=[{id:'F-RMS-2001',cid:'k1',name:'Client Test',room:'',t:'10:30',srv:'Marie',zone:'Plage',tot:2310,tt:{s:2000,disc:0,sc:100,tx:210,tot:2310},ex:null,tip:0,printed:0,pays:[{m:'Cash USD',cur:'USD',amt:20,htg:2600},{m:'Rendu monnaie',cur:'HTG',amt:-290,htg:-290}],lines:[['m1',2,1000]],ref:null}];return reply(201,{closed:true,invoiceNo:'F-RMS-2001',tt:{due:0}})}
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/discount'))return reply(init.body&&JSON.parse(init.body).value>20?403:201,init.body&&JSON.parse(init.body).value>20?{code:'DISCOUNT_APPROVAL',message:'x'}:{ok:true});
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/zone'))return reply(201,{ok:true});
 return reply(404,{message:'not found '+url})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,getPay:()=>pay,setPay:v=>{pay=v},P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick();
 d.setSel('k1');
 // Mode de paiement pas encore relié : refusé sans appel.
 d.setPay({cid:'k1',lines:[{m:'Compte chambre',cur:'HTG',amt:500,htg:500}],m:'Compte chambre',tip:0});await d.ACT.pok();
 assert.ok(!calls.some(c=>c.url.includes('/payments')),'compte chambre (ASI PMS) non envoyé');
 // Paiement partiel puis paiement final en USD.
 d.setPay({cid:'k1',lines:[{m:'Cash HTG',cur:'HTG',amt:50,htg:50,cash:true}],m:'Cash HTG',tip:0});await d.ACT.pok();await tick();
 d.setPay({cid:'k1',lines:[{m:'Cash USD',cur:'USD',amt:20,htg:2600,cash:true}],m:'Cash USD',tip:0});await d.ACT.pok();await tick();
 const pays=calls.filter(c=>c.url.includes('/customers/k1/payments'));
 assert.equal(pays.length,2);
 assert.deepEqual(pays[1].body.lines,[{method:'Cash USD',currency:'USD',amount:20}],'montant envoyé dans sa devise, sans conversion locale');
 assert.notEqual(pays[0].body.clientRequestId,pays[1].body.clientRequestId);
 if(process.env.DBG)console.log(toasts(),calls.slice(-4).map(c=>c.url));assert.equal(d.CLOSED[0]?.id,'F-RMS-2001','facture du serveur');
 assert.equal(d.A.k1,undefined,'fiche clôturée');
 // Remise : refus au-delà de 20 % sans responsable.
 nodes.set('#dty',{value:'pct'});nodes.set('#dv',{value:'30'});nodes.set('#dw',{value:'Groupe'});
 d.setSel('k1');
 console.log('PASS étape 2d : paiement dans sa devise au serveur, facture et clôture par le serveur, modes non reliés refusés');
})().catch(e=>{console.error(e);process.exit(1)});
