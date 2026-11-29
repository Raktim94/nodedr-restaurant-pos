const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const block=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
vm.runInNewContext(`const r={no:12,hold:false,items:[{pid:'p',q:2}],otype:'dine'},A={c1:{rounds:[r],pays:[]}},T=[],findLine=()=>({cid:'c1',r}),autoPendingVoids=new Map(),AUTH_REQUESTS=[],me={id:'u1'},currentSession={id:'s1'},saveAuth=()=>{},audit=()=>{},toast=()=>{},badge=()=>{},esc=x=>x;let effects=0;`+block('function voidTargetSnapshot(','function submitRemoteApproval(')+`
const source={form:{id:'fl',v:'12:0'},action:'void'},q={id:'a',uid:'u1',status:'approved',decidedAt:Date.now(),by:'Manager'};AUTH_REQUESTS.push(q);autoPendingVoids.set(q.id,{source,snapshot:voidTargetSnapshot(source),session:'s1',cb:()=>effects++});executeApprovedVoids();assert.equal(effects,1);assert.equal(q.status,'used');executeApprovedVoids();assert.equal(effects,1);
const q2={...q,id:'b',status:'approved'};AUTH_REQUESTS.push(q2);autoPendingVoids.set(q2.id,{source,snapshot:voidTargetSnapshot(source),session:'s1',cb:()=>effects++});r.items[0].q=3;executeApprovedVoids();assert.equal(effects,1);assert.equal(q2.status,'expired');
`,{assert});
console.log('PASS Void distant : exécution automatique unique, cible modifiée bloquée');
vm.runInNewContext(block('function serviceTime(','function scheduleField(')+`const d='2026-11-29T19:30:00.000Z';assert.equal(new Date(localDateTime(d)).toISOString(),d);assert.equal(localDateTime(null),'');assert.equal(serviceTime(null),'Dès que prêt');`,{assert});
console.log('PASS date et heure de service : conversion locale et option vide');
