'use strict';
// V15.5 — corrections d'audit : auto-élévation, droits sensibles, audit avant/après, heure datée, KDS par échéance.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const main=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const data=new Map();let submitHandler=null;const toasts=[];
const nodes=new Map();
const node=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},contains(){return false},querySelector(){return node()},querySelectorAll(){return []},appendChild(){},focus(){},remove(){},style:{},dataset:{},innerHTML:'',textContent:''});
const document={querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []},body:node(),createElement:node,addEventListener(type,fn){if(type==='submit')submitHandler=fn},activeElement:null};
const location={search:'',hash:''};
const context={document,window:{addEventListener(){}},location,history:{replaceState(_,__,hash){location.hash=hash}},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},setInterval(){},setTimeout(){},matchMedia:()=>({matches:true,addEventListener(){}}),URLSearchParams,crypto:require('node:crypto').webcrypto,console,scrollTo(){},prompt:()=>null};
const code=main.replace(/}\s*$/,'globalThis.demo={USERS,ROLES,CAPS,ALL,T,V,AUTH_REQUESTS,accessStore,effectiveRole,canEditAccess,canEditRound,approvalRoles,authEligible,authDecide,resolveServiceTime,serviceTime,serviceClock,AUDIT,setActor:u=>{me=u}};\n}');
vm.runInNewContext(code,context);const d=context.demo;
const U=role=>d.USERS.find(u=>u.role===role);
const admin=U('admin'),direction=U('direction'),serveur=U('serveur'),floor=U('floor');

// 1. Pas d'auto-élévation
d.setActor(admin);
assert.equal(d.canEditAccess(admin),false,'admin ne modifie pas ses propres droits');
assert.equal(d.canEditAccess(direction),false,'admin ne modifie pas la Direction');
assert.equal(d.canEditAccess(serveur),true);
d.setActor(direction);
assert.equal(d.canEditAccess(direction),false,'direction ne modifie pas ses propres droits');
assert.equal(d.canEditAccess(admin),true);
d.setActor(floor);assert.equal(d.canEditAccess(serveur),false,'hors gestion');
d.setActor(admin);assert.match(d.V.team(),/Protégé/);
console.log('PASS accès : aucune modification de ses propres droits, Direction/Admin protégés');

// 2. Droits sensibles accordés par l'admin → validation Direction
const form=(uid,checks,reason)=>{for(const m of d.ALL)nodes.set('#access_mod_'+m,{checked:checks.mods.includes(m)});for(const c of Object.keys(d.CAPS))nodes.set('#access_cap_'+c,{checked:checks.caps.includes(c)});nodes.set('#accessReason',{value:reason});submitHandler({target:{id:'faccess',dataset:{v:uid},querySelectorAll:()=>[],querySelector:()=>null},preventDefault(){},submitter:null})};
d.setActor(admin);
form(serveur.id,{mods:['pos','inventory'],caps:['idfull','request']},'Renfort inventaire');
let o=d.accessStore()[serveur.id];
assert.equal(o.mods.inventory,true,'module ordinaire appliqué');
assert.equal(o.caps.request,true,'droit ordinaire appliqué');
assert.equal(o.caps.idfull,undefined,'droit sensible non appliqué');
assert.ok(!d.effectiveRole(serveur).caps.includes('idfull'));
const q=d.AUTH_REQUESTS.find(x=>x.accessPlan?.target===serveur.id);
assert.ok(q&&q.status==='pending');assert.deepEqual([...q.accessPlan.caps],['idfull']);
assert.deepEqual([...d.approvalRoles(q)],['direction']);
assert.equal(d.authEligible(q,admin),false,'demandeur exclu');
assert.equal(d.authEligible(q,floor),false,'floor exclu');
assert.equal(d.authEligible(q,{...direction,id:serveur.id}),false,'bénéficiaire exclu');
assert.equal(d.authEligible(q,direction),true);
const audit=d.AUDIT.find(a=>a.a==='Permissions individuelles modifiées');assert.match(audit.d,/Avant : .* → Après : /);
d.setActor(direction);d.authDecide(q.id,true);
const qa=()=>d.AUTH_REQUESTS.find(x=>x.id===q.id);assert.equal(qa().status,'used');
assert.ok(d.effectiveRole(serveur).caps.includes('idfull'),'droit accordé après validation');
assert.equal(d.accessStore()[serveur.id].mods.inventory,true,'modifications précédentes conservées');
assert.ok(d.AUDIT.some(a=>a.a==='Accès sensible accordé'&&/Avant : .* → Après : /.test(a.d)));
const grants=d.AUDIT.filter(a=>a.a==='Accès sensible accordé').length;d.authDecide(q.id,true);assert.equal(qa().status,'used');assert.equal(d.AUDIT.filter(a=>a.a==='Accès sensible accordé').length,grants,'exécution unique');
// La Direction accorde directement
const caissier=U('caissier');form(caissier.id,{mods:['pos','cash'],caps:['pay','discount','credit','fin']},'Clôture mensuelle');
assert.equal(d.accessStore()[caissier.id].caps.fin,true);
assert.ok(!d.AUTH_REQUESTS.some(x=>x.accessPlan?.target===caissier.id));
console.log('PASS droits sensibles : validation Direction, bénéficiaire et demandeur exclus, exécution unique, audit avant/après');

// 3. Heure de service datée
const now=new Date(2026,10,29,20,0);
const t1=new Date(d.resolveServiceTime('18:45',now));assert.equal(t1.getDate(),30,'plus d’une heure passée → lendemain');
const t2=new Date(d.resolveServiceTime('19:30',now));assert.equal(t2.getDate(),29,'retard < 1 h → aujourd’hui');
const t3=new Date(d.resolveServiceTime('21:15',now));assert.equal(t3.getDate(),29);assert.equal(t3.getHours(),21);
const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);tomorrow.setHours(10,5,0,0);
assert.equal(d.serviceTime(tomorrow.toISOString()),'demain 10:05');
assert.equal(d.serviceClock(tomorrow.toISOString()),'10:05');
assert.equal(d.serviceTime('18:45'),'18:45','compatibilité anciennes données');
console.log('PASS heure de service : date complète, lendemain explicite, compatibilité HH:mm');

// 4. Fiche envoyée : seul le serveur de la commande, Floor ou Direction
d.setActor(serveur);assert.equal(d.canEditRound({srv:serveur.name}),true);assert.equal(d.canEditRound({srv:'Autre'}),false);
d.setActor(U('caissier'));assert.equal(d.canEditRound({srv:serveur.name}),false);
d.setActor(floor);assert.equal(d.canEditRound({srv:'Autre'}),true);
console.log('PASS fiche envoyée : modification réservée au serveur, Floor Manager et Direction');

// 5. KDS : tri par échéance, retard selon l'heure de service
d.setActor(direction);
const sample=d.T.find(x=>x.status==='New')||d.T[0];
if(sample){
 const now2=Date.now(),soon=new Date(now2+10*60000).toISOString(),later=new Date(now2+120*60000).toISOString();
 const mk=(no,extra)=>({...sample,id:'K'+no,no,status:'New',at:now2-60*60000,items:sample.items,msgs:[],mod:false,desiredAt:null,generalNote:'',...extra});
 d.T.push(mk(9001,{desiredAt:later}),mk(9002,{desiredAt:soon}));
 const html=d.V.kds();
 assert.ok(html.indexOf('CMD-9002')<html.indexOf('CMD-9001'),'échéance proche en premier');
 const t9001=html.slice(html.lastIndexOf('<div class="tk',html.indexOf('CMD-9001')),html.indexOf('CMD-9001'));
 assert.doesNotMatch(t9001,/late/,'commande planifiée non marquée en retard malgré 60 min d’ancienneté');
 assert.match(html,/Dans (9|10) min/);
 console.log('PASS KDS : tri par échéance, retard calculé sur l’heure de service');
}else console.log('SKIP KDS : aucun ticket de démonstration');

// 6. Après encaissement complet : facture affichée, originale puis copie
{
 const boot2=()=>{const n2=new Map();const doc={...document,querySelector(s){if(!n2.has(s))n2.set(s,node());return n2.get(s)}};const ctx={...context,document:doc};const c2=main.replace(/}\s*$/,'globalThis.demo={A,C,CLOSED,ACT,closeAccount,showInvoice,setActor:u=>{me=u},setSelected:cid=>{sel=cid}};\n}');vm.runInNewContext(c2,ctx);return {d:ctx.demo,dlg:()=>n2.get('#dlg').innerHTML}};
 const {d:e,dlg}=boot2();e.setActor(e.C&&{id:'u2',name:'Stevenson Paul',role:'caissier'});
 const cid=Object.keys(e.A).find(k=>{const a=e.A[k];return !a.cart.length&&a.rounds.length&&!a.rounds.some(r=>r.hold)});
 assert.ok(cid,'compte de démonstration disponible');
 const a=e.A[cid];a.pays.push({m:'Cash HTG',cur:'HTG',amt:999999,htg:999999});
 assert.equal(e.closeAccount(cid),true);
 e.showInvoice(0,true);let html=dlg();
 assert.match(html,/Paiement terminé/);assert.match(html,/FACTURE F-RMS-/);assert.match(html,/Sous-total/);assert.match(html,/TCA 10 %/);assert.match(html,/Imprimer la facture/);assert.doesNotMatch(html,/COPIE/);
 e.ACT.printinv('0');assert.equal(e.CLOSED[0].printed,1);
 e.showInvoice(0);html=dlg();assert.match(html,/COPIE/);assert.match(html,/Réimprimer \(copie\)/);
 e.ACT.printinv('0');assert.equal(e.CLOSED[0].printed,2);
 console.log('PASS encaissement : facture affichée après paiement, originale puis copie tracée');
}
