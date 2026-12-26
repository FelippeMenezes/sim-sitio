// Painel de moradores: a lista de quem vive na cidade e a escolha da função de
// cada um. Só envia o pedido; quem muda de fato é o servidor.

import { memo, useEffect } from 'react';
import { BUILDINGS, JOB_TYPES, type JobType, type Resident } from '@sim-sitio/shared';
import { AxeIcon, CloseIcon, FarmIcon } from './icons';
import { residentName, residentStatus } from './residents';

const JOB_ICONS = { farm: <FarmIcon />, lumberMill: <AxeIcon /> };

interface Props {
  residents: readonly Resident[];
  tick: number;
  onAssign: (residentId: number, job: JobType) => void;
  onClose: () => void;
}

/** Painel aberto pelo botão "População" do HUD. */
export function ResidentsPanel({ residents, tick, onAssign, onClose }: Props) {
  useEffect(() => {
    /** Esc fecha o painel. */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const count = (job: JobType | null) => residents.filter((r) => r.job === job).length;

  return (
    <div className="residents-wrap">
      <section id="residents-panel" className="glass residents" aria-label="Moradores">
        <header className="residents-head">
          <div>
            <h2 className="residents-title">Moradores ({residents.length})</h2>
            <p className="residents-summary">
              {JOB_TYPES.map((job) => `${BUILDINGS[job].name}: ${count(job)}`).join(' · ')} · Sem função: {count(null)}
            </p>
          </div>
          <button type="button" className="residents-close" aria-label="Fechar moradores" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>

        {residents.length === 0 ? (
          <p className="residents-empty">
            Ninguém mora aqui ainda. Construa uma casa: com 10 de comida no estoque, chega 1 morador a cada 5 minutos.
          </p>
        ) : (
          <ul className="residents-list">
            {/* Do mais novo para o mais antigo: quem acabou de chegar precisa de função. */}
            {[...residents].reverse().map((resident) => (
              <ResidentRow
                key={resident.id}
                id={resident.id}
                job={resident.job}
                waiting={!resident.work}
                status={residentStatus(resident, tick)}
                onAssign={onAssign}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

interface RowProps {
  id: number;
  job: JobType | null;
  waiting: boolean;
  status: string;
  onAssign: Props['onAssign'];
}

/**
 * Uma linha da lista. O `memo` evita redesenhar todas a cada tick: só muda a
 * linha cujo texto mudou (uma vez por minuto), o que alivia a máquina fraca.
 */
const ResidentRow = memo(function ResidentRow({ id, job, waiting, status, onAssign }: RowProps) {
  const name = residentName(id);
  return (
    <li className="resident-row">
      <div className="resident-text">
        <strong>{name}</strong>
        <span className={`resident-status${waiting ? ' is-waiting' : ''}`}>{status}</span>
      </div>
      <div className="resident-jobs" role="group" aria-label={`Função de ${name}`}>
        {JOB_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className={`job-btn${job === type ? ' is-active' : ''}`}
            aria-pressed={job === type}
            onClick={() => job !== type && onAssign(id, type)}
          >
            <span className="job-icon">{JOB_ICONS[type]}</span>
            {BUILDINGS[type].name}
          </button>
        ))}
      </div>
    </li>
  );
});
