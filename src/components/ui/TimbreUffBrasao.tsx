import React from 'react';
import { BRASAO_DATA_URI, BRASAO_SRC } from '../../utils/brasao';

interface TimbreUffBrasaoProps {
  subunidade?: string;
  compact?: boolean;
}

export const TimbreUffBrasao: React.FC<TimbreUffBrasaoProps> = ({
  subunidade = 'ESCOLA DE SERVIÇO SOCIAL · DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN)',
  compact = false,
}) => {
  return (
    <div className={`text-center text-[#111111] ${compact ? 'pb-2' : 'pb-3'}`}>
      <img
        src={BRASAO_SRC}
        onError={(e) => {
          if (e.currentTarget.src !== BRASAO_DATA_URI) {
            e.currentTarget.src = BRASAO_DATA_URI;
          }
        }}
        alt="Brasão de Armas da República Federativa do Brasil"
        className="brasao-uff"
      />
      <div className="text-[10pt] font-bold uppercase leading-tight tracking-normal">
        MINISTÉRIO DA EDUCAÇÃO
      </div>
      <div className="text-[10pt] font-bold uppercase leading-tight tracking-normal">
        UNIVERSIDADE FEDERAL FLUMINENSE
      </div>
      {subunidade && (
        <div className="mt-0.5 text-[8.5pt] font-semibold uppercase tracking-wide text-[#222222]">
          {subunidade}
        </div>
      )}
    </div>
  );
};
