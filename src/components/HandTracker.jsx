import { useRef } from 'react';
import { useHandTracking } from '../hooks/useHandTracking';

const STATUS_LABEL = {
  idle: 'Aguardando',
  loading: 'Iniciando…',
  tracking: 'Rastreando',
  error: 'Erro',
};

/**
 * Acessa a webcam e roda o MediaPipe Hands sobre o feed de vídeo.
 * Reporta os landmarks da mão em tempo real via onHandTrack.
 */
export default function HandTracker({
  onHandTrack,
  maxNumHands = 1,
  mirrored = true,
  className = '',
}) {
  const videoRef = useRef(null);
  const { status, error, isTracking } = useHandTracking({
    videoRef,
    onHandTrack,
    maxNumHands,
  });

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-lg shadow-black/40 ${className}`}
    >
      <video
        ref={videoRef}
        className={`h-full w-full object-cover ${mirrored ? 'scale-x-[-1]' : ''}`}
        autoPlay
        playsInline
        muted
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 py-2">
        <span className="text-xs font-medium uppercase tracking-wide text-white/80">
          Hand Tracker
        </span>
        <span
          className={`flex items-center gap-1.5 text-xs font-medium ${
            isTracking ? 'text-emerald-400' : 'text-amber-400'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isTracking ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'
            }`}
          />
          {STATUS_LABEL[status]}
        </span>
      </div>

      {status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-4 text-center text-sm text-red-400">
          Não foi possível acessar a webcam.
          {error?.message ? ` (${error.message})` : ' Verifique as permissões do navegador.'}
        </div>
      )}
    </div>
  );
}
