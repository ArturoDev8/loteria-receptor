// Estado del receptor: testigo del dueño, regla del n (CanalTele.kt), partes de cartas, señal y cierre. Puro: el reloj
// se inyecta y cada entrada devuelve una lista de efectos que pinta y ejecuta quien cablea (T10b).
(function (g) {
  'use strict';

  const vista = typeof module !== 'undefined' && module.exports ? require('./vista.js') : g.LoteriaTele;

  // = LatidoTele.PLAZO_MS
  const PLAZO_SENAL_MS = 10000;
  const PLAZO_CIERRE_MS = 300000;
  // = LIMITE_MENSAJE_CAST
  const LIMITE_BYTES = 64 * 1024;
  const MAXIMO_PARTES = 64;
  const CARTA_MAXIMA = 54;
  const TESTIGO = /^[0-9a-f]{32}$/i;
  // = TroceoCarta.BASE64
  const BASE64 = /^[A-Za-z0-9+/=]+$/;
  const TEXTO_LATIDO = '{"t":"latido"}';
  const TEXTO_HOLA = '{"t":"hola"}';

  const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

  function bytesUtf8(s) {
    return new TextEncoder().encode(s).length;
  }

  function leer(texto) {
    if (typeof texto !== 'string' || texto.length > LIMITE_BYTES || bytesUtf8(texto) > LIMITE_BYTES) return null;
    let m;
    try {
      m = JSON.parse(texto);
    } catch (e) {
      return null;
    }
    return esObjeto(m) ? m : null;
  }

  function ordenValida(v) {
    return esObjeto(v) && typeof v.voz === 'string' && Number.isInteger(v.carta) && v.carta >= 0 &&
      v.carta <= CARTA_MAXIMA && typeof v.frase === 'boolean' && Number.isInteger(v.n) && v.n >= 1;
  }

  // Forma de la parte sin mirar el alfabeto de `datos`: una parte bien formada con datos que no son base64 descarta su id.
  function formaParte(m) {
    return Number.isInteger(m.id) && Number.isInteger(m.i) && Number.isInteger(m.de) && m.i >= 0 && m.i < m.de &&
      m.de <= MAXIMO_PARTES && typeof m.datos === 'string';
  }

  // Al revés de TroceoCarta: el texto base64 se cortó por caracteres, así que se concatena y se decodifica entero.
  function decodificar(base64) {
    let binario;
    try {
      binario = atob(base64);
    } catch (e) {
      return null;
    }
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
  }

  function crearEstado(opciones) {
    const ahora = opciones.ahora;
    let dueno = null;
    let ultimoDueno = ahora();
    let ultimoValido = ultimoDueno;
    let cerrado = false;
    let sinSenal = false;
    let ultimoN = null;
    let ultimaFoto = null;
    const partes = new Map();

    function valido(t) {
      ultimoValido = t;
      cerrado = false;
    }

    function pintar() {
      return { pintar: vista.vistaDe(ultimaFoto, { sinSenal }) };
    }

    // false si el mensaje no es del dueño ni puede pasar a serlo.
    function aceptarTestigo(k, senderId, t, efectos) {
      if (dueno === null || k !== dueno.k) {
        if (dueno !== null && senderId !== dueno.senderId && t - ultimoDueno < PLAZO_SENAL_MS) return false;
        // Las cartas personalizadas (blobs) y la voz son del dueño anterior: quien cablea las suelta antes de pintar.
        if (dueno !== null) efectos.push({ voz: null }, { olvidarCartas: true });
        dueno = { k, senderId };
        ultimoN = null;
        partes.clear();
      }
      dueno.senderId = senderId;
      ultimoDueno = t;
      return true;
    }

    function alFoto(m, senderId, efectos) {
      ultimaFoto = m;
      const traeVoz = m.voz !== undefined && m.voz !== null;
      efectos.push({ pintar: vista.vistaDe(m, { sinSenal }), traeVoz });
      if (!traeVoz) {
        if (ultimoN !== null) {
          ultimoN = null;
          efectos.push({ olvidarN: true });
        }
      } else if (ordenValida(m.voz) && m.voz.n !== ultimoN) {
        ultimoN = m.voz.n;
        efectos.push({ voz: { voz: m.voz.voz, carta: m.voz.carta, frase: m.voz.frase, n: m.voz.n }, senderId });
      }
    }

    function alParte(m, efectos) {
      let p = partes.get(m.id);
      if (!p || p.de !== m.de) {
        p = { de: m.de, trozos: new Map() };
        partes.set(m.id, p);
      }
      if (p.trozos.has(m.i)) return;
      p.trozos.set(m.i, m.datos);
      if (p.trozos.size < p.de) return;
      partes.delete(m.id);
      let base64 = '';
      for (let i = 0; i < p.de; i++) base64 += p.trozos.get(i);
      const bytes = decodificar(base64);
      if (bytes) efectos.push({ cartaLista: m.id, bytes });
    }

    function recibir(senderId, texto) {
      const m = leer(texto);
      if (!m) return [];
      const t = ahora();
      if (m.t === 'latido') {
        valido(t);
        const efectos = [{ responder: senderId, texto: TEXTO_LATIDO }];
        if (dueno !== null && m.k === dueno.k) {
          dueno.senderId = senderId;
          ultimoDueno = t;
          if (sinSenal) {
            sinSenal = false;
            efectos.push(pintar());
          }
        }
        return efectos;
      }
      if (m.t !== 'foto' && !(m.t === 'parte' && formaParte(m))) return [];
      if (typeof m.k !== 'string' || !TESTIGO.test(m.k)) return [];
      // Ni aplaza el cierre ni fija dueño: solo borra lo acumulado de ese id si trae el k del dueño.
      if (m.t === 'parte' && !BASE64.test(m.datos)) {
        if (dueno !== null && m.k === dueno.k) partes.delete(m.id);
        return [];
      }
      valido(t);
      const efectos = [];
      if (!aceptarTestigo(m.k, senderId, t, efectos)) return [];
      const recupera = sinSenal;
      sinSenal = false;
      if (m.t === 'foto') {
        alFoto(m, senderId, efectos);
      } else {
        alParte(m, efectos);
        if (recupera) efectos.push(pintar());
      }
      return efectos;
    }

    function revisar() {
      const t = ahora();
      const efectos = [];
      const sin = dueno !== null && t - ultimoDueno >= PLAZO_SENAL_MS;
      if (sin !== sinSenal) {
        sinSenal = sin;
        efectos.push(pintar());
      }
      if (!cerrado && t - ultimoValido >= PLAZO_CIERRE_MS) {
        cerrado = true;
        efectos.push({ cerrar: true });
      }
      return efectos;
    }

    function alConectarEmisor(senderId) {
      valido(ahora());
      return [{ responder: senderId, texto: TEXTO_HOLA }];
    }

    function duenoActual() {
      return dueno === null ? null : { k: dueno.k, senderId: dueno.senderId };
    }

    return { recibir, revisar, alConectarEmisor, duenoActual };
  }

  const api = { crearEstado, PLAZO_SENAL_MS, PLAZO_CIERRE_MS, TEXTO_LATIDO, TEXTO_HOLA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else g.LoteriaTele = Object.assign(g.LoteriaTele || {}, api);
})(globalThis);
