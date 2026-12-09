var VERSION = "v2";
var voz = new Audio();
var ESPACIO = "urn:x-cast:com.jzkstudios.mibarajaloteriamexicana";

function fnv1a(texto) {
  var h = 0x811c9dc5;
  for (var i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return ("00000000" + (h >>> 0).toString(16)).slice(-8);
}

// estado: objeto vacio que acumula por id. Devuelve null mientras falten trozos.
function juntar(estado, msg) {
  var e = estado[msg.id];
  if (!e) {
    e = estado[msg.id] = { partes: [], orden: [], n: 0 };
  }
  if (e.partes[msg.i] === undefined) {
    e.partes[msg.i] = msg.d;
    e.n++;
  }
  e.orden.push(msg.i);
  if (e.n < msg.de) return null;
  var base64 = e.partes.join("");
  delete estado[msg.id];
  return { largo: base64.length, fnv: fnv1a(base64), orden: e.orden, base64: base64 };
}

if (typeof module !== "undefined") module.exports = { fnv1a: fnv1a, juntar: juntar };

if (typeof document !== "undefined") {
  (function () {
    var t0 = Date.now();
    var lineas = [];
    var estadoTrozos = {};
    var inicioTrozos = {};
    var el = function (id) { return document.getElementById(id); };

    function seg() { return ((Date.now() - t0) / 1000).toFixed(1); }
    function log(s) {
      lineas.push(seg() + "s " + s);
      if (lineas.length > 10) lineas.shift();
      el("bitacora").textContent = lineas.join("\n");
    }
    function estado(s) { el("estado").textContent = s; }

    window.onerror = function (m, u, l) { log("ERROR " + m + " @" + l); };
    window.addEventListener("unhandledrejection", function (ev) {
      log("RECHAZO " + (ev.reason && ev.reason.message ? ev.reason.message : ev.reason));
    });

    var ctx = cast.framework.CastReceiverContext.getInstance();
    var system = cast.framework.system;
    estado("CARGANDO");

    function responder(senderId, obj) {
      var s = JSON.stringify(obj);
      log("-> " + obj.t + " " + s.length + "B");
      ctx.sendCustomMessage(ESPACIO, senderId, s);
    }

    function pintarCarta(src, cb) {
      var img = el("carta");
      img.onload = function () { cb(true, img.naturalWidth, img.naturalHeight); };
      img.onerror = function () { cb(false, 0, 0); };
      img.src = src;
    }

    function alMensaje(senderId, data) {
      var llegada = Date.now();
      var ms = function () { return Date.now() - llegada; };
      var m;
      try { m = JSON.parse(data); } catch (e) { log("JSON malo " + data.length + "B"); return; }
      log("<- " + m.t + " " + data.length + "B");

      if (m.t === "ping") {
        responder(senderId, { t: "pong", n: m.n, v: VERSION });
      } else if (m.t === "carta") {
        pintarCarta("cartas/" + m.id + ".webp", function (ok, w, h) {
          if (ok) responder(senderId, { t: "pintada", id: m.id, ancho: w, alto: h, ms: ms() });
          else responder(senderId, { t: "error", de: "carta", id: m.id });
        });
      } else if (m.t === "voz") {
        // v2: un solo <audio> reutilizado. En la LG webOS, v1 (un new Audio por clip, sin soltar)
        // fallo en el 3.er clip con PIPELINE_ERROR_COULD_NOT_RENDER y la sesion se cerro.
        var a = voz, terminado = false;
        var fin = function (obj) { if (terminado) return; terminado = true; obj.t = "fin"; obj.n = m.n; responder(senderId, obj); };
        try {
          a.onplaying = function () { responder(senderId, { t: "sonando", n: m.n, ms: ms() }); };
          a.onended = function () { fin({ ok: true, dur: Math.round(a.duration * 1000), ms: ms() }); };
          a.onerror = function () {
            fin({ ok: false, error: "MediaError: " + (a.error ? a.error.code + " " + a.error.message : "?") });
          };
          a.src = "voces/" + m.clip + ".mp3";
          a.load();
          var p = a.play();
          if (p && p.catch) p.catch(function (e) { fin({ ok: false, error: e.name + ": " + e.message }); });
        } catch (e) {
          fin({ ok: false, error: e.name + ": " + e.message });
        }
      } else if (m.t === "trozo") {
        if (m.i === 0 || !inicioTrozos[m.id]) inicioTrozos[m.id] = llegada;
        var r = juntar(estadoTrozos, m);
        if (r) {
          var t1 = inicioTrozos[m.id];
          delete inicioTrozos[m.id];
          pintarCarta("data:image/jpeg;base64," + r.base64, function (ok, w, h) {
            responder(senderId, {
              t: "completa", id: m.id, largo: r.largo, fnv: r.fnv, orden: r.orden,
              ms: Date.now() - t1, pintada: ok, ancho: w, alto: h
            });
          });
        }
      } else if (m.t === "cerrar") {
        log("cerrar -> ctx.stop()");
        ctx.stop();
      }
    }

    ctx.addEventListener(system.EventType.READY, function () {
      estado("LISTO");
      log("READY");
    });
    ctx.addEventListener(system.EventType.SENDER_CONNECTED, function (ev) {
      var n = ctx.getSenders().length;
      estado("emisores: " + n);
      log("SENDER_CONNECTED " + n);
      responder(ev.senderId, { t: "hola", v: VERSION });
    });
    ctx.addEventListener(system.EventType.SENDER_DISCONNECTED, function (ev) {
      var n = ctx.getSenders().length;
      estado("emisores: " + n);
      log("SENDER_DISCONNECTED " + n);
    });

    var op = new cast.framework.CastReceiverOptions();
    op.disableIdleTimeout = true;
    op.skipPlayersLoad = true;
    op.customNamespaces = {};
    op.customNamespaces[ESPACIO] = system.MessageType.STRING;
    ctx.start(op);
    ctx.addCustomMessageListener(ESPACIO, function (ev) { alMensaje(ev.senderId, ev.data); });

    el("version").textContent = "SONDA " + VERSION;
  })();
}
