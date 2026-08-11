import { useEffect, useRef } from 'react';

// Polegar, indicador, médio, anelar, mínimo.
const FINGERTIP_INDICES = [4, 8, 12, 16, 20];
const PARTICLE_COLOR = '34, 211, 238'; // ciano (rgb), alpha aplicado por partícula

// Pool fixo: nunca alocamos uma Particle nova após o mount, só reaproveitamos as
// "mortas" (evita GC thrashing a 60fps). Tamanho calibrado para a taxa de emissão
// abaixo: 5 dedos × 1 partícula/frame × ~0.6s de vida útil médio ≈ 180 vivas ao
// mesmo tempo com a mão sempre em quadro; 400 dá folga confortável sem desperdiçar
// memória.
const POOL_SIZE = 400;

const FRICTION_RATE = 2.5; // decaimento exponencial da velocidade (unidades/s)
const SPEED_MIN = 10; // px/s
const SPEED_MAX = 60; // px/s
const SIZE_MIN = 3; // px
const SIZE_MAX = 7; // px
const FADE_RATE = 1.1; // opacidade perdida por segundo
const SHRINK_RATE = 1.4; // decaimento exponencial do tamanho (unidades/s)
const MIN_VISIBLE_OPACITY = 0.02;
const MIN_VISIBLE_SIZE = 0.4;

class Particle {
  constructor() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.size = 0;
    this.opacity = 0;
  }

  spawn(x, y) {
    this.active = true;
    this.x = x;
    this.y = y;
    const angle = Math.random() * Math.PI * 2;
    const speed = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.size = SIZE_MIN + Math.random() * (SIZE_MAX - SIZE_MIN);
    this.opacity = 0.5 + Math.random() * 0.4;
  }

  // delta em segundos — física independente de frame-rate.
  update(delta) {
    if (!this.active) return;

    const friction = Math.exp(-FRICTION_RATE * delta);
    this.vx *= friction;
    this.vy *= friction;
    this.x += this.vx * delta;
    this.y += this.vy * delta;

    this.opacity -= FADE_RATE * delta;
    this.size *= Math.exp(-SHRINK_RATE * delta);

    if (this.opacity <= MIN_VISIBLE_OPACITY || this.size <= MIN_VISIBLE_SIZE) {
      this.active = false;
    }
  }

  draw(ctx) {
    if (!this.active) return;

    const glow = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.size);
    glow.addColorStop(0, `rgba(${PARTICLE_COLOR}, ${this.opacity})`);
    glow.addColorStop(1, `rgba(${PARTICLE_COLOR}, 0)`);

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Rastro de partículas atrás dos 5 dedos, como camada de background imersiva.
 * Recebe landmarksRef (referência mutável compartilhada com HandControlledGlobe,
 * ver Scene.jsx) em vez de uma prop de landmarks: o valor muda a ~30-60fps e lido
 * direto do .current dentro do próprio loop de animação, este componente nunca
 * precisa re-renderizar por causa da mão.
 */
export default function ParticleBackground({ landmarksRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    const pool = Array.from({ length: POOL_SIZE }, () => new Particle());
    let poolCursor = 0;
    let animationFrameId;
    let lastTimestamp = 0;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    function emitParticle(x, y) {
      const particle = pool[poolCursor];
      poolCursor = (poolCursor + 1) % POOL_SIZE;
      particle.spawn(x, y);
    }

    function animate(timestamp) {
      const delta = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.1) : 0;
      lastTimestamp = timestamp;

      const width = window.innerWidth;
      const height = window.innerHeight;
      ctx.clearRect(0, 0, width, height);

      const landmarks = landmarksRef.current;
      if (landmarks) {
        for (const index of FINGERTIP_INDICES) {
          const tip = landmarks[index];
          if (!tip) continue;
          // Espelha X para casar com o <video> exibido espelhado (efeito selfie).
          emitParticle((1 - tip.x) * width, tip.y * height);
        }
      }

      ctx.globalCompositeOperation = 'lighter'; // brilho aditivo ao sobrepor partículas
      for (const particle of pool) {
        particle.update(delta);
        particle.draw(ctx);
      }
      ctx.globalCompositeOperation = 'source-over';

      animationFrameId = requestAnimationFrame(animate);
    }
    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
    };
  }, [landmarksRef]);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 -z-10 block bg-black" />;
}
