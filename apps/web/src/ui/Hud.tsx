// HUD do topo: nome da cidade, estado da conexão e recursos. Tocar (ou passar
// o mouse) num recurso mostra um balão com o nome dele.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ConnectionStatus, HudSnapshot } from '../net/gameClient';
import { ClockIcon, CoinIcon, LogIcon, PeopleIcon, WheatIcon } from './icons';

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  connecting: 'Conectando',
  online: 'Online',
  offline: 'Offline',
};

const numberFormat = new Intl.NumberFormat('pt-BR');

/** Quanto tempo o balão fica aberto depois de um toque. */
const TIP_DURATION_MS = 2500;

interface Props {
  hud: HudSnapshot;
  /** O painel de moradores está aberto? */
  panelOpen: boolean;
  onTogglePanel: () => void;
}

/** Barra superior: nome da cidade, conexão, recursos e o botão dos moradores. */
export function Hud({ hud, panelOpen, onTogglePanel }: Props) {
  const withoutJob = hud.residents.filter((r) => !r.job).length;
  // Qual balão está aberto (pelo rótulo do recurso). Um de cada vez.
  const [openTip, setOpenTip] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Com um balão aberto: fecha sozinho após alguns segundos, ao tocar fora da
  // barra ou ao apertar Esc. Os ouvintes só existem enquanto há balão aberto,
  // então nada fica rodando à toa (importante nas máquinas fracas).
  useEffect(() => {
    if (!openTip) return;
    const timer = window.setTimeout(() => setOpenTip(null), TIP_DURATION_MS);
    const onPointerDown = (e: PointerEvent) => {
      if (!listRef.current?.contains(e.target as Node)) setOpenTip(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenTip(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openTip]);

  /** Abre o balão do recurso tocado, ou fecha se ele já estava aberto. */
  const toggleTip = (label: string) => setOpenTip((current) => (current === label ? null : label));
  const tipProps = (label: string) => ({ open: openTip === label, onToggle: () => toggleTip(label) });

  return (
    <header className="hud">
      <div className="glass city-chip">
        <span className={`status-dot status-${hud.status}`} aria-hidden="true" />
        <div className="city-chip-text">
          <strong className="city-name">{hud.cityName ?? 'Sim Sítio'}</strong>
          {/* role="status": leitores de tela anunciam quando a conexão cai ou volta. */}
          <span className="city-status" role="status">
            {STATUS_LABEL[hud.status]} · Idade Média
          </span>
        </div>
      </div>

      {hud.resources && (
        <ul ref={listRef} className="glass resources" aria-label="Recursos">
          <Resource icon={<CoinIcon />} label="Ouro" value={hud.resources.gold} tone="gold" {...tipProps('Ouro')} />
          <Resource icon={<WheatIcon />} label="Comida" value={hud.resources.food} tone="food" {...tipProps('Comida')} />
          <Resource icon={<LogIcon />} label="Madeira" value={hud.resources.wood} tone="wood" {...tipProps('Madeira')} />
          {/* Este abre o painel em vez do balão. O número laranja é quem está sem função. */}
          <li className="resource tone-people">
            <button
              type="button"
              className="resource-btn people-btn"
              aria-expanded={panelOpen}
              aria-label={`População: ${hud.residents.length}. ${withoutJob} sem função. Abrir moradores`}
              onClick={onTogglePanel}
            >
              <span className="resource-icon" aria-hidden="true">
                <PeopleIcon />
              </span>
              <span className="resource-value" aria-hidden="true">
                {numberFormat.format(hud.residents.length)}
              </span>
              {withoutJob > 0 && (
                <span className="people-badge" aria-hidden="true">
                  {withoutJob}
                </span>
              )}
            </button>
          </li>
          <Resource icon={<ClockIcon />} label="Tick" value={hud.tick} tone="muted" {...tipProps('Tick')} />
        </ul>
      )}
    </header>
  );
}

interface ResourceProps {
  icon: ReactNode;
  label: string;
  value: number;
  tone: string;
  /** O balão com o nome está aberto? */
  open: boolean;
  onToggle: () => void;
}

/**
 * Um recurso do HUD: ícone e valor. É um botão para funcionar com toque e
 * teclado. O `aria-label` ("Comida: 100") é o que o leitor de tela lê. O balão
 * é só visual (aria-hidden), senão o nome seria lido duas vezes.
 */
function Resource({ icon, label, value, tone, open, onToggle }: ResourceProps) {
  const formatted = numberFormat.format(value);
  return (
    <li className={`resource tone-${tone}${open ? ' is-open' : ''}`}>
      <button type="button" className="resource-btn" aria-label={`${label}: ${formatted}`} onClick={onToggle}>
        <span className="resource-icon" aria-hidden="true">
          {icon}
        </span>
        {/* `key={value}` recria o elemento quando o valor muda, o que reinicia
            a animação CSS de "pulso": um feedback visual de que algo mudou. */}
        <span key={value} className="resource-value" aria-hidden="true">
          {formatted}
        </span>
      </button>
      <span className="resource-tip" aria-hidden="true">
        {label}
      </span>
    </li>
  );
}
