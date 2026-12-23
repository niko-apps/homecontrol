// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import kotlin.coroutines.resume

/**
 * Anrufe aufs Handy: Firebase-Token → Push-Relay (kennt nur Gerät + Token) → Home-Control-Server merkt sich die Relay-Adresse.
 * Ruft Home Control an, schickt das Relay eine Daten-Nachricht, und die App klingelt.
 */
object Push {
    const val RELAY_URL = "https://homecontrol-relay.nikoapps.workers.dev"
    const val CHANNEL = "calls"
    const val NOTIFICATION_ID = 7

    fun available(ctx: Context) = FirebaseApp.getApps(ctx).isNotEmpty()

    private suspend fun fcmToken(): String? = suspendCancellableCoroutine { c ->
        FirebaseMessaging.getInstance().token.addOnCompleteListener { t -> c.resume(if (t.isSuccessful) t.result else null) }
    }

    /** Beim Relay und beim Server anmelden. Gibt eine kurze Meldung für die Einstellungen zurück. */
    suspend fun register(ctx: Context, token: String? = null): String {
        if (!available(ctx)) return t("Anrufe aufs Handy sind in dieser Version noch nicht eingerichtet.", "Calls to this phone are not set up in this build.")
        val fcm = token ?: fcmToken() ?: return t("Kein Firebase-Token – Google Play-Dienste vorhanden?", "No Firebase token – Google Play services available?")
        val body = JSONObject().put("token", fcm).put("secret", Config.relaySecret).put("platform", "android")
        if (Config.relayDeviceId.isNotEmpty()) body.put("device_id", Config.relayDeviceId)
        val id = withContext(Dispatchers.IO) {
            val req = Request.Builder().url("$RELAY_URL/v1/register")
                .post(body.toString().toRequestBody("application/json".toMediaType())).build()
            Api.http.newCall(req).execute().use { r -> if (r.isSuccessful) JSONObject(r.body.string()).optString("device_id") else null }
        } ?: return t("Push-Relay nicht erreichbar", "Push relay not reachable")
        Config.relayDeviceId = id
        if (!Config.isConfigured) return t("Relay ok – jetzt Adresse und Passwort eintragen.", "Relay ok – now enter address and password.")
        val b = JSONObject().put("phone_id", Config.phoneId).put("phone_name", Config.phoneName).put("platform", "android")
            .put("relay", JSONObject().put("url", RELAY_URL).put("device_id", id).put("secret", Config.relaySecret))
        if (Config.personId.isNotEmpty()) b.put("person_id", Config.personId)
        Api.post("/voip/register", b)
        return t("✓ Anrufe aufs Handy eingerichtet", "✓ Calls to this phone are set up")
    }

    fun createChannel(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) != null) return
        val ch = NotificationChannel(CHANNEL, t("Anrufe von Home Control", "Calls from Home Control"), NotificationManager.IMPORTANCE_HIGH)
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build())
        ch.enableVibration(true)
        ch.vibrationPattern = longArrayOf(0, 800, 600, 800, 600, 800)
        nm.createNotificationChannel(ch)
    }

    /** Eingehender Anruf: Vollbild auf dem Sperrbildschirm, sonst Anruf-Mitteilung mit Annehmen/Ablehnen. */
    fun showIncoming(ctx: Context, kind: String, details: String) {
        createChannel(ctx)
        fun activity(answer: Boolean, code: Int) = PendingIntent.getActivity(ctx, code,
            Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("call_kind", kind).putExtra("call_details", details).putExtra("call_answer", answer),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val decline = PendingIntent.getBroadcast(ctx, 3, Intent(ctx, CallReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val caller = Person.Builder().setName("Home Control").setImportant(true).build()
        val n = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_mono)
            .setContentTitle("Home Control")
            .setContentText(details)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .setAutoCancel(true)
            .setTimeoutAfter(35_000)
            .setFullScreenIntent(activity(false, 1), true)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, decline, activity(true, 2)))
            .build()
        ctx.getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, n)
    }

    fun cancel(ctx: Context) = ctx.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
}

/** Firebase: neues Token → neu anmelden; Nachricht → klingeln. */
class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        Config.init(applicationContext)
        CoroutineScope(Dispatchers.IO).launch { runCatching { Push.register(applicationContext, token) } }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        Config.init(applicationContext)
        val d = message.data
        Push.showIncoming(applicationContext, d["kind"] ?: "", d["details"] ?: "Home Control")
    }
}

/** „Ablehnen“ in der Anruf-Mitteilung. */
class CallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = Push.cancel(context)
}
