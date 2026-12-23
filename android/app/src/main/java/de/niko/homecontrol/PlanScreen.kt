// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

data class PlanRoom(val id: String, val name: String, val x: Float, val y: Float, val w: Float, val h: Float, val occupied: Boolean, val temp: String?, val lit: Boolean)
data class PlanDev(val id: String, val name: String, val domain: String, val state: String, val on: Boolean, val canControl: Boolean, val room: String?, val x: Float?, val y: Float?)

/** Hausplan wie in der iPhone-App: antippen schaltet, Admins können Räume und Geräte verschieben. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlanScreen(back: () -> Unit) {
    val scope = rememberCoroutineScope()
    var planW by remember { mutableFloatStateOf(1000f) }
    var planH by remember { mutableFloatStateOf(650f) }
    var rooms by remember { mutableStateOf(listOf<PlanRoom>()) }
    var devs by remember { mutableStateOf(listOf<PlanDev>()) }
    var canEdit by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    var dragging by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(setOf<String>()) }
    var zoom by remember { mutableFloatStateOf(1f) }

    suspend fun load() {
        try {
            val j = Api.get("/floorplan")
            planW = j.optDouble("w", 1000.0).toFloat(); planH = j.optDouble("h", 650.0).toFloat()
            canEdit = j.optBoolean("canEdit")
            rooms = (j.optJSONArray("rooms") ?: JSONArray()).objects().map {
                PlanRoom(it.optString("id"), it.optString("name"), it.optDouble("x").toFloat(), it.optDouble("y").toFloat(),
                    it.optDouble("w").toFloat(), it.optDouble("h").toFloat(), it.optBoolean("occupied"),
                    if (it.isNull("temp")) null else it.optString("temp"), it.optInt("on") > 0)
            }
            devs = (j.optJSONArray("devices") ?: JSONArray()).objects().map {
                PlanDev(it.optString("id"), it.optString("name"), it.optString("domain"), it.optString("state"), it.optBoolean("on"),
                    it.optBoolean("canControl"), if (it.isNull("room")) null else it.optString("room"),
                    if (it.isNull("x")) null else it.optDouble("x").toFloat(), if (it.isNull("y")) null else it.optDouble("y").toFloat())
            }
            error = null
        } catch (e: Exception) { error = t("Ich erreiche Home Control gerade nicht.", "I can't reach Home Control right now.") }
    }
    LaunchedEffect(Unit) { while (true) { if (!editing && !dragging) load(); delay(5000) } }

    fun send(body: JSONObject) = scope.launch { try { Api.post("/floorplan/place", body) } catch (e: Exception) { load() } }
    fun toggle(d: PlanDev) = scope.launch {
        if (!d.canControl || d.state == "unavailable" || d.domain !in setOf("light", "switch", "fan", "input_boolean", "cover", "media_player")) return@launch
        busy = busy + d.id
        try {
            Api.post("/control", JSONObject().put("entity_id", d.id).put("service", if (d.domain == "media_player") "media_play_pause" else "toggle"))
            delay(600); load()
        } catch (e: Exception) { error = e.message }
        busy = busy - d.id
    }

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            TopAppBar(
                title = { Text(t("Hausplan", "Floor plan")) },
                navigationIcon = { IconButton(onClick = back) { Icon(Icons.AutoMirrored.Filled.ArrowBack, t("Zurück", "Back")) } },
                actions = {
                    IconButton(onClick = { zoom = (zoom - 0.5f).coerceAtLeast(1f) }) { Icon(Icons.Default.ZoomOut, t("Verkleinern", "Zoom out")) }
                    IconButton(onClick = { zoom = (zoom + 0.5f).coerceAtMost(3f) }) { Icon(Icons.Default.ZoomIn, t("Vergrößern", "Zoom in")) }
                    if (canEdit) TextButton(onClick = { editing = !editing }) { Text(if (editing) t("Fertig", "Done") else t("Bearbeiten", "Edit")) }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent)
            )
        }
    ) { pad ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(pad).padding(horizontal = 12.dp)) {
            val density = LocalDensity.current
            val widthPx = with(density) { maxWidth.toPx() }
            val s = widthPx / planW * zoom              // Pixel pro Plan-Einheit
            val dpPerUnit = with(density) { s.toDp().value }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                Text(if (editing) t("Geräte und Räume verschieben – wird sofort gespeichert.", "Move devices and rooms – saved right away.")
                     else t("Tippe ein Gerät an, um es zu schalten.", "Tap a device to switch it."),
                    color = Color.White.copy(alpha = 0.6f), fontSize = 13.sp)
                error?.let { Text(it, color = Color(0xFFFF9F0A), fontSize = 13.sp) }
                Spacer(Modifier.height(8.dp))
                Box(Modifier.horizontalScroll(rememberScrollState())) {
                    Box(Modifier.size((planW * dpPerUnit).dp, (planH * dpPerUnit).dp).clip(RoundedCornerShape(16.dp))
                        .background(Brush.linearGradient(listOf(Color(0xFF232A3D), Color(0xFF14161D))))) {
                        rooms.forEach { r ->
                            RoomBox(r, s, dpPerUnit, editing, Modifier.pointerInput(editing, r.id) {
                                if (!editing) return@pointerInput
                                detectDragGestures(onDragStart = { dragging = true }, onDragEnd = {
                                    dragging = false
                                    val cur = rooms.first { it.id == r.id }
                                    val mine = JSONArray()
                                    devs.filter { it.room == r.id && it.x != null }.forEach { mine.put(JSONObject().put("id", it.id).put("x", it.x).put("y", it.y)) }
                                    send(JSONObject().put("id", "room:" + r.id).put("x", cur.x).put("y", cur.y).put("devices", mine))
                                }) { change, drag ->
                                    change.consume()
                                    val dx = drag.x / s; val dy = drag.y / s
                                    rooms = rooms.map { if (it.id == r.id) it.copy(x = (it.x + dx).coerceIn(0f, planW - it.w), y = (it.y + dy).coerceIn(0f, planH - it.h)) else it }
                                    devs = devs.map { if (it.room == r.id && it.x != null && it.y != null) it.copy(x = it.x + dx, y = it.y + dy) else it }
                                }
                            })
                        }
                        devs.filter { it.x != null && it.y != null }.forEach { d ->
                            DevDot(d, s, dpPerUnit, busy.contains(d.id), Modifier.pointerInput(editing, d.id) {
                                if (editing) detectDragGestures(onDragStart = { dragging = true }, onDragEnd = {
                                    dragging = false
                                    val cur = devs.first { it.id == d.id }
                                    send(JSONObject().put("id", d.id).put("x", cur.x).put("y", cur.y))
                                }) { change, drag ->
                                    change.consume()
                                    devs = devs.map { if (it.id == d.id) it.copy(x = ((it.x ?: 0f) + drag.x / s).coerceIn(0f, planW), y = ((it.y ?: 0f) + drag.y / s).coerceIn(0f, planH)) else it }
                                }
                                else detectTapGestures { toggle(devs.first { it.id == d.id }) }
                            })
                        }
                    }
                }
                if (rooms.isEmpty() && error == null) Text(t("Noch kein Hausplan – auf der Einstellungsseite unter „Hausplan“ anlegen.", "No floor plan yet – create one on the settings page under “Floor plan”."), color = Color.White.copy(alpha = 0.6f))
                Spacer(Modifier.navigationBarsPadding().height(20.dp))
            }
        }
    }
}

@Composable
private fun RoomBox(r: PlanRoom, s: Float, u: Float, editing: Boolean, mod: Modifier) {
    Box(mod.offset { IntOffset((r.x * s).roundToInt(), (r.y * s).roundToInt()) }
        .size((r.w * u).dp, (r.h * u).dp)
        .clip(RoundedCornerShape(12.dp))
        .background(if (r.lit) Color(0x1AFFC85A) else Color(0x0AFFFFFF))
        .border(BorderStroke(1.5.dp, if (r.occupied) Color(0x9950C8FF) else if (editing) Color(0x66FFFFFF) else Color(0x26FFFFFF)), RoundedCornerShape(12.dp))
        .padding(7.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(r.name, color = Color.White, fontWeight = FontWeight.Bold, fontSize = if (u < 0.5f) 9.sp else 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            r.temp?.let { Text("  $it", color = Color(0xFF9FD2FF), fontSize = 10.sp) }
            if (r.occupied) Text(" 🧍", fontSize = 10.sp)
        }
    }
}

@Composable
private fun DevDot(d: PlanDev, s: Float, u: Float, busy: Boolean, mod: Modifier) {
    val size = (54 * u).coerceIn(18f, 40f)
    val density = LocalDensity.current
    val half = with(density) { (size / 2).dp.toPx() }
    Column(mod.offset { IntOffset(((d.x ?: 0f) * s - half).roundToInt(), ((d.y ?: 0f) * s - half * 0.3f).roundToInt()) }.alpha(if (busy) 0.4f else 1f),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(size.dp).shadow(if (d.on) 8.dp else 0.dp, CircleShape, ambientColor = Color.Yellow, spotColor = Color.Yellow)
            .clip(CircleShape).background(if (d.on) Color(0xFF3A3320) else Color(0xFF2A2E3B))
            .border(1.5.dp, if (d.on) Color(0xFFFFCF5A) else Color(0x26FFFFFF), CircleShape), contentAlignment = Alignment.Center) {
            Icon(planIcon(d.domain), d.name, tint = if (d.on) Color(0xFFFFCF5A) else Color.White.copy(alpha = 0.85f), modifier = Modifier.size((size * 0.5f).dp))
        }
        if (u >= 0.55f) Text(d.name, color = Color.White, fontSize = 9.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = (66 * u).dp))
    }
}

private fun planIcon(domain: String): ImageVector = when (domain) {
    "light" -> Icons.Default.Lightbulb
    "switch", "input_boolean" -> Icons.Default.Power
    "climate" -> Icons.Default.Thermostat
    "fan" -> Icons.Default.Air
    "media_player" -> Icons.Default.VolumeUp
    "cover" -> Icons.Default.Blinds
    "lock" -> Icons.Default.Lock
    "camera" -> Icons.Default.Videocam
    "vacuum" -> Icons.Default.CleaningServices
    else -> Icons.Default.Circle
}
