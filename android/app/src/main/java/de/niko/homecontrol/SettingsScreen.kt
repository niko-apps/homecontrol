// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Verbindung, Person und Handy-Name. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(back: () -> Unit) {
    val scope = rememberCoroutineScope()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var host by remember { mutableStateOf(Config.host) }
    var port by remember { mutableStateOf(Config.port.toString()) }
    var secret by remember { mutableStateOf(Config.secret) }
    var name by remember { mutableStateOf(Config.phoneName) }
    var personId by remember { mutableStateOf(Config.personId) }
    var persons by remember { mutableStateOf(listOf<JSONObject>()) }
    var result by remember { mutableStateOf<String?>(null) }
    var menu by remember { mutableStateOf(false) }

    fun store() {
        Config.host = host; Config.port = port.toIntOrNull() ?: 8000; Config.secret = secret
        Config.phoneName = name; Config.personId = personId
    }

    LaunchedEffect(Unit) {
        if (Config.isConfigured) persons = try { Api.get("/persons").optJSONArray("persons")?.objects() ?: emptyList() } catch (_: Exception) { emptyList() }
    }

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            TopAppBar(title = { Text(t("Einstellungen", "Settings")) },
                navigationIcon = { IconButton(onClick = { store(); back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, t("Zurück", "Back")) } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent))
        }
    ) { pad ->
        Column(Modifier.fillMaxSize().padding(pad).padding(horizontal = 18.dp).verticalScroll(rememberScrollState()).imePadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Section(t("Home Control im Heimnetz", "Home Control on your network"))
            OutlinedTextField(host, { host = it }, label = { Text(t("Adresse von Home Assistant", "Home Assistant address")) },
                placeholder = { Text("192.168.1.10") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
            OutlinedTextField(port, { port = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true,
                modifier = Modifier.fillMaxWidth(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
            OutlinedTextField(secret, { secret = it }, label = { Text(t("App-Passwort", "App password")) }, singleLine = true,
                visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            Hint(t("Adresse und Passwort stehen in Home Assistant unter „Home Control → Übersicht“.",
                "Address and password are shown in Home Assistant under “Home Control → Overview”."))

            Button(onClick = {
                store()
                scope.launch {
                    result = try {
                        Api.get("/status")
                        persons = Api.get("/persons").optJSONArray("persons")?.objects() ?: emptyList()
                        t("✓ Verbunden", "✓ Connected")
                    } catch (e: Exception) { "✗ " + e.message }
                }
            }, modifier = Modifier.fillMaxWidth()) { Text(t("Verbindung testen", "Test connection")) }
            result?.let { Text(it, color = if (it.startsWith("✓")) Color(0xFF34C759) else Color(0xFFFF453A)) }

            Section(t("Wem gehört dieses Handy?", "Whose phone is this?"))
            ExposedDropdownMenuBox(expanded = menu, onExpandedChange = { menu = it && persons.isNotEmpty() }) {
                val current = persons.firstOrNull { it.optString("id") == personId }?.optString("name") ?: t("– bitte wählen –", "– please choose –")
                OutlinedTextField(current, {}, readOnly = true, label = { Text(t("Ich bin", "I am")) },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(menu) },
                    modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable))
                ExposedDropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    persons.forEach { p ->
                        DropdownMenuItem(text = { Text(p.optString("name")) }, onClick = { personId = p.optString("id"); menu = false })
                    }
                }
            }
            OutlinedTextField(name, { name = it }, label = { Text(t("Name dieses Handys", "Name of this phone")) }, singleLine = true,
                modifier = Modifier.fillMaxWidth())
            Hint(t("So weiß Home Control, wen es anruft und welche Rechte gelten. Jede Person hat ein Handy.",
                "This tells Home Control whom to call and which rights apply. One phone per person."))
            Button(onClick = {
                store()
                scope.launch {
                    result = try {
                        Api.register()
                        if (Push.available(ctx)) Push.register(ctx) else t("✓ Gespeichert", "✓ Saved")
                    } catch (e: Exception) { "✗ " + e.message }
                }
            }, enabled = personId.isNotEmpty(), modifier = Modifier.fillMaxWidth()) { Text(t("Handy anmelden", "Register phone")) }

            Section(t("Anrufe", "Calls"))
            Hint(t("Über den Hörer oben rufst du Home Control an. Damit Home Control auch dich anrufen kann (z. B. wenn alle weg sind und noch Licht brennt), tippe einmal auf „Anrufe einrichten“.",
                "Use the phone button at the top to call Home Control. To let Home Control call you (e.g. lights left on), tap “Set up calls” once."))
            OutlinedButton(onClick = {
                store()
                scope.launch { result = try { Push.register(ctx) } catch (e: Exception) { "✗ " + e.message } }
            }, modifier = Modifier.fillMaxWidth()) { Text(t("Anrufe einrichten", "Set up calls")) }
            OutlinedButton(onClick = {
                scope.launch {
                    result = try {
                        val r = Api.post("/voip/test", JSONObject().put("kind", "test_call").put("phone_id", Config.phoneId))
                        if (r.optBoolean("sent")) t("✓ Testanruf kommt gleich", "✓ Test call is on its way") else "✗ " + r.optString("reason")
                    } catch (e: Exception) { "✗ " + e.message }
                }
            }, modifier = Modifier.fillMaxWidth()) { Text(t("Testanruf", "Test call")) }

            Section(t("Über", "About"))
            Hint("Home Control 0.1 · © 2026 Niko · MIT")
            Spacer(Modifier.height(30.dp))
        }
    }
}

@Composable private fun Section(text: String) =
    Text(text, fontWeight = FontWeight.SemiBold, fontSize = 17.sp, color = Color.White, modifier = Modifier.padding(top = 12.dp))

@Composable private fun Hint(text: String) = Text(text, fontSize = 13.sp, color = Color.White.copy(alpha = 0.65f))
