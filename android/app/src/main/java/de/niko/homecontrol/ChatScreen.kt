// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.content.Context
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** Eine Chat-Zeile: who = "me", "hv", "error" oder "image" (text = Dateiname im Cache). */
data class Msg(val who: String, val text: String)

private fun loadChat(): List<Msg> = try {
    JSONArray(Config.chat).objects().map { Msg(it.getString("w"), it.getString("t")) }
} catch (_: Exception) { emptyList() }

private fun saveChat(list: List<Msg>) {
    Config.chat = JSONArray(list.takeLast(60).map { JSONObject().put("w", it.who).put("t", it.text) }).toString()
}

private fun imageDir(ctx: Context) = File(ctx.cacheDir, "chat-images").also { it.mkdirs() }

@Composable
fun ChatScreen(open: (Screen) -> Unit, call: () -> Unit, verify: Verify) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val messages = remember { mutableStateListOf<Msg>().also { it.addAll(loadChat()) } }
    var input by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var online by remember { mutableStateOf<Boolean?>(null) }
    var lock by remember { mutableStateOf<JSONObject?>(null) }
    val list = rememberLazyListState()

    LaunchedEffect(Unit) {
        online = try { Api.get("/health"); true } catch (_: Exception) { false }
        lock = try { Api.get("/locks").optJSONArray("locks")?.objects()?.firstOrNull() } catch (_: Exception) { null }
    }
    LaunchedEffect(messages.size, sending) { if (messages.isNotEmpty()) list.animateScrollToItem(messages.size) }

    fun send() {
        val text = input.trim()
        if (text.isEmpty() || sending) return
        input = ""
        val history = JSONArray(messages.filter { it.who == "me" || it.who == "hv" }.takeLast(20).map {
            JSONObject().put("role", if (it.who == "me") "user" else "assistant").put("text", it.text)
        })
        messages.add(Msg("me", text))
        sending = true
        scope.launch {
            try {
                val r = Api.post("/chat", JSONObject().put("message", text).put("history", history))
                r.optJSONArray("images")?.objects()?.forEach { img ->
                    val bytes = Base64.decode(img.optString("data"), Base64.DEFAULT)
                    val name = UUID.randomUUID().toString() + ".jpg"
                    File(imageDir(ctx), name).writeBytes(bytes)
                    messages.add(Msg("image", name))
                }
                messages.add(Msg("hv", r.optString("reply", t("Keine Antwort", "No answer"))))
                online = true
            } catch (e: Exception) {
                messages.add(Msg("error", e.message ?: "Fehler"))
            }
            sending = false
            saveChat(messages)
        }
    }

    Column(Modifier.fillMaxSize().systemBarsPadding().imePadding().padding(horizontal = 14.dp)) {
        // Kopfzeile
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
            HCLogo(46.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text("Home Control", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(
                        when (online) { true -> Color(0xFF34C759); false -> Color(0xFFFF453A); null -> Color.Gray }))
                    Spacer(Modifier.width(6.dp))
                    Text(when (online) {
                        true -> t("Verbunden", "Connected"); false -> t("Nicht erreichbar", "Not reachable")
                        null -> t("Verbinde …", "Connecting …")
                    }, fontSize = 12.sp, color = Color.White.copy(alpha = 0.8f))
                }
            }
            if (messages.isNotEmpty()) RoundIcon(Icons.Default.EditNote, t("Neuer Chat", "New chat")) {
                messages.clear(); saveChat(messages); imageDir(ctx).deleteRecursively()
            }
            RoundIcon(Icons.Default.Call, t("Anrufen", "Call")) { call() }
            RoundIcon(Icons.Default.Home, t("Haus", "House")) { open(Screen.House) }
            RoundIcon(Icons.Default.Settings, t("Einstellungen", "Settings")) { open(Screen.Settings) }
        }

        // Tür-Knöpfe (nur wenn ein Schloss freigegeben ist)
        lock?.let { l ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(bottom = 6.dp)) {
                for ((label, service) in listOf(t("Tür auf", "Unlock") to "unlock", t("Tür zu", "Lock") to "lock")) {
                    Button(onClick = {
                        scope.launch {
                            if (!verify(label)) return@launch
                            sending = true
                            try {
                                Api.post("/lock/action", JSONObject().put("entity_id", l.optString("id")).put("service", service).put("face_id_verified", true))
                                messages.add(Msg("hv", if (service == "unlock") t("Tür ist aufgeschlossen.", "Door unlocked.") else t("Tür ist abgeschlossen.", "Door locked.")))
                            } catch (e: Exception) { messages.add(Msg("error", e.message ?: "")) }
                            sending = false; saveChat(messages)
                        }
                    }, enabled = !sending, modifier = Modifier.weight(1f)) {
                        Icon(if (service == "unlock") Icons.Default.LockOpen else Icons.Default.Lock, null)
                        Spacer(Modifier.width(6.dp)); Text(label); Spacer(Modifier.width(6.dp))
                        Icon(Icons.Default.Fingerprint, null, Modifier.size(18.dp))
                    }
                }
            }
        }

        // Verlauf
        LazyColumn(state = list, modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(vertical = 12.dp)) {
            if (messages.isEmpty()) item {
                // Wie auf dem iPhone: sobald geschrieben wird, verblasst die Begrüßung.
                val alpha by animateFloatAsState(if (input.isBlank()) 1f else 0f, tween(if (input.isBlank()) 350 else 1200), label = "w")
                Box(Modifier.graphicsLayer { this.alpha = alpha }) { Welcome() }
            }
            itemsIndexed(messages) { _, m -> Bubble(m) }
            if (sending) item { CircularProgressIndicator(Modifier.size(28.dp).padding(4.dp), color = Color.White) }
        }

        // Eingabe
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
            OutlinedTextField(
                value = input, onValueChange = { v -> if (v.contains("\n")) { input = v.replace("\n", ""); send() } else input = v },
                placeholder = { Text(t("Nachricht an Home Control …", "Message Home Control …")) },
                modifier = Modifier.weight(1f), shape = RoundedCornerShape(28.dp), maxLines = 4,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { send() })
            )
            Spacer(Modifier.width(8.dp))
            FilledIconButton(onClick = { send() }, enabled = input.isNotBlank() && !sending, modifier = Modifier.size(54.dp)) {
                Icon(Icons.AutoMirrored.Filled.Send, t("Senden", "Send"))
            }
        }
    }
}

@Composable
fun RoundIcon(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, onClick: () -> Unit) {
    IconButton(onClick = onClick, modifier = Modifier.padding(start = 4.dp).size(42.dp).clip(CircleShape)
        .background(Color.White.copy(alpha = 0.12f))) {
        Icon(icon, label, tint = Color.White)
    }
}

@Composable
private fun Welcome() {
    Column(Modifier.fillMaxWidth().padding(top = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        HCLogo(84.dp, glow = true)
        Spacer(Modifier.height(10.dp))
        Spacer(Modifier.height(14.dp))
        Text(t("Hallo! Wie kann ich helfen?", "Hi! How can I help?"), fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
        Text(t("Schreib mir z. B. „Welche Lichter sind an?“", "Try “Which lights are on?”"), fontSize = 14.sp, color = Color.White.copy(alpha = 0.8f))
    }
}

@Composable
private fun Bubble(m: Msg) {
    val ctx = LocalContext.current
    val mine = m.who == "me"
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
        if (m.who == "image") {
            val bmp = remember(m.text) { BitmapFactory.decodeFile(File(imageDir(ctx), m.text).path) }
            if (bmp != null) Image(bmp.asImageBitmap(), null, contentScale = ContentScale.Fit,
                modifier = Modifier.widthIn(max = 280.dp).clip(RoundedCornerShape(18.dp)))
            else Text(t("Bild nicht mehr da", "Image no longer available"), color = Color.White.copy(alpha = 0.6f))
            return@Row
        }
        val bg = when (m.who) {
            "me" -> Modifier.background(AccentBrush, RoundedCornerShape(20.dp))
            "error" -> Modifier.background(Color(0x99FF3B30), RoundedCornerShape(20.dp))
            else -> Modifier.background(Color.White.copy(alpha = 0.14f), RoundedCornerShape(20.dp))
        }
        SelectionContainer {
            Text(m.text, color = Color.White, fontSize = 16.sp,
                modifier = Modifier.widthIn(max = 300.dp).then(bg).padding(horizontal = 15.dp, vertical = 10.dp))
        }
    }
}
