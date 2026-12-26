// Ícones SVG próprios, desenhados em linha (estilo "outline", 24×24).
// Por que não emoji? Cada sistema (iOS, Android, Windows) desenha o emoji de
// um jeito, e a interface fica inconsistente. SVG próprio é igual em todo
// lugar, herda a cor do texto (currentColor) e não depende de nenhuma CDN.

import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Moldura comum dos ícones: tamanho do texto, cor do texto, invisível ao leitor de tela. */
function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Moeda (ouro). */
export const CoinIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4" />
  </Icon>
);

/** Trigo (comida). */
export const WheatIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 21V8" />
    <path d="M12 8c-2-.6-3-2.2-3-4 2 0 3 1.6 3 3.4 0-1.8 1-3.4 3-3.4 0 1.8-1 3.4-3 4z" />
    <path d="M12 13.5c-2-.6-3.5-2-3.5-4 2 0 3.5 1.5 3.5 3.5 0-2 1.5-3.5 3.5-3.5 0 2-1.5 3.4-3.5 4z" />
  </Icon>
);

/** Tora (madeira). */
export const LogIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 8h10M7 16h10" />
    <ellipse cx="7" cy="12" rx="2.5" ry="4" />
    <path d="M17 8a2.5 4 0 0 1 0 8" />
    <circle cx="7" cy="12" r=".6" fill="currentColor" />
  </Icon>
);

/** Pessoas (população). */
export const PeopleIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M16.5 14.2c2.6.4 4.5 2.8 4.5 5.8" />
  </Icon>
);

/** Relógio (tick). */
export const ClockIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);

/** Setas (ferramenta Mover). */
export const MoveIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
  </Icon>
);

/** Estrada. */
export const RoadIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 3 5 21M16 3l3 18M12 5v2M12 11v2M12 17v2" />
  </Icon>
);

/** Casa. */
export const HouseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 11l9-7 9 7" />
    <path d="M5 10v10h14V10" />
    <path d="M10 20v-5h4v5" />
  </Icon>
);

/** Broto (fazenda). */
export const FarmIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 20h18" />
    <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
    <path d="M12 14V7" />
    <path d="M12 9.5c-2 0-3.5-1.5-3.5-3.5 2 0 3.5 1.5 3.5 3.5zM12 9.5c2 0 3.5-1.5 3.5-3.5-2 0-3.5 1.5-3.5 3.5z" />
  </Icon>
);

/** Machado (serraria). */
export const AxeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 20l9-9" />
    <path d="M12.5 4.5c3.5 0 7 3.5 7 7l-4 .5-4-4z" />
  </Icon>
);

/** Martelo (demolir). */
export const HammerIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14 4.5l5.5 5.5-2.5 2.5L11.5 7z" />
    <path d="M12.5 9.5 4.5 17.5a1.8 1.8 0 0 0 2.5 2.5l8-8" />
  </Icon>
);

/** Alerta (avisos de erro). */
export const AlertIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5M12 16h.01" />
  </Icon>
);

/** X (fechar). */
export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
