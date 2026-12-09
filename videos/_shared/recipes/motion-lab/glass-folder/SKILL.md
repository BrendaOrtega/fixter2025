---
name: glass-folder
description: |
  Ícono de vidrio esmerilado con look de Blender, hecho sin Blender: una tapa de vidrio gira sobre su bisagra
  hacia la cámara, se vuelve transparente y deja ver lo que hay adentro, y luego se cierra. Va en bucle finito.
triggers:
  - "la carpeta de vidrio que se abre"
  - "ícono 3D glass que se abre y se cierra"
  - "efecto de vidrio esmerilado tipo Blender"
origin: réplica de un loop de LinkedIn hecho en Blender (~/Downloads/linkedin-giNc_-9F.mp4), 9 dic 2026
---

# glass-folder

## El patrón (lo que se lleva a otras cosas)
Tiene tres capas y un solo movimiento:
1. **Lámina trasera nítida** (SVG): la parte que asoma arriba del vidrio. Aquí es la pestaña de la carpeta.
2. **Contenido interior** (`#paper`): sólo se ve a través del vidrio. Puede ser una hoja, un logo, un producto o un número.
3. **Tapa de vidrio** (`#flap`): `backdrop-filter: blur()` con `transform-origin` en el canto inferior y `rotateX` negativo,
   bajo una `perspective` larga (1500 px) para que el canto superior se abra poco, como en el original.

Al abrir se animan juntos el ángulo, el tinte (`--tint` 0.82 → 0.28) y el canto (`--rim`, un anillo gris por
`box-shadow inset` que crece). Ese canto grueso es lo que vende el vidrio de Blender: el render real lo saca
de la refracción en el espesor de la tapa.

Con el mismo patrón salen otros objetos: una caja que abre su tapa, un sobre que deja ver la carta o un cajón.
Para cambiar de objeto se cambian el `path` de la lámina, el contenido y el lado de la bisagra (`transform-origin`
y el signo del ángulo).

## Ciclo medido (30 fps, periodo de 3.2 s)
| tramo | duración | ease |
|---|---|---|
| abre | 1.6 s | `power3.out`: arranca rápido y se asienta despacio |
| pausa abierta | 0.3 s | — |
| cierra | 1.0 s | `power2.inOut` |
| pausa cerrada | 0.3 s | — |

## Parámetros
`palette` (`original` gris Apple, `fixtergeek`, `easybits`), `plate`/`flap` (geometría), `openAngle`, `frost`,
`cycle`, `openEase`/`closeEase`, `loops`.

## Cuándo NO usarla
- En piezas de caricatura plana: **rompe a propósito la regla** porque lleva blur, degradado y sombra difusa.
  Pasó lo mismo con `glass-pill`. Para una pieza de la casa con este look, primero hay que pedir permiso.
- Sobre fondo oscuro la sombra se nota menos y muestra bandas, como se ve en `preview.png`. En oscuro, bajarle la sombra o quitarla.

## Contra el original
`hyperframes diff linkedin-giNc_-9F.mp4 clone.mp4`: **SSIM media 0.983, p05 0.978**. Duración igual (9.6 s) y sin cortes.
El peor punto sale a los 0.6 s del ciclo, a media apertura, y queda en 0.89: el canto inferior del original lleva
desenfoque de profundidad real (DOF), y aquí se aproxima con un `mask-image` que se desvanece.

## En la interfaz (desde el 9-dic-2026)
- **Componente:** `app/components/community/v2/GlassFolder.tsx` → `<GlassFolder open={bool} width={104}>{lo que asoma}</GlassFolder>`.
  Se abre con `open` o con hover sobre un ancestro con la clase `group/folder`. Es CSS puro (Tailwind), sin video ni JS.
- **Dónde se usa:** Grabaciones del club (`RecordingsView.tsx`, `TopicFolders`). Cada tema es una carpeta que deja asomar el póster
  de su grabación más reciente, y la del tema elegido se queda abierta.
- **Demo suelta:** `ui-fixter.html` (materiales del taller y zona para entregar la tarea).
- **Segunda variante: laptop** (`ui-laptop.html`, aprobada el 9-dic). La pantalla es la tapa de vidrio: en reposo está entreabierta
  (`rotateX(-48deg)`), se endereza al pasar el cursor y prende una videollamada. Para las salas en vivo (cajas).
  Ojo: con `perspective-origin` muy arriba la tapa sale como trapecio. Usar `perspective:900px` y `50% 20%`. Las personas van en SVG
  (cabeza y hombros), no con pseudo-elementos recortados. La caja con tapa se descartó porque se veía fea.

### Lineamientos para crear más
1. **Una sola fila o grupo de carpetas por pantalla.** Sirven para agrupar contenido, como temas, materiales o entregas. No van en botones ni en cada tarjeta de una lista larga.
2. **Lo de adentro debe ser algo concreto y que se lea:** un póster, la miniatura de una lámina, un ícono de archivo o una palomita.
   Asoma por arriba del vidrio (`-translate-y`), porque detrás del vidrio se ve borroso.
3. **Tiempos fijos:** abre en 1.6 s con `cubic-bezier(.16,1,.3,1)` y cierra en 1.0 s con `cubic-bezier(.65,0,.35,1)`. Mantener la asimetría.
4. **Otro objeto (caja, sobre, cajón):** se copia `GlassFolder` y se cambian el `path` de la lámina, la caja de `INSIDE` y el lado de
   la bisagra (`origin-bottom` y el signo de `rotateX`). Los valores de vidrio no se tocan: tinte 0.55 → 0.14, blur 8 → 2 px
   y el canto `inset` que crece.
5. **Paleta FixterGeek:** lámina `#5fb9a6`, vidrio menta `rgba(133,221,203,·)` y borde menta en lo de adentro. En EasyBits se cambia a morado.
6. **Excepción de estilo:** el vidrio lleva blur, igual que `glass-pill`. Se permite en la interfaz, pero en video sigue rigiendo la caricatura plana salvo que bliss lo autorice.
7. **Accesibilidad:** el componente es `aria-hidden`. El texto y el estado (`aria-pressed`) los pone el botón que lo envuelve.
   Con `motion-reduce` no hay transición.
8. Verificar en 375 px antes que en escritorio, en el navegador real: Chrome headless no baja de 500 px.
