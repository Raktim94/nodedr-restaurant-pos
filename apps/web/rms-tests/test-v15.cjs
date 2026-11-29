const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const block=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
vm.runInNewContext(`const PB={p:{p:1000}},SC=.05,TCA=.1;`+block('const salePrice=','const ORD=')+`
const l={pid:'p',q:1,unitPrice:1000},a={rounds:[{items:[l]},{hold:true,items:[{...l,q:2}]}],pays:[]};
assert.equal(totals(a).s,1000); assert.ok(hasHold(a)); PB.p.p=1200;
assert.equal(totals(a).s,1000); a.rounds[1].hold=false;
assert.equal(totals(a).s,3000); assert.equal(hasHold(a),false);
`,{assert});
console.log('PASS prix figés et Hold exclu des totaux');
vm.runInNewContext(`const IB={i:{n:'Jus',u:'L',stock:0.5}},WASTE=[],MOV=[],hm=()=> '12:00',qRound=x=>x,moneyRound=x=>x;`+block('function recordVoidWaste(','function cancelLinePreparation(')+`
const l={q:2,stockUsed:[{id:'i',perUnit:.25,cost:80}]};recordVoidWaste(l,9,'Erreur','Manager');
assert.equal(WASTE.length,1);assert.equal(WASTE[0].v,40);assert.equal(IB.i.stock,.5);assert.equal(MOV.length,1);
recordVoidWaste(l,9,'Erreur','Manager');assert.equal(WASTE.length,1);
`,{assert});
console.log('PASS pertes Void sans double déduction ni duplication');
vm.runInNewContext(block('function voidDisposition(','function recordVoidWaste(')+`
assert.equal(voidDisposition('Produit jeté / détruit (perte confirmée)'),'waste');
assert.equal(voidDisposition('Correction facturation (produit servi)'),'no-waste');
assert.equal(voidDisposition('Courtoisie direction'),'no-waste');
assert.equal(voidDisposition("Client a changé d'avis"),'review');
assert.equal(voidDisposition('Problème qualité'),'review');
`,{assert});
console.log('PASS politique Void : motif explicite, correction administrative et revue physique');
vm.runInNewContext(block('function removeTicketQuantity(','const VOID_KDS_KEY=')+`
const t={items:[['p',1,'',null,null,'A'],['p',2,'',null,null,'B']],status:'New'};
assert.equal(removeTicketQuantity(t,'p','',1,null,'B'),1);
assert.equal(t.items[0][1],1);assert.equal(t.items[1][1],1);assert.equal(t.items[0][5],'A');
assert.equal(removeTicketQuantity(t,'p','',1,null,'missing'),0);
`,{assert});
console.log('PASS lignes identiques distinguées par identifiant stable');
