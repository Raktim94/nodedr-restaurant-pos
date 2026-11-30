'use strict';
// Étape 4f-1 — fournisseurs, bons de commande ouverts et réceptions (avec ou sans bon) depuis l'API.
// (base : étape 2 — POS sur données réelles : catalogue, clients, fiches et tickets viennent du serveur ;
// l'envoi, le Hold, le lancement et le statut KDS passent par l'API ; rien de la démonstration n'apparaît.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'../public/rms/index.html'),'utf8');
const main=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const nodes=new Map(),node=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},contains(){return false},querySelector(){return node()},querySelectorAll(){return []},appendChild(){},focus(){},remove(){},style:{},dataset:{},innerHTML:'',textContent:'',value:'',checked:false});
const document={querySelector(s){if(/^#r[kv]\d+$/.test(s)&&!nodes.has(s))return null;if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []},body:node(),createElement:node,addEventListener(){},activeElement:null,title:'',visibilityState:'visible'};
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
 items:[{id:'g1',n:'Poulet frais',u:'kg',stock:-1.5,min:2,cost:300,loc:'Grill'},{id:'g1@Store central',sku:'g1',n:'Poulet frais',u:'kg',stock:12,min:0,cost:300,loc:'Store central'},{id:'g2',n:'Bière blonde',u:'u',stock:40,min:24,cost:110,loc:'Bar'},{id:'g3',n:'Sauce créole',u:'L',stock:3,min:0,cost:15,loc:'Cuisine principale',prepared:true},{id:'f0',n:'Poisson entier',u:'kg',stock:20,min:0,cost:520,loc:'Cour de réception'},{id:'f1',n:'Filet de poisson',u:'kg',stock:2,min:4,cost:800,loc:'Cour de réception'},{id:'f2',n:'Parures',u:'kg',stock:1,min:0,cost:150,loc:'Cour de réception'}],
 recipes:{m1:[['g1',.5]],m2:[['g2',1]],mX:[['inconnu',1]]},
 movements:[{t:'10:00',type:'Consommation',ref:'CMD-4101',it:'Déduction automatique · Poulet grillé',u:'Marie'}],
 deductions:[{t:'10:00',no:4101,p:'Poulet grillé',i:'Poulet frais',q:1,u:'kg',loc:'Grill',v:300}],
 requests:[{id:'rq1',no:'DI-0411',from:'Grill',source:'Store central',ingredientId:'g1',quantity:4,remaining:0,received:0,it:'Poulet frais × 4 kg · Store central → Grill',by:'Rony',byId:'c1',st:'Pending Approval'},
  {id:'rq2',no:'DI-0412',from:'Grill',source:'Store central',ingredientId:'g1',quantity:3,remaining:3,received:0,it:'Poulet frais × 3 kg · Store central → Grill',by:'Rony',byId:'c1',st:'Dispatched'}],
 waste:[{id:'w1',t:'11:00',it:'Poulet frais',q:'0.5 kg',why:'Void CMD-4101 · Problème qualité · Poisson gâté',by:'Marie',loc:'Grill',v:150,alreadyDeducted:true}],
 voidReview:[{id:'v1',no:4101,product:'Poulet grillé',q:1,why:'Problème qualité',by:'Marie',stage:'PREPARING',status:'À vérifier'}],
 notices:[{id:'q-v1',kind:'quality',product:'Poulet grillé',no:4101}],
 rules:{m1:'recipe',m2:'direct'},
 transformations:[{id:'x1',code:'t1',n:'Poisson entier → filets',src:'f0',outs:[['f1',.55,.85],['f2',.25,.15]],last:.79,loc:'Cour de réception',maxH:12,rh:9,tol:3,tolChecked:false},{id:'xX',code:'t9',n:'Inconnu',src:'zz',outs:[['f1',1,1]],last:1,loc:'Bar',maxH:1,rh:0,tol:3,tolChecked:false}],
 transformPending:[{id:'run1',no:'TR-0034',xid:'x1',q:5,am:[2.2,1],by:'Rony Louis',t:'30/11 08:00',mot:'Poisson abîmé',recipe:{id:'x1',code:'t1',n:'Poisson entier → filets',src:'f0',outs:[['f1',.55,.85],['f2',.25,.15]],last:.79,loc:'Cour de réception',maxH:12,rh:9,tol:3,tolChecked:false}}],
 transformLog:[{id:'run0',no:'TR-0033',t:'29/11 16:10',q:10,by:'Rony · validé Judith',mot:'',recipe:{id:'x1',code:'t1',n:'Poisson entier → filets',src:'f0',outs:[['f1',.55,.85],['f2',.25,.15]],last:.79,loc:'Cour de réception',maxH:12,rh:9,tol:3,tolChecked:false},lot:{source:{id:'f0',name:'Poisson entier',unit:'kg',quantity:10,unitCost:520},outputs:[{id:'f1',name:'Filet de poisson',unit:'kg',q:5.5,value:4420,unitCost:803.64,costAfter:803.64},{id:'f2',name:'Parures',unit:'kg',q:2.4,value:780,unitCost:325,costAfter:325}],total:5200,real:.79,standard:.8,gap:-1,gapUnit:'pts',loss:2.1}}],
 yieldNotices:[{id:'y-run9',kind:'yield',no:'TR-0032',name:'Poisson entier → filets'}],
 suppliers:[{id:'sA',n:'Brana Test',cat:'Boissons',cur:'HTG',terms:'15 jours',rate:4.8,lead:3,due:0,alert:'Écart de prix · BR-0212'}],
 purchaseOrders:[{id:'poA',no:'PO-0001',sup:'sA',it:[['g2',240,115,115]],accepted:[100],st:'Réception partielle',eta:'30/11'}],
 receptions:[{id:'rcA',no:'BR-0212',sup:'sA',po:'',t:'30/11 09:00',lines:[['g2',10,130,'L1','15/12']],inv:'—',st:'Écart de prix'}],
 priceNotices:[{id:'p-rcA',kind:'price',no:'BR-0212',supplier:'Brana Test',items:['Bière blonde']}],
 preparations:[{id:'g3',n:'Sauce créole',u:'L',plan:12,done:4,used:1,waste:0,exp:'02/12',ing:[['g1',.05]]},{id:'gX',n:'Inconnue',u:'L',plan:1,done:0,used:0,waste:0,exp:'—',ing:[['g1',1]]}],
 prodlog:[{no:'PR-0001',t:'29/11/2026 09:00',name:'Sauce créole',quantity:4,unit:'L',total:60,unitCost:15,expiry:'02/12',inputs:[{id:'g1',name:'Poulet frais',quantity:.2,unit:'kg',unitCost:300,value:60}],actor:'Rony'}]};
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'OWNER',permissions:['orders.create','inventory.manage']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false,stockAlerts:[{kind:'SHORT',item:'Poulet frais',place:'Grill'}]});
 if(url.startsWith('/api/v1/cormier/pos/stock/requests/'))return reply(201,{status:'Approved'});
 if(url.startsWith('/api/v1/cormier/pos/stock/requests'))return reply(201,{id:'rq9',no:'DI-0420'});
 if(url.startsWith('/api/v1/cormier/pos/stock/receptions'))return reply(201,{id:'rcB',no:'BR-0213',status:'À rapprocher'});
 if(url.startsWith('/api/v1/cormier/pos/stock/transformation-runs/run1/validate')){const b=JSON.parse(init.body);return b.approval?reply(201,{no:'TR-0034',real:.64,gap:-16}):reply(403,{code:'APPROVAL_REQUIRED',message:'x'})}
 if(url.startsWith('/api/v1/cormier/pos/stock/transformation-runs/run1/reject'))return reply(201,{no:'TR-0034'});
 if(url.startsWith('/api/v1/cormier/pos/stock/transformations/x1/runs'))return reply(201,{id:'run2',no:'TR-0035'});
 if(url.startsWith('/api/v1/cormier/pos/stock/transformations/x1/settings'))return reply(201,{id:'x1'});
 if(url.startsWith('/api/v1/cormier/pos/stock/foodcost')){const per=url.match(/period=(\w+)/)[1];return reply(200,{period:per,departments:[
  {name:'Grill',beverage:false,sales:40000,theoretical:11600,real:13240,theoreticalPct:29,realPct:33.1,courtesy:500,waste:300,countGap:840},
  {name:'Bar',beverage:true,sales:20000,theoretical:4400,real:4500,theoreticalPct:22,realPct:22.5,courtesy:0,waste:0,countGap:100}],
  variances:[{name:'Poulet frais',place:'Grill',unit:'kg',theoretical:41.3,real:45.5,value:1302}],
  total:{sales:60000,theoretical:16000,real:17740,theoreticalPct:26.67,realPct:29.57,courtesy:500,waste:300}})}
 if(url.startsWith('/api/v1/cormier/pos/stock/rules/'))return reply(201,{});
 if(url.startsWith('/api/v1/cormier/pos/stock/production'))return reply(201,{id:'l2',no:'PR-0002',total:30});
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
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,liveFixSubmit,liveStoreSubmit,PRODLOG,TRANS,TPEND,TLOG,SUP,PO,RECV,PIPE,liveDlc,COUNT,NOTIF,REQ,WASTE,VOID_REVIEW,setCntLoc:v=>{cntLoc=v},V,INV,IB,R,MOV,DED,PREP,TRANS,RECV,PO,SUP,STOCK_PLACES,setInvTab:v=>{invTab=v},submit:f=>document.__submit?.(f),setPay:v=>{pay=v},P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick(20);
 const tz={innerHTML:'',appendChild(c){this.innerHTML+=c.innerHTML}};nodes.set('#toasts',tz);
 const posts=()=>calls.filter(c=>c.method==='POST');
 assert.equal(d.SUP.length,1);assert.equal(d.PO.length,1);assert.equal(d.RECV.length,1);
 assert.equal(JSON.stringify(d.PIPE),JSON.stringify([['Demandes',0],['Cotations',0],['Bons de commande',0],['À réceptionner',1],['Factures à rapprocher',1]]));
 assert.ok(d.NOTIF.some(n=>n.h.includes('Écart de prix')&&n.h.includes('Brana Test')));
 d.setInvTab('recv');const html=d.V.inventory()+d.V.procurement()+d.V.suppliers();
 assert.ok(html.includes('BR-0212')&&html.includes('PO-0001')&&html.includes('Brana Test')&&html.includes('lot L1'));
 assert.ok(!/Boucherie du Nord|Pêcheurs de Labadie|BC-0322|Données fictives/.test(html),'aucune donnée de démonstration');
 // Dates limites JJ/MM.
 assert.equal(d.liveDlc(''),'');assert.equal(d.liveDlc('31/02'),false);assert.equal(d.liveDlc('xx'),false);assert.match(d.liveDlc('15/12'),/^\d{4}-12-15$/);
 // Réception sans bon.
 for(const k of [0,1,2])for(const f of ['ri','rq','rp','rl','rd'])nodes.set('#'+f+k,{value:''});
 nodes.set('#rs',{value:'sA'});nodes.set('#rpo',{value:''});nodes.set('#rinv',{value:'F-77'});
 nodes.set('#ri0',{value:'g2'});nodes.set('#rq0',{value:'24'});nodes.set('#rp0',{value:'115'});nodes.set('#rl0',{value:'L2'});nodes.set('#rd0',{value:'20/12'});
 await d.liveStoreSubmit({id:'fnr',dataset:{}});await tick();
 let p=posts().at(-1);assert.ok(p.url.includes('/stock/receptions'));
 assert.equal(p.body.supplierId,'sA');assert.equal(p.body.invoiceNo,'F-77');
 assert.deepEqual({...p.body.lines[0],expiry:undefined},{ingredientId:'g2',delivered:24,rejected:0,unitCost:115,lot:'L2',expiry:undefined});
 assert.ok(toasts().includes('BR-0213'));
 // Réception d'un bon : livré, refusé.
 nodes.set('#rd0',{value:'120'});nodes.set('#rr0',{value:'4'});
 await d.liveStoreSubmit({id:'frc',dataset:{v:'0'}});await tick();
 p=posts().at(-1);assert.deepEqual({...p.body,clientRequestId:undefined},{clientRequestId:undefined,supplierId:'sA',purchaseOrderId:'poA',lines:[{ingredientId:'g2',delivered:120,rejected:4}]});
 console.log('PASS étape 4f-1 : fournisseurs, bons de commande et réceptions (avec ou sans bon) par l’API');
})().catch(e=>{console.error(e);process.exit(1)});
