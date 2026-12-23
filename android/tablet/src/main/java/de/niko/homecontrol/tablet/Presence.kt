// Home Control – © 2026 Niko.T (github.com/niko-apps) · MIT-Lizenz
//  Home Control Tablet – © 2026 Niko (github.com/niko-apps) · MIT-Lizenz
package de.niko.homecontrol.tablet

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import kotlin.math.abs

/**
 * Merkt, ob jemand vor dem Tablet steht:
 *  • Annäherungssensor (Hand vor die Kamera halten) und
 *  • Bewegung im Bild der Frontkamera – sehr klein (160×120, nur Helligkeit), nichts wird gespeichert oder verschickt.
 * Bei Bewegung wird seen() aufgerufen.
 */
class Presence(private val ctx: Context, private val seen: () -> Unit) {
    private val sm = ctx.getSystemService(SensorManager::class.java)
    private var proxListener: SensorEventListener? = null
    private var camThread: HandlerThread? = null
    private var camera: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var reader: ImageReader? = null
    private var last: IntArray? = null
    private var lastFrameAt = 0L

    fun start() {
        if (TabletConfig.proximity) startProximity() else stopProximity()
        wanted = true
        if (TabletConfig.motion) startCamera() else stopCamera()
    }
    fun stop() { wanted = false; main.removeCallbacksAndMessages(null); stopProximity(); stopCamera() }

    private fun startProximity() {
        if (proxListener != null) return
        val s = sm?.getDefaultSensor(Sensor.TYPE_PROXIMITY) ?: return
        proxListener = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) { if (e.values[0] < s.maximumRange) seen() }
            override fun onAccuracyChanged(s: Sensor?, a: Int) {}
        }
        sm.registerListener(proxListener, s, SensorManager.SENSOR_DELAY_NORMAL)
    }
    private fun stopProximity() { proxListener?.let { sm?.unregisterListener(it) }; proxListener = null }

    @SuppressLint("MissingPermission")
    private fun startCamera() {
        if (camera != null) return
        val cm = ctx.getSystemService(CameraManager::class.java) ?: return
        val id = try {
            cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT }
        } catch (_: Exception) { null } ?: return
        val t = HandlerThread("hc-motion").also { it.start() }; camThread = t
        val h = Handler(t.looper)
        val r = ImageReader.newInstance(160, 120, ImageFormat.YUV_420_888, 2); reader = r
        r.setOnImageAvailableListener({ rd ->
            val img = rd.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                val now = System.currentTimeMillis()
                if (now - lastFrameAt >= 400) { lastFrameAt = now; check(img) }
            } catch (_: Exception) {
            } finally { img.close() }
        }, h)
        try {
            cm.openCamera(id, object : CameraDevice.StateCallback() {
                override fun onOpened(c: CameraDevice) {
                    camera = c
                    try {
                    @Suppress("DEPRECATION")
                    c.createCaptureSession(listOf(r.surface), object : CameraCaptureSession.StateCallback() {
                        override fun onConfigured(s: CameraCaptureSession) {
                            session = s
                            val req = c.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply { addTarget(r.surface) }
                            try { s.setRepeatingRequest(req.build(), null, h) } catch (_: Exception) {}
                        }
                        override fun onConfigureFailed(s: CameraCaptureSession) { retryLater() }
                    }, h)
                    } catch (_: Exception) { retryLater() }   // Kamera gerade belegt (z. B. Videoanruf) – später nochmal
                }
                override fun onDisconnected(c: CameraDevice) { retryLater() }
                override fun onError(c: CameraDevice, e: Int) { retryLater() }
            }, h)
        } catch (_: Exception) { retryLater() }
    }

    private val main = Handler(android.os.Looper.getMainLooper())
    private var wanted = false
    /** Kamera freigeben und in 30 Sekunden neu versuchen – ein Absturz darf das Wand-Tablet nie beenden. */
    private fun retryLater() {
        main.post {
            stopCamera()
            main.removeCallbacksAndMessages(null)
            main.postDelayed({ if (wanted && TabletConfig.motion) startCamera() }, 30_000)
        }
    }

    /** Bild in 16×12 Felder teilen, mittlere Helligkeit vergleichen – ändern sich genug Felder deutlich, bewegt sich jemand. */
    private fun check(img: android.media.Image) {
        val y = img.planes[0]; val buf = y.buffer; val rs = y.rowStride
        val gw = 16; val gh = 12; val cw = img.width / gw; val ch = img.height / gh
        val cur = IntArray(gw * gh)
        for (gy in 0 until gh) for (gx in 0 until gw) {
            var sum = 0; var n = 0
            var yy = gy * ch
            while (yy < (gy + 1) * ch) { var xx = gx * cw; while (xx < (gx + 1) * cw) { sum += buf.get(yy * rs + xx).toInt() and 0xff; n++; xx += 2 }; yy += 2 }
            cur[gy * gw + gx] = if (n > 0) sum / n else 0
        }
        val prev = last; last = cur
        if (prev != null) {
            val changed = cur.indices.count { abs(cur[it] - prev[it]) > 18 }
            if (changed >= 8 && changed < cur.size * 0.9) seen()   // fast das ganze Bild = Licht geht an/aus, kein Mensch
        }
    }

    private fun stopCamera() {
        try { session?.close() } catch (_: Exception) {}; session = null
        try { camera?.close() } catch (_: Exception) {}; camera = null
        try { reader?.close() } catch (_: Exception) {}; reader = null
        camThread?.quitSafely(); camThread = null; last = null
    }
}
