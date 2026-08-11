import { useEffect, useRef, useState } from 'react';
// @mediapipe/hands e @mediapipe/camera_utils são scripts legados que apenas se anexam ao
// objeto global `window` (não possuem `export` real). Importá-los como módulo ES falha no
// build de produção: o Rollup não encontra os exports nomeados e, como o pacote declara
// "sideEffects": [] no package.json, o tree-shaking remove o arquivo inteiro mesmo com um
// import "só de efeito colateral". A solução robusta é tratar os arquivos como assets
// estáticos (`?url`), copiados intactos pelo Vite, e carregá-los via <script> em runtime.
import handsScriptUrl from '@mediapipe/hands/hands.js?url';
import cameraUtilsScriptUrl from '@mediapipe/camera_utils/camera_utils.js?url';

const HANDS_ASSETS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands';

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error(`Falha ao carregar ${src}`)));
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      resolve();
    });
    script.addEventListener('error', () => reject(new Error(`Falha ao carregar ${src}`)));
    document.head.appendChild(script);
  });
}

// Cacheia a promise no módulo: garante um único carregamento mesmo com múltiplas
// instâncias de <HandTracker /> ou remounts em StrictMode.
let mediapipeLoadPromise = null;
function loadMediapipeRuntime() {
  if (!mediapipeLoadPromise) {
    mediapipeLoadPromise = Promise.all([
      loadScriptOnce(handsScriptUrl),
      loadScriptOnce(cameraUtilsScriptUrl),
    ]);
  }
  return mediapipeLoadPromise;
}

/**
 * Encapsula o ciclo de vida do MediaPipe Hands + webcam.
 * Recebe um ref de <video> e dispara onHandTrack(landmarks, results) a cada frame processado.
 */
export function useHandTracking({
  videoRef,
  onHandTrack,
  enabled = true,
  maxNumHands = 1,
  width = 640,
  height = 480,
}) {
  const [status, setStatus] = useState('idle'); // idle | loading | tracking | error
  const [error, setError] = useState(null);

  // Ref para o callback evita recriar toda a pipeline do MediaPipe a cada render do pai.
  const onHandTrackRef = useRef(onHandTrack);
  useEffect(() => {
    onHandTrackRef.current = onHandTrack;
  }, [onHandTrack]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!enabled || !videoEl) return undefined;

    let cancelled = false;
    let hands = null;
    let camera = null;

    setStatus('loading');
    setError(null);

    loadMediapipeRuntime()
      .then(() => {
        if (cancelled) return;

        hands = new window.Hands({
          locateFile: (file) => `${HANDS_ASSETS_CDN}/${file}`,
        });

        hands.setOptions({
          maxNumHands,
          modelComplexity: 1,
          minDetectionConfidence: 0.7,
          minTrackingConfidence: 0.6,
        });

        hands.onResults((results) => {
          if (cancelled) return;
          const landmarks = results.multiHandLandmarks?.[0] ?? null;
          onHandTrackRef.current?.(landmarks, results);
        });

        camera = new window.Camera(videoEl, {
          onFrame: async () => {
            if (cancelled) return;
            await hands.send({ image: videoEl });
          },
          width,
          height,
        });

        return camera.start();
      })
      .then(() => {
        if (!cancelled) setStatus('tracking');
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err);
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;

      camera?.stop();

      const stream = videoEl.srcObject;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        videoEl.srcObject = null;
      }

      hands?.close();
    };
  }, [enabled, videoRef, maxNumHands, width, height]);

  return { status, error, isTracking: status === 'tracking' };
}
