// Dock de ferramentas: escolher entre mover, construir e demolir. Mostra custo,
// dica de uso e atende aos atalhos de teclado.

import { useEffect, type ReactNode } from 'react';
import { BUILDINGS, type BuildingType, type Resources } from '@sim-sitio/shared';
import { AxeIcon, CoinIcon, FarmIcon, HammerIcon, HouseIcon, LogIcon, MoveIcon, RoadIcon, WheatIcon } from './icons';

/** Ferramenta ativa: mover o mapa, demolir ou construir um tipo. */
export type Tool = 'inspect' | 'demolish' | BuildingType;

/** Botão do dock. */
interface ToolDef {
  id: Tool;
  label: string;
  icon: ReactNode;
  /** Atalho de teclado no desktop. */
  key: string;
}

const BUILDING_ICONS: Record<BuildingType, ReactNode> = {
  road: <RoadIcon />,
  house: <HouseIcon />,
  farm: <FarmIcon />,
  lumberMill: <AxeIcon />,
};

const TOOLS: ToolDef[] = [
  { id: 'inspect', label: 'Mover', icon: <MoveIcon />, key: '1' },
  ...(Object.keys(BUILDING_ICONS) as BuildingType[]).map((type, i) => ({
    id: type,
    label: BUILDINGS[type].name,
    icon: BUILDING_ICONS[type],
    key: String(i + 2),
  })),
  { id: 'demolish', label: 'Demolir', icon: <HammerIcon />, key: '6' },
];

const COST_ICONS: Record<keyof Resources, ReactNode> = {
  gold: <CoinIcon />,
  wood: <LogIcon />,
  food: <WheatIcon />,
};

interface Props {
  tool: Tool;
  onSelect: (tool: Tool) => void;
  resources: Resources | null;
}

/** Dock inferior com as ferramentas: fica na zona do polegar no celular. */
export function Toolbar({ tool, onSelect, resources }: Props) {
  // Atalhos: 1–6 escolhem a ferramenta, Esc volta para "Mover".
  useEffect(() => {
    /** Traduz a tecla apertada em ferramenta (ignora combinações com Ctrl/Alt/Cmd). */
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') return onSelect('inspect');
      const match = TOOLS.find((t) => t.key === e.key);
      if (match) onSelect(match.id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSelect]);

  const active = TOOLS.find((t) => t.id === tool);

  return (
    <div className="dock-wrap">
      <p className="dock-hint" aria-live="polite">
        {tool === 'inspect'
          ? 'Arraste o mapa para mover, ou um morador até o trabalho'
          : tool === 'demolish'
            ? 'Toque numa construção para demolir'
            : `Toque num terreno vazio para construir: ${active?.label}`}
      </p>

      <nav className="glass dock" role="toolbar" aria-label="Ferramentas">
        {TOOLS.map((t) => {
          const cost = t.id !== 'inspect' && t.id !== 'demolish' ? BUILDINGS[t.id].cost : null;
          const affordable = !cost || !resources || canAfford(resources, cost);
          return (
            <button
              key={t.id}
              type="button"
              className={`tool${tool === t.id ? ' is-active' : ''}${t.id === 'demolish' ? ' is-danger' : ''}`}
              aria-pressed={tool === t.id}
              onClick={() => onSelect(t.id)}
            >
              <kbd className="tool-key" aria-hidden="true">
                {t.key}
              </kbd>
              <span className="tool-icon">{t.icon}</span>
              <span className="tool-label">{t.label}</span>
              {cost && (
                <span className={`tool-cost${affordable ? '' : ' is-short'}`}>
                  {(Object.keys(cost) as (keyof Resources)[]).map((r) => (
                    <span key={r} className="cost-item">
                      {COST_ICONS[r]}
                      {cost[r]}
                    </span>
                  ))}
                  {!affordable && <span className="visually-hidden"> (recursos insuficientes)</span>}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

// Só para MOSTRAR ao jogador. Quem decide de verdade é o servidor.
function canAfford(resources: Resources, cost: Partial<Resources>): boolean {
  return (Object.keys(cost) as (keyof Resources)[]).every((r) => resources[r] >= (cost[r] ?? 0));
}
