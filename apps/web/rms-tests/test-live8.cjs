'use strict';
// Étape 4a — stock par emplacement, mouvements, déductions et fiches techniques depuis l'API ; alertes à l'envoi ;
// aucune donnée de démonstration de stock affichée ; écritures de stock « pas encore reliées ».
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
 closed:[{id:'F-RMS-2001',cid:'k9',name:'Ancien',room:'',t:'09:00',srv:'Marie',zone:'',tot:2310,tt:{s:2000,disc:0,sc:100,tx:210,tot:2310},ex:null,tip:0,printed:0,pays:[],lines:[],ref:null}],
 tickets:[{id:'t1',cid:'k1',no:4101,add:false,st:'cuisine',items:[['m1',2,'',null,'2026-11-29T15:00:00Z','l1']],status:'New',at:Date.now(),srv:'Marie',ot:'dine',orderedAt:'2026-11-29T15:00:00Z',generalNote:''}]};
const stock={places:['Store central','Cuisine principale','Bar','Grill'],cost:true,
 items:[{id:'g1',n:'Poulet frais',u:'kg',stock:-1.5,min:2,cost:300,loc:'Grill'},{id:'g1@Store central',sku:'g1',n:'Poulet frais',u:'kg',stock:12,min:0,cost:300,loc:'Store central'},{id:'g2',n:'Bière blonde',u:'u',stock:40,min:24,cost:110,loc:'Bar'}],
 recipes:{m1:[['g1',.5]],m2:[['g2',1]],mX:[['inconnu',1]]},
 movements:[{t:'10:00',type:'Consommation',ref:'CMD-4101',it:'Déduction automatique · Poulet grillé',u:'Marie'}],
 deductions:[{t:'10:00',no:4101,p:'Poulet grillé',i:'Poulet frais',q:1,u:'kg',loc:'Grill',v:300}]};
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'OWNER',permissions:['orders.create','inventory.manage']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false,stockAlerts:[{kind:'SHORT',item:'Poulet frais',place:'Grill'}]});
 if(url.startsWith('/api/v1/cormier/pos/stock?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(stock)));
 if(url.startsWith('/api/v1/cormier/pos/rounds/r4102/launch?branchId=b1'))return reply(201,{id:'r4102',no:4102,hold:false});
 if(url.startsWith('/api/v1/cormier/pos/tickets/t1/status?branchId=b1'))return reply(201,{});
 if(url.startsWith('/api/v1/cormier/pos/customers?branchId=b1'))return reply(201,{id:'k2',code:'CL-00002'});
 if(url.startsWith('/api/v1/cormier/pos/void')){const b=JSON.parse(init.body);return b.approval?reply(201,{voided:[]}):reply(403,{code:'APPROVAL_REQUIRED',message:'x'})}
 if(url.startsWith('/api/v1/cormier/pos/approvals?'))return reply(init.method==='POST'?201:200,init.method==='POST'?{id:'ap1',status:'pending'}:[]);
 if(url.startsWith('/api/v1/cormier/pos/comp')){const b=JSON.parse(init.body);return b.approval?reply(201,{offered:1}):reply(403,{code:'APPROVAL_REQUIRED',message:'x'})}
 if(url.startsWith('/api/v1/cormier/pos/refunds')){const b=JSON.parse(init.body);return b.approval?reply(201,{creditNoteNo:'AV-0001'}):reply(403,{code:'APPROVAL_REQUIRED',message:'x'})}
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/payments'))return reply(201,{closed:false,tt:{due:1155}});
 if(url.startsWith('/api/v1/cormier/pos/transfer'))return reply(201,{moved:2,whole:true});
 if(url.startsWith('/api/v1/cormier/pos/asi/sync'))return reply(200,{configured:false,syncedAt:null,error:null,currency:'USD',rate:130,rooms:[],alerts:[]});
 return reply(404,{message:'not found '+url})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,liveFixSubmit,V,INV,IB,R,MOV,DED,PREP,TRANS,RECV,PO,SUP,STOCK_PLACES,setInvTab:v=>{invTab=v},submit:f=>document.__submit?.(f),setPay:v=>{pay=v},P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick(20);
 const tz={innerHTML:'',appendChild(c){this.innerHTML+=c.innerHTML}};nodes.set('#toasts',tz);
 // Données de stock du serveur, rien de la démonstration.
 assert.equal(JSON.stringify(d.INV.map(i=>i.id)),JSON.stringify(['g1','g1@Store central','g2']));
 assert.equal(Object.keys(d.R).sort().join(),'m1,m2','fiche avec ingrédient inconnu écartée');
 assert.equal(d.MOV.length,1);assert.equal(d.DED.length,1);
 for(const a of [d.PREP,d.TRANS,d.RECV,d.PO,d.SUP])assert.equal(a.length,0);
 assert.equal(d.STOCK_PLACES.join('|'),'Store central|Cuisine principale|Bar|Grill');
 // Chaque écran de stock s'affiche sans données de démonstration.
 const html=[];
 for(const t of ['stock','mov','ded','totr','trans','recv','count']){d.setInvTab(t);html.push(d.V.inventory())}
 for(const v of ['recipes','production','foodcost','procurement','suppliers'])html.push(d.V[v]());
 const all=html.join('');
 assert.ok(all.includes('Poulet frais')&&all.includes('Bière blonde'));
 assert.ok(!/Poisson entier|Barbancourt|Langouste|Sauce créole/.test(all),'aucun article de démonstration');
 assert.ok(all.includes('CMD-4101'));
 // Envoi : alerte de stock affichée, le service n'est pas bloqué.
 d.setSel('k1');d.A.k1.cart=[['m1',1,'']];await d.ACT.send();await tick();
 assert.ok(toasts().includes('Stock à vérifier')&&toasts().includes('Poulet frais'));
 // Synchro ASI : un appel au serveur Cormier, pas à SQL, et rien si ce n'est pas configuré.
 const n=calls.length;d.ACT.pmssync?.();await tick();
 assert.equal(calls.length,n+2,'synchro puis relecture du cache');
 assert.ok(calls[n].url.includes('/asi/sync')&&calls[n].method==='POST');
 assert.ok(toasts().includes('pas configuré'));
 console.log('PASS étape 4a : stock, mouvements, déductions et fiches du serveur ; alerte à l’envoi ; écritures de stock non reliées');
})().catch(e=>{console.error(e);process.exit(1)});
