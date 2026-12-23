// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ApiError(msg: String) : Exception(msg)

/** Verbindung zum Home-Control-Server (Add-on in Home Assistant). */
object Api {
    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .build()

    private fun req(path: String) = Request.Builder().url(Config.baseUrl + path)
        .header("x-homecontrol-token", Config.secret)
        .header("x-homecontrol-phone", Config.phoneId)

    suspend fun get(path: String): JSONObject = withContext(Dispatchers.IO) { run(req(path).get().build()) }

    suspend fun post(path: String, body: JSONObject): JSONObject = withContext(Dispatchers.IO) {
        run(req(path).post(body.toString().toRequestBody("application/json".toMediaType())).build())
    }

    suspend fun bytes(path: String): ByteArray? = withContext(Dispatchers.IO) {
        try { http.newCall(req(path).get().build()).execute().use { if (it.isSuccessful) it.body.bytes() else null } } catch (_: Exception) { null }
    }

    private fun run(r: Request): JSONObject {
        if (!Config.isConfigured) throw ApiError(t("Bitte zuerst die Adresse eintragen.", "Please enter the address first."))
        try {
            http.newCall(r).execute().use { res ->
                val text = res.body.string()
                val json = try { JSONObject(text) } catch (_: Exception) { JSONObject() }
                if (res.code == 401) throw ApiError(t("Passwort falsch – bitte in den Einstellungen prüfen.", "Wrong password – please check the settings."))
                if (!res.isSuccessful) throw ApiError(json.optString("error", "HTTP ${res.code}"))
                json.optString("error").takeIf { it.isNotEmpty() }?.let { throw ApiError(it) }
                return json
            }
        } catch (e: ApiError) { throw e } catch (e: Exception) {
            throw ApiError(t("Home Control nicht erreichbar", "Home Control not reachable") + " (${e.message})")
        }
    }

    /** Handy beim Server anmelden (Name und Person; Anrufe per Firebase kommen später dazu). */
    suspend fun register() {
        val b = JSONObject().put("phone_id", Config.phoneId).put("phone_name", Config.phoneName).put("platform", "android")
        if (Config.personId.isNotEmpty()) b.put("person_id", Config.personId)
        post("/voip/register", b)
    }
}

fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }
