/**
 * Config plugin: vigía de vsync en `MainActivity` (pantalla gris del APK de release).
 *
 * En el Xiaomi de pruebas (Android 12, MIUI 13) el `Choreographer` del hilo principal deja de
 * recibir frames después del primero en los builds de release, aunque SurfaceFlinger sigue
 * entregando vsync a otros hilos. Sin frames no corren los timers de JS, `requestAnimationFrame`
 * ni el montaje de vistas de Fabric, y Expo Router nunca dibuja (queda el fondo del tema).
 * En debug no se nota porque las capas de desarrollo piden frames todo el tiempo.
 *
 * Mientras la actividad está en primer plano, cada 500 ms se pide un frame; si el anterior no
 * llegó, se invalida la vista raíz, lo que destraba el Choreographer. No mantiene el vsync
 * encendido: es un solo frame cada medio segundo. Va como plugin porque `android/` se regenera
 * con `npx expo prebuild` y no está versionada (CLAUDE.md §5.7).
 */
const { withMainActivity } = require('expo/config-plugins');

const MARCA = '// withVigiaVsync';

const BLOQUE = `
  ${MARCA}: en algunos Android 12/MIUI el Choreographer del hilo principal deja de recibir
  // frames tras el primero y React Native nunca monta la vista (pantalla gris en release).
  // Cada 500 ms pide un frame; si el anterior no llegó, invalida la vista raíz para destrabarlo.
  private val vigiaHandler = android.os.Handler(android.os.Looper.getMainLooper())
  private var vigiaFrameRecibido = true
  private val vigiaSonda = android.view.Choreographer.FrameCallback { vigiaFrameRecibido = true }
  private val vigia = object : Runnable {
    override fun run() {
      val choreographer = android.view.Choreographer.getInstance()
      if (!vigiaFrameRecibido) {
        android.util.Log.w("VigiaVsync", "Choreographer sin frames: se invalida la vista raíz")
        window.decorView.invalidate()
      }
      vigiaFrameRecibido = false
      choreographer.removeFrameCallback(vigiaSonda)
      choreographer.postFrameCallback(vigiaSonda)
      vigiaHandler.postDelayed(this, 500)
    }
  }

  override fun onResume() {
    super.onResume()
    vigiaHandler.removeCallbacks(vigia)
    vigiaFrameRecibido = true
    vigiaHandler.post(vigia)
  }

  override fun onPause() {
    vigiaHandler.removeCallbacks(vigia)
    android.view.Choreographer.getInstance().removeFrameCallback(vigiaSonda)
    super.onPause()
  }
`;

function aplicar(contenido) {
  if (contenido.includes(MARCA)) return contenido;
  if (/override fun on(Resume|Pause)\(/.test(contenido)) {
    throw new Error('withVigiaVsync: MainActivity ya define onResume/onPause; integrar el vigía a mano');
  }
  const cierre = contenido.lastIndexOf('}');
  if (!/class MainActivity\b/.test(contenido) || cierre < 0) {
    throw new Error('withVigiaVsync: no se encontró la clase MainActivity');
  }
  return `${contenido.slice(0, cierre).trimEnd()}\n${BLOQUE}}\n`;
}

function withVigiaVsync(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('withVigiaVsync: solo se admite MainActivity en Kotlin');
    }
    cfg.modResults.contents = aplicar(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withVigiaVsync;
module.exports.aplicar = aplicar;
