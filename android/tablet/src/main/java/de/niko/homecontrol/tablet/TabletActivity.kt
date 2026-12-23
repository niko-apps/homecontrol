// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control Tablet – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol.tablet

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private val Teal = Color(0xFF3EF2D0)

class TabletActivity : ComponentActivity() {
    private val main = Handler(Looper.getMainLooper())
    private var web: WebView? = null
    private var voice: Voice? = null
    private var presence: Presence? = null
    private var lastActive = System.currentTimeMillis()
    private var asleep = false
    private var voiceBusy = false
    private val showSetup = mutableStateOf(false)
    private val askPin = mutableStateOf(false)
    private var lastStatus = ""
    private var lastStatusAt = 0L

    private val perms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { startSensors() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        TabletConfig.init(this)
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        allowKiosk()
        immersive()
        showSetup.value = !TabletConfig.isConfigured
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Teal, background = Color(0xFF120F0D))) {
                Box(Modifier.fillMaxSize().background(Color(0xFF120F0D))) {
                    if (showSetup.value) SetupScreen(done = { showSetup.value = false; web?.loadUrl(TabletConfig.dashboardUrl()); askPermissions(); applyKiosk() })
                    else {
                        AndroidView(factory = { makeWeb(it) }, modifier = Modifier.fillMaxSize())
                        // Versteckter Zugang zu den Einstellungen: oben links 2 Sekunden gedrückt halten
                        Box(Modifier.size(70.dp).align(Alignment.TopStart).pointerInput(Unit) {
                            detectTapGestures(onLongPress = { openSettingsGuarded() }, onTap = { activity() })
                        })
                        if (askPin.value) PinDialog()
                    }
                }
            }
        }
        if (TabletConfig.isConfigured) askPermissions()
        main.post(sleepCheck)
    }

    private fun immersive() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if (hasFocus) immersive() }

    @SuppressLint("SetJavaScriptEnabled")
    private fun makeWeb(ctx: Context): WebView = WebView(ctx).apply {
        layoutParams = android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT)
        setBackgroundColor(android.graphics.Color.parseColor("#120F0D"))
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        addJavascriptInterface(Bridge(), "HCTablet")
        webViewClient = object : WebViewClient() {
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
                if (r.isForMainFrame) {
                    v.loadDataWithBaseURL(null, offlinePage(e.description?.toString() ?: ""), "text/html", "utf-8", null)
                    main.postDelayed({ if (!showSetup.value) v.loadUrl(TabletConfig.dashboardUrl()) }, 15_000)
                }
            }
        }
        loadUrl(TabletConfig.dashboardUrl())
        web = this
    }

    private fun offlinePage(why: String) = """<html><body style="background:#120f0d;color:#f4efe9;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center">
        <div><h1 style="font-weight:300">Home Control nicht erreichbar</h1><p style="color:#a59a90">Ich versuche es gleich noch einmal …<br><small>${why.replace("<", "")}</small></p>
        <p style="color:#a59a90">Einstellungen: oben links 2 Sekunden gedrückt halten (PIN oder App-Passwort).</p></div></body></html>"""

    /** Brücke für die Webseite. */
    inner class Bridge {
        @JavascriptInterface fun listen() = main.post { activity(); voice?.startCommand() }.let { }
        @JavascriptInterface fun stopListening() = main.post { voice?.cancel() }.let { }
        @JavascriptInterface fun activity() = main.post { this@TabletActivity.activity() }.let { }
        @JavascriptInterface fun setConfig(json: String) = main.post {
            val wasWake = TabletConfig.wakeOn
            TabletConfig.applyServer(json)
            applyScreen()
            if (TabletConfig.wakeOn != wasWake) { if (TabletConfig.wakeOn) voice?.startWake() else voice?.cancel() }
            // „Einstellungen am Tablet öffnen“ aus Home Control
            if (try { JSONObject(json).optBoolean("openSetup") } catch (_: Exception) { false }) { askPin.value = false; showSetup.value = true; stopKiosk() }
            else applyKiosk()
            reportStatus()
        }.let { }
    }

    private fun askPermissions() {
        val need = listOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
            .filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (need.isEmpty()) startSensors() else perms.launch(need.toTypedArray())
    }

    private fun granted(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    private fun startSensors() {
        if (voice == null && granted(Manifest.permission.RECORD_AUDIO)) {
            voice = Voice(this, ui = { state, heard, reply -> toPage(state, heard, reply) }, onWake = { activity() })
            voice?.startWake()
            main.postDelayed({ voice?.wakeProblem?.takeIf { it.isNotEmpty() }?.let { web?.evaluateJavascript("window.hcHint && hcHint(${JSONObject.quote(it)})", null) } }, 4000)
        }
        if (presence == null) presence = Presence(this) { main.post { activity() } }
        if (granted(Manifest.permission.CAMERA)) presence?.start()
        else { TabletConfig.motion = false; presence?.start() }
    }

    private fun toPage(state: String, heard: String?, reply: String?) {
        voiceBusy = state != "idle"
        if (voiceBusy) activity()
        val j = JSONObject().put("state", state)
        if (heard != null) j.put("heard", heard)
        if (reply != null) j.put("reply", reply)
        web?.evaluateJavascript("window.hcVoice && hcVoice(${j})", null)
    }

    // ---------- Kiosk + Sperre der Einstellungen ----------
    /** Oben links lange drücken: ohne Kiosk direkt in die Einstellungen, mit Kiosk erst PIN (wird in Home Control geprüft). */
    private fun openSettingsGuarded() {
        activity()
        if (!TabletConfig.kiosk) { showSetup.value = true; stopKiosk() } else askPin.value = true
    }

    private fun kioskState(): String = when (getSystemService(android.app.ActivityManager::class.java).lockTaskModeState) {
        android.app.ActivityManager.LOCK_TASK_MODE_LOCKED -> "owner"
        android.app.ActivityManager.LOCK_TASK_MODE_PINNED -> "pinned"
        else -> "off"
    }

    /** Als Kiosk an der Wand bleibt der Bildschirm wach und wird von der App schwarz. Als App gelten die Einstellungen des Tablets. */
    private fun applyScreen() {
        if (TabletConfig.kiosk) { window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); presence?.start() }
        else { window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); presence?.stop(); activity() }
    }

    /** Kiosk an: Ist die App „Geräte-Besitzer“ (einmalig per adb), ist alles gesperrt; sonst wird sie nur angeheftet. */
    private fun applyKiosk() {
        if (showSetup.value || !TabletConfig.isConfigured) return
        if (!TabletConfig.kiosk) { stopKiosk(); return }
        if (kioskState() != "off") return
        try {
            allowKiosk()
            startLockTask()
        } catch (_: Exception) {}
    }
    /** Als Geräte-Besitzer sich selbst für den Kiosk freigeben – muss vor dem Sperren passieren, am besten gleich beim Start. */
    private fun allowKiosk() {
        try {
            val dpm = getSystemService(android.app.admin.DevicePolicyManager::class.java)
            if (!dpm.isDeviceOwnerApp(packageName)) return
            val admin = android.content.ComponentName(this, KioskAdmin::class.java)
            if (!dpm.isLockTaskPermitted(packageName)) dpm.setLockTaskPackages(admin, arrayOf(packageName))
            dpm.setLockTaskFeatures(admin, android.app.admin.DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
        } catch (_: Exception) {}
    }
    private fun stopKiosk() { if (kioskState() != "off") try { stopLockTask() } catch (_: Exception) {} }

    /** Home Control zeigen, ob das Aktivierungswort geht und wie der Kiosk läuft (nur bei Änderung oder alle 10 Minuten). */
    private fun reportStatus() {
        val v = voice?.state ?: "none"
        val k = kioskState()
        val app = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (_: Exception) { "" }
        web?.evaluateJavascript("window.hcHint && hcHint(${JSONObject.quote(if (v == "online") voice?.wakeProblem ?: "" else "")})", null)
        val key = "$v/$k/$app"
        if (key == lastStatus && System.currentTimeMillis() - lastStatusAt < 600_000) return
        lastStatus = key; lastStatusAt = System.currentTimeMillis()
        kotlin.concurrent.thread { try { TabletApi.status(v, k, app) } catch (_: Exception) { lastStatus = "" } }
    }

    @Composable
    private fun PinDialog() {
        var pin by remember { mutableStateOf("") }
        var msg by remember { mutableStateOf(if (TabletConfig.pinSet) "" else "In Home Control ist noch keine Admin-PIN festgelegt. Einstellungen bitte dort öffnen (Einstellungen → Wand-Tablets).") }
        var busy by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { askPin.value = false },
            title = { Text("Einstellungen öffnen") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Admin-PIN aus Home Control eingeben.", color = Color(0xFFA59A90))
                    OutlinedTextField(pin, { pin = it.take(40) }, label = { Text("PIN") }, singleLine = true,
                        visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword))
                    if (msg.isNotEmpty()) Text(msg, color = Color(0xFFFF9C85), fontSize = 14.sp)
                }
            },
            confirmButton = {
                Button(enabled = !busy && pin.isNotEmpty(), onClick = {
                    busy = true; msg = ""
                    scope.launch {
                        val err = withContext(Dispatchers.IO) {
                            try { TabletApi.unlock(pin); null }
                            catch (e: java.io.IOException) {
                                // Home Control nicht erreichbar: dann hilft nur das App-Passwort (steht schon auf dem Tablet) – sonst käme man nie wieder rein
                                if (pin == TabletConfig.secret) null else "Home Control ist nicht erreichbar. Dann bitte das App-Passwort statt der PIN eingeben."
                            } catch (e: Exception) { e.message ?: "Fehler" }
                        }
                        busy = false
                        if (err == null) { askPin.value = false; stopKiosk(); showSetup.value = true } else { msg = err; pin = "" }
                    }
                }) { Text("Öffnen") }
            },
            dismissButton = { OutlinedButton(onClick = { askPin.value = false }) { Text("Abbrechen") } },
        )
    }

    /** Jemand ist da (Berührung, Bewegung, Sprache) → Bildschirm hell, Uhr für „schwarz nach …“ neu starten. */
    private fun activity() {
        lastActive = System.currentTimeMillis()
        if (asleep) {
            asleep = false
            window.attributes = window.attributes.apply { screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
            web?.evaluateJavascript("window.hcSleep && hcSleep(false)", null)
        }
    }

    private val sleepCheck = object : Runnable {
        override fun run() {
            if (TabletConfig.kiosk && !asleep && !voiceBusy && !showSetup.value && System.currentTimeMillis() - lastActive > TabletConfig.screenOffMs) {
                asleep = true
                window.attributes = window.attributes.apply { screenBrightness = 0.0f }   // schwarz, aber Kamera/Mikrofon laufen weiter
                web?.evaluateJavascript("window.hcSleep && hcSleep(true)", null)
            }
            main.postDelayed(this, 3000)
        }
    }

    override fun onResume() { super.onResume(); immersive(); activity(); if (!showSetup.value) { presence?.start(); voice?.startWake() } }
    override fun onPause() { super.onPause(); presence?.stop(); voice?.cancel() }
    override fun onDestroy() { voice?.release(); presence?.stop(); main.removeCallbacksAndMessages(null); super.onDestroy() }

    // ---------- Einrichtung ----------
    @Composable
    private fun SetupScreen(done: () -> Unit) {
        var host by remember { mutableStateOf(TabletConfig.host) }
        var port by remember { mutableStateOf(TabletConfig.port.toString()) }
        var secret by remember { mutableStateOf(TabletConfig.secret) }
        var name by remember { mutableStateOf(TabletConfig.name) }
        var msg by remember { mutableStateOf("") }
        var busy by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()
        Box(Modifier.fillMaxSize().background(Brush.radialGradient(listOf(Color(0xFF3A2A1F), Color(0xFF120F0D)), radius = 1600f)), contentAlignment = Alignment.Center) {
            Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().padding(32.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Text("Home Control Tablet", fontSize = 34.sp, color = Color(0xFFF4EFE9))
                Text("Einmal einrichten: Adresse und Passwort wie beim Handy. Danach in Home Control unter Einstellungen → Wand-Tablets die Person und den Raum wählen.",
                    color = Color(0xFFA59A90), fontSize = 16.sp)
                OutlinedTextField(host, { host = it }, label = { Text("Adresse von Home Assistant (z. B. 192.168.1.5)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(port, { port = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(secret, { secret = it }, label = { Text("App-Passwort") }, singleLine = true,
                    visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(name, { name = it }, label = { Text("Name des Tablets (z. B. Flur, Kinderzimmer)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (msg.isNotEmpty()) Text(msg, color = if (msg.startsWith("✓")) Teal else Color(0xFFFF9C85))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Button(enabled = !busy && host.isNotBlank() && secret.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = Teal, contentColor = Color(0xFF0D1715)), onClick = {
                        TabletConfig.host = host; TabletConfig.port = port.toIntOrNull() ?: 8000; TabletConfig.secret = secret; TabletConfig.name = name
                        busy = true; msg = "Verbinde …"
                        scope.launch {
                            val err = withContext(Dispatchers.IO) { try { TabletApi.register(); null } catch (e: Exception) { e.message ?: "Fehler" } }
                            busy = false
                            if (err == null) { msg = "✓ Verbunden"; done() } else msg = "Nicht verbunden: $err"
                        }
                    }) { Text("Verbinden", fontSize = 17.sp) }
                    if (TabletConfig.isConfigured) OutlinedButton(onClick = done) { Text("Zurück") }
                }
                Spacer(Modifier.height(8.dp))
                // Sprachpaket fürs Aktivierungswort (liegt auf dem Tablet, nicht in Home Control)
                val vs = voice?.state
                Text(when (vs) {
                    "offline" -> "✅ Aktivierungswort bereit – die Spracherkennung läuft direkt auf dem Tablet."
                    "online" -> "⚠️ Aktivierungswort aus: Das deutsche Offline-Sprachpaket fehlt. Ohne Paket hört das Tablet nicht dauerhaft zu (sonst ginge alles Gesprochene ins Internet)."
                    null -> "Mikrofon noch nicht erlaubt."
                    else -> "⚠️ Dieses Tablet hat keine Spracherkennung."
                }, color = if (vs == "offline") Teal else Color(0xFFFFC985), fontSize = 15.sp)
                if (vs == "online") Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = {
                        if (voice?.downloadLanguagePack() == true) msg = "Sprachpaket wird geladen (WLAN, einige Minuten). Danach geht das Aktivierungswort."
                        else try { startActivity(Intent(android.provider.Settings.ACTION_LOCALE_SETTINGS)); msg = "Dort: Spracherkennung auf dem Gerät → Deutsch laden." } catch (_: Exception) { msg = "Bitte in den Android-Einstellungen unter Sprache → Spracherkennung „Deutsch“ laden." }
                    }) { Text("Sprachpaket installieren") }
                }
                if (TabletConfig.kiosk && TabletConfig.isConfigured) Text("🔒 Kiosk ist an (aus Home Control). Mit „Zurück“ wird er wieder aktiv. Zum Beenden der App Kiosk in Home Control ausschalten.",
                    color = Color(0xFFA59A90), fontSize = 14.sp)
                Text("Tipp: Unter Android-Einstellungen → Apps → Standard-Apps → Startbildschirm „Home Control Tablet“ wählen – dann startet das Tablet immer mit Home Control.",
                    color = Color(0xFFA59A90), fontSize = 14.sp)
            }
        }
    }
}

/** Nur für den vollen Kiosk-Modus (einmalig: adb shell dpm set-device-owner de.niko.homecontrol.tablet/.KioskAdmin). */
class KioskAdmin : android.app.admin.DeviceAdminReceiver()

/** Nach dem Einschalten des Tablets Home Control von selbst starten. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED)
            ctx.startActivity(Intent(ctx, TabletActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
