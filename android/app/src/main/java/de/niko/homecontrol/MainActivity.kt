// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.border
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

val Accent1 = Color(0xFF7B5CFF)
val Accent2 = Color(0xFF4FB3FF)
val AccentBrush = Brush.linearGradient(listOf(Accent1, Accent2))
private val Backdrop = Brush.verticalGradient(listOf(Color(0xFF120E2E), Color(0xFF2A1F5C), Color(0xFF4A3590)))

enum class Screen { Chat, House, Plan, Lights, Settings }

class MainActivity : FragmentActivity() {
    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) pendingCall?.invoke()
        pendingCall = null
    }
    private var pendingCall: (() -> Unit)? = null
    private val notifyPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    /** Eingehender Anruf, der noch angenommen oder abgelehnt werden muss. */
    val incoming = mutableStateOf<Pair<String, String>?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Config.init(this)
        enableEdgeToEdge()
        Push.createChannel(this)
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            notifyPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        handleCallIntent(intent)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Accent1, secondary = Accent2)) {
                var screen by remember { mutableStateOf(if (Config.isConfigured) Screen.Chat else Screen.Settings) }
                BackHandler(screen != Screen.Chat) { screen = if (screen == Screen.Plan || screen == Screen.Lights) Screen.House else Screen.Chat }
                Box(Modifier.fillMaxSize().background(Backdrop)) {
                    when (screen) {
                        Screen.Chat -> ChatScreen(open = { screen = it }, call = { startCall() }, verify = ::verify)
                        Screen.House -> HouseScreen(back = { screen = Screen.Chat }, openPlan = { screen = Screen.Plan }, openLights = { screen = Screen.Lights }, verify = ::verify)
                        Screen.Plan -> PlanScreen(back = { screen = Screen.House })
                        Screen.Lights -> LightsScreen(back = { screen = Screen.House })
                        Screen.Settings -> SettingsScreen(back = { screen = Screen.Chat })
                    }
                    incoming.value?.let { (kind, details) ->
                        IncomingCallScreen(details,
                            answer = { incoming.value = null; Push.cancel(this@MainActivity); startCall(kind, details) },
                            decline = { incoming.value = null; Push.cancel(this@MainActivity) })
                    }
                    CallOverlay()
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleCallIntent(intent)
    }

    /** Aus der Anruf-Mitteilung: direkt annehmen oder Klingel-Bildschirm zeigen. */
    private fun handleCallIntent(i: Intent?) {
        val kind = i?.getStringExtra("call_kind") ?: return
        val details = i.getStringExtra("call_details") ?: ""
        i.removeExtra("call_kind")
        if (i.getBooleanExtra("call_answer", false)) { Push.cancel(this); startCall(kind, details) }
        else incoming.value = kind to details
    }

    /** Anruf starten – vorher Mikrofon-Erlaubnis holen. */
    private fun startCall(kind: String = "on_request", details: String = "") {
        val go = { VoiceCall.start(this, kind, details) }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) go()
        else { pendingCall = go; micPermission.launch(Manifest.permission.RECORD_AUDIO) }
    }

    /** Fingerabdruck/Gesicht (oder Geräte-PIN) vor Tür und Alarm. */
    suspend fun verify(reason: String): Boolean = suspendCancellableCoroutine { cont ->
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { if (cont.isActive) cont.resume(true) }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { if (cont.isActive) cont.resume(false) }
        })
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(reason)
            .setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)
            .build()
        prompt.authenticate(info)
    }
}

typealias Verify = suspend (String) -> Boolean

/** Home-Control-Zeichen wie auf dem iPhone: dunkler Kreis, farbiger Rand, leichter Schein. */
@Composable
fun HCLogo(size: Dp, glow: Boolean = false) {
    val pulse by rememberInfiniteTransition(label = "glow").animateFloat(
        0.35f, 0.85f, infiniteRepeatable(tween(1400), RepeatMode.Reverse), label = "a")
    Box(contentAlignment = androidx.compose.ui.Alignment.Center) {
        if (glow) Box(Modifier.size(size * 1.9f).graphicsLayer { alpha = pulse }
            .background(Brush.radialGradient(listOf(Accent1.copy(alpha = 0.75f), Accent2.copy(alpha = 0.25f), Color.Transparent)), CircleShape))
        Box(Modifier.size(size).clip(CircleShape).background(Color(0xFF0F2238))
            .border(androidx.compose.ui.unit.max(1.dp, size * 0.035f), AccentBrush, CircleShape),
            contentAlignment = androidx.compose.ui.Alignment.Center) {
            Image(painterResource(R.drawable.ic_launcher_fg), null, modifier = Modifier.requiredSize(size * 1.6f))
        }
    }
}
