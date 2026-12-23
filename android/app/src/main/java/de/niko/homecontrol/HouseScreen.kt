// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

data class Device(val id: String, val name: String, val domain: String, val area: String, val state: String, val canControl: Boolean, val image: String? = null) {
    val isOn get() = state in setOf("on", "open", "playing", "heat", "cool", "auto")
    val toggleable get() = canControl && domain in setOf("light", "switch", "fan", "input_boolean") && state != "unavailable"
}

/** Haus auf einen Blick – gleiche Inhalte wie in der iPhone-App. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HouseScreen(back: () -> Unit, openPlan: () -> Unit, openLights: () -> Unit, verify: Verify) {
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf(JSONObject()) }
    var devices by remember { mutableStateOf(listOf<Device>()) }
    var tasks by remember { mutableStateOf(listOf<JSONObject>()) }
    var guard by remember { mutableStateOf(JSONObject()) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(setOf<String>()) }
    var camera by remember { mutableStateOf<Device?>(null) }
    var refresh by remember { mutableIntStateOf(0) }

    LaunchedEffect(refresh) {
        try {
            status = Api.get("/status")
            devices = Api.get("/devices").optJSONArray("devices")?.objects()?.map {
                Device(it.optString("id"), it.optString("name"), it.optString("domain"), it.optString("area"),
                    it.optString("state"), it.optBoolean("canControl"), if (it.isNull("image")) null else it.optString("image"))
            } ?: emptyList()
            tasks = Api.get("/tasks").optJSONArray("tasks")?.objects() ?: emptyList()
            guard = Api.get("/guard")
            error = null
        } catch (e: Exception) { error = e.message }
    }

    fun act(key: String, block: suspend () -> Unit) = scope.launch {
        busy = busy + key
        try { block(); delay(600); refresh++ } catch (e: Exception) { error = e.message }
        busy = busy - key
    }

    camera?.let { CameraDialog(it) { camera = null } }

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            TopAppBar(
                title = { Text(t("Haus", "House")) },
                navigationIcon = { IconButton(onClick = back) { Icon(Icons.AutoMirrored.Filled.ArrowBack, t("Zurück", "Back")) } },
                actions = { IconButton(onClick = { refresh++ }) { Icon(Icons.Default.Refresh, t("Neu laden", "Reload")) } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { pad ->
        LazyColumn(Modifier.fillMaxSize().padding(pad).padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            error?.let { e -> item { Card(Icons.Default.Warning, e, Color(0xFFFF9F0A)) } }
            item { WeatherCard() }
            item { Card(Icons.Default.Lightbulb, t("Licht", "Lights"), onClick = openLights) }
            item {
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f)).clickable { openPlan() }.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.GridView, null, tint = Color.White)
                    Spacer(Modifier.width(12.dp))
                    Text(t("Hausplan", "Floor plan"), color = Color.White, modifier = Modifier.weight(1f))
                    Icon(Icons.Default.ChevronRight, null, tint = Color.White.copy(alpha = 0.5f))
                }
            }

            header(t("Personen", "People"))
            val persons = status.optJSONArray("personen")?.strings() ?: emptyList()
            items(persons) { p ->
                val home = p.endsWith("zu Hause")
                Card(if (home) Icons.Default.Home else Icons.AutoMirrored.Filled.DirectionsWalk, p, if (home) Color.White else Color.White.copy(alpha = 0.6f))
            }

            header(t("Home Guard", "Guard mode"))
            item {
                val mode = guard.optString("mode", "off")
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f)).padding(12.dp)) {
                    Text(guard.optString("status"), color = Color.White)
                    Spacer(Modifier.height(8.dp))
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        val modes = listOf("off" to t("Aus", "Off"), "away" to t("Abwesend", "Away"), "night" to t("Nacht", "Night"), "vacation" to t("Urlaub", "Vacation"))
                        modes.forEachIndexed { i, (m, label) ->
                            SegmentedButton(selected = mode == m, enabled = "guard" !in busy,
                                onClick = {
                                    if (m == mode) return@SegmentedButton
                                    act("guard") {
                                        val b = JSONObject().put("mode", m)
                                        if (m == "off") { if (!verify(t("Home Guard ausschalten", "Disarm guard mode"))) return@act; b.put("face_id_verified", true) }
                                        Api.post("/guard", b)
                                    }
                                },
                                shape = SegmentedButtonDefaults.itemShape(i, modes.size)) { Text(label) }
                        }
                    }
                    Text(t("Ausschalten nur mit Fingerabdruck/Gesicht.", "Disarming needs fingerprint/face."),
                        fontSize = 12.sp, color = Color.White.copy(alpha = 0.6f), modifier = Modifier.padding(top = 6.dp))
                }
            }

            header(t("Gerade", "Right now"))
            val unlocked = status.optJSONArray("nicht_verschlossen")?.strings() ?: emptyList()
            val open = status.optJSONArray("offen")?.strings() ?: emptyList()
            val on = status.optJSONArray("an")?.strings() ?: emptyList()
            val climate = status.optJSONArray("klima")?.strings() ?: emptyList()
            if (unlocked.isEmpty() && open.isEmpty() && on.isEmpty()) item { Card(Icons.Default.CheckCircle, t("Alles aus und zu", "Everything off and closed")) }
            items(unlocked) { Card(Icons.Default.LockOpen, it, Color(0xFFFF9F0A)) }
            items(open) { Card(Icons.Default.DoorFront, it) }
            items(on) { Card(Icons.Default.Lightbulb, it) }
            items(climate) { Card(Icons.Default.Thermostat, it) }

            val toggles = devices.filter { it.toggleable }
            val noRoom = t("Ohne Raum", "No room")
            toggles.groupBy { it.area.ifEmpty { noRoom } }.toSortedMap().forEach { (area, list) ->
                header(area)
                items(list) { d ->
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f))
                        .padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        DeviceThumb(d.image, if (d.domain == "light") Icons.Default.Lightbulb else Icons.Default.PowerSettingsNew, d.isOn)
                        Spacer(Modifier.width(12.dp))
                        Text(d.name, color = Color.White, modifier = Modifier.weight(1f))
                        Switch(checked = d.isOn, enabled = d.id !in busy, onCheckedChange = { new ->
                            act(d.id) { Api.post("/control", JSONObject().put("entity_id", d.id).put("service", if (new) "turn_on" else "turn_off")) }
                        })
                    }
                }
            }

            val cams = devices.filter { it.domain == "camera" }
            if (cams.isNotEmpty()) {
                header(t("Kameras", "Cameras"))
                items(cams) { c -> Card(Icons.Default.Videocam, c.name, onClick = { camera = c }) }
            }

            header(t("Aufgaben", "Tasks"))
            if (tasks.isEmpty()) item { Card(Icons.Default.TaskAlt, t("Keine offenen Aufgaben", "No open tasks"), Color.White.copy(alpha = 0.6f)) }
            items(tasks) { task ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f))
                    .padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Schedule, null, tint = Color.White)
                    Spacer(Modifier.width(12.dp))
                    Text(task.optString("label"), color = Color.White, modifier = Modifier.weight(1f))
                    IconButton(onClick = { act(task.optString("id")) { Api.post("/tasks/cancel", JSONObject().put("id", task.optString("id"))) } }) {
                        Icon(Icons.Default.Delete, t("Löschen", "Delete"), tint = Color(0xFFFF453A))
                    }
                }
            }
            item {
                Text(t("Neue Aufgaben einfach im Chat sagen, z. B. „Ruf mich an, wenn die Waschmaschine fertig ist“.",
                    "Create tasks in the chat, e.g. “Call me when the washing machine is done”."),
                    fontSize = 12.sp, color = Color.White.copy(alpha = 0.6f), modifier = Modifier.padding(vertical = 8.dp))
            }
            item { Spacer(Modifier.navigationBarsPadding()) }
        }
    }
}

private fun LazyListScope.header(text: String) = item {
    Text(text, fontWeight = FontWeight.SemiBold, color = Color.White.copy(alpha = 0.7f), modifier = Modifier.padding(top = 14.dp, bottom = 2.dp))
}

private fun <T> LazyListScope.items(list: List<T>, content: @Composable (T) -> Unit) = list.forEach { item { content(it) } }

@Composable
private fun Card(icon: ImageVector, text: String, color: Color = Color.White, onClick: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f))
        .let { if (onClick != null) it.clickable { onClick() } else it }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = color)
        Spacer(Modifier.width(12.dp))
        Text(text, color = color)
    }
}

/** Live-Bild einer Kamera, alle 2 Sekunden neu. */
@Composable
private fun CameraDialog(device: Device, close: () -> Unit) {
    var img by remember { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(device.id) {
        while (true) {
            Api.bytes("/camera/" + device.id)?.let { b -> BitmapFactory.decodeByteArray(b, 0, b.size)?.let { img = it.asImageBitmap() } }
            delay(2000)
        }
    }
    AlertDialog(onDismissRequest = close, confirmButton = { TextButton(onClick = close) { Text(t("Fertig", "Done")) } },
        title = { Text(device.name) },
        text = {
            Box(Modifier.fillMaxWidth().height(220.dp).background(Color.Black), contentAlignment = Alignment.Center) {
                img?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize()) } ?: CircularProgressIndicator()
            }
        })
}
