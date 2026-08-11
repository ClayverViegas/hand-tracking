import { useCallback, useRef, useState } from 'react';
import HandTracker from './HandTracker';
import HandControlledGlobe from './HandControlledGlobe';
import ParticleBackground from './ParticleBackground';

/**
 * Componente pai da aplicação. Os landmarks brutos NUNCA passam por useState aqui:
 * eles mudam a ~30-60fps e um setState por frame recriaria essa árvore inteira a
 * cada tick. Em vez disso, landmarksRef é uma referência estável mutada in-place;
 * HandControlledGlobe e ParticleBackground leem landmarksRef.current dentro dos
 * próprios loops (useFrame / requestAnimationFrame), sem nunca re-renderizar.
 * Só o indicador textual de status usa state, e apenas quando muda (mão apareceu
 * ou sumiu) — não a cada frame.
 */
export default function Scene() {
  const landmarksRef = useRef(null);
  const [hasHand, setHasHand] = useState(false);

  const handleHandTrack = useCallback((landmarks) => {
    landmarksRef.current = landmarks;
    setHasHand((prev) => {
      const next = landmarks !== null;
      return prev === next ? prev : next;
    });
  }, []);

  return (
    <>
      <ParticleBackground landmarksRef={landmarksRef} />

      <div className="relative flex min-h-screen w-full flex-col items-center justify-center gap-8 overflow-hidden p-6 lg:flex-row lg:gap-12">
        <div className="relative flex h-[60vh] w-full items-center justify-center lg:h-screen lg:flex-1">
          <HandControlledGlobe landmarksRef={landmarksRef} className="h-full" />
        </div>

        <div className="flex w-full max-w-sm flex-col gap-4 lg:absolute lg:top-6 lg:right-6 lg:w-72">
          <HandTracker onHandTrack={handleHandTrack} />

          <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/50">
            <p className="mb-1 font-medium text-white/70">Landmarks detectados</p>
            <p>{hasHand ? '21 pontos' : 'Nenhuma mão detectada'}</p>
          </div>
        </div>
      </div>
    </>
  );
}
