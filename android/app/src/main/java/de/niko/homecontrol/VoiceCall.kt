// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Telefonat mit Home Control direkt aus der App: Mikrofon (16 kHz) → Server → Gemini Live → Lautsprecher (24 kHz).
 * Gleiches Protokoll wie die iPhone-App.
 */
object VoiceCall {
    enum class State { Idle, Connecting, Talking, Ended }

    val state = mutableStateOf(State.Idle)
    val lines = mutableStateListOf<Pair<String, String>>()
    val endReason = mutableStateOf("")
    val speaker = mutableStateOf(true)

    private var ws: WebSocket? = null
    private var record: AudioRecord? = null
    private var track: AudioTrack? = null
    private var micThread: Thread? = null
    @Volatile private var running = false
    private var audio: AudioManager? = null

    fun start(ctx: Context, kind: String = "on_request", details: String = "") {
        if (state.value == State.Connecting || state.value == State.Talking) return
        lines.clear(); endReason.value = ""
        state.value = State.Connecting
        audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val url = "ws://${Config.host}:${Config.port}/ws/voice?kind=${enc(kind)}&details=${enc(details)}&phone_id=${enc(Config.phoneId)}"
        val req = Request.Builder().url(url).header("x-homecontrol-token", Config.secret).build()
        ws = Api.http.newWebSocket(req, Listener())
    }

    fun hangUp() {
        ws?.send("""{"type":"hangup"}""")
        finish(t("Aufgelegt", "Hung up"))
    }

    fun toggleSpeaker() {
        speaker.value = !speaker.value
        @Suppress("DEPRECATION")
        audio?.isSpeakerphoneOn = speaker.value
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    private class Listener : WebSocketListener() {
        override fun onMessage(webSocket: WebSocket, text: String) {
            val d = try { JSONObject(text) } catch (_: Exception) { return }
            when (d.optString("type")) {
                "ready" -> { state.value = State.Talking; startAudio() }
                "transcript" -> addLine(d.optString("who"), d.optString("text"))
                "interrupted" -> { newTurn = true; track?.let { it.pause(); it.flush(); it.play() } }
                "turn_complete" -> newTurn = true
                "error" -> finish(d.optString("error"))
                "end" -> finish(reasonText(d.optString("reason")))
            }
        }
        override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
            val b = bytes.toByteArray()
            track?.write(b, 0, b.size)
        }
        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            finish(if (response?.code == 403) t("Passwort falsch", "Wrong password") else t("Verbindung verloren", "Connection lost") + " (${t.message})")
        }
        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) { finish(t("Beendet", "Ended")) }
    }

    private fun reasonText(r: String) = when (r) {
        "hangup" -> t("Aufgelegt", "Hung up")
        "silence" -> t("Beendet, weil niemand mehr gesprochen hat", "Ended after silence")
        "budget" -> t("Zeitlimit erreicht", "Time limit reached")
        else -> t("Beendet", "Ended")
    }

    /** Gesprochenes kommt stückweise: an die letzte Zeile desselben Sprechers anhängen. */
    @Volatile private var newTurn = false

    private fun addLine(who: String, text: String) {
        val last = lines.lastOrNull()
        val fresh = newTurn; newTurn = false
        if (last != null && last.first == who && !fresh) lines[lines.size - 1] = who to (last.second + text)
        else lines.add(who to text.trimStart())
    }

    @SuppressLint("MissingPermission")
    private fun startAudio() {
        val am = audio ?: return
        am.mode = AudioManager.MODE_IN_COMMUNICATION
        @Suppress("DEPRECATION")
        am.isSpeakerphoneOn = speaker.value

        val outMin = AudioTrack.getMinBufferSize(24000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
        track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(24000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setBufferSizeInBytes(maxOf(outMin, 24000 * 2))
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build().also { it.play() }

        val inMin = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        record = try {
            AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, 16000, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, maxOf(inMin, 3200)).also { it.startRecording() }
        } catch (e: Exception) { finish(t("Mikrofon nicht verfügbar", "Microphone not available")); return }

        running = true
        micThread = Thread {
            val buf = ByteArray(1280) // 40 ms
            while (running) {
                val n = record?.read(buf, 0, buf.size) ?: break
                if (n > 0) ws?.send(buf.toByteString(0, n))
            }
        }.also { it.start() }
    }

    @Synchronized
    private fun finish(reason: String) {
        if (state.value == State.Ended || state.value == State.Idle) return
        running = false
        try { record?.stop() } catch (_: Exception) {}
        record?.release(); record = null
        try { track?.stop() } catch (_: Exception) {}
        track?.release(); track = null
        ws?.close(1000, null); ws = null
        audio?.mode = AudioManager.MODE_NORMAL
        endReason.value = reason
        state.value = State.Ended
    }

    fun reset() { if (state.value == State.Ended) state.value = State.Idle }
}
