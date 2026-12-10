// Protector de pantalla propio: plazo sin actividad del emisor. Puro: sin DOM ni reloj.
(function (g) {
  'use strict';

  const T = g.LoteriaTele = g.LoteriaTele || {};
  const PROTECTOR_MS = 300000;
  const PROTECTOR_DEPURAR_MS = 30000;

  function protectorActivo(ultimaActividadMs, ahoraMs, plazoMs) {
    return ahoraMs - ultimaActividadMs >= plazoMs;
  }

  T.PROTECTOR_MS = PROTECTOR_MS;
  T.PROTECTOR_DEPURAR_MS = PROTECTOR_DEPURAR_MS;
  T.protectorActivo = protectorActivo;
})(globalThis);
