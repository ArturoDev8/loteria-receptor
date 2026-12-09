// La voz del gritón en la tele: un clip a la vez y un `fin` por orden (VozTele.kt espera ese fin). Puro: el reproductor
// (un solo <audio> en T10b), los medios (datos/medios.json) y el envío al emisor se inyectan.
(function (g) {
  'use strict';

  // = CARTA_GRITO de CanalTele.kt
  const CARTA_GRITO = 0;
  const CORTAN_GRITO = ['pausa', 'espera', 'listos'];

  const propio = (o, clave) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, clave);

  function textoFin(n, sono) {
    return JSON.stringify({ t: 'fin', n, sono });
  }

  function crearVoz(opciones) {
    const reproductor = opciones.reproductor;
    const medios = opciones.medios;
    const enviar = opciones.enviar;
    let generacion = 0;
    let vigente = null;

    function cortar() {
      if (vigente === null) return;
      vigente = null;
      generacion++;
      reproductor.parar();
    }

    function archivoDe(orden) {
      const porVoz = propio(medios, orden.voz) ? medios[orden.voz] : null;
      const porCarta = propio(porVoz, orden.carta) ? porVoz[orden.carta] : null;
      const clave = orden.frase ? 'frase' : 'nombre';
      const archivo = propio(porCarta, clave) ? porCarta[clave] : null;
      return typeof archivo === 'string' && archivo.length > 0 ? archivo : null;
    }

    function cantar(orden, senderId) {
      cortar();
      if (!orden) return;
      const archivo = archivoDe(orden);
      if (archivo === null) {
        enviar(senderId, textoFin(orden.n, false));
        return;
      }
      const mia = ++generacion;
      vigente = { carta: orden.carta, generacion: mia };
      const acabar = (sono) => {
        if (vigente === null || vigente.generacion !== mia) return;
        vigente = null;
        generacion++;
        enviar(senderId, textoFin(orden.n, sono));
      };
      reproductor.tocar('voces/' + orden.voz + '/' + archivo, () => acabar(true), () => acabar(false));
    }

    // Corte sin orden nueva: el emisor ya avanzó o pausó, así que el clip cortado no manda fin.
    function alFoto(vista, traeVoz) {
      if (traeVoz || vigente === null || !vista) return;
      const c = vigente.carta;
      const corta = c === CARTA_GRITO
        ? CORTAN_GRITO.indexOf(vista.pantalla) >= 0
        : vista.pantalla !== 'cantando' || !vista.carta || vista.carta.id !== c;
      if (corta) cortar();
    }

    return { cantar, alFoto, cortar };
  }

  const api = { crearVoz, textoFin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.LoteriaTele = Object.assign(g.LoteriaTele || {}, api);
})(globalThis);
