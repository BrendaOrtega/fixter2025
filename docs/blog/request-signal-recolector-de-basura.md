---
title: "La base estaba sana: request.signal dejó de avisar y los sondeos siguieron vivos"
slug: request-signal-recolector-de-basura-sse
mainTag: node
tags: [node, react-router, javascript, performance, tutorial]
authorName: Héctorbliss
contentFormat: markdown
---

El 28 de diciembre de 2026 la base de datos de una app nuestra estaba usando 581 % de CPU, casi 6 de los 8 núcleos de su servidor. Reiniciamos la app, dejamos la base intacta y el consumo bajó a cerca de 90 %. En la medición siguiente iba en 65 %.

La carga venía de sondeos huérfanos: bucles que consultaban la base cada 3 segundos para alimentar pestañas que ya se habían cerrado. Este post cuenta cómo los encontramos, cómo reproducir la falla en tu computadora y qué ponerle a tus rutas de streaming para que siempre terminen.

![Tres medidores de CPU de la base: 581 % antes de reiniciar la app, 90 % después y 65 % en la medición siguiente](/ilustraciones/sondeos-cpu-base.svg)

## La cuenta que no cuadraba

Empezamos por preguntar quién le hablaba a la base. En una captura de 19 segundos hubo 2,927 peticiones y 2,201 venían de la misma app: el 75 %.

Esa app tiene rutas de Server-Sent Events (SSE). Cada pestaña abre una conexión larga y, mientras siga abierta, el servidor revisa la base cada 3 segundos por si hay algo nuevo. Con ese ritmo se puede calcular cuántos bucles hay vivos:

```text
bucles vivos ≈ vueltas observadas × segundos entre vueltas ÷ segundos medidos
             ≈ 699 × 3 ÷ 19.8
             ≈ 106
```

En ese momento había 19 conexiones abiertas. Más de 80 bucles trabajaban para alguien que ya se había ido.

Esa comparación sirve en cualquier app con SSE, WebSockets o *long polling*. Si los bucles superan a las conexiones y la diferencia crece con las horas, tienes una fuga. Otra pista es que el consumo baje al reiniciar la app, aunque el tráfico sea el mismo.

## El código parecía correcto

El patrón es el que aparece en casi cualquier tutorial de SSE:

```ts
export function loader({ request }: Route.LoaderArgs) {
  const stream = new ReadableStream({
    start(controller) {
      const timer = setInterval(() => checkForNews(controller), 3000);
      // Cuando el cliente se va, apagamos el reloj
      request.signal.addEventListener("abort", () => clearInterval(timer));
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream" },
  });
}
```

En local funciona: cierras la pestaña, llega `abort` y el reloj se apaga. La falla necesita que el recolector de basura pase entre la apertura de la pestaña y su cierre. Una prueba manual de diez segundos rara vez le da tiempo. En producción, una pestaña abierta durante una hora se lo da de sobra.

## El hilo que se corta

Cuando haces `new Request(url, { signal })`, el `request.signal` que recibes es otra señal, que sigue a la original. En Node, `Request` viene de undici, y la versión que trae Node 22.23.4 une las dos con un `WeakRef`, una referencia débil que no evita que el recolector se lleve el objeto.

React Router crea varios `Request` intermedios antes de llamar a tu `loader`. Cuando el `loader` regresa su `Response`, nadie más los usa. El recolector se los lleva junto con el `AbortController` de cada uno y la cadena queda rota. Después el cliente cierra la pestaña, la señal original se aborta y la tuya no se entera.

![Dos vasos unidos por un hilo: el hilo se corta donde estaba el Request que se llevó el recolector de basura](/ilustraciones/sondeos-hilo-cortado.svg)

Se puede ver sin ningún framework:

```js
// signal.mjs — uso: node --expose-gc signal.mjs [gc]
const controller = new AbortController();
let request = new Request("https://example.com", { signal: controller.signal });
const { signal } = request; // guardamos la señal y soltamos el Request

let notified = false;
signal.addEventListener("abort", () => (notified = true));

request = null;
await new Promise((r) => setTimeout(r, 50));
if (process.argv[2] === "gc") global.gc();
await new Promise((r) => setTimeout(r, 50));

controller.abort();
console.log({ node: process.version, notified });
```

Sin `gc` imprime `notified: true`. Con `gc` imprime `notified: false`. Nos dio lo mismo en Node 22.23.4 y en 24.21.0.

El problema está reportado en Node desde septiembre de 2024 y [el issue sigue abierto](https://github.com/nodejs/node/issues/55428). En React Router lo [reportaron en mayo de 2025](https://github.com/remix-run/react-router/issues/13601), justo con rutas de SSE.

## Reprodúcelo con 20 pestañas

Este script levanta un servidor con el adaptador de Express de React Router, que es también el que usa `react-router-serve`. Abre 20 clientes, los cierra y cuenta cuántos bucles siguen vivos.

```sh
npm init -y && npm pkg set type=module
npm i express@4 react@19 react-dom@19 react-router@7.14.0 \
  @react-router/express@7.14.0 @react-router/node@7.14.0
```

```js
// repro.mjs — uso: node --expose-gc repro.mjs [gc]
import http from "node:http";
import express from "express";
import { createRequestHandler } from "@react-router/express";

const CLIENTS = 20;
const POLL_MS = 300; // en la app eran 3 s; aquí lo acortamos para no esperar
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let queries = 0; // cada vuelta equivale a una consulta a la base
let aborts = 0; // cuántas veces avisó request.signal
let cancels = 0; // cuántas veces se canceló el stream

function loader({ request }) {
  let timer;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(": hola\n\n"));
      timer = setInterval(() => queries++, POLL_MS);
      request.signal.addEventListener("abort", () => {
        aborts++;
        clearInterval(timer);
      });
    },
    cancel() {
      cancels++;
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream" },
  });
}

// Un build mínimo escrito a mano: una sola ruta de recurso, /sse
const build = {
  entry: { module: { default: () => new Response("ok") } },
  routes: { sse: { id: "sse", path: "sse", module: { loader } } },
  assets: {
    routes: { sse: { id: "sse", path: "sse", hasLoader: true } },
    entry: { module: "", imports: [] },
    url: "",
    version: "1",
  },
  future: {},
  basename: "/",
  publicPath: "/",
  assetsBuildDirectory: "",
  ssr: true,
  isSpaMode: false,
  prerender: [],
  routeDiscovery: { mode: "initial" },
};

const app = express();
app.all("*", createRequestHandler({ build, mode: "production" }));

const server = app.listen(0, "127.0.0.1", async () => {
  const { port } = server.address();
  const clients = [];
  for (let i = 0; i < CLIENTS; i++) {
    await new Promise((resolve) => {
      const req = http.get({ port, host: "127.0.0.1", path: "/sse", agent: false }, (res) => {
        res.resume();
        res.on("error", () => {});
        resolve();
      });
      req.on("error", () => {});
      clients.push(req);
    });
  }

  if (process.argv[2] === "gc") {
    for (let i = 0; i < 5; i++) {
      global.gc();
      await sleep(50);
    }
  }

  clients.forEach((req) => req.destroy()); // se cierran todas las pestañas
  await sleep(500);

  const open = await new Promise((r) => server.getConnections((_, n) => r(n)));
  const before = queries;
  await sleep(POLL_MS * 10);
  const orphans = Math.round((queries - before) / 10);
  console.log({ node: process.version, open, aborts, cancels, orphans });
  process.exit();
});
```

Corre `node --expose-gc repro.mjs` y luego `node --expose-gc repro.mjs gc`. Estos fueron nuestros resultados con Node 22.23.4 y la recolección forzada:

| React Router | Avisos de `request.signal` | Streams cancelados | Bucles huérfanos |
|---|---|---|---|
| 7.14.0 | 0 de 20 | 0 de 20 | **20 de 20** |
| 7.15.1 | 0 de 20 | 0 de 20 | **20 de 20** |
| 7.16.0 | 0 de 20 | 20 de 20 | 0 de 20 |
| 7.18.8 | 0 de 20 | 20 de 20 | 0 de 20 |

Sin forzar la recolección, las cuatro versiones terminan con 0 huérfanos.

En 7.18.8 la señal sigue muda después de la recolección. El cambio de 7.16.0 está en la capa que escribe la respuesta: ahora vigila la respuesta HTTP y, cuando se cierra, cancela el stream. Tu `cancel()` recibe el aviso por un camino que no depende de `request.signal`.

Para que `cancel()` te sirva hacen falta las dos cosas: una versión que lo llame y liberar tus recursos en `cancel()`. Quitamos el método `cancel()` del script, lo corrimos en 7.18.8 con la recolección forzada y volvieron los 20 huérfanos.

## Antes de actualizar, mira estos dos cortes

Probamos una página que se envía por partes, con un `PassThrough` convertido por `createReadableStreamFromReadable`, como en el `entry.server` típico. Veinte clientes cerraron a media respuesta. En 7.16.0, 7.17.0, 7.18.0 y 7.18.2 apareció una excepción sin atrapar, `Writable closed before stream finished`, que por defecto termina el proceso de Node. [El arreglo](https://github.com/remix-run/react-router/pull/15437) salió en 7.18.3.

Esa misma versión endureció la validación de los formularios, y detrás de un proxy con HTTPS pueden empezar a responder 400.

| Versión | Cancela el stream | Cliente que cierra a media respuesta | Formulario detrás de un proxy HTTPS, sin configurar |
|---|---|---|---|
| 7.14.0 | No | Node sigue vivo | 302, correcto |
| 7.16.0 a 7.18.2 | Sí | **Node se cae** | 302, correcto |
| 7.18.3 y 7.18.8 | Sí | Node sigue vivo | **400** |

Recomendamos 7.18.3 o posterior, con el proxy configurado y un POST real de prueba.

## Dos arreglos que no alcanzaron

**Revisar la señal en cada vuelta.** Cambiamos el `setInterval` por un bucle que preguntaba `if (signal.aborted)` antes de programar la siguiente consulta. La señal desconectada contesta `false` para siempre, así que el bucle continúa.

**Guardar el `Request` en la app.** Retener el `request` que llega al `loader` suena lógico, y en 7.14.0 siguieron vivos 20 de 20. Los eslabones que se pierden son los `Request` intermedios, que tu código nunca ve. Hubo [una propuesta para retenerlos todos](https://github.com/remix-run/react-router/pull/15023) dentro de React Router; se cerró sin integrarse, a la espera del arreglo en Node.

## Tres salidas para cada bucle

Un bucle que vive en el servidor necesita más de una forma de morir. Este ayudante tiene tres:

```js
const encoder = new TextEncoder();

export function pollingStream({ signal, everyMs, maxMs, poll }) {
  let stop = () => {};
  return new ReadableStream({
    start(controller) {
      let timer;
      let stopped = false;

      stop = () => {
        if (stopped) return;
        stopped = true;
        clearTimeout(timer);
        clearTimeout(deadline);
        signal.removeEventListener("abort", stop);
        try {
          controller.close();
        } catch {
          // el stream ya estaba cerrado o cancelado
        }
      };

      // Salida 1: tope de vida. Funciona aunque nadie avise.
      const deadline = setTimeout(stop, maxMs);
      // Salida 2: la señal, cuando llega.
      signal.addEventListener("abort", stop, { once: true });
      if (signal.aborted) return stop();

      const turn = async () => {
        try {
          const data = await poll();
          if (stopped) return;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch (error) {
          console.error("falló una vuelta del sondeo", error);
        }
        // La siguiente vuelta se programa al terminar esta: nunca se enciman.
        if (!stopped) timer = setTimeout(turn, everyMs);
      };
      turn();
    },
    // Salida 3: el servidor canceló el stream.
    cancel() {
      stop();
    },
  });
}
```

![Un bucle con tres puertas de salida: cancel(), request.signal y tope de vida](/ilustraciones/sondeos-tres-salidas.svg)

El tope de vida es el que te protege de la siguiente falla que todavía no conoces. Con `maxMs` de 10 minutos, un huérfano dura cuando mucho 10 minutos. El navegador casi no lo nota, porque `EventSource` se reconecta solo cuando el servidor cierra. Si tus eventos no pueden perderse, mándalos con `id` y usa `Last-Event-ID` para retomar.

Lo probamos con la recolección forzada. En 7.18.8 no quedó ningún huérfano. En 7.14.0, donde los otros dos avisos no llegan, el tope de vida apagó los 20.

## Qué revisar hoy en tu app

1. **Tu versión.** `npm ls @react-router/node @react-router/express`. Si vas a actualizar la rama 7, ve directo a 7.18.3 o posterior. De 7.16.0 a 7.18.2 el stream se cancela, pero un cliente que cierra a media respuesta puede tumbar el proceso de Node.
2. **Un formulario real, antes de desplegar.** Desde 7.18.3, React Router también [compara el protocolo del origen](https://github.com/remix-run/react-router/pull/15420). Si tu proxy termina el HTTPS y la app recibe `http`, tus formularios contestan 400. Configura `trust proxy` en Express, o agrega tu dominio público, sin `https://`, a `allowedActionOrigins` en `react-router.config.ts`. Después manda un POST pasando por el proxy.
3. **Tus streams.** Busca `new ReadableStream` y confirma que cada uno con un reloj, una suscripción o un bucle tenga `cancel()`.
4. **Un contador.** Suma uno al arrancar cada bucle y resta uno al terminar. Publica ese número junto al de conexiones abiertas y pon una alerta cuando se separen.
5. **Una prueba con recolección.** Corre tu suite con `--expose-gc`, abre conexiones, llama a `global.gc()`, ciérralas y verifica que el contador regrese a cero.

## Lo que hicimos nosotros

Preparamos la actualización y la detuvimos antes de producción, por la caída de Node que encontramos al probarla. Seguimos en 7.14.0.

Pusimos una vida máxima al canal: 10 minutos, o 30 si hay trabajo activo. Al cumplirse, el servidor cierra y el cliente se reconecta. También agregamos `cancel()` donde faltaba. En 7.14.0 el adaptador no lo llama cuando el cliente se va, así que hoy el límite lo pone el reloj; `cancel()` queda listo para cuando actualicemos.

Al escribir esto, ese cambio se está desplegando y todavía no tenemos su medición en producción. La reproducción explica por qué los bucles sobreviven, y el número de bucles contra conexiones coincide con ella. Todavía no sabemos por qué cada consulta le costaba tanto a la base.

En el [canal de YouTube](https://www.youtube.com/@fixtergeek) hay más sesiones donde construimos y depuramos apps como esta.

## Fuentes

- Node.js, [issue 55428: *Request signal isn't aborted after garbage collection*](https://github.com/nodejs/node/issues/55428).
- undici en Node 22.23.4, [`lib/web/fetch/request.js`](https://github.com/nodejs/node/blob/v22.23.4/deps/undici/src/lib/web/fetch/request.js), donde se ve el `WeakRef`.
- React Router, [issue 13601: *request signal not relyable*](https://github.com/remix-run/react-router/issues/13601).
- React Router, [PR 15023: propuesta para retener los `Request` intermedios](https://github.com/remix-run/react-router/pull/15023), cerrada sin integrarse.
- React Router, [PR 15071: respetar la contrapresión y detectar el cierre al escribir el stream](https://github.com/remix-run/react-router/pull/15071), publicada en 7.16.0.
- React Router, [PR 15107: cancelar el stream si la respuesta de Express ya se cerró](https://github.com/remix-run/react-router/pull/15107), publicada en 7.16.0.
- React Router, [PR 15437: evitar que una desconexión tumbe el proceso](https://github.com/remix-run/react-router/pull/15437), publicada en 7.18.3.
- React Router, [PR 15420: validar el origen con su protocolo](https://github.com/remix-run/react-router/pull/15420), publicada en 7.18.3.
- React Router, [registro de cambios](https://github.com/remix-run/react-router/blob/main/CHANGELOG.md).
- MDN, [constructor `ReadableStream()` y su método `cancel`](https://developer.mozilla.org/en-US/docs/Web/API/ReadableStream/ReadableStream).
- WHATWG, [Server-sent events: reconexión y `Last-Event-ID`](https://html.spec.whatwg.org/multipage/server-sent-events.html).

Abrazo. @blissito
