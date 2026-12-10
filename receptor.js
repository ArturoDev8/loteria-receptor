// Cableado del receptor de Cast (molde: loteria-receptor/sonda.js). La logica vive en vista.js, estado.js y voz.js;
// aqui solo se aplican los efectos: pintar, responder al emisor, cantar, blobs de cartas y cerrar.
(function () {
  'use strict';

  const T = globalThis.LoteriaTele;
  const ESPACIO = 'urn:x-cast:com.jzkstudios.mibarajaloteriamexicana';
  const el = (id) => document.getElementById(id);
  const raiz = el('lienzo');
  const audio = el('voz');
  const quieto = el('quieto');
  const capa = el('protector');
  const depurar = document.body.getAttribute('data-depurar') === '1';

  const ctx = cast.framework.CastReceiverContext.getInstance();
  const system = cast.framework.system;
  const estado = T.crearEstado({ ahora: () => Date.now() });
  // Blobs de las cartas personalizadas del dueño vigente; `ordenBlobs` va del más viejo al más nuevo.
  // Tantos como la rejilla de ¡Lotería! puede pintar: el emisor manda cada personalizada una sola vez por sesión.
  const MAXIMO_BLOBS = T.REJILLA.maximo;
  const blobs = {};
  const ordenBlobs = [];
  let ultimaVista = T.vistaDe(null);
  // Protector propio: entra tras `plazo` sin repintados causados por el emisor; revisar() no cuenta como actividad.
  const plazo = depurar ? T.PROTECTOR_DEPURAR_MS : T.PROTECTOR_MS;
  let ultimaActividad = Date.now();
  let pintadas = 0;
  let generacion = 0;
  let protegiendo = false;
  // Se llena en su sitio al llegar medios.json: la voz se crea una sola vez y no hay una vieja sonando por su cuenta.
  const medios = {};
  const dbg = { sender: '-', k: '-', n: '-', fin: '-', ms: '-', fps: '-' };

  function pintarDepurar() {
    if (!depurar) return;
    const d = el('depurar');
    d.hidden = false;
    d.textContent = 'emisor ' + dbg.sender + ' · k ' + dbg.k + '\nn ' + dbg.n + ' · fin ' + dbg.fin + '\nfoto→carta ' + dbg.ms + ' ms · fps ' + dbg.fps + (dbg.rej ? '\nrejilla ' + dbg.rej + ' ms' : '') + '\n' + globalThis.innerWidth + '×' + globalThis.innerHeight + '@' + globalThis.devicePixelRatio;
  }

  // Si el emisor ya se desconectó, CAF puede lanzar: el resto de los efectos (repintar) se aplica igual.
  function mandar(senderId, texto) {
    try {
      ctx.sendCustomMessage(ESPACIO, senderId, texto);
    } catch (e) { /* emisor ido */ }
  }

  function enviar(senderId, texto) {
    if (depurar && texto.indexOf('"t":"fin"') >= 0) {
      try { dbg.fin = JSON.parse(texto).n; } catch (e) { /* ignorado */ }
      pintarDepurar();
    }
    mandar(senderId, texto);
  }

  const reproductor = {
    tocar(url, alFin, alError) {
      audio.onended = alFin;
      audio.onerror = alError;
      audio.src = url;
      audio.load();
      const p = audio.play();
      if (p && p.catch) p.catch(alError);
    },
    parar() {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
    },
  };

  // Video mudo en bucle para que la tele no ponga su protector de pantalla; se reintenta si algo lo detiene.
  function mantenerQuieto() {
    if (!quieto || !quieto.paused) return;
    try {
      const p = quieto.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* se reintenta en el siguiente revisar */ }
  }
  if (quieto) ['pause', 'ended', 'error', 'stalled'].forEach((ev) => quieto.addEventListener(ev, mantenerQuieto));

  const voz = T.crearVoz({ reproductor, medios, enviar });

  // t0: instante de la foto que trae esta vista (0 en repintados), para el «foto→carta» de depurar.
  function pintar(v, t0) {
    ultimaVista = v;
    pintadas++;
    let casillas = 0;
    const mia = ++generacion;
    delete dbg.rej;
    const tRej = performance.now();
    T.pintar(raiz, v, {
      blobs,
      alCartaPintada() {
        if (depurar && t0) { dbg.ms = Math.round(performance.now() - t0); pintarDepurar(); }
      },
      // «rejilla N en X ms»: del momento de pintar al último load/error de las casillas.
      alCasilla() {
        if (!depurar || mia !== generacion || !v.rejilla || ++casillas < v.rejilla.ids.length) return;
        dbg.rej = v.rejilla.ids.length + ' en ' + Math.round(performance.now() - tRej);
        pintarDepurar();
      },
    });
  }

  function tipoImagen(bytes) {
    if (bytes[0] === 0xFF && bytes[1] === 0xD8) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
    return 'image/webp';
  }

  function olvidarCartas() {
    ordenBlobs.forEach((id) => URL.revokeObjectURL(blobs[id]));
    ordenBlobs.length = 0;
    Object.keys(blobs).forEach((id) => { delete blobs[id]; });
  }

  function guardarBlob(id, bytes) {
    const i = ordenBlobs.indexOf(id);
    if (i >= 0) {
      URL.revokeObjectURL(blobs[id]);
      ordenBlobs.splice(i, 1);
    }
    blobs[id] = URL.createObjectURL(new Blob([bytes], { type: tipoImagen(bytes) }));
    ordenBlobs.push(id);
    if (ordenBlobs.length > MAXIMO_BLOBS) {
      const viejo = ordenBlobs.shift();
      URL.revokeObjectURL(blobs[viejo]);
      delete blobs[viejo];
    }
  }

  function aplicar(efectos, tFoto) {
    efectos.forEach((e) => {
      if ('pintar' in e) {
        pintar(e.pintar, 'traeVoz' in e ? tFoto : 0);
        if ('traeVoz' in e) voz.alFoto(e.pintar, e.traeVoz);
      } else if ('voz' in e) {
        if (e.voz === null) {
          voz.cantar(null);
        } else {
          if (depurar) { dbg.n = e.voz.n; pintarDepurar(); }
          voz.cantar(e.voz, e.senderId);
        }
      } else if ('responder' in e) {
        mandar(e.responder, e.texto);
      } else if ('olvidarCartas' in e) {
        olvidarCartas();
      } else if ('cartaLista' in e) {
        guardarBlob(e.cartaLista, e.bytes);
        const v = ultimaVista;
        if ((v.carta && v.carta.id === e.cartaLista) || v.historial.indexOf(e.cartaLista) >= 0 || (v.rejilla && v.rejilla.ids.indexOf(e.cartaLista) >= 0)) pintar(v, 0);
      } else if ('cerrar' in e) {
        ctx.stop();
      }
    });
  }

  // Rebote con requestAnimationFrame: paso fijo por cuadro (sin dt), translate3d a px enteros; en cada choque cambia a otra carta del estilo.
  // Ids 1..54 (T.TOTAL_CARTAS): medios.json solo lista voces, no cartas, asi que no hay lista mas fiable en el receptor.
  let idRaf = 0;
  let manejo = null;
  let sesion = 0;
  function iniciarRebote(v) {
    const mia = ++sesion;
    // Posicion, paso y tamano en px FISICOS enteros (innerWidth x dpr); al CSS se pasa /dpr, asi cada cuadro avanza px fisicos exactos.
    const dpr = globalThis.devicePixelRatio || 1;
    const fisicos = () => ({ ancho: Math.round(globalThis.innerWidth * dpr), alto: Math.round(globalThis.innerHeight * dpr) });
    const lim0 = fisicos();
    const tamAlto = Math.round(lim0.alto * 0.3);
    const tam = { ancho: Math.round(tamAlto * 516 / 864), alto: tamAlto };
    manejo = T.pintarProtector(capa, v, { ancho: tam.ancho / dpr, alto: tam.alto / dpr });
    let e = { x: Math.round((lim0.ancho - tam.ancho) / 4), y: Math.round((lim0.alto - tam.alto) / 4), dx: 1, dy: 1 };
    let carta = 0;
    let inicioFps = null;
    let cuadros = 0;
    const mover = () => { if (manejo) manejo.mover(e.x / dpr, e.y / dpr); };
    const cambiarCarta = () => {
      const id = T.siguienteCarta(carta, () => Math.random(), T.TOTAL_CARTAS);
      const ruta = T.rutaCarta(v.estilo, id);
      const img = new Image();
      img.onload = () => { if (mia !== sesion) return; carta = id; if (manejo) manejo.poner(ruta); };
      img.onerror = () => { /* se queda la carta actual */ };
      img.src = ruta;
    };
    const cuadro = (ahora) => {
      e = T.rebotar(e, T.PASO_PX, fisicos(), tam);
      mover();
      if (e.choque) cambiarCarta();
      if (depurar) {
        if (inicioFps === null) inicioFps = ahora;
        else {
          cuadros++;
          if (ahora - inicioFps >= 1000) { dbg.fps = Math.round(cuadros * 1000 / (ahora - inicioFps)); cuadros = 0; inicioFps = ahora; pintarDepurar(); }
        }
      }
      idRaf = globalThis.requestAnimationFrame(cuadro);
    };
    mover();
    idRaf = globalThis.requestAnimationFrame(cuadro);
  }

  function quitarProtector() {
    if (!protegiendo) return;
    protegiendo = false;
    if (idRaf) globalThis.cancelAnimationFrame(idRaf);
    idRaf = 0;
    manejo = null;
    if (capa) capa.hidden = true;
  }

  function revisarProtector() {
    if (protegiendo || !T.protectorActivo(ultimaActividad, Date.now(), plazo)) return;
    protegiendo = true;
    if (capa) {
      iniciarRebote(ultimaVista);
      capa.hidden = false;
    }
  }

  // Depurar muestra el emisor y el k del dueño que aceptó estado, no los de cualquier mensaje.
  function alMensaje(senderId, data) {
    const t0 = performance.now();
    const efectos = estado.recibir(senderId, data);
    const antes = pintadas;
    if (depurar) {
      const d = estado.duenoActual();
      if (d) {
        dbg.sender = String(d.senderId).slice(0, 8);
        dbg.k = d.k.slice(0, 6);
      }
    }
    aplicar(efectos, t0);
    if (pintadas !== antes) {
      ultimaActividad = Date.now();
      quitarProtector();
    }
    pintarDepurar();
  }

  ctx.addEventListener(system.EventType.SENDER_CONNECTED, (ev) => aplicar(estado.alConectarEmisor(ev.senderId)));

  const op = new cast.framework.CastReceiverOptions();
  op.disableIdleTimeout = true;
  op.skipPlayersLoad = true;
  op.customNamespaces = {};
  op.customNamespaces[ESPACIO] = system.MessageType.STRING;
  ctx.start(op);
  ctx.addCustomMessageListener(ESPACIO, (ev) => alMensaje(ev.senderId, ev.data));

  pintar(ultimaVista, 0);
  mantenerQuieto();
  setInterval(() => { aplicar(estado.revisar(), 0); mantenerQuieto(); revisarProtector(); }, 1000);

  // medios.json: si falla, medios se queda en {} y toda orden contesta sono:false.
  const xhr = new XMLHttpRequest();
  xhr.open('GET', 'datos/medios.json?v=' + Date.now());
  xhr.onload = () => {
    let m = null;
    try { m = JSON.parse(xhr.responseText); } catch (e) { /* se queda vacio */ }
    if (m !== null && typeof m === 'object' && !Array.isArray(m)) Object.assign(medios, m);
  };
  xhr.send();
})();
