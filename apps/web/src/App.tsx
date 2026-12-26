// Componente raiz: junta o mapa (GameCanvas), o HUD, o dock de ferramentas e
// os avisos de erro. Guarda a ferramenta escolhida e envia os comandos.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cheatAt, type JobType, type Place } from '@sim-sitio/shared';
import { GameCanvas } from './GameCanvas';
import { gameClient } from './net/gameClient';
import { Hud } from './ui/Hud';
import { ResidentsPanel } from './ui/ResidentsPanel';
import { Toolbar, type Tool } from './ui/Toolbar';
import { AlertIcon } from './ui/icons';

/** Tela do jogo. */
export function App() {
  const hud = useSyncExternalStore(gameClient.subscribe, gameClient.getSnapshot);
  const [tool, setTool] = useState<Tool>('inspect');
  const [panelOpen, setPanelOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  /** Mostra um aviso de erro por 3 segundos (um novo substitui o anterior). */
  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /** Tile tocado: envia ao servidor o comando da ferramenta escolhida. */
  const handleTileTap = useCallback(
    async (x: number, y: number) => {
      if (tool === 'inspect') {
        // Só as árvores especiais viram pedido: tocar no resto não gasta rede.
        if (!cheatAt(x, y)) return;
        const touched = await gameClient.touchTree(x, y);
        if (!touched.ok) showToast(touched.error);
        return;
      }
      const result =
        tool === 'demolish' ? await gameClient.demolish(x, y) : await gameClient.build(x, y, tool);
      if (!result.ok) showToast(result.error);
    },
    [tool, showToast],
  );

  const togglePanel = useCallback(() => setPanelOpen((open) => !open), []);
  const closePanel = useCallback(() => setPanelOpen(false), []);

  /** Função escolhida no painel: envia ao servidor e mostra o erro, se houver. */
  const handleAssign = useCallback(
    async (residentId: number, job: JobType) => {
      const result = await gameClient.assignJob(residentId, job);
      if (!result.ok) showToast(result.error);
    },
    [showToast],
  );

  /** Morador solto com a mão: pede ao servidor o trabalho naquele local. Devolve se deu certo. */
  const handleResidentDrop = useCallback(
    async (residentId: number, place: Place | null) => {
      if (!place) {
        showToast('Solte o morador em cima de uma fazenda ou serraria.');
        return false;
      }
      const result = await gameClient.sendToWork(residentId, place.x, place.y);
      if (!result.ok) showToast(result.error);
      return result.ok;
    },
    [showToast],
  );

  return (
    <div className="app">
      <GameCanvas onTileTap={handleTileTap} canCarry={tool === 'inspect'} onResidentDrop={handleResidentDrop} />
      <div className="ui-layer">
        <Hud hud={hud} panelOpen={panelOpen} onTogglePanel={togglePanel} />
        {panelOpen && (
          <ResidentsPanel residents={hud.residents} tick={hud.tick} onAssign={handleAssign} onClose={closePanel} />
        )}
        <Toolbar tool={tool} onSelect={setTool} resources={hud.resources} />
      </div>

      {/* aria-live: o erro é lido por leitores de tela sem roubar o foco.
          A mensagem vem do servidor, mas o React escapa o texto: nunca use
          dangerouslySetInnerHTML com dados da rede. */}
      <div className="toast-region" aria-live="assertive">
        {toast && (
          <div key={toast.id} className="toast">
            <AlertIcon className="toast-icon" />
            {toast.message}
          </div>
        )}
      </div>
    </div>
  );
}
