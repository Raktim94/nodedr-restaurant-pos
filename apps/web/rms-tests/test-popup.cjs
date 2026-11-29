const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const block='const accessOverrides=()=>({}),effectiveRole=u=>ROLES[u.role];'+h.slice(h.indexOf('function approvalRoles('),h.indexOf('const authVisible='));
const ctx=vm.createContext({assert});
vm.runInContext(`const classes=new Set(['hide']),el={innerHTML:'',classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)}},$=()=>el,esc=x=>String(x),ROLES={floor:{caps:['void'],mods:[]},direction:{caps:['void'],mods:[]},serveur:{caps:[],mods:[]}},CAPS={void:'Void'};let me={id:'m1',role:'floor'},popupRequestId=null,popupRefusing=false;const popupDismissed=new Set(),AUTH_REQUESTS=[{id:'AUT-1',status:'pending',uid:'s1',label:'Annulation',name:'Serveur',role:'Serveur',time:'12:00',cap:'void'},{id:'AUT-2',status:'pending',uid:'m1',label:'Propre demande',name:'Manager',role:'Floor',time:'12:01',cap:'void'}];`+block+`
syncApprovalPopup();assert.equal(classes.has('hide'),false);assert.match(el.innerHTML,/Annulation/);assert.match(el.innerHTML,/Approuver/);assert.doesNotMatch(el.innerHTML,/Propre demande/);
popupRefusing=true;syncApprovalPopup(true);assert.match(el.innerHTML,/Motif du refus/);
AUTH_REQUESTS[0].status='approved';syncApprovalPopup();assert.equal(classes.has('hide'),true);
AUTH_REQUESTS[0].status='pending';syncApprovalPopup();popupDismissed.add('AUT-1');syncApprovalPopup();assert.equal(classes.has('hide'),true);
resetApprovalPopup();me={id:'s1',role:'serveur'};syncApprovalPopup();assert.equal(classes.has('hide'),true);
`,ctx);
console.log('PASS popup : destinataire habilité, aucun auto-approbation, motif, disparition après décision, plus tard et profil serveur');
