// Protector de pantalla propio: plazo sin actividad del emisor, rebote y siguiente carta. Puro: sin DOM ni reloj.
(function (g) {
  'use strict';

  const T = g.LoteriaTele = g.LoteriaTele || {};
  const PROTECTOR_MS = 300000;
  const PROTECTOR_DEPURAR_MS = 30000;
  const TOTAL_CARTAS = 54;

  function protectorActivo(ultimaActividadMs, ahoraMs, plazoMs) {
    return ahoraMs - ultimaActividadMs >= plazoMs;
  }

  // Un eje: avanza y, si se pasa de [0, max], se refleja y cambia el signo de la velocidad.
  function eje(p, v, dt, max) {
    let n = p + v * dt;
    let choque = false;
    if (n < 0) { n = -n; v = Math.abs(v); choque = true; } else if (n > max) { n = 2 * max - n; v = -Math.abs(v); choque = true; }
    if (n < 0) n = 0;
    if (n > max) n = max;
    return { p: n, v, choque };
  }

  // e = {x, y, vx, vy} (px y px/s); lim = {ancho, alto} de la pantalla; tam = {ancho, alto} de la carta.
  function rebotar(e, dtMs, lim, tam) {
    const dt = dtMs / 1000;
    const rx = eje(e.x, e.vx, dt, Math.max(0, lim.ancho - tam.ancho));
    const ry = eje(e.y, e.vy, dt, Math.max(0, lim.alto - tam.alto));
    return { x: rx.p, y: ry.p, vx: rx.v, vy: ry.v, choqueX: rx.choque, choqueY: ry.choque, choque: rx.choque || ry.choque };
  }

  // Otra carta al azar en 1..total distinta de `actual` (0 o fuera de rango: cualquiera). azar() devuelve [0, 1].
  function siguienteCarta(actual, azar, total) {
    total = total || TOTAL_CARTAS;
    const r = Math.min(azar(), 0.999999);
    if (!(actual >= 1 && actual <= total)) return Math.floor(r * total) + 1;
    const k = Math.floor(r * (total - 1)) + 1;
    return k >= actual ? k + 1 : k;
  }

  T.PROTECTOR_MS = PROTECTOR_MS;
  T.PROTECTOR_DEPURAR_MS = PROTECTOR_DEPURAR_MS;
  T.TOTAL_CARTAS = TOTAL_CARTAS;
  T.protectorActivo = protectorActivo;
  T.rebotar = rebotar;
  T.siguienteCarta = siguienteCarta;
})(globalThis);
