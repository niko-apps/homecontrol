// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
globalThis.TextEncoder = class { encode(s){ const u=unescape(encodeURIComponent(s)); return Uint8Array.from(u, c=>c.charCodeAt(0)); } };
globalThis.crypto = { getRandomValues(a){ const r=__random(a.length); for(let i=0;i<a.length;i++)a[i]=r[i]; return a; },
  subtle: { async digest(alg, data){ return Uint8Array.from(__sha256(Array.from(new Uint8Array(data.buffer||data)))).buffer; } } };
globalThis.btoa = s => s; globalThis.atob = s => s;
class Headers { constructor(h={}){ this.m={}; for(const k in h) this.m[k.toLowerCase()]=h[k]; } get(k){ return this.m[k.toLowerCase()] ?? null; } }
globalThis.Headers = Headers;
globalThis.Request = class { constructor(url, o={}){ this.url=url; this.method=o.method||"GET"; this.headers=new Headers(o.headers||{}); this._body=o.body||""; } async text(){ return this._body; } };
globalThis.Response = class { constructor(body="", o={}){ this._body=String(body); this.status=o.status||200; this.ok=this.status<300; this.headers=new Headers(o.headers||{}); } async text(){ return this._body; } async json(){ return JSON.parse(this._body); } };
globalThis.URL = class { constructor(u){ const m=u.match(/^(https?:)\/\/([^/]+)(\/[^?]*)?/); this.protocol=m[1]; this.host=m[2]; this.pathname=m[3]||"/"; } };
// KV
globalThis.makeKV = () => { const m=new Map(); let writes=0; return { m, get writes(){return writes;},
  async get(k){ return m.has(k)?m.get(k).v:null; }, async put(k,v,o={}){ writes++; m.set(k,{v,meta:o.metadata}); }, async delete(k){ m.delete(k); },
  async list({prefix}){ return { keys:[...m.keys()].filter(k=>k.startsWith(prefix)).map(k=>({name:k, metadata:m.get(k).meta})), list_complete:true }; } }; };
globalThis.makeCache = (working) => { const m=new Map(); return { async put(r,resp){ if(working) m.set(r.url, await resp.text()); },
  async match(r){ return m.has(r.url)? new Response(m.get(r.url)) : undefined; }, async delete(r){ m.delete(r.url); } }; };
globalThis.apnsCalls = 0; globalThis.apnsStatus = 200;
globalThis.fetch = async (url, o) => { if (String(url).includes("push.apple.com")) { apnsCalls++; return new Response(apnsStatus===200?"":JSON.stringify({reason:"BadDeviceToken"}), {status: apnsStatus}); }
  if (String(url).includes("analytics_engine")) return new Response(JSON.stringify({data:[{device:"x",outcome:"ok",n:"3"}]}));
  throw new Error("unerwarteter Abruf " + url); };
