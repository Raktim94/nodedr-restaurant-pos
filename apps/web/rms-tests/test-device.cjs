const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const html=fs.readFileSync(require('node:path').join(__dirname,'../public/rms/index.html'),'utf8');
const code=html.slice(html.indexOf("const DEVICE_REGISTRY_KEY="),html.indexOf("const deviceDate="));
const storage=new Map();
function make(search){
 const c=vm.createContext({URLSearchParams,location:{search},crypto:{randomUUID},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},setInterval:()=>{},me:null});
 vm.runInContext(code,c);return {run:s=>vm.runInContext(s,c)}
}
const phone=make('?device=phone'),tablet=make('?device=tablet');
const id=phone.run('DEVICE_ID');assert.notEqual(id,tablet.run('DEVICE_ID'));assert.equal(id,make('?device=phone').run('DEVICE_ID'));
phone.run("beginDeviceSession({id:'u1',name:'Marie Jean',role:'serveur'})");
const first=phone.run('currentSession.id');
phone.run('endDeviceSession()');assert.equal(phone.run('registry()[DEVICE_ID].sessions[0].uid'),'u1');assert.ok(phone.run('registry()[DEVICE_ID].sessions[0].end'));
phone.run("beginDeviceSession({id:'u2',name:'Stevenson Paul',role:'caissier'})");assert.notEqual(first,phone.run('currentSession.id'));
assert.equal(phone.run('registry()[DEVICE_ID].sessions.length'),2);
assert.equal(tablet.run('Object.values(registry()).find(d=>d.name.includes("Téléphone")).sessions[0].uid'),'u2');
const second=phone.run('currentSession.id');phone.run("beginDeviceSession({id:'u1',name:'Marie Jean',role:'serveur'})");assert.ok(phone.run(`registry()[DEVICE_ID].sessions.find(s=>s.id==='${second}').end`));assert.equal(phone.run('registry()[DEVICE_ID].sessions.filter(s=>!s.end).length'),1);
console.log('PASS identité stable, appareils distincts, sessions uniques, dernier utilisateur après déconnexion, historique et remplacement de session');
assert.equal(phone.run("saveDeviceIdentity(DEVICE_ID,'Tablette Terrasse 01','R52W80KJ7NM','Galaxy Tab A9','Terrasse')"),null);
assert.equal(phone.run('registry()[DEVICE_ID].serial'),'R52W80KJ7NM');
assert.match(tablet.run("saveDeviceIdentity(DEVICE_ID,'Tablette Bar','r52w80kj7nm','','')"),/déjà enregistré/);
assert.equal(phone.run('registry()[DEVICE_ID].sessions.length'),3);
console.log('PASS numéro de série unique, identité et historique conservés');
