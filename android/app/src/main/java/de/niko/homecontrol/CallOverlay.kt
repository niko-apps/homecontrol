// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Hearing
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Vollbild während eines Telefonats mit Home Control. */
@Composable
fun CallOverlay() {
    val state by VoiceCall.state
    if (state == VoiceCall.State.Idle) return
    val list = rememberLazyListState()
    LaunchedEffect(VoiceCall.lines.size) { if (VoiceCall.lines.isNotEmpty()) list.animateScrollToItem(VoiceCall.lines.size - 1) }
    LaunchedEffect(state) { if (state == VoiceCall.State.Ended) { kotlinx.coroutines.delay(2500); VoiceCall.reset() } }

    val pulse by rememberInfiniteTransition(label = "pulse").animateFloat(1f, 1.08f,
        infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "s")

    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF0E0B24), Color(0xFF2A1F5C))))
        .systemBarsPadding().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(30.dp))
        Box(Modifier.scale(if (state == VoiceCall.State.Talking) pulse else 1f)) { HCLogo(110.dp) }
        Spacer(Modifier.height(16.dp))
        Text("Home Control", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Color.White)
        Text(when (state) {
            VoiceCall.State.Connecting -> t("Verbinde …", "Connecting …")
            VoiceCall.State.Talking -> t("Im Gespräch", "In call")
            else -> VoiceCall.endReason.value
        }, color = Color.White.copy(alpha = 0.75f))

        LazyColumn(state = list, modifier = Modifier.weight(1f).fillMaxWidth().padding(vertical = 20.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(VoiceCall.lines) { (who, text) ->
                val me = who == "Du"
                Text((if (me) t("Du", "You") else who) + ": " + text.trim(), color = if (me) Color.White else Accent2.copy(alpha = 0.95f), fontSize = 15.sp)
            }
        }

        if (state != VoiceCall.State.Ended) {
            Row(horizontalArrangement = Arrangement.spacedBy(40.dp), verticalAlignment = Alignment.CenterVertically) {
                val spk by VoiceCall.speaker
                FilledTonalIconButton(onClick = { VoiceCall.toggleSpeaker() }, modifier = Modifier.size(64.dp)) {
                    Icon(if (spk) Icons.AutoMirrored.Filled.VolumeUp else Icons.Default.Hearing, t("Lautsprecher", "Speaker"))
                }
                IconButton(onClick = { VoiceCall.hangUp() }, modifier = Modifier.size(76.dp).background(Color(0xFFFF3B30), CircleShape)) {
                    Icon(Icons.Default.CallEnd, t("Auflegen", "Hang up"), tint = Color.White, modifier = Modifier.size(34.dp))
                }
            }
            Spacer(Modifier.height(20.dp))
        }
    }
}

/** Klingel-Bildschirm: Home Control ruft an. */
@Composable
fun IncomingCallScreen(details: String, answer: () -> Unit, decline: () -> Unit) {
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF0E0B24), Color(0xFF2A1F5C))))
        .systemBarsPadding().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(60.dp))
        HCLogo(110.dp, glow = true)
        Spacer(Modifier.height(20.dp))
        Text("Home Control", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = Color.White)
        Text(t("ruft an …", "is calling …"), color = Color.White.copy(alpha = 0.75f))
        Spacer(Modifier.height(16.dp))
        Text(details, color = Color.White, fontSize = 17.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        Spacer(Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(70.dp)) {
            IconButton(onClick = decline, modifier = Modifier.size(76.dp).background(Color(0xFFFF3B30), CircleShape)) {
                Icon(Icons.Default.CallEnd, t("Ablehnen", "Decline"), tint = Color.White, modifier = Modifier.size(34.dp))
            }
            IconButton(onClick = answer, modifier = Modifier.size(76.dp).background(Color(0xFF34C759), CircleShape)) {
                Icon(Icons.Default.Call, t("Annehmen", "Answer"), tint = Color.White, modifier = Modifier.size(34.dp))
            }
        }
        Spacer(Modifier.height(40.dp))
    }
}
