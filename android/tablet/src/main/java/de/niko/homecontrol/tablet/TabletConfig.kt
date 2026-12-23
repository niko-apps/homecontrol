// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control Tablet – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol.tablet

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.TimeUnit

/** Was das Tablet sich merkt (Adresse, Passwort, eigene Kennung) – und was der Server vorgibt (Aktivierungswort, Bildschirm-Zeit …). */
object TabletConfig {
    private lateinit var p: SharedPreferences
    fun init(ctx: Context) { p = ctx.getSharedPreferences("hctablet", Context.MODE_PRIVATE) }

    var host: String
        get() = p.getString("host", "") ?: ""
        set(v) = p.edit().putString("host", v.trim()).apply()
    var port: Int
        get() = p.getInt("port", 8000)
        set(v) = p.edit().putInt("port", v).apply()
    var secret: String
        get() = p.getString("secret", "") ?: ""
        set(v) = p.edit().putString("secret", v.trim()).apply()
    var name: String
        get() = p.getString("name", null) ?: Build.MODEL
        set(v) = p.edit().putString("name", v.trim()).apply()
    val deviceId: String
        get() = p.getString("device_id", null) ?: ("tab-" + UUID.randomUUID().toString()).also { p.edit().putString("device_id", it).apply() }

    val isConfigured get() = host.isNotEmpty() && secret.isNotEmpty()
    val baseUrl get() = "http://$host:$port"
    fun dashboardUrl(): String {
        val enc = { s: String -> URLEncoder.encode(s, "UTF-8") }
        return "$baseUrl/tablet#token=${enc(secret)}&id=${enc(deviceId)}"
    }

    // Vom Server (Einstellungen → Wand-Tablets); Standardwerte, bis die Seite sie geschickt hat.
    @Volatile var wakeWord = "Hey Jarvis"
    @Volatile var wakeOn = true
    @Volatile var screenOffMs = 2 * 60_000L
    @Volatile var motion = true
    @Volatile var proximity = true
    @Volatile var speak = true
    @Volatile var kiosk = true
    @Volatile var pinSet = false
    fun applyServer(json: String) {
        try {
            val j = JSONObject(json)
            wakeWord = j.optString("wakeWord", wakeWord).ifBlank { "Hey Jarvis" }
            wakeOn = j.optBoolean("wakeOn", true)
            screenOffMs = (j.optDouble("screenOffMin", 2.0) * 60_000).toLong().coerceIn(15_000L, 7_200_000L)
            motion = j.optBoolean("motion", true)
            proximity = j.optBoolean("proximity", true)
            speak = j.optBoolean("speak", true)
            kiosk = j.optBoolean("kiosk", true)
            pinSet = j.optBoolean("pinSet", false)
        } catch (_: Exception) { }
    }
}

/** Kleine Verbindung zum Server: Anmelden und Sprachbefehle schicken (die Oberfläche selbst ist eine Webseite). */
object TabletApi {
    private val http = OkHttpClient.Builder().connectTimeout(5, TimeUnit.SECONDS).readTimeout(60, TimeUnit.SECONDS).build()
    private val JSON = "application/json".toMediaType()

    private fun post(path: String, body: JSONObject): JSONObject {
        val r = Request.Builder().url(TabletConfig.baseUrl + path)
            .header("x-homecontrol-token", TabletConfig.secret)
            .header("x-homecontrol-phone", TabletConfig.deviceId)
            .post(body.toString().toRequestBody(JSON)).build()
        http.newCall(r).execute().use { res ->
            val text = res.body.string()
            val j = try { JSONObject(text) } catch (_: Exception) { JSONObject() }
            if (res.code == 401) throw Exception("Passwort falsch")
            if (!res.isSuccessful) throw Exception(j.optString("detail", j.optString("error", "Fehler ${res.code}")))
            return j
        }
    }

    /** Als Wand-Tablet anmelden (die Person legt nur die Weboberfläche fest). */
    fun register() = post("/voip/register", JSONObject().put("phone_id", TabletConfig.deviceId).put("phone_name", TabletConfig.name)
        .put("platform", "android").put("kind", "tablet"))

    /** Admin-PIN prüfen (wird nur im Server verglichen, das Tablet kennt sie nicht). */
    fun unlock(pin: String) { post("/tablet/unlock", JSONObject().put("pin", pin)) }

    /** Melden, was das Tablet kann – Home Control zeigt es unter Einstellungen → Wand-Tablets. */
    fun status(voice: String, kiosk: String, app: String) { post("/tablet/status", JSONObject().put("voice", voice).put("kiosk", kiosk).put("platform", "android").put("app", app)) }

    /** Gesprochener Satz → Antwort als Text. */
    fun assist(text: String, history: List<Pair<String, String>>): String {
        val h = org.json.JSONArray()
        for ((role, t) in history.takeLast(8)) h.put(JSONObject().put("role", role).put("text", t))
        return post("/tablet/assist", JSONObject().put("text", text).put("history", h)).optString("reply", "")
    }
}
