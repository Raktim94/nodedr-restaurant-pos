'use strict';
// V15.7 — caisse centrée sur la fiche (sans menu) et bouton Remise visible.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'../public/rms/index.html'),'utf8');
const main=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const data=new Map();
const node=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},contains(){return false},querySelector(){return node()},querySelectorAll(){return []},appendChild(){},focus(){},remove(){},style:{},dataset:{},innerHTML:'',textContent:''});
const nodes=new Map(),document={querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []},body:node(),createElement:node,addEventListener(){},activeElement:null};
const location={search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},prompt:()=>null};
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={USERS,A,V,ACT,setActor:u=>{me=u},getSel:()=>sel};\n}'),ctx);
const d=ctx.demo,U=r=>d.USERS.find(u=>u.role===r);
const open=Object.keys(d.A).find(id=>d.A[id].rounds.length);

d.setActor(U('caissier'));d.ACT.cashlist();
let html=d.V.pos();
assert.match(html,/Fiches ouvertes/);assert.doesNotMatch(html,/class="famseg"/,'pas de menu à l’ouverture pour le caissier');
assert.match(html,new RegExp('data-a="psel" data-v="'+open+'"'));
d.ACT.sel(open);html=d.V.pos();
assert.match(html,/class="cfiche"/);assert.doesNotMatch(html,/class="famseg"/);
assert.match(html,/Commandes du compte/);assert.match(html,/data-a="disc"/);assert.match(html,/data-a="pay"/);assert.match(html,/data-a="cashlist"/);
d.ACT.cashmenu();html=d.V.pos();
assert.match(html,/class="famseg"/,'menu sur demande');assert.match(html,/data-a="cashfiche"/);
d.ACT.cashfiche();assert.match(d.V.pos(),/class="cfiche"/);
console.log('PASS caissier : liste des fiches, fiche avec commandes et options, menu seulement sur demande');

d.setActor(U('serveur'));d.ACT.sel(open);html=d.V.pos();
assert.match(html,/class="famseg"/,'le serveur garde le menu');assert.doesNotMatch(html,/class="cfiche"/);
assert.match(html,/data-a="disc"[^>]*>Remise/,'bouton Remise visible');
console.log('PASS serveur : POS avec menu inchangé, bouton Remise visible dans la fiche');
