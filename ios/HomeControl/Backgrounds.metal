//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
// Animierte Hintergründe der Home-Control-App (live auf dem Grafikchip gezeichnet, keine Videodateien).
// Jede Funktion bekommt Bildgröße und Zeit in Sekunden.

#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

// MARK: Hilfsfunktionen

static float hash21(float2 p) {
    p = fract(p * float2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

static float vnoise(float2 p) {
    float2 i = floor(p), f = fract(p);
    float a = hash21(i), b = hash21(i + float2(1, 0));
    float c = hash21(i + float2(0, 1)), d = hash21(i + float2(1, 1));
    float2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

static float fbm(float2 p, int octaves) {
    float v = 0.0, a = 0.5;
    float2x2 m = float2x2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < octaves; i++) {
        v += a * vnoise(p);
        p = m * p;
        a *= 0.5;
    }
    return v;
}

/// Funkelnde Sterne in einem Raster; density = Anteil der Zellen mit Stern.
static float3 stars(float2 uv, float scale, float t, float density) {
    float2 g = uv * scale;
    float2 id = floor(g);
    float2 f = fract(g) - 0.5;
    float h = hash21(id);
    if (h > density) return float3(0);
    float2 off = float2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5;
    float d = length(f - off * 0.7);
    float twinkle = 0.55 + 0.45 * sin(t * (1.2 + h * 3.0) + h * 40.0);
    float size = 0.05 + 0.06 * hash21(id + 9.4);
    float s = smoothstep(size, 0.0, d) * twinkle;
    float3 tint = mix(float3(0.80, 0.86, 1.0), float3(1.0, 0.90, 0.78), hash21(id + 1.3));
    return tint * s;
}

// MARK: Polarlicht

[[ stitchable ]] half4 hvAurora(float2 pos, half4 color, float2 size, float t) {
    float2 uv = pos / size.y;
    float y = pos.y / size.y;                       // 0 oben … 1 unten (bezogen auf die Höhe)
    float3 col = mix(float3(0.01, 0.02, 0.07), float3(0.02, 0.09, 0.15), clamp(y, 0.0, 1.0));
    col += stars(uv, 80.0, t, 0.14) * (1.0 - 0.7 * y);

    for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float x = uv.x * 1.3 + fk * 1.9;
        float base = 0.48 + fk * 0.10
                   + 0.07 * sin(x * 1.4 + t * 0.12 + fk)
                   + 0.08 * (fbm(float2(x * 0.7, t * 0.04 + fk * 3.0), 4) - 0.5);
        float up = base - y;                         // > 0 = oberhalb der hellen Unterkante
        float curtain = smoothstep(-0.02, 0.012, up) * exp(-max(up, 0.0) * (4.5 + fk * 1.5));
        float rays = 0.45 + 0.55 * fbm(float2(x * 10.0 + t * 0.25, fk * 5.0 + t * 0.05), 3);
        float breathe = 0.65 + 0.35 * sin(t * 0.35 + fk * 2.1 + x * 0.8);
        float3 c = k == 0 ? float3(0.18, 1.0, 0.55) : (k == 1 ? float3(0.58, 0.35, 1.0) : float3(0.20, 0.80, 0.95));
        col += c * curtain * rays * breathe * 0.6;
    }
    // dunkler Horizont unten, damit der Chat gut lesbar bleibt
    col *= mix(1.0, 0.55, smoothstep(0.65, 1.0, y));
    return half4(half3(col), 1.0);
}

// MARK: Sternenhimmel

[[ stitchable ]] half4 hvStars(float2 pos, half4 color, float2 size, float t) {
    float2 uv = pos / size.y;
    float y = pos.y / size.y;
    float3 col = mix(float3(0.01, 0.01, 0.05), float3(0.05, 0.02, 0.12), clamp(y, 0.0, 1.0));

    // Galaxie-Nebel, langsam wabernd
    float2 q = uv * 1.4 + float2(t * 0.008, 0.0);
    float n = fbm(q + fbm(q * 2.0 + t * 0.015, 4), 5);
    col += float3(0.38, 0.14, 0.58) * pow(n, 3.0) * 1.3;
    col += float3(0.08, 0.28, 0.60) * pow(fbm(q * 1.2 + 5.0, 5), 4.0) * 1.6;

    // drei Sternenebenen mit unterschiedlicher Drift (Tiefe)
    for (int l = 0; l < 3; l++) {
        float fl = float(l);
        float2 p = uv + float2(t * 0.003 * (fl + 1.0), t * 0.0015 * (fl + 1.0));
        col += stars(p, 35.0 + fl * 45.0, t, 0.30 - fl * 0.07) * (1.0 - fl * 0.25);
    }

    // Sternschnuppe etwa alle 8 Sekunden
    float cycle = t / 8.0;
    float id = floor(cycle), ph = fract(cycle);
    if (ph < 0.16) {
        float aspect = size.x / size.y;
        float2 start = float2(hash21(float2(id, 1.0)) * aspect * 0.8, 0.05 + hash21(float2(id, 2.0)) * 0.35);
        float2 dir = normalize(float2(1.0, 0.42));
        float2 head = start + dir * (ph / 0.16) * 0.9;
        float2 rel = uv - head;
        float along = dot(rel, -dir);
        float across = abs(rel.x * dir.y - rel.y * dir.x);
        float trail = smoothstep(0.004, 0.0, across) * step(0.0, along) * (1.0 - smoothstep(0.0, 0.28, along));
        float fade = sin(ph / 0.16 * 3.14159);
        col += float3(1.0, 0.95, 0.85) * trail * fade * 1.5;
    }
    return half4(half3(col), 1.0);
}

// MARK: Farbfluss (abstrakt)

[[ stitchable ]] half4 hvFlow(float2 pos, half4 color, float2 size, float t) {
    float2 uv = pos / size.y * 1.6;
    float tt = t * 0.07;
    float2 q = float2(fbm(uv + tt, 5), fbm(uv + float2(5.2, 1.3) - tt, 5));
    float2 r = float2(fbm(uv + 3.0 * q + float2(1.7, 9.2) + tt * 1.4, 5),
                      fbm(uv + 3.0 * q + float2(8.3, 2.8) - tt, 5));
    float f = fbm(uv + 3.0 * r, 5);

    float3 deep = float3(0.08, 0.04, 0.26), violet = float3(0.52, 0.20, 0.78);
    float3 teal = float3(0.08, 0.55, 0.78), rose = float3(0.95, 0.42, 0.55);
    float3 col = mix(deep, violet, clamp(f * 1.7, 0.0, 1.0));
    col = mix(col, teal, clamp(length(q) * 0.85, 0.0, 1.0) * 0.6);
    col = mix(col, rose, clamp(r.x * r.x * 1.3, 0.0, 1.0) * 0.45);
    col *= 0.70 + 0.40 * f;
    return half4(half3(col * 0.85), 1.0);
}

// MARK: Ozean in 3D (Wasseroberfläche, per Raymarching)

static float seaHeight(float2 p, float t, int octaves) {
    // Ruhige See: flache, sanfte Wellen (früher a = 0.55 und spitze Kämme)
    float h = 0.0, a = 0.30, freq = 0.13, speed = 1.0;
    float2x2 m = float2x2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < octaves; i++) {
        float2 q = p * freq;
        float n = vnoise(q + float2(t * 0.30 * speed, t * 0.18 * speed));
        float s = sin(q.x * 0.9 + q.y * 0.5 + t * 1.1 * speed + n * 3.5);
        float crest = 1.0 - abs(s);                  // spitze Wellenkämme
        h += a * (crest * 0.45 + n * 0.45);
        p = m * p * 1.9;
        a *= 0.42;
        speed *= 1.25;
    }
    return h;
}

static float3 skyColor(float3 rd, float3 sun) {
    float y = max(rd.y, 0.0);
    float3 sky = mix(float3(0.50, 0.52, 0.66), float3(0.05, 0.09, 0.24), pow(y, 0.45));
    float s = max(dot(rd, sun), 0.0);
    sky += float3(1.0, 0.62, 0.38) * pow(s, 16.0) * 0.55 + float3(1.0, 0.92, 0.75) * pow(s, 400.0) * 2.0;
    return sky;
}

[[ stitchable ]] half4 hvOcean(float2 pos, half4 color, float2 size, float t) {
    float2 p = (pos - size * 0.5) / size.y;
    float3 sun = normalize(float3(0.25, 0.22, 1.0));
    float3 ro = float3(t * 0.25, 3.2, t * 0.9);
    float3 rd = normalize(float3(p.x, -p.y - 0.14, 1.5));

    float3 col;
    if (rd.y >= -0.002) {
        col = skyColor(rd, sun);
    } else {
        // Strahl bis zur Wasseroberfläche verfolgen
        float dist = 0.0;
        for (int i = 0; i < 96; i++) {
            float3 q = ro + rd * dist;
            float h = q.y - seaHeight(q.xz, t, 3);
            if (h < 0.002 * dist || dist > 160.0) break;
            dist += max(h * 0.55, 0.02 + dist * 0.003);
        }
        float3 hit = ro + rd * dist;
        float e = 0.04 + dist * 0.004;
        float hc = seaHeight(hit.xz, t, 5);
        float3 n = normalize(float3(hc - seaHeight(hit.xz + float2(e, 0), t, 5), e,
                                    hc - seaHeight(hit.xz + float2(0, e), t, 5)));
        float fresnel = clamp(pow(1.0 - max(dot(n, -rd), 0.0), 3.0) * 0.85 + 0.04, 0.0, 1.0);
        float3 refl = skyColor(reflect(rd, n), sun);
        float3 deep = float3(0.0, 0.08, 0.16);
        float3 shallow = float3(0.06, 0.32, 0.36);
        float3 water = deep + shallow * pow(clamp(hc * 0.9, 0.0, 1.0), 2.0) * 0.6
                     + float3(0.05, 0.20, 0.22) * max(dot(n, sun), 0.0) * 0.3;
        col = mix(water, refl, fresnel);
        col += float3(1.0, 0.9, 0.75) * pow(max(dot(reflect(rd, n), sun), 0.0), 90.0) * 1.2;
        // Dunst zum Horizont
        col = mix(col, skyColor(float3(rd.x, 0.0, rd.z), sun) * 0.95, 1.0 - exp(-dist * 0.012));
    }
    // unten etwas abdunkeln für die Lesbarkeit des Chats
    float y = pos.y / size.y;
    col *= mix(1.0, 0.7, smoothstep(0.6, 1.0, y));
    return half4(half3(pow(col, float3(0.95))), 1.0);
}
