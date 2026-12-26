/* node outils/test-compte.cjs */
const assert=require("assert"),{vide,lis,fusion,manque,etranger}=require("../compte.js");
const E=(r={},d={})=>({v:1,g:[],r,d});
// deux appareils hors ligne : aucune réponse perdue, ordre indifférent, stable
const a=E({"M|1|a":"","M|2|b":"AC"},{"reglages/plan":{v:{n:10},t:5}}),b=E({"M|1|c":"B"},{"reglages/plan":{v:{n:20},t:9},"drapeaux/x":{v:null,t:3}});
assert.deepEqual(fusion(a,b),fusion(b,a).r&&fusion(a,b));
for(const f of [fusion(a,b),fusion(b,a)]){assert.equal(Object.keys(f.r).length,3);assert.equal(f.d["reglages/plan"].v.n,20);assert.equal(f.d["drapeaux/x"].v,null);
  assert(!manque(fusion(f,a),f));assert(!manque(fusion(f,b),f));assert(manque(f,a)&&manque(f,b))}
// suppression plus récente que la pose : reste supprimée ; l'inverse aussi
assert.equal(fusion(E({},{"drapeaux/x":{v:{m:1},t:1}}),E({},{"drapeaux/x":{v:null,t:2}})).d["drapeaux/x"].v,null);
assert(fusion(E({},{"drapeaux/x":{v:{m:1},t:3}}),E({},{"drapeaux/x":{v:null,t:2}})).d["drapeaux/x"].v);
// même instant : même résultat dans les deux sens
{const x=E({},{"reglages/plan":{v:{n:1},t:4}}),y=E({},{"reglages/plan":{v:{n:2},t:4}});assert.deepEqual(fusion(x,y),fusion(y,x))}
// cartes revues le même jour : additionnées ; une carte vue n'est plus ratée
{const x=E({},{"reglages/retenus":{v:{j:1,vus:["a"],rates:["b"]},t:1}}),y=E({},{"reglages/retenus":{v:{j:1,vus:["b"],rates:["c"]},t:2}});
 for(const f of [fusion(x,y),fusion(y,x)])assert.deepEqual(f.d["reglages/retenus"].v,{j:1,vus:["a","b"],rates:["c"]})}
// série du jour : la première préparée reste
{const x=E({},{"reglages/recue":{v:{p:"j",n:2,ids:["a","b"]},t:1}}),y=E({},{"reglages/recue":{v:{p:"j",n:2,ids:["c","d"]},t:2}});
 for(const f of [fusion(x,y),fusion(y,x)])assert.deepEqual(f.d["reglages/recue"].v.ids,["a","b"])}
// série complétée après le retrait d'une question : elle remplace la première, dans les deux sens
{const x=E({},{"reglages/recue":{v:{p:"j",n:2,ids:["a","b"]},t:1}}),y=E({},{"reglages/recue":{v:{p:"j",n:2,ids:["a","c"],rev:1},t:2}});
 for(const f of [fusion(x,y),fusion(y,x)])assert.deepEqual(f.d["reglages/recue"].v.ids,["a","c"])}
// lignées : premières connexions simultanées réunies, sauvegarde recréée reconnue
{const g=(...l)=>({...vide(),g:l});assert(etranger(g("a"),g("b")));assert(!etranger(g("a"),g()));assert(!etranger(fusion(g("a"),g("b")),g("b")));assert(manque(g("a"),g("b")))}
// formes : un réglage mal formé est écarté
for(const [k,v] of [["reglages/recue",{p:"j",n:1}],["reglages/retenus",{j:1,vus:5}],["reglages/plan",{rythme:"jour",n:"<b>"}],["faits/a",{k:"x",actif:true}],["faits/a",{k:"x",actif:true,date:["<b>"]}],["base/g-x",{t:"z",k:"x",on:true}],["drapeaux/x",{}],["reglages/autre",{}]])
  assert.deepEqual(lis(JSON.stringify({v:1,r:{},d:{[k]:{v,t:1}}})),vide(),k);
// lecture : vide accepté, format inconnu refusé, entrées douteuses écartées
assert.deepEqual(lis(""),vide());
for(const t of ["{","[]","null",'{"v":2,"r":{},"d":{}}','{"v":1}'])assert.throws(()=>lis(t),e=>e.code==="illisible");
assert.deepEqual(lis('{"v":1,"r":{"M|1|a":"AB","x":"A","M|1|b":"<b>"},"d":{"autre/x":{"v":{},"t":1},"faits/x":{"v":{"k":"c","actif":true,"date":"2026-12-24"},"t":1},"faits/y":{"v":3,"t":1}}}'),E({"M|1|a":"AB"},{"faits/x":{v:{k:"c",actif:true,date:"2026-12-24"},t:1}}));
console.log("compte : ok");
/* dépôt de l'assistant */
{const a=require("assert"),{lisDepot,applique,signature,bilan,lis,vide}=require("../compte.js");
const d=lisDepot(JSON.stringify({v:1,cours:[{k:"M|01 C",date:"2026-12-01"},{k:"sans barre",date:"2026-12-01"},{k:"M|02 D",date:"hier"}],semaine:{semaine:"2026-12-21",titre:"t",ids:["M|1.1"],le:5}}));
a.equal(d.cours.length,1);a.throws(()=>lisDepot('{"v":1,'));a.equal(lisDepot('{"v":1,"semaine":{"ids":[]}}').semaine,null);
const e=applique(vide(),d);a.equal(e.d["faits/M-01-C"].v.actif,true);a.equal(applique(e,d),null);
const off={...vide(),d:{"faits/M-01-C":{v:{k:"M|01 C",actif:false,date:"2026-12-01"},t:1}}};a.equal(applique(off,d).d["faits/M-01-C"].v.actif,false);
a.deepEqual(lis(JSON.stringify(e)).d,e.d);a.notEqual(signature(e),signature(off));
a.deepEqual(bilan({...vide(),r:{"M|1.1|a":"AC"}}).reponses[0].faux,["A","C"]);console.log("dépôt : ok")}
/* cours exclu d'un groupe : ne revient pas */
{const a=require("assert"),{applique,vide}=require("../compte.js");const e={...vide(),d:{"base/hors-M-01-C":{v:{t:"hors",k:"M|01 C",on:true},t:1}}},x={cours:[{k:"M|01 C",date:"2026-12-01"}]};
a.equal(applique(e,x),null);e.d["base/hors-M-01-C"].v.on=false;a.ok(applique(e,x));console.log("exclus : ok")}
/* deux séries du même jour : celle où l'on a répondu l'emporte, dans les deux sens */
{const a=require("assert"),{fusion,vide,applique}=require("../compte.js"),R=(ids,t,r={})=>({...vide(),r,d:{"reglages/recue":{v:{p:"j",n:2,ids},t}}}),h=(5000).toString(36);
const x=R(["M|1","M|2"],1000),y=R(["M|3","M|4"],2000,{["M|3|"+h]:"A"});
for(const f of [fusion(x,y),fusion(y,x)])a.deepEqual(f.d["reglages/recue"].v.ids,["M|3","M|4"]);
for(const f of [fusion(x,{...y,r:{}}),fusion({...y,r:{}},x)])a.deepEqual(f.d["reglages/recue"].v.ids,["M|1","M|2"]);
/* cours retiré à la demande : une fois, respecte un recochage, revient une fois terminé */
const k="faits/M-01-C",e={...vide(),d:{[k]:{v:{k:"M|01 C",actif:true,date:"2026-12-01",src:"manuel"},t:5}}},ret={cours:[],retires:[{k:"M|01 C",le:9}]},z=applique(e,ret);
a.equal(z.d[k].v.actif,false);a.equal(applique(z,ret),null);a.equal(applique({...e,d:{[k]:{...e.d[k],t:10}}},ret),null);
const fini=applique(z,{cours:[{k:"M|01 C",date:"2026-12-30"}],retires:ret.retires});a.equal(fini.d[k].v.actif,true);a.equal(applique(fini,{cours:[{k:"M|01 C",date:"2026-12-30"}],retires:ret.retires}),null);console.log("série et retrait : ok")}
