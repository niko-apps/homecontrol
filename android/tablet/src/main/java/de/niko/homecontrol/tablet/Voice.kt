// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control Tablet – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol.tablet

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.text.Normalizer
import java.util.Locale
import kotlin.concurrent.thread

/**
 * Sprache am Wand-Tablet.
 *  • Wartet auf das Aktivierungswort (frei wählbar, z. B. „Hey Jarvis“ oder „Hallo Haus“) – mit der Spracherkennung
 *    des Tablets, möglichst direkt auf dem Gerät (nichts geht ins Internet, solange niemand das Wort sagt).
 *  • Danach den Befehl hören, an Home Control schicken, Antwort zeigen und vorlesen.
 * ui(state, heard, reply) meldet den Zustand an die Seite: listening, thinking, speaking, done, idle.
 */
class Voice(private val ctx: Context, private val ui: (String, String?, String?) -> Unit, private val onWake: () -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private var rec: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var mode = Mode.Off
    private val history = mutableListOf<Pair<String, String>>()
    private var restartAt = 0L
    /** Spracherkennung direkt auf dem Tablet möglich (deutsches Offline-Paket da)? Nur dann lauschen wir dauerhaft aufs Aktivierungswort. */
    private var onDeviceOk = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)
    /** Hinweis für die Seite, warum das Aktivierungswort gerade nicht geht (leer = alles gut). */
    var wakeProblem = ""
        private set

    private enum class Mode { Off, Wake, Command, Busy }

    init {
        tts = TextToSpeech(ctx) { ok ->
            if (ok == TextToSpeech.SUCCESS) { tts?.language = Locale.GERMANY; ttsReady = true }
        }
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String?) {}
            override fun onDone(id: String?) { main.post { finish() } }
            @Deprecated("alt") override fun onError(id: String?) { main.post { finish() } }
        })
    }

    val available get() = SpeechRecognizer.isRecognitionAvailable(ctx)
    /** Für Home Control: offline (Aktivierungswort geht), online (Sprachpaket fehlt), none (keine Spracherkennung). */
    val state get() = if (!available) "none" else if (onDeviceOk) "offline" else "online"

    /** Deutsches Offline-Sprachpaket laden (Android 13+). Danach wieder aufs Aktivierungswort hören. */
    fun downloadLanguagePack(): Boolean {
        if (Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) return false
        return try {
            val r = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
            r.triggerModelDownload(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE"))
            main.postDelayed({ r.destroy() }, 5000)
            true   // ob es geklappt hat, merkt der regelmäßige Nachtest in startWake()
        } catch (_: Exception) { false }
    }

    /** Auf das Aktivierungswort warten (dauerhaft, startet sich selbst neu). */
    fun startWake() {
        if (!TabletConfig.wakeOn || !available) { stopRecognizer(); mode = Mode.Off; return }
        // Dauerhaft zuhören nur offline – sonst ginge alles, was im Raum gesprochen wird, an einen Online-Dienst.
        if (!onDeviceOk) {
            // Alle 3 Minuten nachsehen, ob das Sprachpaket inzwischen da ist (nach „Sprachpaket installieren“ oder von Hand geladen)
            if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) {
                main.removeCallbacks(recheck); main.postDelayed(recheck, 180_000)
            }
            wakeProblem = "Für das Aktivierungswort fehlt das deutsche Offline-Sprachpaket auf diesem Tablet. Admin: oben links 2 Sekunden drücken → „Sprachpaket installieren“. Bis dahin: Mikrofon-Knopf."; mode = Mode.Off; return }
        wakeProblem = ""
        if (mode == Mode.Command || mode == Mode.Busy) return
        mode = Mode.Wake
        listen(wake = true)
    }

    /** Mikrofon-Knopf oder Aktivierungswort: jetzt den Befehl hören. */
    fun startCommand() {
        if (!available) { ui("done", "", "Dieses Tablet hat keine Spracherkennung. Bitte „Google“ / „Spracherkennung“ installieren."); return }
        tts?.stop()
        mode = Mode.Command
        onWake()
        ui("listening", null, null)
        listen(wake = false)
    }

    private val recheck = Runnable { if (mode == Mode.Off || mode == Mode.Wake) { onDeviceOk = true; startWake() } }

    fun cancel() {
        tts?.stop(); stopRecognizer()
        mode = Mode.Off
        ui("idle", null, null)
        main.postDelayed({ startWake() }, 400)
    }

    fun release() { stopRecognizer(); tts?.shutdown(); tts = null; mode = Mode.Off }

    private fun stopRecognizer() { try { rec?.cancel(); rec?.destroy() } catch (_: Exception) {}; rec = null }

    private fun newRecognizer(): SpeechRecognizer =
        if (onDeviceOk && Build.VERSION.SDK_INT >= 31) SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
        else SpeechRecognizer.createSpeechRecognizer(ctx)

    private fun listen(wake: Boolean) {
        stopRecognizer()
        val r = newRecognizer(); rec = r
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(t: Int, p: Bundle?) {}
            override fun onPartialResults(b: Bundle?) {
                val txt = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
                if (wake && mode == Mode.Wake && containsWake(txt)) { /* Wort erkannt – Rest des Satzes abwarten */ onWake() }
                if (!wake && mode == Mode.Command) ui("listening", txt, null)
            }
            override fun onResults(b: Bundle?) {
                val all = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: arrayListOf()
                if (wake) {
                    val hit = all.firstOrNull { containsWake(it) }
                    if (hit != null && mode == Mode.Wake) {
                        val rest = afterWake(hit)
                        if (rest.split(" ").count { it.isNotBlank() } >= 2) { mode = Mode.Busy; onWake(); handle(rest) }   // „Hey Jarvis, Licht an“
                        else startCommand()
                    } else again()
                } else {
                    val txt = all.firstOrNull()?.trim().orEmpty()
                    if (txt.isEmpty()) { ui("done", "", "Ich habe nichts verstanden."); finishLater() }
                    else { mode = Mode.Busy; handle(txt) }
                }
            }
            override fun onError(err: Int) {
                // Deutsches Offline-Paket fehlt → Befehl über die normale Spracherkennung, Aktivierungswort aus
                if ((err == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || err == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE) && onDeviceOk) {
                    onDeviceOk = false
                    if (wake) { startWake(); return }
                    if (mode == Mode.Command) { listen(wake = false); return }
                }
                if (wake) again()
                else if (mode == Mode.Command) { ui("done", "", if (err == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || err == SpeechRecognizer.ERROR_NO_MATCH) "Ich habe nichts gehört." else "Spracherkennung gerade nicht bereit."); finishLater() }
            }
        })
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            if (wake) putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 800L)
        }
        try { r.startListening(i) } catch (_: Exception) { if (wake) again() }
    }

    /** Erkennung neu starten – nicht schneller als alle 0,4 s, damit sich nichts aufschaukelt. */
    private fun again() {
        if (mode != Mode.Wake) return
        val wait = (restartAt - System.currentTimeMillis()).coerceAtLeast(0) + 250
        restartAt = System.currentTimeMillis() + 400
        main.postDelayed({ if (mode == Mode.Wake) listen(wake = true) }, wait)
    }

    private fun handle(text: String) {
        stopRecognizer()
        ui("thinking", text, "")
        thread {
            val reply = try { TabletApi.assist(text, history) } catch (e: Exception) { "Das hat nicht geklappt: ${e.message}" }
            history += "user" to text; history += "assistant" to reply
            while (history.size > 12) history.removeAt(0)
            main.post {
                if (TabletConfig.speak && ttsReady && reply.isNotBlank()) {
                    ui("speaking", text, reply)
                    tts?.speak(reply.replace(Regex("[*_#`]"), ""), TextToSpeech.QUEUE_FLUSH, null, "hc")
                } else { ui("done", text, reply); finishLater() }
            }
        }
    }

    private fun finish() { ui("done", null, null); finishLater() }
    private fun finishLater() {
        mode = Mode.Off
        main.postDelayed({ if (mode == Mode.Off) { ui("idle", null, null); startWake() } }, 3500)
    }

    // ---------- Aktivierungswort vergleichen (Groß/klein, Satzzeichen, kleine Hörfehler wie „Hey Jarvis“ ↔ „hey jarvis“) ----------
    private fun norm(s: String) = Normalizer.normalize(s.lowercase(Locale.GERMAN), Normalizer.Form.NFD)
        .replace(Regex("\\p{Mn}+"), "").replace(Regex("[^a-z0-9ß ]"), " ").replace(Regex("\\s+"), " ").trim()
    private fun wakeWords() = norm(TabletConfig.wakeWord).split(" ").filter { it.isNotBlank() }

    private fun containsWake(text: String) = findWake(norm(text).split(" ")) >= 0
    private fun afterWake(text: String): String {
        val words = norm(text).split(" ")
        val at = findWake(words)
        return if (at < 0) "" else text.trim().split(Regex("\\s+")).drop(at + wakeWords().size).joinToString(" ").trim(' ', ',', '.')
    }
    private fun findWake(words: List<String>): Int {
        val w = wakeWords(); if (w.isEmpty()) return -1
        for (i in 0..(words.size - w.size)) {
            if (w.indices.all { k -> close(words[i + k], w[k]) }) return i
        }
        return -1
    }
    private fun close(a: String, b: String): Boolean {
        if (a == b) return true
        val tol = if (b.length >= 6) 2 else if (b.length >= 4) 1 else 0
        return tol > 0 && lev(a, b) <= tol
    }
    private fun lev(a: String, b: String): Int {
        val d = IntArray(b.length + 1) { it }
        for (i in 1..a.length) {
            var prev = d[0]; d[0] = i
            for (j in 1..b.length) { val t = d[j]; d[j] = minOf(d[j] + 1, d[j - 1] + 1, prev + if (a[i - 1] == b[j - 1]) 0 else 1); prev = t }
        }
        return d[b.length]
    }
}
