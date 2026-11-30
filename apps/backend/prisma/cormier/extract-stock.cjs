// Extract the V15.7 demo stock (INV, R, PREP) into a JSON for the dev seed.
// Usage : node prisma/cormier/extract-stock.cjs ../web/public/rms/index.html prisma/cormier/stock.json
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const h=fs.readFileSync(process.argv[2],'utf8');
const line=p=>h.split('\n').find(x=>x.startsWith(p));
const block=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const src=[line('const INV='),line('const IB='),line('const R='),line("[['i20'"),line('IB.i20.cost='),line("[['i26'"),
 'const MOV=[],DED=[],REQ=[];const hm=()=>"12:00",esc=x=>x,audit=()=>{},notify=()=>{},toast=()=>{},render=()=>{};',
 'const PB={},STLOC={bar:"Bar",cuisine:"Cuisine principale",grill:"Grill",pdj:"Cuisine petit-déj."};',
 line('const TOL0='),block('const TRANS=[','const TPEND='),line('const TPEND='),line('const TLOG='),
 block('function postTr(','function trPrio('),block('const PREP=[','V.production='),
 line('const SUP=[').split('\n')[0],line('const PO=['),'globalThis.out={INV,R,PREP,TRANS,SUP,PO};'].join('\n');
const ctx={console,Math,Number,Object,JSON,Date,String,Array};ctx.globalThis=ctx;vm.runInNewContext(src,ctx);
const {INV,R,PREP,TRANS,SUP,PO}=ctx.out;
fs.writeFileSync(process.argv[3],JSON.stringify({items:INV.map(i=>({id:i.id,sku:i.sku||null,n:i.n,u:i.u,stock:i.stock,min:i.min,cost:Math.round(i.cost*100)/100,loc:i.loc,prepared:!!i.prepared})),recipes:R,preparations:PREP.map(p=>({id:p.id,n:p.n,u:p.u,plan:p.plan,ing:p.ing})),suppliers:SUP.map(x=>({id:x.id,n:x.n,cat:x.cat,cur:x.cur,terms:x.terms,rate:x.rate,lead:x.lead})),purchaseOrders:PO.filter(p=>p.st!=='Clôturé').map(p=>({sup:p.sup,eta:p.eta,it:p.it.map(([i,q,pc])=>[i,q,pc])})),transformations:TRANS.map(x=>({id:x.id,n:x.n,src:x.src,outs:x.outs,last:x.last,loc:x.loc,maxH:x.maxH,tol:x.tol}))},null,1));
console.log(INV.length,'items',Object.keys(R).length,'recipes');
