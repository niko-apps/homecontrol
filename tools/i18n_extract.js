// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Sammelt sichtbare deutsche Texte der Weboberfläche (für Übersetzungen). Aufruf: node tools/i18n_extract.js server/web <ausgabe.json>
// Sammelt sichtbare deutsche Texte aus index.html und den JS-Dateien
const fs=require("fs"),path=require("path");const W=process.argv[2];
const out=new Map();
const looksText=(s)=>{s=s.replace(/\{\d\}/g,"0").trim();if(s.length<2)return false;if(!/[A-Za-zÄÖÜäöüß]/.test(s))return false;
 if(/^[a-z0-9_.\-]+$/.test(s))return false; if(/^(https?:|\/|#|\.|[a-z]+\.[a-z_]+$)/.test(s))return false;
 if(/[{};<>\\]|=>|[^ ]=|=[^ ]|===|\(\)|^\w+\(|var\(--|px\b|rgba?\(|^[a-z-]+:/.test(s))return false;
 if(!/[ äöüÄÖÜß…–„“·]/.test(s) && !/^[A-ZÄÖÜ0-9][A-Za-zäöüß0-9]*(-[A-Za-zÄÖÜäöüß0-9]+)*:?$/.test(s)) return false; return true;};
const add=(s,src)=>{s=s.replace(/&amp;/g,"&").replace(/\s+/g," ").trim(); if(looksText(s)) out.set(s,(out.get(s)||src));};
// HTML: Textknoten und Attribute
let html=fs.readFileSync(path.join(W,"index.html"),"utf8").replace(/<script[\s\S]*?<\/script>/g,"").replace(/<style[\s\S]*?<\/style>/g,"");
html.replace(/(placeholder|title|aria-label)="([^"]+)"/g,(_,a,v)=>add(v,"html"));
html.replace(/>([^<>]+)</g,(_,t)=>{add(t.replace(/__APP_NAME__/g,"Home Control"),"html");});
// JS-Strings
for(const f of fs.readdirSync(W).filter(f=>f.endsWith(".js")&&f!=="help.js"&&f!=="glyphs.js")){
 const s=fs.readFileSync(path.join(W,f),"utf8");
 s.replace(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g,(m,a,b,c)=>{
  let v=a??b??c; if(c!==undefined){ if(/\$\{[^}]*`/.test(c))return; let i=0; v=c.replace(/\$\{[^}]*\}/g,()=>"{"+(i++)+"}"); if(i>4) return; }
  v=v.replace(/\\n/g," ").replace(/\\"/g,'"').replace(/\\'/g,"'"); if(/<\w/.test(v)) { v.replace(/>([^<>]+)</g,(_,t)=>add(t,f)); return; }
  add(v,f);});
 // 2. Durchgang: Texte in großen HTML-Bausteinen (mit vielen oder geschachtelten ${…}), die der 1. Durchgang auslässt
 s.replace(/>([^<>{}$`"]{2,})</g,(_,t)=>add(t,f));
 s.replace(/(?:placeholder|title|aria-label)="([^"$<>{}`]{2,})"/g,(_,v)=>add(v,f));
 s.replace(/[?:(,\[]\s*"([^"\\\n<>$`]{2,})"/g,(_,v)=>add(v,f));
}
const list=[...out.keys()].sort();
fs.writeFileSync(process.argv[3],JSON.stringify(list,null,0));
console.log(list.length, list.join("").length);
