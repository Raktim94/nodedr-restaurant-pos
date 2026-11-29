const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const block=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const ctx=vm.createContext({assert,randomUUID});
vm.runInContext(`const db={},localRead=(k,f)=>db[k]?JSON.parse(db[k]):JSON.parse(JSON.stringify(f)),localWrite=(k,v)=>{db[k]=JSON.stringify(v);return true},uidPart=randomUUID,STN={cuisine:'Cuisine',grill:'Grill',bar:'Bar',pdj:'Petit-déj.'},PRN={bar:'Bar'},DEVICE_ID='DEV-1',currentSession={id:'SES-1'},me={id:'u1',name:'Serveur'},audit=()=>{};`+block("const PRINT_KEY=","function printerCard(")+`
let j=enqueuePrint('bar','CMD-1');assert.equal(j.status,'Simulée');assert.equal(enqueuePrint('bar','CMD-1').id,j.id);assert.equal(printJobs().length,1);assert.notEqual(enqueuePrint('bar','CMD-1','Ticket',true).id,j.id);
let ps=printers();ps.find(p=>p.station==='bar').online=false;localWrite(PRINT_KEY,ps);j=enqueuePrint('bar','CMD-2');assert.equal(j.status,'En attente');assert.equal(retryPrint(j.id),false);ps.find(p=>p.station==='bar').online=true;localWrite(PRINT_KEY,ps);assert.equal(retryPrint(j.id),true);assert.equal(retryPrint(j.id),false);
ps.find(p=>p.station==='grill').online=false;localWrite(PRINT_KEY,ps);assert.equal(enqueuePrint('grill','CMD-3').printer,'pr-cuisine');assert.equal(printJobs().find(x=>x.ref==='CMD-2').tries,3);assert.ok(printJobs().every(x=>x.device==='DEV-1'&&x.session==='SES-1'));
`,ctx);
console.log('PASS impressions : dédoublonnage, copie, file, reprise, secours et traçabilité');
const auth=vm.createContext({assert,randomUUID});
vm.runInContext('const accessOverrides=()=>({}),effectiveRole=u=>ROLES[u.role];',auth);
vm.runInContext(`let me={id:'u1',name:'Serveur',role:'serveur'},currentSession={id:'SES-1'},sup=null,supPin='',approvalSource={action:'void'},scope='initial',authSeq=1,AUTH_REQUESTS=[],executed=0;const ROLE=()=>({n:me.role}),DEVICE_ID='DEV-1',uidPart=randomUUID,registry=()=>({}),defaultDeviceName='Poste',hm=()=>'12:00',refreshAuth=()=>{},saveAuth=()=>{},audit=()=>{},toast=()=>{},badge=()=>{},modal=()=>{},supHTML=()=>'',close=()=>{sup=null},openNotifications=()=>{},prompt=()=> 'Refus',USERS=[me,{id:'u2',name:'Manager',role:'floor'},{id:'u3',name:'Caissier',role:'caissier'}],ROLES={serveur:{caps:[],mods:[]},floor:{caps:['void'],mods:['pos']},caissier:{caps:['void'],mods:['pos']}},authContext=()=>({key:scope,detail:'test'});`+block('function approvalRoles(','function resetApprovalPopup(')+block('function supervise(','function authHTML(')+`
const go=()=>supervise('Void','void',()=>executed++);go();assert.equal(executed,0);assert.equal(authEligible(sup.request,me),false);assert.equal(authEligible(sup.request,USERS[2]),false);finishLocalApproval(USERS[1]);assert.equal(executed,1);assert.equal(AUTH_REQUESTS[0].method,'Simulation locale');assert.equal(AUTH_REQUESTS[0].status,'used');
go();scope='changed';finishLocalApproval(USERS[1]);assert.equal(executed,1);
go();submitRemoteApproval();assert.equal(executed,1);assert.equal(AUTH_REQUESTS[0].status,'pending');const q=AUTH_REQUESTS[0];me=USERS[1];authDecide(q.id,true);assert.equal(q.status,'approved');me=USERS[0];go();assert.equal(executed,2);assert.equal(q.status,'used');go();assert.equal(executed,2);
`,auth);
console.log('PASS autorisations : simulation locale autorisée, modification bloquée, demande à distance et consommation unique');
