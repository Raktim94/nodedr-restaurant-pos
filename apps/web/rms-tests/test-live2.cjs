'use strict';
// Étape 2 — POS sur données réelles : catalogue, clients, fiches et tickets viennent du serveur ;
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
 return reply(404,{message:'not found '+url})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,P,PB,C,A,get T(){return T},STN,ZONES,CLOSED,totals,getMe:()=>me,setSel:v=>{sel=v},getRate:()=>RATE};\n}'),ctx);
const d=ctx.demo,tick=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const toasts=()=>nodes.get('#toasts')?.innerHTML||'';
(async()=>{
 await tick();
 if(process.env.DBG)console.log(toasts(),calls.map(c=>c.url));
 assert.equal(d.getMe()?.id,'w1','session reprise');
 assert.deepEqual([...d.P].map(p=>p.id),['m1','m2'],'catalogue du serveur uniquement');
 assert.deepEqual([...d.C].map(c=>c.code),['CL-00001'],'clients du serveur uniquement');
 assert.deepEqual(Object.keys(d.A),['k1']);assert.equal(d.T.length,1);assert.equal(d.CLOSED.length,0);
 assert.deepEqual([...d.ZONES],['Plage','Terrasse']);assert.equal(d.getRate(),130);
 assert.equal(d.totals(d.A.k1).tot,2310,'totaux fournis par le serveur');
 assert.ok(!JSON.stringify([...data.values()]).includes('Client Test'),'aucune donnée serveur dans le stockage local');
 // Envoi d'une tournée : panier → API, idempotence conservée en cas d'échec.
 d.setSel('k1');d.A.k1.cart.push(['m1',1,'Sans piment'],['m2',2,'']);
 await d.ACT.send();await tick();
 const send=calls.find(c=>c.url.includes('/customers/k1/rounds'));
 assert.equal(send.method,'POST');assert.equal(send.body.hold,false);assert.equal(send.body.zone,'Plage');
 assert.deepEqual(send.body.items,[{pid:'m1',q:1,note:'Sans piment'},{pid:'m2',q:2}]);
 assert.ok(send.body.clientRequestId.length>=8,'clé d’idempotence');
 assert.equal(d.A.k1.cart.length,0,'panier vidé après envoi confirmé');
 // Lancement d'un Hold et statut KDS.
 await d.ACT.fire('4102');await tick();
 assert.ok(calls.some(c=>c.url.startsWith('/api/v1/cormier/pos/rounds/r4102/launch')&&c.method==='POST'));
 await d.ACT.tk('t1');await tick();
 const st=calls.find(c=>c.url.includes('/tickets/t1/status'));assert.deepEqual(st.body,{status:'Accepted'});
 // Actions pas encore reliées : rien n'est modifié.
 const before=JSON.stringify(d.A.k1);d.ACT.closeacc('k1');assert.equal(JSON.stringify(d.A.k1),before);
 console.log('PASS étape 2 : catalogue, clients, fiches et KDS du serveur ; envoi, Hold, lancement et statut par l’API');
})().catch(e=>{console.error(e);process.exit(1)});
