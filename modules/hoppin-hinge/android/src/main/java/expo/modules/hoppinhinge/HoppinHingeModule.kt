package expo.modules.hoppinhinge

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch

class HoppinHingeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HoppinHinge")

    AsyncFunction("celebrate") {
      appContext.currentActivity?.window?.decorView?.performHapticFeedback(
        if (Build.VERSION.SDK_INT >= 34) HapticFeedbackConstants.CONFIRM
        else HapticFeedbackConstants.LONG_PRESS
      )
      Unit
    }.runOnQueue(Queues.MAIN)

    View(HoppinHingeView::class) {
      Events("onHingeChange")
      OnViewDidUpdateProps { view -> view.publish() }
      OnViewDestroys { view -> view.stopObserving() }
    }
  }
}

class HoppinHingeView(
  context: Context,
  appContext: AppContext
) : ExpoView(context, appContext), SensorEventListener {
  private val onHingeChange by EventDispatcher()
  private val manager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private var sensor: Sensor? = null
  private var observing = false
  private var registered = false
  private var angle: Float? = null
  private var openReference = 180f
  private var features: List<FoldingFeature> = emptyList()
  private var scope: CoroutineScope? = null
  private var geometryJob: Job? = null
  private var previousPayload: Map<String, Any>? = null

  init {
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    isClickable = false
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    startObserving()
    post { if (isAttachedToWindow) publish(true) }
  }

  override fun onDetachedFromWindow() {
    stopObserving()
    super.onDetachedFromWindow()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility == View.VISIBLE && isAttachedToWindow) startObserving()
    else if (visibility != View.VISIBLE) stopObserving()
  }

  private fun startObserving() {
    if (observing || windowVisibility != View.VISIBLE) return
    observing = true
    if (Build.VERSION.SDK_INT >= 30) {
      sensor = manager?.getDefaultSensor(Sensor.TYPE_HINGE_ANGLE)
      registered = try {
        sensor?.let { manager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) == true } ?: false
      } catch (_: Exception) { false }
    }
    val activity = appContext.currentActivity
    if (activity != null && registered) {
      val nextScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
      scope = nextScope
      geometryJob = nextScope.launch {
        WindowInfoTracker.getOrCreate(activity).windowLayoutInfo(activity)
          .catch { features = emptyList(); publish() }
          .collect { layout ->
            // A multi-hinge device may have several folding features. Use the one crossing this view.
            features = layout.displayFeatures.filterIsInstance<FoldingFeature>()
            publish()
          }
      }
    }
    publish()
  }

  fun stopObserving() {
    if (registered) manager?.unregisterListener(this)
    registered = false
    observing = false
    angle = null
    features = emptyList()
    geometryJob?.cancel()
    geometryJob = null
    scope?.cancel()
    scope = null
    if (isAttachedToWindow) publish(true)
    previousPayload = null
  }

  override fun onSensorChanged(event: SensorEvent) {
    val raw = event.values.firstOrNull() ?: return
    if (event.sensor.type != Sensor.TYPE_HINGE_ANGLE || !raw.isFinite() || raw < 0f || raw > 360f) return
    angle = raw
    // Android vendors may report different angle ranges. Calibrate from a confirmed flat
    // posture, without inferring a fold angle from screen dimensions or model names.
    if (features.any { it.state == FoldingFeature.State.FLAT } && raw in 165f..360f) {
      openReference = raw
    }
    publish()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    publish()
  }

  private fun crossesView(fold: FoldingFeature): Boolean {
    val origin = IntArray(2)
    getLocationInWindow(origin)
    val bounds = fold.bounds
    return if (fold.orientation == FoldingFeature.Orientation.HORIZONTAL) {
      bounds.centerY() in origin[1]..(origin[1] + height) &&
        bounds.right >= origin[0] && bounds.left <= origin[0] + width
    } else {
      bounds.centerX() in origin[0]..(origin[0] + width) &&
        bounds.bottom >= origin[1] && bounds.top <= origin[1] + height
    }
  }

  fun publish(force: Boolean = false) {
    if (!isAttachedToWindow || width <= 0 || height <= 0) return
    val degrees = ((angle ?: openReference) / openReference * 180f).coerceIn(0f, 180f)
    val available = registered && angle != null
    val status = when {
      !available -> "unknown"
      degrees <= 15f -> "closed"
      degrees >= 165f -> "open"
      else -> "partial"
    }
    var axis = "none"
    var start = 0.5
    var end = 0.5
    val fold = features.firstOrNull { crossesView(it) }
    if (fold != null) {
      val origin = IntArray(2)
      getLocationInWindow(origin)
      val bounds = fold.bounds
      val horizontal = fold.orientation == FoldingFeature.Orientation.HORIZONTAL
      axis = if (horizontal) "horizontal" else "vertical"
      val dimension = (if (horizontal) height else width).toDouble()
      val offset = if (horizontal) origin[1] else origin[0]
      start = ((if (horizontal) bounds.top else bounds.left) - offset) / dimension
      end = ((if (horizontal) bounds.bottom else bounds.right) - offset) / dimension
    }
    val payload = mapOf<String, Any>(
      "available" to available, "degrees" to degrees.toDouble(), "status" to status,
      "divisionAxis" to axis, "divisionStart" to start.coerceIn(0.0, 1.0),
      "divisionEnd" to end.coerceIn(0.0, 1.0)
    )
    if (!force && previousPayload == payload) return
    previousPayload = payload
    onHingeChange(payload)
  }
}
