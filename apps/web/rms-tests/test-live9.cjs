'use strict';
// Étape 4b — demandes internes (approuver, préparer, expédier, réceptionner, rejeter), pertes, comptage approuvé,
// sort des articles annulés après préparation, avis « Contrôler le lot » ; écritures envoyées à l'API.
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
 deductions:[{t:'10:00',no:4101,p:'Poulet grillé',i:'Poulet frais',q:1,u:'kg',loc:'Grill',v:300}],
 requests:[{id:'rq1',no:'DI-0411',from:'Grill',source:'Store central',ingredientId:'g1',quantity:4,remaining:0,received:0,it:'Poulet frais × 4 kg · Store central → Grill',by:'Rony',byId:'c1',st:'Pending Approval'},
  {id:'rq2',no:'DI-0412',from:'Grill',source:'Store central',ingredientId:'g1',quantity:3,remaining:3,received:0,it:'Poulet frais × 3 kg · Store central → Grill',by:'Rony',byId:'c1',st:'Dispatched'}],
 waste:[{id:'w1',t:'11:00',it:'Poulet frais',q:'0.5 kg',why:'Void CMD-4101 · Problème qualité · Poisson gâté',by:'Marie',loc:'Grill',v:150,alreadyDeducted:true}],
 voidReview:[{id:'v1',no:4101,product:'Poulet grillé',q:1,why:'Problème qualité',by:'Marie',stage:'PREPARING',status:'À vérifier'}],
 notices:[{id:'q-v1',kind:'quality',product:'Poulet grillé',no:4101}]};
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'OWNER',permissions:['orders.create','inventory.manage']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false,stockAlerts:[{kind:'SHORT',item:'Poulet frais',place:'Grill'}]});
 if(url.startsWith('/api/v1/cormier/pos/stock/requests/'))return reply(201,{status:'Approved'});
 if(url.startsWith('/api/v1/cormier/pos/stock/requests'))return reply(201,{id:'rq9',no:'DI-0420'});
 if(url.startsWith('/api/v1/cormier/pos/stock/waste'))return reply(201,{id:'w9'});
 if(url.startsWith('/api/v1/cormier/pos/voids/v1/review'))return reply(201,{id:'v1'});
 if(url.startsWith('/api/v1/cormier/pos/stock/counts')){const b=JSON.parse(init.body);return b.approval?reply(201,{no:'INV-0113'}):reply(403,{code:'APPROVAL_REQUIRED',message:'x'})}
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
 return reply(404,{message:'not found '+url})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,liveFixSubmit,liveStoreSubmit,COUNT,NOTIF,REQ,WASTE,VOID_REVIEW,setCntLoc:v=>{cntLoc=v},V,INV,IB,R,MOV,DED,PREP,TRANS,RECV,PO,SUP,STOCK_PLACES,setInvTab:v=>{invTab=v},submit:f=>document.__submit?.(f),setPay:v=>{pay=v},P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick(20);
 const tz={innerHTML:'',appendChild(c){this.innerHTML+=c.innerHTML}};nodes.set('#toasts',tz);
 const posts=()=>calls.filter(c=>c.method==='POST');
 assert.equal(d.REQ.length,2);assert.equal(d.WASTE.length,1);assert.equal(d.VOID_REVIEW.length,1);
 assert.ok(d.NOTIF.some(n=>n.h.includes('Contrôler le lot')&&n.h.includes('Poulet grillé')),'avis contrôle du lot');
 const prod=d.V.production();assert.ok(!prod.includes('NaN')&&prod.includes('Problème qualité')&&prod.includes('Perte confirmée'));
 // Demande : approuver, réceptionner 2 sur 3, rejeter.
 await d.ACT.req(0);await tick();
 let p=posts().at(-1);assert.ok(p.url.includes('/stock/requests/rq1'));assert.deepEqual(p.body,{action:'approve'});
 await d.ACT.req(1,null,'2');await tick();
 p=posts().at(-1);assert.ok(p.url.includes('/stock/requests/rq2'));assert.deepEqual(p.body,{action:'receive',quantity:2});
 await d.ACT.rej(0,null,'Pas besoin');await tick();
 assert.deepEqual(posts().at(-1).body,{action:'reject',reason:'Pas besoin'});
 // Nouvelle demande depuis le store vers le Grill.
 nodes.set('#ri',{value:'g1@Store central'});nodes.set('#rq',{value:'3'});nodes.set('#rf',{value:'Grill'});
 await d.liveStoreSubmit({id:'fr',dataset:{}});await tick();
 p=posts().at(-1);assert.ok(p.url.includes('/stock/requests?'));
 assert.deepEqual({...p.body,clientRequestId:undefined},{clientRequestId:undefined,ingredientId:'g1',fromPlace:'Store central',toPlace:'Grill',quantity:3});
 // Perte déclarée au Bar.
 nodes.set('#wi',{value:'g2'});nodes.set('#wq',{value:'1'});nodes.set('#ww',{value:'Casse'});
 await d.liveStoreSubmit({id:'fw',dataset:{}});await tick();
 p=posts().at(-1);assert.ok(p.url.includes('/stock/waste'));assert.equal(p.body.place,'Bar');assert.equal(p.body.ingredientId,'g2');assert.equal(p.body.reason,'Casse');
 // Sort physique d'un article annulé.
 await d.ACT.voidreview('v1|waste',null,'Poisson gâté');await tick();
 p=posts().at(-1);assert.ok(p.url.includes('/voids/v1/review'));assert.deepEqual(p.body,{decision:'waste',reason:'Poisson gâté'});
 // Comptage du Bar : refus sans responsable, puis PIN.
 d.setCntLoc('Bar');d.COUNT.g2=38;
 await d.ACT.cntok();await tick();
 nodes.set('#apusr',{value:'m9'});nodes.set('#apin',{value:'4321'});
 await d.liveFixSubmit({id:'fliveappr'},'pin');await tick();
 const cnt=calls.filter(c=>c.url.includes('/stock/counts'));
 assert.equal(cnt.length,2);assert.equal(cnt[0].body.clientRequestId,cnt[1].body.clientRequestId);
 assert.deepEqual({...cnt[1].body,clientRequestId:undefined},{clientRequestId:undefined,place:'Bar',lines:[{ingredientId:'g2',counted:38}],approval:{approverId:'m9',pin:'4321'}});
 assert.equal(Object.keys(d.COUNT).length,0);assert.ok(toasts().includes('INV-0113'));
 console.log('PASS étape 4b : demandes internes, pertes, comptage approuvé et sort des annulations par l’API ; avis contrôle du lot');
})().catch(e=>{console.error(e);process.exit(1)});
