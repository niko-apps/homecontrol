// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
// Vorgerechnete Bilder in Filmqualität (gemacht mit Blender). Jeder Zustand ist ein kurzer Film ohne sichtbaren Anfang und Ende.
// Im Film steht oben die Farbe und unten die Deckkraft; hier wird beides zusammengesetzt, damit das Motiv auf dem Glas steht.
//   HCFilm.hat(art) · an(canvas, art, zustand) · los(kasten) · LISTE
window.HCFilm = (() => {
  const G5 = ["off", "away", "night", "vacation", "alarm"], AN = ["aus", "an"];
  const LISTE = { stahl: { name: "Stahlplatte", wo: "guard", z: G5 }, decke: { name: "Heizdecke", wo: "geraet", z: AN } };
  const welcher = (art, s) => (LISTE[art].wo === "guard" ? (s.alarm ? "alarm" : LISTE[art].z.includes(s.mode) ? s.mode : s.on ? "away" : "off") : s.on ? "an" : "aus");
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches, blobs = new Map(), live = new Map(); let R = null, gl, laeuft = false, PX = 512;
  // Ganze Datei holen und als Blob abspielen: läuft auch in Safari ohne Teil-Abrufe und liegt danach im Speicher
  const holen = (n) => { if (!blobs.has(n)) blobs.set(n, fetch(`filme/${n}.mp4`).then((r) => { if (!r.ok) throw new Error(n + ": " + r.status); return r.blob(); }).then((b) => URL.createObjectURL(b)).catch((e) => { blobs.delete(n); throw e; })); return blobs.get(n); };
  function maler() {
    if (R) return !!gl; R = document.createElement("canvas"); R.width = R.height = PX; gl = R.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const s = (t, q) => { const x = gl.createShader(t); gl.shaderSource(x, q); gl.compileShader(x); return x; }, p = gl.createProgram(); gl.attachShader(p, s(gl.VERTEX_SHADER, "attribute vec2 a;varying vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}"));
    gl.attachShader(p, s(gl.FRAGMENT_SHADER, "precision mediump float;varying vec2 u;uniform sampler2D b;void main(){vec2 q=vec2(u.x,1.-u.y);vec3 c=texture2D(b,vec2(q.x,q.y*.5)).rgb;float d=texture2D(b,vec2(q.x,min(.999,.5+q.y*.5))).r;d=clamp((d-.012)*1.015,0.,1.);gl_FragColor=vec4(min(c,vec3(d)),d);}"));
    gl.linkProgram(p); gl.useProgram(p); const f = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, f); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(p, "a"), 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(gl.getAttribLocation(p, "a"));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    R.addEventListener("webglcontextlost", () => { R = gl = null; }); return true;
  }
  const steht = (e, v) => e.m === 0 && v.currentTime > .04;   // Bewegung aus: erstes Bild zeigen, dann anhalten
  const spiel = (v, e) => { if (!ruhig && v.paused && !steht(e, v)) v.play().catch(() => {}); };   // Stromsparmodus: bleibt als Standbild stehen, startet beim ersten Tippen
  const sicht = "IntersectionObserver" in window ? new IntersectionObserver((l) => l.forEach((x) => { const e = live.get(x.target); if (!e) return; e.da = x.isIntersecting; for (const v of [e.v, e.alt]) if (v) e.da ? spiel(v, e) : v.pause(); })) : null;
  function lade(e, n) {
    e.n = n; const v = document.createElement("video"); v.muted = v.loop = v.playsInline = true; v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.preload = "auto";
    holen(n).then((u) => { if (e.n !== n || e.weg) return; v.src = u; v.addEventListener("loadeddata", () => { if (e.n !== n || e.weg) return; e.alt = e.v; e.v = v; e.t0 = performance.now(); e.neu = true; if (e.da !== false) spiel(v, e); }, { once: true }); v.load(); setTimeout(() => { if (e.n === n && e.v !== v && !e.weg) { e.n = ""; e.wart = 0; } }, 6000); }).catch((x) => { console.warn("Film fehlt: " + x.message); e.n = ""; e.wart = performance.now() + 60000; });
  }
  function bild(v) { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); gl.viewport(0, 0, PX, PX); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function runde(jetzt) {
    if (!live.size) { laeuft = false; return; } requestAnimationFrame(runde); if (document.hidden) return;
    for (const [c, e] of live) {
      if (!c.isConnected && e.war) { frei(c); continue; } e.war ||= c.isConnected; const n = `${e.art}_${welcher(e.art, e.f() || {})}`; if (n !== e.n && jetzt > (e.wart || 0)) { e.wart = jetzt + 2000; lade(e, n); } else if (n === e.n) e.wart = 0;
      const m = +(c.dataset.mv ?? 50), r = m <= 50 ? .3 + .7 * m / 50 : 1 + (m - 50) / 62; if (m !== e.m) { e.m = m; if (e.v && m && e.da !== false) spiel(e.v, e); }
      if (e.v && steht(e, e.v)) { if (!e.v.paused) e.v.pause(); } else if (e.v && m && Math.abs(e.v.playbackRate - r) > .01) e.v.playbackRate = r;
      if (!e.v || e.da === false) continue; const k = e.alt ? Math.min(1, (jetzt - e.t0) / 700) : 1; if (!e.neu && k === 1 && e.v.currentTime === e.z) continue;   // nur malen, wenn ein neues Bild da ist
      if (!maler()) return; const b = c.clientWidth, h = c.clientHeight; if (!b || !h) continue; const q = Math.min(2, devicePixelRatio || 1), W = Math.round(b * q), H = Math.round(h * q); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const x = c.getContext("2d"), g = Math.min(W, H) * e.gr, px = (W - g) / 2, py = (H - g) / 2; x.clearRect(0, 0, W, H); try { if (k < 1) { bild(e.alt); x.globalAlpha = 1 - k; x.drawImage(R, px, py, g, g); } bild(e.v); x.globalAlpha = k; if (k < 1) x.globalCompositeOperation = "lighter"; x.drawImage(R, px, py, g, g); } catch (er) { console.warn(er.message); }
      x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; e.z = e.v.currentTime; e.neu = false; if (k === 1 && e.alt) { e.alt.pause(); e.alt.removeAttribute("src"); e.alt.load(); e.alt = null; }
    }
  }
  function an(c, art, f, gr = 1) { frei(c); live.set(c, { art, f, gr, n: "", m: +(c.dataset.mv ?? 50) }); c.classList.add("film"); sicht?.observe(c); if (!laeuft) { laeuft = true; requestAnimationFrame(runde); } }
  function frei(c) { const e = live.get(c); if (!e) return; e.weg = true; for (const v of [e.v, e.alt]) if (v) { v.pause(); v.removeAttribute("src"); v.load(); } sicht?.unobserve(c); live.delete(c); }
  addEventListener("pointerdown", () => { for (const e of live.values()) if (e.v && e.da !== false) spiel(e.v, e); }, { passive: true });
  document.addEventListener("visibilitychange", () => { for (const e of live.values()) if (e.v) document.hidden ? e.v.pause() : e.da !== false && spiel(e.v, e); });
  return { LISTE, hat: (a) => !!LISTE[a], an, los: (r) => { for (const c of [...live.keys()]) if (!r || r.contains(c)) frei(c); }, zahl: () => live.size };
})();
