const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const block=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
vm.runInNewContext(block('function addNotePreset(','function noteInput(')+`
assert.equal(addNotePreset('','Sans glace'),'Sans glace');
assert.equal(addNotePreset('Note libre','Sans sucre'),'Note libre, Sans sucre');
assert.equal(addNotePreset('Sans glace','sans glace'),'Sans glace');
assert.equal(addNotePreset('x'.repeat(79),'Sans sucre'),null);
`,{assert});
console.log('PASS notes : sélection, saisie libre, dédoublonnage, limite');
vm.runInNewContext(`const ROLES={admin:{mods:['devices']},direction:{mods:['devices']}};const accessOverrides=()=>({}),effectiveRole=u=>ROLES[u.role];`+block('function approvalRoles(','function resetApprovalPopup(')+`
const user=role=>({id:role,name:role,role}),eligible=(cap,label,role,mod)=>authEligible({uid:'server',cap,label,mod},user(role));
assert.equal(eligible('void','Annulation','floor'),true);assert.equal(eligible('void','Annulation','compta'),false);
assert.equal(eligible('refund','Remboursement','compta'),true);assert.equal(eligible('credit','Crédit','compta'),true);
assert.equal(eligible('approve','Écart de caisse','compta'),true);assert.equal(eligible('approve','Transformation hors tolérance','store'),true);
assert.equal(eligible('approve','Remise 50 %','floor'),false);assert.equal(eligible('approve','Remise 50 %','direction'),true);
assert.equal(eligible('approve','Accès','admin','devices'),true);assert.equal(eligible('approve','Accès','admin','pos'),false);
assert.equal(authEligible({uid:'floor',cap:'void'},user('floor')),false);
assert.equal(authEligible({uid:'chef',cap:'approve',label:'Transformation',excludeName:'store'},user('store')),false);
`,{assert});
console.log('PASS règles : routage par domaine, direction habilitée, absence d’autoapprobation');
