"use client";

import { useEffect, useState } from "react";

/**
 * Contagem regressiva até um instante (ISO). Para prazos de dia inteiro, use o fim do dia em Brasília
 * (ex.: 2027-03-15T23:59:59-03:00). Atualiza a cada minuto; o texto é anunciado só quando muda de dia.
 */
export function Countdown({ target, label = "Tempo restante" }: { target: string; label?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const diff = new Date(target).getTime() - now;
  if (diff <= 0) return <p className="countdown">Prazo encerrado.</p>;
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const parts = [days ? `${days} dia${days > 1 ? "s" : ""}` : null, `${hours} h`, days < 2 ? `${minutes} min` : null].filter(Boolean).join(", ");
  return (
    <p className={`countdown${days < 7 ? " urgent" : ""}`}>
      {label}: {parts}
    </p>
  );
}
