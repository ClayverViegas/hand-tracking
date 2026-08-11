import { useCallback, useRef } from 'react';
import * as THREE from 'three';
import { Globe3D } from './ui/3d-globe';

// Distância euclidiana 2D (x, y normalizados 0–1) entre dois landmarks do MediaPipe.
function distance2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// landmarks[4] = ponta do polegar, landmarks[8] = ponta do indicador.
const PINCH_THRESHOLD = 0.05;
function isPinching(landmarks) {
  return distance2D(landmarks[4], landmarks[8]) < PINCH_THRESHOLD;
}

// Sensibilidade do trackball: converte deslocamento normalizado (0–1) do dedo em radianos.
const ROTATION_SENSITIVITY = 8;

// Sem pinça, o globo mantém um giro idle e o pitch relaxa de volta a 0.
const IDLE_ROTATE_SPEED = 0.15; // rad/s
const IDLE_PITCH_DAMPING = 3;

// landmarks[0] = pulso, landmarks[9] = base do dedo médio. A distância 2D entre eles
// cresce quando a mão se aproxima da câmera (ocupa mais área do frame) — usamos isso
// como proxy de profundidade em vez do eixo Z do MediaPipe, que é instável.
// Faixa calibrada para uma webcam comum a ~30-60cm; ajuste se a resposta do zoom
// estiver "curta" ou "saturando" cedo demais.
const PALM_SPAN_FAR = 0.09;
const PALM_SPAN_NEAR = 0.22;
const SCALE_MIN = 0.6;
const SCALE_MAX = 1.6;

function computeTargetScale(landmarks) {
  const palmSpan = distance2D(landmarks[0], landmarks[9]);
  const t = THREE.MathUtils.clamp(
    THREE.MathUtils.mapLinear(palmSpan, PALM_SPAN_FAR, PALM_SPAN_NEAR, 0, 1),
    0,
    1,
  );
  return THREE.MathUtils.lerp(SCALE_MIN, SCALE_MAX, t);
}

/**
 * Substitui o AceternityGlobePlaceholder. Recebe landmarksRef — a mesma referência
 * mutável compartilhada com ParticleBackground (ver Scene.jsx) — em vez de um array
 * de landmarks como prop; isso mantém onFrame com identidade estável entre renders,
 * então nem a árvore do R3F precisa re-renderizar quando a mão se move.
 * Controle interno é um trackball por gesto:
 *  - Pinça (polegar + indicador) = agarrar e girar livremente (360°, sem limite).
 *  - Distância pulso↔base-do-médio = zoom por proximidade.
 * autoRotateSpeed fica em 0: o giro idle/gesto já é resolvido aqui, não no OrbitControls.
 */
export default function HandControlledGlobe({ landmarksRef, className }) {
  const rotationRef = useRef({ x: 0, y: 0 });
  const scaleRef = useRef(1);
  const grabRef = useRef({ isGrabbing: false, lastPosition: null });

  // Chamado dentro do useFrame de RotatingGlobe (ver onFrame em 3d-globe.jsx).
  // Só lê/escreve nos refs acima — nunca chama setState, então não gera re-render
  // a 60fps; o alvo retornado é aplicado com damping pelo primitivo do globo.
  const handleFrame = useCallback((delta) => {
    const landmarks = landmarksRef.current;

    if (!landmarks) {
      grabRef.current.isGrabbing = false;
      grabRef.current.lastPosition = null;
      rotationRef.current.y += delta * IDLE_ROTATE_SPEED;
      rotationRef.current.x = THREE.MathUtils.lerp(
        rotationRef.current.x,
        0,
        1 - Math.exp(-IDLE_PITCH_DAMPING * delta),
      );
      scaleRef.current = 1;
      return { rotation: rotationRef.current, scale: scaleRef.current };
    }

    if (isPinching(landmarks)) {
      const indexTip = landmarks[8];
      // Espelha X porque o <video> é exibido espelhado (efeito selfie); os landmarks
      // vêm do frame cru, então sem isso o globo giraria na direção oposta à mão.
      const currentPosition = { x: 1 - indexTip.x, y: indexTip.y };

      if (grabRef.current.isGrabbing && grabRef.current.lastPosition) {
        const dx = currentPosition.x - grabRef.current.lastPosition.x;
        const dy = currentPosition.y - grabRef.current.lastPosition.y;
        rotationRef.current.y += dx * ROTATION_SENSITIVITY;
        rotationRef.current.x += dy * ROTATION_SENSITIVITY;
      }

      grabRef.current.isGrabbing = true;
      grabRef.current.lastPosition = currentPosition;
    } else {
      grabRef.current.isGrabbing = false;
      grabRef.current.lastPosition = null;
      rotationRef.current.y += delta * IDLE_ROTATE_SPEED;
      rotationRef.current.x = THREE.MathUtils.lerp(
        rotationRef.current.x,
        0,
        1 - Math.exp(-IDLE_PITCH_DAMPING * delta),
      );
    }

    scaleRef.current = computeTargetScale(landmarks);

    return { rotation: rotationRef.current, scale: scaleRef.current };
  }, [landmarksRef]);

  return (
    <Globe3D
      className={className}
      onFrame={handleFrame}
      config={{
        bumpScale: 5,
        autoRotateSpeed: 0,
      }}
    />
  );
}
