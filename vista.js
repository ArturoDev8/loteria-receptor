// Foto del emisor (MensajeTele.foto / VistaTele.kt) → lo que pinta la tele. Puro: sin DOM ni reloj.
(function (g) {
  'use strict';

  const MOMENTOS = ['listos', 'espera', 'cantando', 'revision', 'terminada', 'pausa'];
  const CON_CONTADOR = ['cantando', 'revision', 'pausa'];
  const ESTILO = /^[a-z_]{1,30}$/;

  // Patron.kt no trae nombre visible: son los patron_<id> de values/strings.xml. exportar.test.mjs exige las mismas claves
  // que tabla.json y los mismos textos que strings.xml.
  const NOMBRES_PATRON = {
    chorro: 'Chorro',
    esquinas: 'Cuatro esquinas',
    centro: 'Centro',
    llena: 'Llena',
  };

  const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const texto = (x) => (typeof x === 'string' ? x : '');

  function rutaCarta(estilo, id) {
    return 'cartas/' + estilo + '/' + id + '.webp';
  }

  function carta(a) {
    if (!esObjeto(a) || !Number.isInteger(a.id)) return null;
    return { id: a.id, nombre: texto(a.nombre), frase: texto(a.frase) };
  }

  function sala(s) {
    if (!esObjeto(s)) return null;
    const jugadores = (Array.isArray(s.jugadores) ? s.jugadores : [])
      .filter(esObjeto)
      .map((j) => ({ apodo: texto(j.apodo), desconectado: j.conectado === false }));
    const patron = texto(s.patron);
    return {
      numero: Number.isInteger(s.numero) ? s.numero : null,
      enlace: texto(s.enlace),
      patron: { id: patron, nombre: Object.prototype.hasOwnProperty.call(NOMBRES_PATRON, patron) ? NOMBRES_PATRON[patron] : patron },
      jugadores,
      numeroJugadores: jugadores.length,
      listos: Number.isInteger(s.listos) ? s.listos : 0,
      ganadores: (Array.isArray(s.ganadores) ? s.ganadores : []).filter((x) => typeof x === 'string'),
      reclama: typeof s.reclama === 'string' ? s.reclama : null,
    };
  }

  function vistaDe(foto, opciones) {
    const sinSenal = !!(opciones && opciones.sinSenal);
    const d = esObjeto(foto) ? foto.d : null;
    if (!esObjeto(d)) {
      return { pantalla: 'conectando', estilo: 'clasica', carta: null, historial: [], contador: null, sala: null, qr: null, sinSenal };
    }
    const actual = carta(d.actual);
    const pantalla = MOMENTOS.indexOf(d.momento) >= 0 ? d.momento : (actual ? 'cantando' : 'listos');
    const laSala = sala(d.sala);
    const contador = CON_CONTADOR.indexOf(pantalla) >= 0 && Number.isInteger(d.cantadas) && Number.isInteger(d.total)
      ? d.cantadas + ' de ' + d.total
      : null;
    const qr = laSala && laSala.enlace
      ? { texto: laSala.enlace, tamano: pantalla === 'espera' ? 'grande' : 'pequeno' }
      : null;
    return {
      pantalla,
      estilo: typeof d.estilo === 'string' && ESTILO.test(d.estilo) ? d.estilo : 'clasica',
      carta: actual,
      historial: (Array.isArray(d.ultimas) ? d.ultimas : []).filter(Number.isInteger),
      contador,
      sala: laSala,
      qr,
      sinSenal,
    };
  }

  const api = { vistaDe, rutaCarta, NOMBRES_PATRON };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.LoteriaTele = Object.assign(g.LoteriaTele || {}, api);
})(globalThis);
