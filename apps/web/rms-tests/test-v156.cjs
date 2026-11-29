'use strict';
// V15.6 — finitions application : installable, saisies internes (sans prompt), gestes tactiles, KDS, notifications.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dir=require('node:path').join(__dirname,'../public/rms'),h=fs.readFileSync(path.join(dir,'index.html'),'utf8');

// 1. Installable
const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.webmanifest'),'utf8'));
assert.equal(m.display,'standalone');assert.ok(m.start_url&&m.name&&m.theme_color);
for(const i of m.icons)assert.ok(fs.existsSync(path.join(dir,i.src)),i.src);
assert.ok(m.icons.some(i=>i.sizes==='512x512'&&i.purpose==='maskable'));
assert.match(h,/rel="manifest"/);assert.match(h,/serviceWorker/);assert.match(h,/apple-mobile-web-app-capable/);
const sw=fs.readFileSync(path.join(dir,'sw.js'),'utf8');
for(const f of [...sw.matchAll(/'\.\/([^']+)'/g)].map(x=>x[1]).filter(Boolean))assert.ok(fs.existsSync(path.join(dir,f)),'cache : '+f);
console.log('PASS installable : manifeste, icônes, service worker et fichiers mis en cache présents');

// 2. Aucune fenêtre native ; saisie interne
assert.ok(!/\bprompt\(|\balert\(|\bconfirm\(/.test(h.replace(/<script>if\('serviceWorker'[^<]*<\/script>/,'')));
const main=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const data=new Map(),nodes=new Map();let submitHandler=null;
const node=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},contains(){return false},querySelector(){return node()},querySelectorAll(){return []},appendChild(){},focus(){},remove(){},style:{},dataset:{},innerHTML:'',textContent:''});
const document={querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []},body:node(),createElement:node,addEventListener(t,fn){if(t==='submit')submitHandler=fn},activeElement:null};
const location={search:'',hash:''};
const ctx={document,window:{addEventListener(){}},location,history:{replaceState(_,__,x){location.hash=x}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},setTimeout(){},matchMedia:()=>({matches:false,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},prompt:()=>{throw new Error('prompt natif appelé')}};
vm.runInNewContext(main.replace(/}\s*$/,'globalThis.demo={USERS,ACT,accessStore,AUDIT,setActor:u=>{me=u}};\n}'),ctx);
const d=ctx.demo,U=r=>d.USERS.find(u=>u.role===r);
const submit=()=>submitHandler({target:{id:'fask',dataset:{},querySelectorAll:()=>[],querySelector:()=>null},preventDefault(){},submitter:null});
d.setActor(U('direction'));
const serveur=U('serveur');
data.set('cormier-rms-user-access-v15-4',JSON.stringify({[serveur.id]:{mods:{inventory:true},caps:{}}}));
d.ACT.resetaccess(serveur.id,{});                         // clic : le 2e argument est le bouton
assert.match(nodes.get('#dlg').innerHTML,/id="fask"/);    // fenêtre interne ouverte
assert.ok(d.accessStore()[serveur.id],'rien appliqué avant validation');
nodes.set('#askv',{value:'   '});submit();assert.ok(d.accessStore()[serveur.id],'motif vide refusé');
nodes.set('#askv',{value:'Fin du renfort'});submit();
assert.equal(d.accessStore()[serveur.id],undefined,'rôle rétabli après motif');
assert.ok(d.AUDIT.some(a=>a.a==='Permissions rétablies'&&/Fin du renfort/.test(a.d)));
console.log('PASS saisie interne : motif demandé dans l’application, vide refusé, action exécutée après validation');

// 3–6. Gestes, KDS, notifications
assert.match(h,/overscroll-behavior:none/);assert.match(h,/touch-action:manipulation/);assert.match(h,/-webkit-tap-highlight-color:transparent/);
assert.match(h,/\.kds \.col\{max-height:calc\(100dvh - 230px\);overflow-y:auto/);assert.match(h,/\.kds \.col h3\{position:sticky/);
assert.match(h,/#toasts\{top:calc\(env\(safe-area-inset-top\) \+ 64px\)/);assert.match(h,/d\.onclick=\(\)=>d\.remove\(\)/);
assert.match(h,/DÉMO · V15\.\d/);
console.log('PASS tactile, colonnes KDS indépendantes, notifications téléphone, version affichée');
