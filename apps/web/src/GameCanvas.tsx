// Componente que hospeda o mapa PixiJS dentro do React e liga o renderizador
// aos eventos de mapa vindos do servidor.

import { useEffect, useRef } from 'react';
import { IsoRenderer } from './game/IsoRenderer';
import { enableLowFx, isLowEndDevice } from './game/performance';
import { gameClient } from './net/gameClient';

interface Props {
  onTileTap: (x: number, y: number) => void;
}

/**
 * Ponte React → PixiJS. O React só cria a <div> e cuida do ciclo de vida;
 * daí para dentro quem manda é o IsoRenderer.
 */
export function GameCanvas({ onTileTap }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  // Guardamos o callback num ref para o renderer sempre chamar a versão
  // mais recente, sem precisar recriar o canvas quando ele muda.
  const tapRef = useRef(onTileTap);
  useEffect(() => {
    tapRef.current = onTileTap;
  }, [onTileTap]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new IsoRenderer({
      onTileTap: (x, y) => tapRef.current(x, y),
      lowEnd: isLowEndDevice(),
    });
    let ready = false;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;

    // `init` é assíncrono. Se o componente desmontar antes de terminar
    // (o StrictMode do React faz isso de propósito em dev), limpamos depois.
    renderer
      .init(host)
      .then(() => {
        ready = true;
        if (disposed) {
          renderer.destroy();
          return;
        }
        // Sem WebGL, o processador desenha tudo: alivia a interface também.
        if (renderer.rendererName === 'canvas') enableLowFx();
        if (import.meta.env.DEV) {
          console.info(`[sim-sitio] renderizador: ${renderer.rendererName}`);
          // Para medir no console: __simSitio.renders
          Object.assign(window, { __simSitio: renderer });
        }

        unsubscribe = gameClient.onMap((event) => {
          if (event.type === 'state') renderer.setCity(event.state);
          else if (event.type === 'tile') renderer.setTile(event.change.x, event.change.y, event.change.building);
          else if (event.type === 'residents') renderer.setResidents(event.residents);
          else renderer.syncClock(event.tick);
        });
      })
      .catch((err: unknown) => {
        // Nem WebGL nem Canvas 2D: navegador antigo demais.
        console.error('Falha ao iniciar o mapa:', err);
        host.textContent = 'Seu navegador não conseguiu iniciar o mapa do jogo.';
      });

    return () => {
      disposed = true;
      unsubscribe?.();
      if (ready) renderer.destroy();
    };
  }, []);

  return <div ref={hostRef} className="game-canvas" />;
}
