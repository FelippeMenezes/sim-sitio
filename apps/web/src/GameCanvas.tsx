// Componente que hospeda o mapa PixiJS dentro do React e liga o renderizador
// aos eventos de mapa vindos do servidor.

import { useEffect, useRef } from 'react';
import type { Place } from '@sim-sitio/shared';
import { IsoRenderer } from './game/IsoRenderer';
import { enableLowFx, isLowEndDevice } from './game/performance';
import { gameClient } from './net/gameClient';

interface Props {
  onTileTap: (x: number, y: number) => void;
  /** Os moradores podem ser arrastados? Com uma ferramenta de obra na mão, não. */
  canCarry: boolean;
  /** Morador solto num local de trabalho (ou fora de um: null). Devolve se ele ficou lá. */
  onResidentDrop: (residentId: number, place: Place | null) => Promise<boolean>;
}

/**
 * Ponte React → PixiJS. O React só cria a <div> e cuida do ciclo de vida;
 * daí para dentro quem manda é o IsoRenderer.
 */
export function GameCanvas(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  // Guardamos as props num ref para o renderer sempre usar a versão mais
  // recente, sem precisar recriar o canvas quando elas mudam.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new IsoRenderer({
      onTileTap: (x, y) => latest.current.onTileTap(x, y),
      canCarry: () => latest.current.canCarry,
      onResidentDrop: (id, place) => latest.current.onResidentDrop(id, place),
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
