'use strict';
// Étape 1 — connexion réelle : servi par le serveur (http), la page demande le poste au serveur,
// affiche les profils du poste, envoie le PIN au serveur et n'en garde aucune trace.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'../public/rms/index.html'),'utf8');
assert.doesNotMatch(h,/fonts\.googleapis/,'polices locales');
const main=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const nodes=new Map(),node=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},contains(){return false},querySelector(){return node()},querySelectorAll(){return []},appendChild(){},focus(){},remove(){},style:{},dataset:{},innerHTML:'',textContent:'',value:''});
const document={querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []},body:node(),createElement:node,addEventListener(){},activeElement:null,title:''};
const calls=[];let me401=true;
const reply=(status,body)=>Promise.resolve({ok:status<300,status,json:()=>Promise.resolve(body)});
const fetch=(url,init={})=>{calls.push({url,method:init.method||'GET',body:init.body});
 if(url==='/api/v1/auth/me')return me401?reply(401,{message:'Unauthorized'}):reply(200,{user:{id:'w1',name:'Marie',roleName:'WAITER',permissions:[]}});
 if(url==='/api/v1/cormier/stations/current')return reply(200,{station:{id:'s1',name:'Caisse bar',serial:'CBP-1',location:'Bar',branchId:'b1',branchName:'Cormier'},staff:[{id:'w1',name:'Marie',roleName:'WAITER'},{id:'c1',name:'Paul',roleName:'CASHIER'}]});
 if(url==='/api/v1/cormier/stations/pin-login'){const b=JSON.parse(init.body);return b.pin==='4826'?reply(201,{user:{id:b.userId,name:'Marie',roleName:'WAITER',permissions:[]}}):reply(401,{message:'Incorrect PIN'})}
 if(url.startsWith('/api/v1/cormier/pos/bootstrap?branchId=b1'))return reply(200,{rates:{usd:132},stations:{},zones:['Plage'],menu:[],customers:[],accounts:{},tickets:[]});
 return reply(404,{message:'not found'})};
const data=new Map(),location={protocol:'http:',search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},clearInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},fetch,globalThis:null};
ctx.globalThis=ctx;
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={ACT,USERS,getMe:()=>me,LIVE};\n}'),ctx);
const d=ctx.demo,pane=()=>nodes.get('#lpane').innerHTML;
(async()=>{
 await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
 assert.equal(d.LIVE,true);
 assert.match(pane(),/Choisissez votre profil/);assert.match(pane(),/Marie/);assert.match(pane(),/Paul/);
 assert.doesNotMatch(pane(),/DÉMO UNIQUEMENT|profil fictif/);
 assert.deepEqual([...d.USERS].map(u=>[u.id,u.role]),[['w1','serveur'],['c1','caissier']]);
 d.ACT.liveProfile('w1');assert.match(pane(),/saisissez votre code PIN/);
 for(const k of ['1','1','1','1'])d.ACT.livePin(k);
 await d.ACT.livePin('ok');assert.match(pane(),/Code PIN incorrect/);assert.equal(d.getMe(),null);
 for(const k of ['4','8','2','6'])d.ACT.livePin(k);
 assert.doesNotMatch(pane(),/4826/,'le PIN n’apparaît jamais');
 await d.ACT.livePin('ok');for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));
 const login=calls.filter(c=>c.url.endsWith('/pin-login'));assert.equal(login.length,2);assert.deepEqual(JSON.parse(login[1].body),{userId:'w1',pin:'4826'});
 assert.equal(d.getMe()?.id,'w1');assert.equal(d.getMe()?.role,'serveur');
 assert.ok(!JSON.stringify([...data.values()]).includes('4826'),'PIN absent du stockage local');
 console.log('PASS connexion réelle : profils du poste, PIN vérifié par le serveur, aucune trace du PIN');
})().catch(e=>{console.error(e);process.exit(1)});
