// Salida de vistaDe() -> DOM de la tele. Solo textContent (nada de innerHTML con datos del emisor).
// pintar(raiz, vista, opciones): opciones = { base: prefijo de rutas, blobs: { id: url }, alCartaPintada(ok) }.
(function (g) {
  'use strict';

  const T = g.LoteriaTele;
  const MAX_JUGADORES = 16;
  const MAX_HISTORIAL = 5;
  const SVG = 'http://www.w3.org/2000/svg';

  function h(tag, clase, texto) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined && texto !== null) e.textContent = texto;
    return e;
  }

  function hijos(padre, lista) {
    lista.forEach((x) => { if (x) padre.appendChild(x); });
    return padre;
  }

  // Imagen de carta: blob de la personalizada, si no la ruta del estilo; si falla, cartel con el texto.
  function marcoCarta(v, id, texto, clase, opciones, principal, alTerminar) {
    const marco = h('div', 'marco ' + clase);
    const cartel = () => {
      marco.textContent = '';
      marco.appendChild(h('div', 'cartel' + (principal ? '' : ' menor'), texto));
    };
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => { if (principal && opciones.alCartaPintada) opciones.alCartaPintada(true); if (alTerminar) alTerminar(); };
    img.onerror = () => { cartel(); if (principal && opciones.alCartaPintada) opciones.alCartaPintada(false); if (alTerminar) alTerminar(); };
    const blob = opciones.blobs && opciones.blobs[id];
    img.src = blob || (opciones.base || '') + T.rutaCarta(v.estilo, id);
    marco.appendChild(img);
    return marco;
  }

  function qr(info) {
    if (!info || typeof g.qrcode !== 'function') return null;
    const q = g.qrcode(0, 'M');
    q.addData(info.texto);
    q.make();
    const n = q.getModuleCount();
    const lado = n + 8;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + 4) + ' ' + (r + 4) + 'h1v1h-1z';
    }
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + lado + ' ' + lado);
    svg.setAttribute('class', 'qr ' + info.tamano);
    svg.setAttribute('shape-rendering', 'crispEdges');
    const fondo = document.createElementNS(SVG, 'rect');
    fondo.setAttribute('width', lado);
    fondo.setAttribute('height', lado);
    fondo.setAttribute('fill', '#ffffff');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#3A2718');
    svg.appendChild(fondo);
    svg.appendChild(path);
    return svg;
  }

  function pie(v) {
    if (!v.sala) return null;
    const s = v.sala;
    const datos = h('div', 'datos');
    const p = h('div', 'linea');
    p.appendChild(document.createTextNode('Patrón: '));
    p.appendChild(h('b', '', s.patron.nombre));
    datos.appendChild(p);
    const num = s.numero === null ? 'Sala' : 'Sala ' + s.numero;
    datos.appendChild(h('div', 'linea', num + ' · ' + s.numeroJugadores + (s.numeroJugadores === 1 ? ' jugador' : ' jugadores')));
    const el = h('div', 'pie');
    el.appendChild(datos);
    const q = qr(v.qr);
    if (q) {
      const unete = h('div', 'unete', 'Únete a la sala');
      unete.appendChild(q);
      el.appendChild(unete);
    }
    return el;
  }

  function lado(v, opciones, aviso) {
    const c = v.carta;
    const arriba = h('div');
    if (aviso) arriba.appendChild(aviso);
    else arriba.appendChild(h('div', 'rotulo', 'Carta actual · N.º ' + c.id));
    const nombre = h('h1', 'titulo nombre', c.nombre);
    nombre.style.marginTop = '1vh';
    arriba.appendChild(nombre);
    const medio = h('div');
    if (c.frase) medio.appendChild(h('div', 'frase', '“' + c.frase + '”'));
    const historial = h('div');
    if (v.historial.length > 0) {
      historial.appendChild(h('div', 'rotulo suave', 'Últimas cartas'));
      const fila = h('div', 'historial');
      fila.style.marginTop = '1vh';
      v.historial.slice(0, MAX_HISTORIAL).forEach((id) => fila.appendChild(marcoCarta(v, id, 'N.º ' + id, '', opciones, false)));
      historial.appendChild(fila);
    }
    const contador = h('div', 'contador');
    if (v.contador) {
      contador.textContent = v.contador;
      contador.appendChild(h('span', '', 'cartas cantadas'));
    }
    return hijos(h('div', 'lado'), [arriba, medio, historial, v.contador ? contador : null, pie(v)]);
  }

  function conCarta(v, opciones, tipo) {
    if (!v.carta) return conectando();
    let aviso = null;
    if (tipo === 'revision') {
      aviso = h('div', 'aviso anil', v.sala && v.sala.reclama ? '¡Lotería! de ' + v.sala.reclama + '… revisando' : '¡Lotería!… revisando');
    } else if (tipo === 'pausa') {
      aviso = h('div', 'aviso rojo', 'En pausa');
    }
    const p = h('div', 'pantalla ' + tipo + (tipo === 'pausa' ? ' deriva' : ''));
    p.appendChild(marcoCarta(v, v.carta.id, v.carta.nombre, 'carta-grande' + (tipo === 'pausa' ? ' baja' : ''), opciones, true));
    p.appendChild(lado(v, opciones, aviso));
    return p;
  }

  function espera(v, opciones) {
    const s = v.sala;
    const p = h('div', 'pantalla espera deriva');
    const cabeza = h('div', 'cabeza');
    cabeza.appendChild(h('h1', 'titulo', 'Sala en la mesa'));
    cabeza.appendChild(h('div', 'sub', 'Escanea el código con la app para unirte'));
    const izq = h('div', 'izq');
    const bloque = h('div');
    bloque.style.display = 'flex';
    bloque.style.flexDirection = 'column';
    bloque.style.alignItems = 'center';
    bloque.style.gap = '1.4vh';
    const q = qr(v.qr);
    if (q) bloque.appendChild(q);
    bloque.appendChild(h('div', 'sala-num', s && s.numero !== null ? 'Sala ' + s.numero : 'Sala'));
    izq.appendChild(bloque);
    izq.appendChild(h('div', 'nota', 'El gritón empieza la ronda desde su teléfono'));
    const der = h('div', 'der');
    const total = s ? s.numeroJugadores : 0;
    der.appendChild(h('div', 'conteo', 'Ya están en la mesa · ' + total));
    der.appendChild(h('div', 'listos', (s ? s.listos : 0) + ' listos de ' + total));
    const rejilla = h('div', 'jugadores');
    const lista = s ? s.jugadores : [];
    lista.slice(0, MAX_JUGADORES).forEach((j) => {
      const t = h('div', 'jugador' + (j.desconectado ? ' off' : ''));
      t.appendChild(h('div', 'apodo', j.apodo));
      if (j.desconectado) t.appendChild(h('div', 'estado', 'sin conexión'));
      rejilla.appendChild(t);
    });
    der.appendChild(rejilla);
    if (lista.length > MAX_JUGADORES) der.appendChild(h('div', 'mas', 'y ' + (lista.length - MAX_JUGADORES) + ' más'));
    const pat = h('div', 'patron');
    const txt = h('div', 'txt');
    txt.appendChild(h('div', 'rot', 'Patrón de esta ronda'));
    txt.appendChild(h('div', 'nom', s ? s.patron.nombre : ''));
    pat.appendChild(txt);
    der.appendChild(pat);
    const cuerpo = h('div', 'cuerpo');
    cuerpo.appendChild(izq);
    cuerpo.appendChild(der);
    p.appendChild(cabeza);
    p.appendChild(cuerpo);
    return p;
  }

  // ¡Lotería! del Cantar suelto: cabecera de 11vh y rejilla con todas las cantadas; la disposición viene de vista.js (v.rejilla).
  // opciones.alCasilla() se llama cuando cada casilla termina de cargar o falla.
  function loteria(v, opciones) {
    const r = v.rejilla;
    const p = h('div', 'pantalla loteria');
    const cabeza = h('div', 'cabeza');
    cabeza.appendChild(h('h1', 'titulo', T.ROTULO_LOTERIA));
    const contador = h('div', 'contador');
    if (v.contador) {
      contador.textContent = v.contador;
      contador.appendChild(h('span', '', 'cartas cantadas'));
    }
    cabeza.appendChild(contador);
    const rejilla = h('div', 'rejilla');
    rejilla.style.display = 'grid';
    rejilla.style.width = T.REJILLA.ancho + 'vh';
    rejilla.style.height = T.REJILLA.alto + 'vh';
    rejilla.style.gap = T.REJILLA.hueco + 'vh';
    rejilla.style.gridTemplateColumns = 'repeat(' + r.columnas + ', ' + r.ancho + 'vh)';
    rejilla.style.gridAutoRows = r.alto + 'vh';
    r.ids.forEach((id) => {
      const clase = 'casilla' + (v.carta && id === v.carta.id ? ' actual' : '');
      rejilla.appendChild(marcoCarta(v, id, String(id), clase, opciones, false, opciones.alCasilla));
    });
    p.appendChild(cabeza);
    p.appendChild(rejilla);
    return p;
  }

  function listos(v, opciones) {
    const p = h('div', 'pantalla listos-pantalla');
    const medio = h('div', 'medio');
    const reverso = marcoCarta(v, 0, 'Lotería', 'carta-reverso', opciones, false);
    medio.appendChild(reverso);
    medio.appendChild(h('h1', 'titulo', 'Listos para jugar'));
    p.appendChild(medio);
    const f = pie(v);
    if (f) p.appendChild(f);
    return p;
  }

  function terminada(v) {
    const p = h('div', 'pantalla terminada col');
    const medio = h('div', 'medio');
    const g2 = v.sala ? v.sala.ganadores : [];
    medio.appendChild(h('h1', 'titulo', g2.length === 1 ? '¡Tenemos ganador!' : g2.length > 1 ? '¡Tenemos ganadores!' : 'Ronda terminada'));
    const lista = h('div', 'ganadores');
    g2.forEach((n) => lista.appendChild(h('div', 'ganador', n)));
    medio.appendChild(lista);
    p.appendChild(medio);
    const f = pie(v);
    if (f) p.appendChild(f);
    return p;
  }

  function conectando() {
    const p = h('div', 'pantalla conectando');
    p.appendChild(h('h1', 'titulo', 'Lotería Mexicana'));
    p.appendChild(h('div', 'sub', 'Conectando…'));
    return p;
  }

  function pintar(raiz, v, opciones) {
    opciones = opciones || {};
    let p;
    if (v.pantalla === 'cantando' || v.pantalla === 'revision' || v.pantalla === 'pausa') p = conCarta(v, opciones, v.pantalla);
    else if (v.pantalla === 'loteria' && v.rejilla) p = loteria(v, opciones);
    else if (v.pantalla === 'espera') p = espera(v, opciones);
    else if (v.pantalla === 'listos') p = listos(v, opciones);
    else if (v.pantalla === 'terminada') p = terminada(v);
    else p = conectando();
    raiz.textContent = '';
    raiz.appendChild(p);
    if (v.sinSenal) raiz.appendChild(h('div', 'sinsenal', 'Sin señal del teléfono'));
  }

  // Capa del protector: reverso del estilo actual (o cartel), de tamano fijo en px; el movimiento lo da mover() y poner() cambia la imagen.
  // opciones = { ancho, alto, base, blobs }. Devuelve { mover(x, y), poner(ruta) }.
  function pintarProtector(capa, v, opciones) {
    opciones = opciones || {};
    const marco = marcoCarta(v, 0, 'Lotería', 'carta-protector', opciones, false);
    if (opciones.ancho) marco.style.width = opciones.ancho + 'px';
    if (opciones.alto) marco.style.height = opciones.alto + 'px';
    capa.textContent = '';
    capa.appendChild(marco);
    return {
      mover(x, y) { marco.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)'; },
      poner(ruta) {
        const img = marco.firstChild;
        if (img && img.tagName === 'IMG') img.src = ruta;
      },
    };
  }

  T.pintar = pintar;
  T.pintarProtector = pintarProtector;
})(globalThis);
