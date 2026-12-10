// Protector de pantalla propio: plazo sin actividad del emisor, rebote y siguiente carta. Puro: sin DOM ni reloj.
(function (g) {
  'use strict';

  const T = g.LoteriaTele = g.LoteriaTele || {};
  const PROTECTOR_MS = 300000;
  const PROTECTOR_DEPURAR_MS = 30000;
  const TOTAL_CARTAS = 54;
  const PASO_PX = 1;

  function protectorActivo(ultimaActividadMs, ahoraMs, plazoMs) {
    return ahoraMs - ultimaActividadMs >= plazoMs;
  }

  // Un eje: recorta al limite vigente, avanza `paso` y, si se pasa de [0, max], se refleja y cambia la direccion (+1/-1).
  function eje(p, d, paso, max) {
    p = Math.min(Math.max(p, 0), max);
    let n = p + d * paso;
    let choque = false;
    if (n < 0) { n = -n; d = 1; choque = true; } else if (n > max) { n = 2 * max - n; d = -1; choque = true; }
    if (n < 0) n = 0;
    if (n > max) n = max;
    return { p: n, d, choque };
  }

  // e = {x, y, dx, dy} (px enteros y direccion +1/-1); paso en px por cuadro (sin dt); lim = {ancho, alto}; tam = {ancho, alto} de la carta.
  function rebotar(e, paso, lim, tam) {
    const rx = eje(e.x, e.dx, paso, Math.max(0, lim.ancho - tam.ancho));
    const ry = eje(e.y, e.dy, paso, Math.max(0, lim.alto - tam.alto));
    return { x: rx.p, y: ry.p, dx: rx.d, dy: ry.d, choqueX: rx.choque, choqueY: ry.choque, choque: rx.choque || ry.choque };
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
  T.PASO_PX = PASO_PX;
  T.protectorActivo = protectorActivo;
  T.rebotar = rebotar;
  T.siguienteCarta = siguienteCarta;
})(globalThis);
