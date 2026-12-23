// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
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
import java.time.OffsetDateTime
import java.time.format.TextStyle
import java.util.Locale

private val Warm = Color(0xFFFFCF5A)

/** Wetter-Karte für die Haus-Seite. Zeigt sich nur, wenn Home Assistant Wetterdaten hat. */
@Composable
fun WeatherCard() {
    var w by remember { mutableStateOf<JSONObject?>(null) }
    LaunchedEffect(Unit) { w = try { Api.get("/weather").takeIf { it.optBoolean("available") } } catch (e: Exception) { null } }
    val j = w ?: return
    fun deg(v: Any?) = (v as? Number)?.let { "${Math.round(it.toDouble())}°" } ?: "–"
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f)).padding(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(j.optString("icon"), fontSize = 40.sp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(deg(j.opt("temperature")), color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Bold)
                Text(j.optString("text"), color = Color.White.copy(alpha = 0.6f), fontSize = 14.sp)
            }
            Column(horizontalAlignment = Alignment.End) {
                if (!j.isNull("humidity")) Text("💧 ${j.optInt("humidity")} %", color = Color.White.copy(alpha = 0.6f), fontSize = 12.sp)
                if (!j.isNull("wind")) Text("💨 ${Math.round(j.optDouble("wind"))} ${j.optString("windUnit")}", color = Color.White.copy(alpha = 0.6f), fontSize = 12.sp)
            }
        }
        val days = j.optJSONArray("forecast")?.objects() ?: emptyList()
        if (days.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth()) {
                days.forEach { d ->
                    val day = try { OffsetDateTime.parse(d.optString("date")).dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.getDefault()) } catch (e: Exception) { "" }
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(day, color = Color.White.copy(alpha = 0.6f), fontSize = 11.sp)
                        Text(d.optString("icon"), fontSize = 18.sp)
                        Text(deg(d.opt("high")), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        Text(deg(d.opt("low")), color = Color.White.copy(alpha = 0.5f), fontSize = 11.sp)
                    }
                }
            }
        }
    }
}

/** Eigenes Gerätebild aus der Haus-Karte, sonst ein Symbol. */
@Composable
fun DeviceThumb(image: String?, icon: ImageVector, on: Boolean) {
    var bmp by remember(image) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(image) {
        if (image != null) bmp = Api.bytes("/images/$image")?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
    }
    Box(Modifier.size(36.dp).clip(CircleShape).background(if (on) Color(0x33FFCF5A) else Color.White.copy(alpha = 0.1f)), contentAlignment = Alignment.Center) {
        val b = bmp
        if (b != null) Image(b, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Icon(icon, null, tint = if (on) Warm else Color.White.copy(alpha = 0.5f), modifier = Modifier.size(20.dp))
    }
}

/** Licht-Übersicht: Stimmungen fürs Haus und pro Raum, schalten, dimmen, Brenndauer heute. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LightsScreen(back: () -> Unit) {
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refresh by remember { mutableIntStateOf(0) }
    LaunchedEffect(refresh) {
        try { data = Api.get("/lights"); error = null } catch (e: Exception) { error = t("Ich erreiche Home Control gerade nicht.", "I can't reach Home Control right now.") }
    }
    fun send(path: String, body: JSONObject) = scope.launch {
        try { Api.post(path, body) } catch (e: Exception) { error = e.message }
        delay(600); refresh++
    }
    fun dur(m: Int) = if (m >= 60) String.format(Locale.getDefault(), "%.1f %s", m / 60.0, t("Std.", "h")) else "$m ${t("Min.", "min")}"
    val modes = data?.optJSONArray("modes")?.objects() ?: emptyList()

    @Composable
    fun ModeRow(room: String) {
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            modes.forEach { m ->
                val off = m.optString("id") == "aus"
                Text("${m.optString("icon")} ${m.optString("name")}", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(if (off) Color.White.copy(alpha = 0.12f) else Color(0x44FFCF5A))
                        .clickable { send("/lights/mode", JSONObject().put("mode", m.optString("id")).put("room", room)) }
                        .padding(horizontal = 12.dp, vertical = 7.dp))
            }
        }
    }

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            TopAppBar(title = { Text(t("Licht", "Lights")) },
                navigationIcon = { IconButton(onClick = back) { Icon(Icons.AutoMirrored.Filled.ArrowBack, t("Zurück", "Back")) } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent))
        }
    ) { pad ->
        LazyColumn(Modifier.fillMaxSize().padding(pad).padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            error?.let { e -> item { Text(e, color = Color(0xFFFF9F0A)) } }
            val d = data ?: return@LazyColumn
            item {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.1f)).padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Lightbulb, null, tint = if (d.optInt("on") > 0) Warm else Color.White.copy(alpha = 0.5f))
                        Spacer(Modifier.width(10.dp))
                        Text(t("${d.optInt("on")} von ${d.optInt("total")} an", "${d.optInt("on")} of ${d.optInt("total")} on"), color = Color.White, modifier = Modifier.weight(1f))
                        Text(t("heute ", "today ") + dur(d.optInt("minutesToday")), color = Color.White.copy(alpha = 0.5f), fontSize = 12.sp)
                    }
                    ModeRow("")
                }
            }
            (d.optJSONArray("rooms")?.objects() ?: emptyList()).forEach { r ->
                item(key = r.optString("name")) {
                    val lights = r.optJSONArray("lights")?.objects() ?: emptyList()
                    val lit = r.optInt("on") > 0
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
                        .background(if (lit) Color(0x26FFC85A) else Color.White.copy(alpha = 0.08f))
                        .border(1.dp, if (lit) Color(0x59FFC85A) else Color.Transparent, RoundedCornerShape(16.dp)).padding(14.dp)) {
                        Row {
                            Text(r.optString("name"), color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            Text("${r.optInt("on")}/${lights.size}", color = Color.White.copy(alpha = 0.6f))
                        }
                        lights.forEach { l ->
                            val on = l.optBoolean("on"); val avail = l.optBoolean("available"); val ctrl = l.optBoolean("canControl")
                            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                DeviceThumb(if (l.isNull("image")) null else l.optString("image"), Icons.Default.Lightbulb, on)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(l.optString("name"), color = Color.White)
                                    val sub = if (!avail) t("nicht erreichbar", "unavailable") else if (on) (if (l.isNull("brightness")) t("an", "on") else "${l.optInt("brightness")} %") else t("aus", "off")
                                    Text(sub, color = Color.White.copy(alpha = 0.5f), fontSize = 12.sp)
                                }
                                Switch(checked = on, enabled = avail && ctrl, onCheckedChange = { send("/control", JSONObject().put("entity_id", l.optString("id")).put("service", "toggle")) })
                            }
                            if (l.optBoolean("dimmable") && avail && ctrl) {
                                var v by remember(l.optString("id"), on, l.optInt("brightness")) { mutableFloatStateOf(if (on) l.optInt("brightness", 100).toFloat() else 0f) }
                                Slider(value = v, onValueChange = { v = it }, valueRange = 0f..100f,
                                    onValueChangeFinished = { send("/lights/brightness", JSONObject().put("entity_id", l.optString("id")).put("brightness", v.toInt())) },
                                    colors = SliderDefaults.colors(thumbColor = Color.White, activeTrackColor = Warm))
                            }
                        }
                        ModeRow(r.optString("name"))
                    }
                }
            }
            item { Spacer(Modifier.navigationBarsPadding().height(16.dp)) }
        }
    }
}
