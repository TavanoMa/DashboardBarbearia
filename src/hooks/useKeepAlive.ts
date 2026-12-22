"use client";

import { useEffect } from "react";

/**
 * Ping de reforço do keepalive enquanto o dashboard está aberto.
 *
 * O ping principal é o cron-job.org. Este é só reforço, então no máximo UMA aba
 * pinga: quem pega a "vez" grava em localStorage até quando ela vale; as outras
 * abas veem a vez ocupada e ficam quietas. Se a aba dona fechar, a vez expira
 * e outra assume no próximo ciclo.
 */
const INTERVAL_MS = 10 * 60 * 1000;
const CHAVE_VEZ = "keepalive:vez";
const CHAVE_ULTIMO = "keepalive:ultimo";

function lerNumero(chave: string): number {
  try {
    return Number(localStorage.getItem(chave)) || 0;
  } catch {
    return 0;
  }
}

export function useKeepAlive() {
  useEffect(() => {
    const aba = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const tentarPingar = () => {
      try {
        const agora = Date.now();
        const vez = localStorage.getItem(CHAVE_VEZ);
        const [dono, validade] = (vez || "").split("|");
        const ocupada = vez && dono !== aba && Number(validade) > agora;
        if (ocupada) return;

        // Assume (ou renova) a vez por um ciclo e meio.
        localStorage.setItem(CHAVE_VEZ, `${aba}|${agora + INTERVAL_MS * 1.5}`);
        // Outra aba pode ter pingado há pouco antes de largar a vez.
        if (agora - lerNumero(CHAVE_ULTIMO) < INTERVAL_MS - 30_000) return;
        localStorage.setItem(CHAVE_ULTIMO, String(agora));
      } catch {
        // localStorage indisponível (modo privado restrito): pinga mesmo assim.
      }
      fetch("/api/cron/keepalive").catch(() => {});
    };

    tentarPingar();
    const timer = setInterval(tentarPingar, INTERVAL_MS);

    const largarVez = () => {
      try {
        if ((localStorage.getItem(CHAVE_VEZ) || "").startsWith(`${aba}|`)) {
          localStorage.removeItem(CHAVE_VEZ);
        }
      } catch {}
    };
    window.addEventListener("pagehide", largarVez);

    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", largarVez);
      largarVez();
    };
  }, []);
}
