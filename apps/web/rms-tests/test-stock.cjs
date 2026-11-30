// Business-rule regression tests for the standalone HTML prototype.
// Run: node test-stock.cjs
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const h = fs.readFileSync(path.join(__dirname, '../public/rms/index.html'), 'utf8');
for (const x of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(x[1]);
const line = p => {
  const l = h.split('\n').find(x => x.startsWith(p));
  if (!l) throw new Error('Missing source: ' + p);
  return l;
};
const block = (a,b) => h.slice(h.indexOf(a), h.indexOf(b,h.indexOf(a)));
const src = [
  line('const INV='),line('const IB='),line('const R='),line("[['i20'"),line('IB.i20.cost='),line("[['i26'"),
  'const MOV=[],DED=[],NOTICE=[],PRINT=[],REQ=[]; const hm=()=>"12:00",esc=x=>x,audit=()=>{},notify=(to,msg)=>NOTICE.push({to,msg}),toast=()=>{},render=()=>{},enqueuePrint=(st,ref)=>PRINT.push({st,ref}),uidPart=()=>String(Math.random()); const STLOC={bar:"Bar",cuisine:"Cuisine principale",grill:"Grill",pdj:"Cuisine petit-déj."};',
  'const PB={p15:{n:"Jus de grenadia",st:"bar"},p2:{n:"Griot",st:"cuisine"},p4:{n:"Filet",st:"cuisine"},p6:{n:"Brochette",st:"cuisine"},p5:{n:"Langouste",st:"cuisine"},p1:{n:"Poulet",st:"grill"},other:{n:"Produit sans recette"}};',
  line('const TOL0='),block('const TRANS=[','const TPEND='),line('const TPEND='),line('const TLOG='),
  block('function postTr(','function trPrio('),
  block('const PREP=[','V.production='),
  'const A={a:{rounds:[],cart:[["p15",1,"Sans glace"],["p2",1,""]],srv:"Serveur",otype:"dine"}};let sel="a",ordNo=1,tid=1,mp="menu";const T=[],me={role:"serveur",name:"Serveur"},CB=()=>({name:"Client"}),STN={bar:"Bar",cuisine:"Cuisine"},PRN={bar:"Bar",cuisine:"Cuisine"};',
  block('function routeKitchenTickets','function pickList'),
  'const near=(actual,expected,tol=0.00001)=>assert.ok(Math.abs(actual-expected)<tol, actual+" != "+expected);'
].join('\n');
const cases = [
  ['Rendement bœuf et valorisation', 'const x=TRANS.find(t=>t.id==="t6"),p=buildTrPlan(x,4,[2.7,.5]);near(p.real,.8);near(p.standard,.85);near(p.gap,-5);near(p.loss,.8);near(p.total,6000);near(p.outputs[0].value,5520);near(p.outputs[1].value,480);near(p.outputs[0].unitCost,2044.4444444);'],
  ['Sous-produit absent : coût intégralement réaffecté', 'const x=TRANS.find(t=>t.id==="t6"),p=buildTrPlan(x,4,[2.7,0]);near(p.outputs[0].value,6000);near(p.outputs[0].share,1);near(p.loss,1.3);'],
  ['Rejet stock insuffisant, poids impossible et entrées invalides', 'const x=TRANS.find(t=>t.id==="t6");assert.ok(buildTrPlan(x,7,[3,1]).error);assert.ok(buildTrPlan(x,4,[4,.5]).error);assert.ok(buildTrPlan(x,4,[0,0]).error);assert.ok(buildTrPlan(x,4,[-1,2]).error);assert.ok(buildTrPlan(x,NaN,[2,1]).error);'],
  ['Rendement mixte kg/L', 'const x=TRANS.find(t=>t.id==="t8"),p=buildTrPlan(x,4,[1.2]);assert.equal(p.loss,null);assert.equal(yLab(x,p.real),"0.3 L/kg");near(p.gap,-100/7);near(p.outputs[0].unitCost,600);assert.equal(p.unitLabel," % relatif");'],
  ['Validation atomique, coût moyen et prévention double validation', 'const p=TPEND[0];assert.equal(postTr(p,"Valideur"),true);near(IB.i29.stock,2);near(IB.i30.stock,3.9);near(IB.i31.stock,1.3);near(IB.i30.cost,1981.538461538);near(IB.i31.cost,960);assert.equal(postTr(p,"Valideur"),false);near(IB.i29.stock,2);assert.equal(TLOG[0].lot.total,6000);assert.equal(WASTE[0].embedded,true);'],
  ['Échec validation ne change aucun stock', 'const x=TRANS.find(t=>t.id==="t6"),p={no:"NEW",xid:x.id,q:7,am:[3,1],mot:"test",by:"agent"};const before=JSON.stringify(IB);assert.equal(postTr(p,"valideur"),false);assert.equal(JSON.stringify(IB),before);'],
  ['Réservation des lots en attente', 'near(availableTr("i29"),2);assert.ok(checkRequirements([["i29",3]]).error);assert.ok(!checkRequirements([["i29",2]]).error);'],
  ['Production stockée et valorisation', 'const p=PREP.find(x=>x.id==="pr4");const before=IB.pr4.stock,raw=IB.i35.stock;const z=postProduction(p,1,"2026-11-30","Store");assert.ok(!z.error);near(IB.i35.stock,raw-1);near(IB.pr4.stock,before+1);near(PRODLOG[0].total,520);near(PRODLOG[0].unitCost,520);'],
  ['Taux du jour sans division par zéro', 'assert.equal(productionRate(PREP),83);assert.equal(productionRate([]),null);assert.equal(productionRate([{plan:0,done:4},{plan:0,done:0}]),null);assert.equal(productionRate([{plan:0,done:4},{plan:10,done:5}]),50);assert.equal(productionFill({plan:0,done:3}),0);assert.equal(productionFill({plan:8,done:0}),0);assert.equal(productionFill({plan:8,done:8}),100);near(productionFill({plan:12,done:8}),200/3);'],
  ['Production bloquée sans matière suffisante', 'const p=PREP.find(x=>x.id==="pr4");const before=JSON.stringify(IB);assert.ok(postProduction(p,2,"2026-11-30","Store").error);assert.equal(JSON.stringify(IB),before);assert.equal(PRODLOG.length,0);'],
  ['Vente jus : uniquement préparation, pas de double déduction', 'const m=IB.i14.stock,j=IB.i35.stock,s=IB.pr4.stock,r={no:1,items:[{pid:"p15",q:2}]};assert.equal(consumeOrder(r).ok,true);near(IB.pr4.stock,s-.5);near(IB.i14.stock,m);near(IB.i35.stock,j);assert.equal(DED.length,1);assert.equal(consumeOrder(r).ok,true);near(IB.pr4.stock,s-.5);returnOrderStock(r.items[0],1,"Manager");near(IB.pr4.stock,s);returnOrderStock(r.items[0],1,"Manager");near(IB.pr4.stock,s);near(DED.reduce((v,x)=>v+x.v,0),0);'],
  ['Commande agrégée : pas de déduction partielle', 'const r={no:2,items:[{pid:"p15",q:3},{pid:"p15",q:3}]};const before=JSON.stringify(IB);assert.ok(consumeOrder(r).error);assert.equal(JSON.stringify(IB),before);assert.equal(DED.length,0);'],
  ['Transfert avec réception partielle et conservation du total', 'const s=IB.i2,r={no:"DI-TEST",sku:"i2",sourceId:s.id,from:"Cuisine principale",quantity:24,st:"Preparing"};REQ.push(r);near(availableTr(s.id),38);assert.ok(dispatchStock(r,"Store").ok);near(s.stock,38);near(stockAt("i2","En transit").stock,24);assert.equal(stockAt("i2","Cuisine principale"),undefined);assert.ok(receiveStock(r,23,"Chef").ok);near(stockAt("i2","Cuisine principale").stock,23);near(stockAt("i2","En transit").stock,1);assert.equal(r.st,"Dispatched");assert.ok(receiveStock(r,1,"Chef").ok);near(stockAt("i2","Cuisine principale").stock,24);assert.equal(r.st,"Received");assert.ok(receiveStock(r,1,"Chef").error);near(INV.filter(i=>skuOf(i)==="i2").reduce((t,i)=>t+i.stock,0),62);'],
  ['Station indépendante : aucune déduction du stock central en cas de rupture', 'const r={no:1,items:[{pid:"p1",q:1}]};const before=JSON.stringify(IB);assert.ok(consumeOrder(r).error);assert.equal(JSON.stringify(IB),before);for(const [id,q] of R.p1){const s=IB[id],d=ensureStockAt(id,"Grill");d.stock=q*2;d.cost=s.cost;}const raw=IB.i2.stock;assert.ok(consumeOrder(r).ok);near(stockAt("i2","Grill").stock,.15);near(IB.i2.stock,raw);returnOrderStock(r.items[0],1,"Manager");near(stockAt("i2","Grill").stock,.3);near(IB.i2.stock,raw);'],
  ['Recette manquante bloquée, prestation sans stock explicitement autorisée', 'const r={no:3,items:[{pid:"other",q:1}]};const before=JSON.stringify(IB);assert.ok(consumeOrder(r).error);assert.equal(JSON.stringify(IB),before);PB.other.stockRule="none";assert.ok(consumeOrder(r).ok);assert.equal(JSON.stringify(IB),before);'],
  ['Hold : aucun ticket, notification ni débit du stock', 'const before=JSON.stringify(IB);sendOrder(true);const r=A.a.rounds[0];assert.equal(r.hold,true);assert.equal(T.length,0);assert.equal(PRINT.length,0);assert.equal(NOTICE.length,0);assert.equal(DED.length,0);assert.equal(JSON.stringify(IB),before);assert.equal(routeKitchenTickets("a",A.a,r).length,0);'],
  ['Lancement manuel : routage et déduction uniques', 'sendOrder(true);const r=A.a.rounds[0];assert.ok(consumeOrder(r).ok);r.hold=false;assert.equal(routeKitchenTickets("a",A.a,r).length,2);assert.equal(T.length,2);assert.equal(PRINT.length,2);assert.equal(NOTICE.length,2);assert.equal(T.every(t=>t.status==="New"),true);const after=JSON.stringify(IB);assert.ok(consumeOrder(r).ok);assert.equal(routeKitchenTickets("a",A.a,r).length,0);assert.equal(T.length,2);assert.equal(JSON.stringify(IB),after);']
];
let passed=0;
for(const [name,code] of cases){
  try{vm.runInContext(src+'\n'+code,vm.createContext({assert}));console.log('PASS '+name);passed++}
  catch(err){console.error('FAIL '+name+': '+err.message);process.exitCode=1}
}
console.log(passed+'/'+cases.length+' tests réussis.');
