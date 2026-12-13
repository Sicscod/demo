(function(){
const CATS_OUT=["Еда","Подарки","Бытовое","Подписки","Транспорт","Другое"];
const CATS_IN=["Уроки","Родители","Стипендия","Другое"];
const MONTHS=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
const fmt=n=>(n<0?"−":"")+Math.abs(Math.round(n)).toLocaleString("ru-RU").replace(/,/g," ")+" ₸";
const pad=n=>String(n).padStart(2,"0");
const iso=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const today=()=>iso(new Date());
const human=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("ru-RU",{day:"numeric",month:"long",weekday:"short"})};
const humanShort=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("ru-RU",{day:"numeric",month:"long"})};
const $=id=>document.getElementById(id);
let db=null, cfg=null, plan=null, tx=[], students=[], kind="out", cat="Еда", cur="KZT";
const RATE=()=>(cfg&&cfg.rate)||70;
const fmtY=n=>(n<0?"−":"")+(Math.round(Math.abs(n)*100)/100).toLocaleString("ru-RU",{maximumFractionDigits:2}).replace(/,(?=\d{3})/g," ")+" ¥";
// money in tenge: {amount, kzt}; in yuan: {amount (₸ equivalent), cny}
function money(kztAmount,c){c=c||"KZT"; if(c==="CNY"){const y=Math.round(kztAmount/RATE()*100)/100; return {amount:Math.round(y*RATE()),cny:y}} return {amount:Math.round(kztAmount),kzt:Math.round(kztAmount)}}
function wallets(){
  const w=cfg&&cfg.wallets; if(!w) return null;
  let k=w.kzt||0, y=w.cny||0;
  tx.forEach(x=>{if(typeof x.kzt==="number") k+=x.kzt; if(typeof x.cny==="number") y+=x.cny});
  return {kzt:k,cny:Math.round(y*100)/100};
}

$("date").value=today();
function renderChips(){
  const list=kind==="out"?CATS_OUT:CATS_IN;
  if(!list.includes(cat)) cat=list[0];
  const box=$("cats"); box.textContent="";
  list.forEach(c=>{const b=document.createElement("button");b.type="button";b.className="chip";b.textContent=c;b.setAttribute("aria-pressed",String(c===cat));b.onclick=()=>{cat=c;renderChips()};box.append(b)});
}
function setKind(k){kind=k;$("tOut").setAttribute("aria-pressed",String(k==="out"));$("tIn").setAttribute("aria-pressed",String(k==="in"));renderChips();updPh()}
function setCur(c){cur=c;$("cKzt").setAttribute("aria-pressed",String(c==="KZT"));$("cCny").setAttribute("aria-pressed",String(c==="CNY"));updPh()}
function updPh(){
  const s=cur==="CNY"?"¥":"₸";
  $("amt").step=cur==="CNY"?"any":"1";
  $("amt").placeholder="Сумма, "+s;
  updConv();
}
function updConv(){
  const v=Number($("amt").value); let t="";
  if(v>0&&cur==="CNY") t="= "+fmt(v*RATE())+" по курсу "+RATE();
  $("conv").textContent=t;
}
$("amt").addEventListener("input",updConv);
$("tOut").onclick=()=>setKind("out"); $("tIn").onclick=()=>setKind("in");
// conversion
let fxDir="YK";
$("fxDate").value=today();
function fxCalc(){const a=Number($("fxAmt").value), r=Number($("fxRate").value); if(!(a>0&&r>0)) return null;
  return fxDir==="YK"?{cny:-Math.round(a*100)/100,kzt:Math.round(a*r)}:{kzt:-Math.round(a),cny:Math.round(a/r*100)/100}}
function fxUpd(){$("dYK").setAttribute("aria-pressed",String(fxDir==="YK"));$("dKY").setAttribute("aria-pressed",String(fxDir==="KY"));
  $("fxAmt").placeholder="Поменял, "+(fxDir==="YK"?"¥":"₸");
  const c=fxCalc(); $("fxOut").textContent=c?("Получишь: "+(fxDir==="YK"?fmt(c.kzt):fmtY(c.cny))):""}
$("dYK").onclick=()=>{fxDir="YK";fxUpd()}; $("dKY").onclick=()=>{fxDir="KY";fxUpd()};
$("fxAmt").addEventListener("input",fxUpd); $("fxRate").addEventListener("input",fxUpd); fxUpd();
$("fx").addEventListener("submit",async e=>{
  e.preventDefault(); if(!db) return; const c=fxCalc(); if(!c) return;
  const r=Number($("fxRate").value); const b=$("fxBtn"); b.disabled=true;
  try{
    await db.collection("tx").add({date:$("fxDate").value||today(),amount:Math.round(c.kzt+c.cny*RATE()),kzt:c.kzt,cny:c.cny,cat:"Обмен",note:(fxDir==="YK"?"¥ → ₸":"₸ → ¥")+" · курс "+r,ts:Date.now()});
    status("Записал обмен: "+(fxDir==="YK"?fmtY(-c.cny)+" → "+fmt(c.kzt):fmt(-c.kzt)+" → "+fmtY(c.cny)));
    $("fxAmt").value=""; fxUpd();
  }catch(err){status("Не получилось записать обмен.")}
  b.disabled=false;
});
$("cKzt").onclick=()=>setCur("KZT"); $("cCny").onclick=()=>setCur("CNY"); renderChips();

function foodRate(day){
  for(const r of (cfg&&cfg.food)||[]) if(day>=r.from&&day<=r.to) return r.perDay;
  return (cfg&&cfg.food&&cfg.food.length)?cfg.food[cfg.food.length-1].perDay:0;
}
const WD=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
function parseD(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}
function lessonDates(st,n,until){
  const out=[]; const d=parseD(st.next);
  for(let i=0;i<800&&(n==null||out.length<n);i++){const ds=iso(d); if(until&&ds>until) break; if(st.days.includes(d.getDay())) out.push(ds); d.setDate(d.getDate()+1)}
  return out;
}
// every future event the forecast counts: {date, amount, kind}
function recurOcc(r,end){
  const out=[]; const [fy,fm]=r.from.split("-").map(Number);
  let y=fy, m=fm-1;
  for(let i=0;i<60;i++){
    const last=new Date(y,m+1,0).getDate();
    const ds=y+"-"+pad(m+1)+"-"+pad(Math.min(r.day,last));
    if(ds>end) break;
    const key=r.id+":"+ds.slice(0,7);
    if(!(r.until&&ds>r.until)) out.push({date:ds,amount:r.amount,key,label:r.label,cat:r.cat,r});
    m++; if(m>11){m=0;y++}
  }
  return out;
}
function received(key){return tx.some(x=>x.recKey===key)}
function events(end){
  const ev=[];
  for(const p of plan.items) if(!p.done && p.date<=end && p.group!=="lesson") ev.push({date:p.date,amount:p.amount,kind:p.amount>0?"in":"bill"});
  for(const r of (cfg.recurring||[])) for(const o of recurOcc(r,end)) if(!received(o.key)) ev.push({date:o.date,amount:o.amount,kind:o.amount>0?"in":"bill"});
  for(const st of students){const ds=lessonDates(st,null,end).slice(Math.max(0,st.paid)); ds.forEach(d=>ev.push({date:d,amount:st.price,kind:"lesson"}))}
  const t=today();
  const loggedToday=tx.filter(x=>x.date===t&&x.cat==="Еда").reduce((s,x)=>s-x.amount,0);
  const d=new Date();
  for(let i=0;i<800;i++){const ds=iso(d); if(ds>end) break; const r=foodRate(ds); const v=i===0?Math.max(0,r-loggedToday):r; if(v) ev.push({date:ds,amount:-v,kind:"food"}); d.setDate(d.getDate()+1)}
  // overdue items count as arriving today
  ev.forEach(e=>{if(e.date<t) e.date=t});
  return ev;
}
function compute(){
  if(!cfg||!plan) return null;
  const end=cfg.goalDate;
  const bal=(cfg.startBalance||0)+tx.reduce((s,x)=>s+x.amount,0);
  const ev=events(end);
  const forecast=bal+ev.reduce((s,e)=>s+e.amount,0);
  const lessons=ev.filter(e=>e.kind==="lesson").reduce((s,e)=>s+e.amount,0);
  return {bal,ev,forecast,noLessons:forecast-lessons};
}
function render(){
  const c=compute(); if(!c) return;
  $("forecast").textContent=fmt(c.forecast);
  $("now").textContent=fmt(c.bal);
  const w=wallets(); $("walletsBox").hidden=!w;
  if(w){$("wKzt").textContent=fmt(w.kzt); $("wCny").textContent=fmtY(w.cny); $("wCnyK").textContent="≈ "+fmt(w.cny*RATE())+" · курс "+RATE()}
  $("meet").textContent=humanShort(cfg.goalDate)+(cfg.meetConfirmed?"":" (уточнить)");
  $("noLessons").textContent=fmt(c.noLessons);
  const pill=$("pill"), g=cfg.goal||0;
  $("goalRow").hidden=!g; $("goal").textContent=fmt(g);
  if(g){
    const free=c.forecast-g;
    if(free<0){pill.className="pill bad";pill.textContent="До цели не хватает "+fmt(-free)}
    else if(free<20000){pill.className="pill tight";pill.textContent="Почти впритык"}
    else {pill.className="pill ok";pill.textContent="Сверх цели "+fmt(free)}
  } else {
    const days=Math.max(0,Math.round((parseD(cfg.goalDate)-parseD(today()))/86400000));
    pill.className="pill ok"; pill.textContent="Копим по максимуму · осталось "+days+" дн.";
  }
  if(document.activeElement!==$("meetIn")) $("meetIn").value=cfg.goalDate;
  if(document.activeElement!==$("goalIn")) $("goalIn").value=g;
  if(document.activeElement!==$("start")) $("start").value=cfg.startBalance||0;
  renderMonths(c); renderRecur(); renderStudents(); renderPlan(); renderHist(); renderCats();
}
function renderMonths(c){
  const box=$("months"); box.textContent="";
  const byM={};
  c.ev.forEach(e=>{const k=e.date.slice(0,7); const m=byM[k]||(byM[k]={in:0,lesson:0,food:0,bill:0}); m[e.kind]+=e.amount});
  const keys=Object.keys(byM).sort();
  let run=c.bal; const ends=[];
  keys.forEach(k=>{const m=byM[k]; run+=m.in+m.lesson+m.food+m.bill; ends.push(run)});
  const max=Math.max(...ends,1);
  keys.forEach((k,i)=>{
    const m=byM[k]; const [y,mo]=k.split("-").map(Number);
    const el=document.createElement("div"); el.className="mo";
    const a=document.createElement("b"); a.textContent=MONTHS[mo-1]+(k===cfg.goalDate.slice(0,7)?" · до "+Number(cfg.goalDate.slice(8))+"-го":"");
    const e=document.createElement("span"); e.className="num end"; e.textContent=fmt(ends[i]);
    const p=document.createElement("div"); p.className="parts num";
    const bits=[];
    if(m.in) bits.push("доход +"+fmt(m.in).replace("−",""));
    if(m.lesson) bits.push("уроки +"+fmt(m.lesson));
    if(m.food) bits.push("еда "+fmt(m.food));
    if(m.bill) bits.push("подписки "+fmt(m.bill));
    p.textContent=bits.join(" · ");
    const bar=document.createElement("div"); bar.className="mobar"; const bi=document.createElement("i"); bi.style.width=Math.max(0,ends[i]/max*100)+"%"; bar.append(bi);
    el.append(a,e,p,bar); box.append(el);
  });
}
function renderRecur(){
  const box=$("recur"); box.textContent=""; const t=today(), end=cfg.goalDate;
  const list=cfg.recurring||[];
  if(!list.length){const e=document.createElement("div");e.className="note";e.textContent="Регулярных поступлений пока нет.";box.append(e);return}
  list.forEach(r=>{
    const next=recurOcc(r,end).find(o=>!received(o.key));
    const sub=(r.day>=28?"в конце месяца":r.day+"-го числа")+" · с "+humanShort(r.from)+(next?" · следующее "+humanShort(next.date):"");
    const el=row(r.label, sub, next&&next.date<t, (r.amount>0?"+":"−")+fmt(Math.abs(r.amount)), r.amount>0);
    if(next){el.append(button(r.amount>0?"Пришло":"Оплачено", r.amount>0?"go":"", async()=>{
      try{await db.collection("tx").add({date:today(),...money(next.amount,r.cur),cat:r.cat,note:r.label+" · "+MONTHS[Number(next.date.slice(5,7))-1],recKey:next.key,ts:Date.now()})}catch(e){status("Не получилось сохранить.")}
    }))}
    box.append(el);
  });
}
function renderPlan(){
  const box=$("plan"); box.textContent=""; const t=today();
  const undone=plan.items.filter(p=>!p.done&&p.date<=cfg.goalDate&&p.group!=="lesson").sort((a,b)=>a.date.localeCompare(b.date));
  undone.forEach(p=>{
    const el=row(p.label, human(p.date), p.date<t, (p.amount>0?"+":"−")+fmt(Math.abs(p.amount)), p.amount>0);
    el.append(button(p.amount>0?"Пришло":"Оплачено", p.amount>0?"go":"", ()=>markDone(p))); box.append(el);
  });
  if(!undone.length){const e=document.createElement("div");e.className="note";e.textContent="Всё ожидаемое уже пришло.";box.append(e)}
}
function renderStudents(){
  const box=$("students"); box.textContent="";
  if(!students.length){const e=document.createElement("div");e.className="note";e.textContent="Учеников пока нет.";box.append(e);return}
  students.slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(st=>{
    const el=document.createElement("div"); el.className="stu";
    const h=document.createElement("div"); h.className="stu-h";
    const n=document.createElement("b"); n.textContent=st.name;
    const p=document.createElement("span"); p.className="paid num";
    if(st.paid>1){p.textContent="оплачено ещё "+st.paid}
    else if(st.paid===1){p.className+=" due";p.textContent="оплачен последний урок"}
    else if(st.paid===0){p.className+=" due";p.textContent="нужно оплатить"}
    else {p.className+=" debt";p.textContent="долг "+(-st.paid)+" ур. · "+fmt(-st.paid*st.price)}
    h.append(n,p);
    const meta=document.createElement("div"); meta.className="small muted"; meta.textContent=st.days.map(x=>WD[x]).join(" / ")+" · "+st.time+" · "+fmt(st.price)+" за урок";
    const les=document.createElement("div"); les.className="les";
    const dates=lessonDates(st,Math.max(4,st.paid+2));
    dates.forEach((d,i)=>{const s=document.createElement("span");s.className=i<st.paid?"ok":"no";s.textContent=human(d).replace(/,/,"")+(i<st.paid?" ✓":"");les.append(s)});
    const np=document.createElement("div"); np.className="nextpay";
    const payIdx=Math.max(0,st.paid); const payDate=lessonDates(st,payIdx+1)[payIdx];
    const b=document.createElement("b"); b.textContent=human(payDate);
    np.append(st.paid>0?"Следующая оплата: до урока ":"Оплатить к уроку ", b);
    const acts=document.createElement("div"); acts.className="acts";
    const done=document.createElement("button"); done.type="button"; done.className="btn go"; done.textContent="Урок "+dates[0].slice(8)+"."+dates[0].slice(5,7)+" проведён";
    done.onclick=async()=>{done.disabled=true; try{const nx=lessonDates({...st,next:iso(new Date(parseD(dates[0]).getTime()+86400000))},1)[0]; await db.doc("students/"+st.id).update({next:nx,paid:st.paid-1})}catch(e){status("Не получилось сохранить.")} done.disabled=false};
    const num=document.createElement("input"); num.type="number"; num.min="1"; num.step="1"; num.value="4"; num.inputMode="numeric"; num.id="pay-"+st.id; num.setAttribute("aria-label","Сколько уроков оплатил");
    const pay=document.createElement("button"); pay.type="button"; pay.className="btn"; pay.textContent="Оплатил уроков";
    pay.onclick=async()=>{const k=Math.round(Number(num.value)); if(!k||k<1) return; pay.disabled=true;
      try{await db.collection("tx").add({date:today(),...money(k*st.price,"KZT"),cat:"Уроки",note:st.name+" · "+k+" ур.",ts:Date.now()}); await db.doc("students/"+st.id).update({paid:st.paid+k}); status("Записал: "+st.name+" оплатил "+k+" ур. (+"+fmt(k*st.price)+")")}
      catch(e){status("Не получилось сохранить.")} pay.disabled=false};
    const undo=document.createElement("button"); undo.type="button"; undo.className="x"; undo.textContent="↩ отменить проведённый";
    undo.onclick=async()=>{undo.disabled=true; try{const d=parseD(st.next); for(let i=0;i<14;i++){d.setDate(d.getDate()-1); if(st.days.includes(d.getDay())) break}
      await db.doc("students/"+st.id).update({next:iso(d),paid:st.paid+1})}catch(e){status("Не получилось сохранить.")} undo.disabled=false};
    acts.append(done,num,pay,undo);
    el.append(h,meta,les,np,acts); box.append(el);
  });
}
function row(title,sub,late,amount,isIn){
  const el=document.createElement("div"); el.className="item";
  const t=document.createElement("div"); t.className="t";
  const a=document.createElement("div"); a.textContent=title;
  if(late){const l=document.createElement("span");l.className="late";l.textContent="ждём";a.append(l)}
  const s=document.createElement("div"); s.className="small muted"; s.textContent=sub;
  t.append(a,s);
  const m=document.createElement("span"); m.className="num "+(isIn?"amt-in":"amt-out"); m.textContent=amount;
  el.append(t,m); return el;
}
function button(label,cls,fn){const b=document.createElement("button");b.type="button";b.className="btn "+cls;b.textContent=label;b.onclick=fn;return b}
function renderHist(){
  const box=$("hist"); box.textContent="";
  const list=[...tx].sort((a,b)=>b.date.localeCompare(a.date)||(b.ts||0)-(a.ts||0));
  if(!list.length){const e=document.createElement("div");e.className="note";e.textContent="Пока пусто. Запиши первую трату выше или просто напиши её Claude.";box.append(e);return}
  let last="";
  list.slice(0,80).forEach(x=>{
    if(x.date!==last){last=x.date;const d=document.createElement("div");d.className="day";d.textContent=human(x.date);box.append(d)}
    const isFx=typeof x.kzt==="number"&&typeof x.cny==="number";
    const amtTxt=isFx?((x.cny<0?"−":"+")+fmtY(Math.abs(x.cny))+" → "+(x.kzt<0?"−":"+")+fmt(Math.abs(x.kzt))):typeof x.cny==="number"?((x.cny>0?"+":"−")+fmtY(Math.abs(x.cny))):(x.amount>0?"+":"−")+fmt(Math.abs(x.amount));
    const el=row(x.cat+(x.note?" · "+x.note:""), "", false, amtTxt, x.amount>0);
    el.querySelector(".t .small").remove();
    const del=document.createElement("button"); del.type="button"; del.className="x"; del.textContent="✕"; del.setAttribute("aria-label","Удалить");
    del.onclick=async()=>{
      if(!del.classList.contains("arm")){del.classList.add("arm");del.textContent="Удалить?";setTimeout(()=>{del.classList.remove("arm");del.textContent="✕"},3000);return}
      try{
        await db.doc("tx/"+x.id).delete();
        if(x.planId){const items=plan.items.map(p=>p.id===x.planId?{...p,done:false}:p);await db.doc("budget/plan").set({items})}
      }catch(e){status("Не удалось удалить. Попробуй ещё раз.")}
    };
    el.append(del); box.append(el);
  });
}
function renderCats(){
  const box=$("catsum"); box.textContent="";
  const sums={}; tx.filter(x=>x.amount<0&&x.cat!=="Обмен").forEach(x=>{sums[x.cat]=(sums[x.cat]||0)-x.amount});
  const ent=Object.entries(sums).sort((a,b)=>b[1]-a[1]);
  if(!ent.length){const e=document.createElement("div");e.className="note";e.style.gridColumn="1/-1";e.textContent="Трат пока нет.";box.append(e);return}
  const max=ent[0][1];
  ent.forEach(([k,v])=>{
    const a=document.createElement("span");a.textContent=k;
    const b=document.createElement("span");b.className="b"+(k==="Подарки"?" gift":"");const i=document.createElement("i");i.style.width=(v/max*100)+"%";b.append(i);
    const c=document.createElement("span");c.className="num";c.textContent=fmt(v);
    box.append(a,b,c);
  });
}
function status(s){$("status").textContent=s}
async function markDone(p){
  try{
    const items=plan.items.map(q=>q.id===p.id?{...q,done:true}:q);
    await db.collection("tx").add({date:today(),...money(p.amount,p.cur),cat:p.cat||"Другое",note:p.label,planId:p.id,ts:Date.now()});
    await db.doc("budget/plan").set({items});
  }catch(e){status("Не получилось сохранить. Попробуй ещё раз.")}
}
$("f").addEventListener("submit",async e=>{
  e.preventDefault(); if(!db) return;
  const raw=Number($("amt").value); const v=cur==="CNY"?Math.round(raw*100)/100:Math.round(raw); if(!v||v<=0) return;
  const btn=$("addBtn"); btn.disabled=true;
  const d=$("date").value||today(), note=$("note").value.trim();
  try{
    const sign=kind==="out"?-1:1;
    const data=cur==="CNY"?{amount:Math.round(sign*v*RATE()),cny:sign*v}:{amount:sign*v,kzt:sign*v};
    await db.collection("tx").add({date:d,...data,cat,note,ts:Date.now()});
    $("amt").value="";$("note").value="";updConv();status("Записал: "+(kind==="out"?"−":"+")+(cur==="CNY"?fmtY(v)+" ("+fmt(v*RATE())+")":fmt(v))+" · "+cat);
  }catch(err){status("Не получилось записать. Попробуй ещё раз.")}
  btn.disabled=false;
});
$("cfgf").addEventListener("submit",async e=>{
  e.preventDefault(); if(!db) return;
  try{
    const upd={startBalance:Math.round(Number($("start").value)||0),goal:Math.max(0,Math.round(Number($("goalIn").value)||0))};
    const m=$("meetIn").value; if(m){upd.goalDate=m; upd.meetConfirmed=true}
    await db.doc("budget/config").update(upd);status("Сохранено")}
  catch(err){status("Не получилось сохранить.")}
});

// ---- start: login, then load data from Supabase ----
const S=window.KopilkaStore;
const toEmail=v=>{v=v.trim().toLowerCase();return v.includes("@")?v:v+"@kopilka.app"};
function startApp(){
  $("login").hidden=true; $("app").hidden=false;
  db=S.db;
  db.doc("budget/config").onSnapshot(s=>{cfg=s.exists?s.data():null;render()},()=>status("Нет связи с данными. Обнови страницу."));
  db.doc("budget/plan").onSnapshot(s=>{plan=s.exists?s.data():{items:[]};render()});
  db.collection("tx").onSnapshot(s=>{tx=s.docs.map(d=>({id:d.id,...d.data()}));render()});
  db.collection("students").onSnapshot(s=>{students=s.docs.map(d=>({id:d.id,...d.data()}));render()});
  S.startSync();
}
$("logout").onclick=async()=>{await S.client.auth.signOut();location.reload()};
(async()=>{
  const {data:{session}}=await S.client.auth.getSession();
  if(session){startApp();return}
  $("login").hidden=false;
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault(); $("loginBtn").disabled=true; $("loginErr").textContent="";
    const {error}=await S.client.auth.signInWithPassword({email:toEmail($("lName").value),password:$("lPass").value.trim()});
    $("loginBtn").disabled=false;
    if(error) $("loginErr").textContent=/invalid/i.test(error.message)?"Неверный логин или пароль.":"Ошибка входа: "+error.message;
    else startApp();
  });
})();
})();
