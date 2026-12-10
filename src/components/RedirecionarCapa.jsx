import React from "react";
import { Navigate, useLocation } from "react-router-dom";

// Sem sessão identificada, manda para a capa guardando a página pedida:
// quem abre o link de um envelope e se identifica volta direto para ele.
export default function RedirecionarCapa() {
  const { pathname, search } = useLocation();
  const destino = encodeURIComponent(`${pathname}${search}`);
  return <Navigate to={`/capa?returnTo=${destino}`} replace />;
}