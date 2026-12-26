/* Compte facultatif : la progression reste sur l'appareil et dans le dossier caché de l'appli, sur le Drive du visiteur.
   Aucun serveur. Sans compte, rien n'est enregistré. */
(()=>{
const CLIENT_ID="556756424990-rfsleukec5ul2jffiddtkvha7unp439n.apps.googleusercontent.com";   /* identifiant public, pas un secret */
const SCOPE="https://www.googleapis.com/auth/drive.appdata",NOM="progression.json",PRIVE="prive.json";
/* lien facultatif avec un assistant : trois fichiers visibles, dans un dossier « ADR » du Drive. Cette autorisation ne donne accès qu'aux fichiers créés par le site */
const LIEN="https://www.googleapis.com/auth/drive.file",DEPOT="adr-claude.json",QUESTIONS="adr-questions.json",RESULTATS="adr-resultats.json";
const API="https://www.googleapis.com/drive/v3/",ENVOI="https://www.googleapis.com/upload/drive/v3/files";

/* ---------- données : r = réponses « matière|question|instant » -> lettres ratées ; d = réglages « chemin » -> {v, t} ;
   g = lignées : une sauvegarde supprimée puis recréée change de lignée, ses anciennes copies ne s'y mélangent pas ---------- */
const vide=()=>({v:1,g:[],r:{},d:{}});
const objet=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const err=(code,message)=>Object.assign(new Error(message||code),{code});
const texte=x=>typeof x==="string",textes=x=>Array.isArray(x)&&x.every(texte),nombre=Number.isFinite;
const jourIso=s=>texte(s)&&/^\d{4}-\d\d-\d\d$/.test(s);
/* forme attendue de chaque réglage ; ce qui n'y répond pas est écarté à la lecture */
const FORMES={
  "reglages/plan":v=>["jour","semaine"].includes(v.rythme)&&nombre(v.n)&&(v.serie===undefined||nombre(v.serie)),
  "reglages/retenus":v=>nombre(v.j)&&textes(v.vus)&&(v.rates===undefined||textes(v.rates)),
  "reglages/recue":v=>texte(v.p)&&nombre(v.n)&&textes(v.ids)&&(v.rev===undefined||nombre(v.rev)),
  "reglages/lien":v=>typeof v.on==="boolean",
  "reglages/semaine":v=>jourIso(v.semaine)&&texte(v.titre)&&nombre(v.le)&&textes(v.ids)&&v.ids.length>0&&v.ids.length<=100,
  base:v=>["g","m","hors"].includes(v.t)&&texte(v.k)&&typeof v.on==="boolean",
  faits:v=>texte(v.k)&&typeof v.actif==="boolean"&&jourIso(v.date),
  drapeaux:v=>texte(v.m)&&texte(v.id)
};
const forme=(k,v)=>{const f=FORMES[k]||/^(base|faits|drapeaux)\/[\w-]+$/.test(k)&&FORMES[k.split("/")[0]];return !!f&&(v===null||objet(v)&&f(v))};
/* un fichier d'un format inconnu n'est jamais réécrit : on s'arrête */
function lis(s){
  if(!s||!s.trim())return vide();
  let x;try{x=JSON.parse(s)}catch(e){throw err("illisible")}
  if(!objet(x)||x.v!==1||!objet(x.r)||!objet(x.d))throw err("illisible");
  const e=vide();if(textes(x.g))e.g=x.g;
  for(const [k,f] of Object.entries(x.r))if(/^[^|]+\|[^|]+\|[0-9a-z]+$/.test(k)&&typeof f==="string"&&/^[A-E]{0,5}$/.test(f))e.r[k]=f;
  for(const [k,o] of Object.entries(x.d))if(objet(o)&&nombre(o.t)&&forme(k,o.v))e.d[k]={v:o.v,t:o.t};
  return e;
}
/* questions personnelles, jamais publiées : un second fichier du même dossier caché. Forme vérifiée en entier, sinon rien n'est pris */
const question=q=>objet(q)&&["t","m","c","id","q"].every(k=>texte(q[k])&&q[k]&&(k==="q"||!q[k].includes("|")))&&[q.p,q.k].every(x=>textes(x)&&x.length===5)
  &&Array.isArray(q.v)&&q.v.length===5&&q.v.every(b=>typeof b==="boolean");
function lisPrive(s){
  let x;try{x=JSON.parse(s)}catch(e){throw err("prive")}
  if(!objet(x)||x.v!==1||x.type!=="prive"||!Array.isArray(x.banque)||!x.banque.length||!x.banque.every(question)||!objet(x.noms||{})||!textes(Object.values(x.noms||{})))throw err("prive");
  if(new Set(x.banque.map(q=>q.m+"|"+q.id)).size!==x.banque.length)throw err("prive");
  return {v:1,type:"prive",noms:x.noms||{},banque:x.banque,progression:x.progression};
}
/* dépôt : cours vus et QCM de la semaine. Un élément mal formé est écarté */
function lisDepot(s){
  let x;try{x=JSON.parse(s)}catch(e){throw err("depot")}
  if(!objet(x)||x.v!==1)throw err("depot");
  return {cours:(Array.isArray(x.cours)?x.cours:[]).filter(c=>objet(c)&&texte(c.k)&&/^[^|]+\|[^|]+$/.test(c.k)&&jourIso(c.date)),retires:(Array.isArray(x.retires)?x.retires:[]).filter(c=>objet(c)&&texte(c.k)&&/^[^|]+\|[^|]+$/.test(c.k)&&nombre(c.le)),semaine:objet(x.semaine)&&FORMES["reglages/semaine"](x.semaine)?x.semaine:null};
}
/* un cours déjà connu n'est pas touché : décoché à la main, seul ou dans un groupe, il le reste */
function applique(e,x){
  const n={...e.d},t=Date.now();let change=false;
  const met=(k,v)=>{n[k]={v,t:Math.max(t,(n[k]?.t||0)+1)};change=true};
  for(const c of x.cours){const id=c.k.replace(/[^A-Za-z0-9]+/g,"-"),k="faits/"+id;if((!(k in n)||n[k].v?.src==="retire")&&!n["base/hors-"+id]?.v?.on)met(k,{k:c.k,actif:true,date:c.date,src:"projets"})}
  /* cours pas encore terminé, retiré à la demande : une seule fois, il revient quand il est terminé ou recoché */
  for(const c of x.retires||[]){const k="faits/"+c.k.replace(/[^A-Za-z0-9]+/g,"-"),o=n[k];if(o?.v?.actif&&o.t<c.le)met(k,{...o.v,actif:false,src:"retire"})}
  if(x.semaine&&!((n["reglages/semaine"]?.v?.le||0)>=x.semaine.le)){const {semaine,titre,ids,le}=x.semaine;met("reglages/semaine",{semaine,titre,ids,le})}
  return change?{...e,d:n}:null;
}
const signature=e=>{const k=Object.keys(e.r);return k.length+"-"+k.reduce((a,x)=>Math.max(a,parseInt(x.split("|")[2],36)),0)+"-"+Object.values(e.d).reduce((a,o)=>a+o.t,0)};
const bilan=e=>({v:1,maj:new Date().toISOString(),
  reponses:Object.entries(e.r).map(([k,f])=>{const [m,id,t]=k.split("|");return {m,id,le:new Date(parseInt(t,36)).toISOString(),faux:f.split("")}}).sort((a,b)=>a.le.localeCompare(b.le)),
  reglages:Object.fromEntries(Object.entries(e.d).filter(([,o])=>o.v).map(([k,o])=>[k,o.v]))});
const lisJointe=p=>{try{return lis(JSON.stringify(p))}catch(e){throw err("prive")}};
const memes=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function choisit(k,a,b){
  if(a.t<b.t||a.t===b.t&&JSON.stringify(a.v)<JSON.stringify(b.v))[a,b]=[b,a];   /* a : le plus récent */
  if(a.v&&b.v){
    /* cartes revues le même jour sur deux appareils : on additionne */
    if(k==="reglages/retenus"&&a.v.j===b.v.j){
      const vus=[...new Set([...(a.v.vus||[]),...(b.v.vus||[])])].sort(),ra=a.v.rates||[];
      return {t:a.t,v:{j:a.v.j,vus,rates:[...(b.v.rates||[]).filter(x=>!ra.includes(x)),...ra].filter(x=>!vus.includes(x))}};
    }
    /* même série du jour préparée deux fois : la première reste, sauf si l'autre l'a complétée (rev) */
    if(k==="reglages/recue"&&a.v.p===b.v.p&&a.v.n===b.v.n&&(b.v.rev||0)>=(a.v.rev||0))return b;
  }
  return a;
}
function fusion(a,b){
  const e={v:1,g:[...new Set([...a.g,...b.g])].sort(),r:{...b.r,...a.r},d:{...b.d}};
  for(const [k,o] of Object.entries(a.d))e.d[k]=e.d[k]?choisit(k,o,e.d[k]):o;
  /* deux séries du même jour, composées chacune de son côté : celle où l'on a le plus répondu, sinon la première */
  const x=a.d["reglages/recue"],y=b.d["reglages/recue"];
  if(x?.v&&y?.v&&x.v.p===y.v.p&&x.v.n===y.v.n&&(x.v.rev||0)===(y.v.rev||0)){
    const t0=Math.min(x.t,y.t),f=new Set(Object.keys(e.r).filter(k=>parseInt(k.split("|")[2],36)>=t0).map(k=>k.slice(0,k.lastIndexOf("|")))),nb=o=>o.v.ids.filter(k=>f.has(k)).length,d=nb(x)-nb(y);
    if(d)e.d["reglages/recue"]=d>0?x:y;
  }
  return e;
}
/* lignées sans rien de commun : la sauvegarde a été supprimée puis recréée */
const etranger=(a,b)=>a.g.length>0&&b.g.length>0&&!a.g.some(x=>b.g.includes(x));
/* a contient-il quelque chose que b n'a pas ? */
const manque=(a,b)=>a.g.some(x=>!b.g.includes(x))||Object.keys(a.r).some(k=>!(k in b.r))||Object.entries(a.d).some(([k,o])=>!b.d[k]||!memes(o.v,b.d[k].v)||o.t!==b.d[k].t);

if(typeof module!=="undefined"){module.exports={vide,lis,lisPrive,lisDepot,applique,signature,bilan,fusion,manque,etranger};return}

/* ---------- appareil ---------- */
const litJ=(s,k)=>{try{return JSON.parse(s.getItem(k))}catch(e){return null}};
const CLE="qcmdes.compte";
let compte=litJ(localStorage,CLE),etat=null,brut=null;
if(!compte?.id)compte=null;
const base=()=>"qcmdes.c."+compte.id+".";
/* la mémoire absorbe ce qu'un autre onglet a écrit ; elle ne perd jamais une réponse */
function lit(){
  const s=localStorage.getItem(base()+"etat");
  if(!etat||s!==brut){let x=vide();try{x=lis(s)}catch(e){}etat=etat&&!etranger(etat,x)?fusion(etat,x):x;brut=s}
  return etat;
}
function garde(e){
  if(litJ(localStorage,CLE)?.id!==compte.id){location.reload();throw err("deconnecte")}
  etat=e;try{const s=JSON.stringify(e);localStorage.setItem(base()+"etat",s);brut=s;C.plein=false}catch(x){C.plein=true}
}
async function efface(id){
  Object.keys(localStorage).filter(k=>k.startsWith("qcmdes.c."+id+".")).forEach(k=>localStorage.removeItem(k));
  for(const k of [CLE,"qcmdes.jeton","qcmdes.liste","qcmdes.prefs"])localStorage.removeItem(k);   /* les cours cochés peuvent être personnels */
  await oublie();
}
addEventListener("storage",e=>{if(e.key===CLE||e.key===null)location.reload();else if(compte&&e.newValue&&e.key===base()+"etat")C.surChange?.();else if(compte&&e.newValue&&e.key==="qcmdes.jeton"&&C.etat==="pause")synchro()});
const range=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){C.plein=true}};

/* copie des questions personnelles sur l'appareil : trop grosse pour localStorage */
const CACHE="qcmdes.prive",oublie=async()=>{try{await caches.delete(CACHE)}catch(e){}};
const copie=async()=>{try{return await (await caches.open(CACHE)).match("prive-"+compte.id)||null}catch(e){return null}};
async function depose(s,md5){
  try{await (await caches.open(CACHE)).put("prive-"+compte.id,new Response(s,{headers:{"x-md5":md5}}))}catch(e){return false}
  if((await copie())?.headers.get("x-md5")!==md5)return false;
  range(base()+"prive",md5);return true;
}
if(!compte)oublie();

/* ---------- jeton Google : une heure environ, gardé sur l'appareil pour survivre à la fermeture du site ---------- */
const jetonEntier=()=>{const j=litJ(localStorage,"qcmdes.jeton");return j&&j.id===compte?.id&&j.exp>Date.now()?j:null},jeton=()=>jetonEntier()?.a??null;
const lie=()=>!!compte&&lit().d["reglages/lien"]?.v?.on===true;
let gis=null;
const prepare=()=>gis??=new Promise((ok,ko)=>{
  if(window.google?.accounts?.oauth2)return ok();
  const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;
  s.onload=()=>ok();s.onerror=()=>{gis=null;s.remove();ko(err("reseau"))};document.head.append(s);
});
const demande=({lien,...opt})=>prepare().then(()=>new Promise((ok,ko)=>{
  google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:lien?SCOPE+" "+LIEN:SCOPE,...opt,
    callback:r=>{
      if(r.error)return ko(err(r.error==="access_denied"?"refus":"google"));
      if(!google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE))return ko(err("refus"));
      ok({l:google.accounts.oauth2.hasGrantedAllScopes(r,LIEN),a:r.access_token,exp:Date.now()+(Number(r.expires_in)-60)*1000});
    },
    error_callback:e=>ko(err(e?.type==="popup_closed"?"ferme":e?.type==="popup_failed_to_open"?"bloque":"google"))}).requestAccessToken();
}));
async function api(url,opt={},a=jeton()){
  if(!a)throw err("jeton");
  let r;try{r=await fetch(url,{...opt,headers:{...opt.headers,Authorization:"Bearer "+a}})}catch(e){throw err("reseau")}
  if(r.status===401){localStorage.removeItem("qcmdes.jeton");throw err("jeton")}
  if(!r.ok)throw err(r.status===404?"absent":"drive","Drive "+r.status);
  return r;
}
const qui=async a=>{const u=(await (await api(API+"about?fields="+encodeURIComponent("user(emailAddress,permissionId)"),{},a)).json()).user;
  if(!/^[\w-]+$/.test(u?.permissionId||""))throw err("google");return {id:u.permissionId,mail:u.emailAddress||""}};
const poseJeton=j=>localStorage.setItem("qcmdes.jeton",JSON.stringify(j));

/* ---------- synchronisation : lire, fusionner, n'écrire que s'il manque quelque chose ---------- */
const fichiers=async()=>((await (await api(API+"files?"+new URLSearchParams({spaces:"appDataFolder",q:`name='${NOM}'`,orderBy:"createdTime",pageSize:"100",fields:"files(id,createdTime)"}))).json()).files||[])
  .sort((a,b)=>(a.createdTime||"").localeCompare(b.createdTime||"")||a.id.localeCompare(b.id));   /* même ordre sur tous les appareils */
const prives=async()=>((await (await api(API+"files?"+new URLSearchParams({spaces:"appDataFolder",q:`name='${PRIVE}'`,orderBy:"createdTime",pageSize:"100",fields:"files(id,createdTime,modifiedTime,md5Checksum,appProperties)"}))).json()).files||[])
  .sort((a,b)=>(a.createdTime||"").localeCompare(b.createdTime||"")||a.id.localeCompare(b.id));
/* la copie d'ici suit le fichier du Drive. Repère « prive » : empreinte attendue, ou « refus:… » si elle ne peut pas être gardée ici.
   lu : empreinte des questions chargées dans cette page ; sur : le Drive a répondu */
let lu=null,sur=true;
const repere=()=>localStorage.getItem(base()+"prive");
async function amene(){
  sur=false;
  const f=(await prives())[0],m=f?.md5Checksum;
  if(!f){localStorage.removeItem(base()+"prive");if(await copie())await oublie()}
  else if(repere()!=="refus:"+m){
    range(base()+"prive",m);
    if((await copie())?.headers.get("x-md5")!==m){
      const s=await (await api(API+"files/"+f.id+"?alt=media")).text();
      try{lisPrive(s)}catch(e){range(base()+"prive","refus:"+m);throw e}
      if(!await depose(s,m)){range(base()+"prive","refus:"+m);throw err("copie")}
    }
  }
  sur=true;
  if(lu!==(f?m:null)&&!repere()?.startsWith("refus:")){if(m)sessionStorage.setItem("qcmdes.essai",m);C.surPrive?.()}
}
async function envoie(url,methode,meta,s){
  const lim="qcmdes"+Math.random().toString(36).slice(2);
  const corps=`--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${lim}\r\nContent-Type: application/json\r\n\r\n${s}\r\n--${lim}--`;
  return (await api(url+"?uploadType=multipart&fields=id,md5Checksum",{method:methode,headers:{"Content-Type":"multipart/related; boundary="+lim},body:corps})).json();
}
const cree=(nom,s)=>envoie(ENVOI,"POST",{name:nom,parents:["appDataFolder"]},s);
const visibles=async()=>((await (await api(API+"files?"+new URLSearchParams({spaces:"drive",q:"trashed=false",orderBy:"createdTime",pageSize:"100",fields:"files(id,name,mimeType,parents,createdTime,modifiedTime,md5Checksum,appProperties)"}))).json()).files||[])
  .sort((a,b)=>(a.createdTime||"").localeCompare(b.createdTime||"")||a.id.localeCompare(b.id));
/* à la corbeille : un dossier peut contenir des fichiers que le site ne voit pas. « net » : effacement définitif demandé par l'utilisateur */
const jette=async(f,net)=>{try{await api(API+"files/"+f.id,net?{method:"DELETE"}:{method:"PATCH",headers:{"Content-Type":"application/json"},body:'{"trashed":true}'})}catch(e){if(e.code!=="absent")throw e}};
const DOSSIER="application/vnd.google-apps.folder";
/* prend ce qui a été déposé, rend les résultats. Crée ce qui manque ; en double (deux appareils reliés ensemble), le plus ancien reste */
async function relie(){
  if(!lie()||!jetonEntier()?.l)return false;
  const estD=f=>f.mimeType===DOSSIER&&f.name==="ADR";
  let l=await visibles();
  if(!l.some(estD)){await api(API+"files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"ADR",mimeType:DOSSIER})});l=await visibles()}
  const [dossier,...autres]=l.filter(estD);if(!dossier)return false;
  for(const f of autres)if(!l.some(x=>x.parents?.includes(f.id)))await jette(f);
  const de=n=>l.filter(f=>f.name===n),neuf=(nom,s,plus)=>envoie(ENVOI,"POST",{name:nom,parents:[dossier.id],...plus},s);
  const lire=async f=>(await api(API+"files/"+f.id+"?alt=media")).text(),vu=(n,m)=>localStorage.getItem(base()+n)===m;
  const ecris=(f,s)=>api(ENVOI+"/"+f.id+"?uploadType=media&fields=id",{method:"PATCH",headers:{"Content-Type":"application/json"},body:s});
  const recent=(a,b)=>(a?.modifiedTime||"")>(b?.modifiedTime||"");

  /* questions : ce qui est déposé l'emporte, sauf sur un import plus récent. « depuis » marque une copie venue du dossier, dont la date ne compte pas */
  const [q,...qs]=de(QUESTIONS),tete=qs.reduce((a,b)=>recent(b,a)?b:a,q);
  if(!q){const p=(await prives())[0];await neuf(QUESTIONS,p?await lire(p):"{}")}
  else if(qs.length||tete.md5Checksum!==repere()&&!vu("questions",tete.md5Checksum)){
    const p=(await prives())[0];
    if(p?.md5Checksum!==tete.md5Checksum){
      if(recent(p,tete)&&p.appProperties?.depuis!==p.md5Checksum)await ecris(q,await lire(p));
      else{
        const s=await lire(tete);let bon=true;try{lisPrive(s)}catch(e){bon=false}   /* vide ou en cours d'écriture : on garde les questions d'avant */
        const depuis={appProperties:{depuis:tete.md5Checksum}};
        if(bon)await (p?envoie(ENVOI+"/"+p.id,"PATCH",depuis,s):envoie(ENVOI,"POST",{name:PRIVE,parents:["appDataFolder"],...depuis},s));
        range(base()+"questions",tete.md5Checksum);
      }
    }
    for(const f of qs)await jette(f);
  }

  const ds=de(DEPOT);let change=false;
  if(!ds.length)await neuf(DEPOT,'{"v":1,"cours":[],"semaine":null}');
  for(const [i,d] of ds.entries()){
    if(i||!vu("depot",d.md5Checksum)){
      let x=null;try{x=lisDepot(await lire(d))}catch(e){if(e.code!=="depot")throw e}
      const e=x&&applique(lit(),x);if(e){garde(e);sale=change=true;plusTard()}
    }
    if(i)await jette(d);else range(base()+"depot",d.md5Checksum);
  }

  const [r,...rs]=de(RESULTATS),e=lit(),sig=signature(e),meta={appProperties:{sig}};
  if(!r)await neuf(RESULTATS,JSON.stringify(bilan(e)),meta);
  else if(r.appProperties?.sig!==sig)await envoie(ENVOI+"/"+r.id,"PATCH",meta,JSON.stringify(bilan(e)));
  for(const f of rs)await jette(f);
  return change;
}
/* l'autorisation de plus se demande depuis un clic */
async function autorise(){
  if(jetonEntier()?.l)return true;
  const j=await demande({login_hint:compte.mail,lien:true}),u=await qui(j.a);if(u.id!==compte.id)throw err("autre");poseJeton({...j,id:u.id});return j.l;
}
const pose=s=>{C.etat=s;if(s==="ok")C.quand=new Date();C.surEtat?.(s)};
async function passe(){
  if(!compte)return;
  if(!jeton()){pose("pause");return}
  pose("cours");envoye=false;
  try{
    const l=await fichiers(),kF=base()+"fichier",connu=localStorage.getItem(kF);
    if(!l.length&&connu){
      /* sauvegarde supprimée depuis un autre appareil : ne pas la recréer */
      try{await api(API+"files/"+encodeURIComponent(connu)+"?fields=id")}catch(e){if(e.code==="absent"){pose("ok");await efface(compte.id);location.reload();return}throw e}
      throw err("drive");
    }
    let loin=vide(),premier=null;
    for(const f of l){const x=lis(await (await api(API+"files/"+f.id+"?alt=media")).text());premier??=x;loin=fusion(loin,x)}
    if(etranger(lit(),loin)){
      /* supprimée puis recréée depuis un autre appareil : l'ancienne copie d'ici s'efface */
      Object.keys(localStorage).filter(k=>k.startsWith(base())).forEach(k=>localStorage.removeItem(k));
      etat=null;garde(loin);range(kF,l[0].id);sale=false;pose("ok");location.reload();return;
    }
    const avant=lit(),e=fusion(avant,loin);if(!e.g.length)e.g=[Math.random().toString(36).slice(2)];
    const neuf=manque(e,avant);
    if(neuf)garde(e);
    if(!l.length){
      range(kF,(await cree(NOM,JSON.stringify(e))).id);envoye=true;
    }else{
      range(kF,l[0].id);envoye=manque(e,premier);
      if(envoye)await api(ENVOI+"/"+l[0].id+"?uploadType=media&fields=id",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(e)});
      for(const f of l.slice(1))await api(API+"files/"+f.id,{method:"DELETE"});   /* deux premières connexions simultanées */
    }
    sale=manque(lit(),e);if(sale)plusTard();
    let recu=false;C.lienKo=false;try{recu=await relie()}catch(x){if(x.code==="jeton")throw x;C.lienKo=true;console.warn("Lien non synchronisé",x.code||x)}
    try{await amene()}catch(x){if(x.code==="jeton")throw x;console.warn("Questions personnelles non chargées",x.code||x)}   /* n'empêche jamais la sauvegarde des réponses */
    pose("ok");if(neuf||recu)C.surChange?.();
  }catch(x){pose(x.code==="jeton"?"pause":x.code==="reseau"?"reseau":x.code==="illisible"?"illisible":"erreur");if(!x.code)console.error(x)}
}
let file=Promise.resolve(),attente=0,sale=false,envoye=false;
const synchro=()=>{clearTimeout(attente);attente=0;return file=file.then(passe)};
function plusTard(){if(!attente)attente=setTimeout(synchro,15000)}
function ecrit(change){const e=lit(),n={v:1,g:e.g,r:{...e.r},d:{...e.d}};change(n);garde(n);sale=true;plusTard()}

/* ---------- ce que la page utilise ---------- */
const rep=(k,f)=>{const [m,id,t]=k.split("|");return {k,m,id,t:parseInt(t,36),faux:f.split("")}};
const db={
  collection:n=>({get:async()=>({docs:Object.entries(lit().d).filter(([k,o])=>k.startsWith(n+"/")&&o.v).map(([k,o])=>({id:k.slice(n.length+1),data:()=>structuredClone(o.v)}))})}),
  doc:k=>{const met=v=>ecrit(e=>{e.d[k]={v,t:Math.max(Date.now(),(e.d[k]?.t||0)+1)}});return {
    get:async()=>{const o=lit().d[k];return {exists:!!o?.v,data:()=>structuredClone(o.v)}},
    set:async v=>met(structuredClone(v)),delete:async()=>met(null)}}
};
const C=window.Compte={
  etat:"",quand:null,plein:false,lienKo:false,surEtat:null,surChange:null,
  db,synchro,prepare,
  get compte(){return compte},get prefixe(){return base()+"k."},get enAttente(){return sale||C.etat!=="ok"},
  reponses:()=>Object.entries(lit().r).map(([k,f])=>rep(k,f)),
  reponse(m,id,faux){let t=Date.now();const r=lit().r;while(`${m}|${id}|${t.toString(36)}` in r)t++;const k=`${m}|${id}|${t.toString(36)}`;ecrit(e=>{e.r[k]=faux.join("")});return rep(k,faux.join(""))},
  /* à appeler depuis un clic : Google ouvre une fenêtre */
  async connecte(){
    const j=await demande({prompt:"select_account"}),u=await qui(j.a);
    const avait=localStorage.getItem("qcmdes.c."+u.id+".etat");
    localStorage.setItem(CLE,JSON.stringify(u));poseJeton({...j,id:u.id});compte=u;etat=brut=null;
    await synchro();
    if(C.etat!=="ok"){const c=C.etat;compte=null;if(avait===null)await efface(u.id);else{localStorage.removeItem(CLE);localStorage.removeItem("qcmdes.jeton")}throw err(c)}
    location.reload();
  },
  async reprend(){
    if(!jeton()){const j=await demande({prompt:"",login_hint:compte.mail,lien:lie()}),u=await qui(j.a);if(u.id!==compte.id)throw err("autre");poseJeton({...j,id:u.id})}
    if(repere()?.startsWith("refus:"))localStorage.removeItem(base()+"prive");   /* demande explicite : nouvel essai */
    await synchro();
  },
  surPrive:null,
  /* questions personnelles gardées ici, ou null */
  async prive(){
    const essai=sessionStorage.getItem("qcmdes.essai"),r=await copie();sessionStorage.removeItem("qcmdes.essai");
    if(r)try{const x=lisPrive(await r.text());lu=r.headers.get("x-md5");return x}catch(e){await oublie()}   /* copie abîmée : retéléchargée */
    if(essai)range(base()+"prive","refus:"+essai);   /* rechargé pour elle et toujours absente : ne pas tourner en rond */
    return null;
  },
  /* attendPrive : ces questions arrivent, la page ne les a pas encore. doutePrive : une question inconnue n'est pas forcément retirée de la banque */
  get attendPrive(){const m=compte&&repere();return !!m&&!m.startsWith("refus:")&&m!==lu},
  get doutePrive(){return !sur||!!compte&&repere()!==lu},
  get jetonValable(){return !!jeton()},
  get lie(){return lie()},
  /* lien avec l'assistant : à appeler depuis un clic. Le couper laisse les fichiers dans le Drive */
  async relie(on){
    if(on&&!await autorise())throw err("lien");
    ecrit(e=>{e.d["reglages/lien"]={v:{on},t:Math.max(Date.now(),(e.d["reglages/lien"]?.t||0)+1)}});await synchro();
    if(C.etat!=="ok")throw err(C.etat);
  },
  /* remplace les questions personnelles ; les réponses jointes s'ajoutent, sans rien effacer. À appeler depuis un clic */
  async importe(s){
    const x=lisPrive(s),p=x.progression===undefined?null:lisJointe(x.progression);delete x.progression;
    await C.reprend();if(C.etat!=="ok")throw err(C.etat);
    /* réponses d'abord : si l'envoi s'arrête en route, réimporter complète sans doublon */
    if(p){garde(fusion(lit(),{...p,g:[]}));sale=true;await synchro();if(C.etat!=="ok")throw err(C.etat)}
    const t=JSON.stringify(x),q=file.then(async()=>{
      const l=await prives();
      const f=l.length?await (await api(ENVOI+"/"+l[0].id+"?uploadType=media&fields=id,md5Checksum",{method:"PATCH",headers:{"Content-Type":"application/json"},body:t})).json():await cree(PRIVE,t);
      for(const y of l.slice(1))await api(API+"files/"+y.id,{method:"DELETE"});
      if(!await depose(t,f.md5Checksum)){range(base()+"prive","refus:"+f.md5Checksum);throw err("copie")}
    });file=q.catch(()=>{});await q;
    return x.banque.length;
  },
  /* pas de révocation ici : retirer l'accès effacerait la sauvegarde du Drive */
  async deconnecte(force){
    await synchro();
    if(C.etat==="ok"&&sale)await synchro();   /* un dépôt vient d'arriver : le ranger avant de conclure */
    /* un autre appareil a pu écrire au même instant et recouvrir nos réponses : relire avant d'effacer la copie d'ici.
       ponytail: fenêtre réduite, pas nulle ; un fichier par appareil si cela arrive un jour */
    for(let i=0;i<3&&!C.enAttente;i++){await new Promise(ok=>setTimeout(ok,2500));await synchro();if(!envoye)break}
    if(C.enAttente&&!force)throw err("attente");await efface(compte.id);location.reload()},
  async supprime(){
    /* le dossier visible contient aussi des données : sans l'autorisation il resterait, sans rien dire */
    if(lit().d["reglages/lien"]&&!await autorise()&&lie())throw err("lienSuppr");
    await C.reprend();if(C.etat!=="ok")throw err(C.etat);
    if(lie()&&!jetonEntier()?.l)throw err("lienSuppr");   /* lien créé ailleurs, appris à l'instant */
    const balaie=async()=>{if(jetonEntier()?.l)for(const f of (await visibles()).filter(f=>f.mimeType!==DOSSIER))await jette(f,true)};
    const p=file.then(async()=>{await balaie();for(const f of [...await prives(),...await fichiers()])await api(API+"files/"+f.id,{method:"DELETE"});
      if(jetonEntier()?.l){await new Promise(ok=>setTimeout(ok,2500));await balaie()}   /* un autre appareil finissait peut-être sa synchronisation */
    });file=p.catch(()=>{});await p;clearTimeout(attente);
    const a=jeton();await efface(compte.id);
    await prepare().then(()=>new Promise(ok=>{setTimeout(ok,3000);google.accounts.oauth2.revoke(a,ok)})).catch(()=>{});
    location.reload();
  }
};
addEventListener("online",()=>{if(compte)synchro()});
document.addEventListener("visibilitychange",()=>{if(compte&&(document.hidden?sale:C.etat))synchro()});
})();
