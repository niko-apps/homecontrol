// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

/** Deutsch, wenn das Handy deutsch ist – sonst die Übersetzung aus assets/i18n.json, notfalls Englisch. */
fun t(de: String, en: String): String {
    val lang = Locale.getDefault().language
    if (lang == "de") return de
    return I18n.lookup(de, lang) ?: en
}

/** Übersetzungen (Deutsch → Sprache → Text), einmalig aus assets/i18n.json geladen. */
private object I18n {
    @Volatile private var table: JSONObject? = null

    fun lookup(de: String, lang: String): String? {
        val tbl = table ?: load() ?: return null
        val v = tbl.optJSONObject(de)?.optString(lang, "") ?: ""
        return v.ifEmpty { null }
    }

    @Synchronized private fun load(): JSONObject? {
        table?.let { return it }
        val ctx = Config.appContext ?: return null
        val loaded = try {
            ctx.assets.open("i18n.json").bufferedReader(Charsets.UTF_8).use { JSONObject(it.readText()) }
        } catch (_: Exception) { JSONObject() }
        table = loaded
        return loaded
    }
}

/** Einstellungen der App (bleiben nur auf diesem Handy). */
object Config {
    private lateinit var p: SharedPreferences
    @Volatile var appContext: Context? = null
        private set
    fun init(ctx: Context) {
        appContext = ctx.applicationContext
        p = ctx.getSharedPreferences("homecontrol", Context.MODE_PRIVATE)
    }

    var host: String
        get() = p.getString("host", "") ?: ""
        set(v) = p.edit().putString("host", v.trim()).apply()
    var port: Int
        get() = p.getInt("port", 8000)
        set(v) = p.edit().putInt("port", v).apply()
    var secret: String
        get() = p.getString("secret", "") ?: ""
        set(v) = p.edit().putString("secret", v.trim()).apply()
    var personId: String
        get() = p.getString("person_id", "") ?: ""
        set(v) = p.edit().putString("person_id", v).apply()
    var phoneName: String
        get() = p.getString("phone_name", "") ?: Build.MODEL
        set(v) = p.edit().putString("phone_name", v.trim()).apply()
    val phoneId: String
        get() = p.getString("phone_id", null) ?: UUID.randomUUID().toString().also { p.edit().putString("phone_id", it).apply() }

    /** Geheimnis fürs Push-Relay (nur dieses Handy und das Relay kennen es, das Relay speichert nur den Prüfwert). */
    val relaySecret: String
        get() = p.getString("relay_secret", null) ?: (UUID.randomUUID().toString() + UUID.randomUUID().toString()).replace("-", "")
            .also { p.edit().putString("relay_secret", it).apply() }
    var relayDeviceId: String
        get() = p.getString("relay_device_id", "") ?: ""
        set(v) = p.edit().putString("relay_device_id", v).apply()

    var chat: String
        get() = p.getString("chat", "[]") ?: "[]"
        set(v) = p.edit().putString("chat", v).apply()

    val isConfigured get() = host.isNotEmpty() && secret.isNotEmpty()
    val baseUrl get() = "http://$host:$port"
}
