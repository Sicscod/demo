// Small document store on top of one Supabase table `docs(path, data)`.
// Paths look like "tx/<id>", "students/<id>", "budget/config".
// The API mirrors what the tracker page used before: db.doc(path) and db.collection(name).
window.KopilkaStore = (function(){
  const SUPABASE_URL = "https://ulytzsvtzbrkercilqba.supabase.co";
  const SUPABASE_KEY = "sb_publishable_hlPG32JjzW6fKr574wDheA_ZLBwNhWP";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth:{persistSession:true, autoRefreshToken:true}});

  let rows = new Map();               // path -> data
  const docSubs = [];                 // {path, cb}
  const colSubs = [];                 // {name, cb}
  let errorCb = null;

  function snapDoc(path){
    const d = rows.get(path);
    return {exists: d !== undefined, id: path.split("/").slice(1).join("/"), data: () => d};
  }
  function snapCol(name){
    const docs = [];
    for (const [p, d] of rows) if (p.startsWith(name + "/")) docs.push({id: p.slice(name.length + 1), data: () => d});
    return {docs};
  }
  function emit(){
    docSubs.forEach(s => s.cb(snapDoc(s.path)));
    colSubs.forEach(s => s.cb(snapCol(s.name)));
  }
  async function reload(){
    const all = new Map();
    for (let from = 0; ; from += 1000) {
      const {data, error} = await client.from("docs").select("path,data").order("path").range(from, from + 999);
      if (error) { if (errorCb) errorCb(error); throw error; }
      data.forEach(r => all.set(r.path, r.data));
      if (data.length < 1000) break;
    }
    rows = all; emit();
  }
  function newId(){
    const a = "abcdefghijklmnopqrstuvwxyz0123456789"; let s = "";
    const r = crypto.getRandomValues(new Uint8Array(20));
    r.forEach(x => s += a[x % a.length]);
    return s;
  }
  async function put(path, data){
    const {error} = await client.from("docs").upsert({path, data});
    if (error) throw error;
    await reload();
  }
  const db = {
    doc(path){
      return {
        onSnapshot(cb, onErr){ docSubs.push({path, cb}); if (onErr) errorCb = onErr; if (rows.size) cb(snapDoc(path)); },
        async set(data){ await put(path, data); },
        async update(partial){
          const {data, error} = await client.from("docs").select("data").eq("path", path).maybeSingle();
          if (error) throw error;
          await put(path, {...((data && data.data) || {}), ...partial});
        },
        async delete(){
          const {error} = await client.from("docs").delete().eq("path", path);
          if (error) throw error;
          await reload();
        }
      };
    },
    collection(name){
      return {
        onSnapshot(cb){ colSubs.push({name, cb}); if (rows.size) cb(snapCol(name)); },
        async add(data){ const id = newId(); await put(name + "/" + id, data); return {id}; }
      };
    }
  };

  // keep fresh: Claude also writes into the same table
  let timer = null;
  function startSync(){
    reload().catch(() => {});
    clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden) reload().catch(() => {}); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reload().catch(() => {}); });
  }

  return {client, db, startSync, reload};
})();
