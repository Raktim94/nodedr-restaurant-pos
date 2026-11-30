'use strict';
// Étape 3d — partage de l'addition, courtoisie sur une ligne (approuvée), remboursement / avoir (approuvé).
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
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body?JSON.parse(init.body):undefined});
 if(url==='/api/v1/auth/me')return reply(200,{user:{id:'w1',name:'Marie',roleName:'WAITER',permissions:['orders.create']}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse',serial:'S1',branchId:'b1'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'}]});
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,JSON.parse(JSON.stringify(boot)));
 if(url.startsWith('/api/v1/cormier/pos/customers/k1/rounds?branchId=b1'))return reply(201,{id:'r4103',no:4103,hold:false});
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
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,liveFixSubmit,setPay:v=>{pay=v},P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick();
 d.setSel('k1');
 // Partage : une part payée comme un paiement partiel normal.
 d.setPay({cid:'k1',lines:[{m:'Carte bancaire',cur:'HTG',amt:1155,htg:1155,ref:'P1'}],m:'Carte bancaire',tip:0,target:1155,part:'Part 1/2'});await d.ACT.pok();await tick();
 assert.deepEqual(calls.find(c=>c.url.includes('/customers/k1/payments')).body.lines,[{method:'Carte bancaire',currency:'HTG',amount:1155,reference:'P1'}]);
 // Courtoisie sur une ligne : refus sans autorisation, puis PIN.
 nodes.set('#lq',{value:'1'});nodes.set('#lw',{value:'Anniversaire'});
 await d.liveFixSubmit({id:'fl',dataset:{v:'4101:0'}},'comp');await tick();
 nodes.set('#apusr',{value:'m9'});nodes.set('#apin',{value:'4321'});
 await d.liveFixSubmit({id:'fliveappr'},'pin');await tick();
 const comp=calls.filter(c=>c.url.includes('/pos/comp'));
 assert.equal(comp.length,2);assert.deepEqual(comp[1].body,{target:{lineId:'l1',qty:1},reason:'Anniversaire',approval:{approverId:'m9',pin:'4321'}});
 // Remboursement.
 nodes.set('#ra',{value:'200'});nodes.set('#rm',{value:'MonCash'});nodes.set('#rr',{value:'Plat froid'});
 const form={id:'frf',dataset:{v:'0'}};await d.liveFixSubmit(form,'');await tick();
 nodes.set('#apusr',{value:'m9'});nodes.set('#apin',{value:'4321'});
 await d.liveFixSubmit({id:'fliveappr'},'pin');await tick();
 const rf=calls.filter(c=>c.url.includes('/pos/refunds'));
 assert.equal(rf.length,2);assert.equal(rf[0].body.clientRequestId,rf[1].body.clientRequestId,'même clé pour la reprise');
 assert.deepEqual({...rf[1].body,clientRequestId:undefined},{clientRequestId:undefined,invoiceNo:'F-RMS-2001',amount:200,method:'MonCash',reason:'Plat froid',approval:{approverId:'m9',pin:'4321'}});
 console.log('PASS étape 3d : part d’addition payée, courtoisie et remboursement approuvés par l’API');
})().catch(e=>{console.error(e);process.exit(1)});
