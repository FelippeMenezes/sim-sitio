// HUD do topo: nome da cidade, estado da conexão e recursos.

import type { ReactNode } from 'react';
import type { ConnectionStatus, HudSnapshot } from '../net/gameClient';
import { ClockIcon, CoinIcon, LogIcon, PeopleIcon, WheatIcon } from './icons';

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  connecting: 'Conectando',
  online: 'Online',
  offline: 'Offline',
};

const numberFormat = new Intl.NumberFormat('pt-BR');

/** Barra superior: nome da cidade, conexão e recursos. */
export function Hud({ hud }: { hud: HudSnapshot }) {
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
        <ul className="glass resources" aria-label="Recursos">
          <Resource icon={<CoinIcon />} label="Ouro" value={hud.resources.gold} tone="gold" />
          <Resource icon={<WheatIcon />} label="Comida" value={hud.resources.food} tone="food" />
          <Resource icon={<LogIcon />} label="Madeira" value={hud.resources.wood} tone="wood" />
          <Resource icon={<PeopleIcon />} label="População" value={hud.population} tone="people" />
          <Resource icon={<ClockIcon />} label="Tick" value={hud.tick} tone="muted" />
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
}

/** Um recurso do HUD: ícone, valor formatado e rótulo para leitor de tela. */
function Resource({ icon, label, value, tone }: ResourceProps) {
  return (
    <li className={`resource tone-${tone}`} title={label}>
      <span className="resource-icon">{icon}</span>
      {/* `key={value}` recria o elemento quando o valor muda, o que reinicia
          a animação CSS de "pulso": um feedback visual de que algo mudou. */}
      <span key={value} className="resource-value">
        {numberFormat.format(value)}
      </span>
      <span className="visually-hidden">{label}</span>
    </li>
  );
}
