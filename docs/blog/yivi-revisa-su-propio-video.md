Pídele a un modelo de IA que escriba una animación y te va a entregar código que corre. También te va a decir que quedó muy bien. Luego abres el video y el título tapa la cara del personaje, una escena entra de golpe y hay medio segundo en que todo se congela.

El modelo escribió todo eso sin verlo. Una animación hecha con código es texto hasta que alguien la reproduce, y quien la escribió sólo conoce el texto.

Con ese problema nos topamos al construir a [Yivi](https://www.fixtergeek.com/yivi), la agente de [Ghosty Video](https://video.ghosty.studio). Le platicas una idea y ella escribe la historia, la dibuja, la anima y le pone voz y música. Este post cuenta la parte que más trabajo nos ha dado: enseñarle a mirar lo que hizo.

![Cinco videos hechos con Yivi: la pirámide de Cholula, un corrido en 3D, un libro que se abre, las cajas de Mercadito Verde y los gigantes de Tula](https://www.fixtergeek.com/covers/yivi/cinco-videos.jpg)

## Primero la oye alguien que no sabe nada

La primera revisión ocurre antes de que exista un solo dibujo. Cuando Yivi termina la historia, otro modelo recibe únicamente las frases que va a decir la voz. Desconoce el tema, el negocio y lo que se verá en pantalla. Tiene que contestar de qué trató, de quién hablaba, qué aprendió y en qué frase se perdió.

Después, otra consulta que sí conoce el tema compara las dos cosas. Si al final de las dos primeras frases todavía no se sabe de qué se habla, o si una frase salta sin explicación, la historia regresa a Yivi con la frase señalada.

Separamos esos papeles porque quien escribe una historia ya sabe la respuesta. Yivi lee su guion y lo entiende completo, igual que tú entiendes tus propias notas de hace una hora.

Hay una excepción: si la historia la escribiste tú, se respeta. Yivi te dice qué podría confundir y tú decides.

## La hoja de cuadros

Con la historia aprobada, Yivi dibuja, anima y arma. Entonces saca cuadros del video, los junta en una sola imagen y la mira completa. Esta hoja la armamos nosotros con un video ya terminado, para que veas de qué se trata:

![Hoja con dieciséis cuadros del video sobre los gigantes de Tula, del título al cierre](https://www.fixtergeek.com/covers/yivi/hoja-tula.jpg)

En una hoja así se nota lo que en el código pasa desapercibido: una figura muy chica en un fondo vacío, un letrero encima de otro, una escena que parece de otro video. También se ve si el final quedó más pobre que la portada.

Aprendimos que conviene corregir todo junto. En las primeras versiones Yivi veía un detalle, lo arreglaba, volvía a mirar, encontraba otro y empezaba de nuevo. Ahora mira la hoja, se acerca a lo que le da duda, anota todo y hace una sola corrección antes de confirmar.

![Hoja con dieciséis cuadros del video sobre la pirámide de Cholula](https://www.fixtergeek.com/covers/yivi/hoja-cholula.jpg)

## Los cuadros sueltos esconden el movimiento

La hoja tiene un punto ciego. Puedes ver dieciséis cuadros perfectos y que entre uno y otro haya un tirón.

Para eso hay dos herramientas. La primera es un detector sin inteligencia artificial que recorre tramos del video cuadro por cuadro y busca tres cosas:

- **Tirones:** un cuadro distinto a sus dos vecinos, cuando los vecinos sí se parecen entre ellos.
- **Congelones:** el movimiento se detiene en seco a la mitad.
- **Vacíos:** la pantalla se queda de un solo color más tiempo del que dura una transición.

La segunda es una tira: un renglón por escena con cuadros seguidos, hasta doce, tomados justo donde algo se mueve. Así se ve el paso del templo al pozo en el video de Tula:

![Doce cuadros seguidos de una transición: el templo sube y aparece un arqueólogo que baja por un pozo con una lámpara](https://www.fixtergeek.com/covers/yivi/tira-tula.jpg)

Cuando pides un cambio, Yivi recibe la tira de antes y la de ahora con los mismos segundos. Así puede comprobar que se movió lo que pediste y que el resto sigue igual.

## Una segunda opinión, a ciegas

En los videos que Yivi inventa desde cero falta una mirada más. Otro modelo, en el papel de director de arte, ve la hoja sin saber quién hizo el video ni qué intentaba. Señala lo mejor, que ya no se toca, y de una a tres fallas con su segundo y una propuesta para arreglarlas.

Yivi decide qué tomar. Después de su corrección, las dos versiones se comparan en orden aleatorio, así que el juez ignora cuál es la nueva. Si gana la de antes, Yivi se entera y puede regresar a ella.

Esa comparación existe porque corregir también empeora. Un agente al que le pides «mejóralo» siempre cambia algo, y el último intento no tiene por qué ser el bueno.

## Lo que puedes copiar para tu agente

Si estás construyendo un agente que produce algo que se ve, como una página, una presentación o una gráfica, este orden te sirve igual:

1. **Dale ojos.** Convierte su resultado en una imagen y regrésasela. Un agente que sólo lee su código revisa sus intenciones.
2. **Cambia de lector.** Quien juzga debe recibir el resultado sin la explicación de quien lo hizo.
3. **Usa código para lo que se puede medir.** Un congelón se detecta comparando pixeles, más barato y más parejo que preguntándole a un modelo.
4. **Guarda la versión anterior y compárala a ciegas.** Así una corrección tiene que ganarse su lugar.

En el [canal de YouTube](https://youtube.com/@BlissmoHQ) seguimos construyendo agentes como éste, con la pantalla a la vista.

## Lo que todavía se le escapa

En los videos largos el detector se concentra en los cambios de escena, y un congelón a media escena puede pasar. En los estilos 3D revisa menos movimiento, porque cada cuadro tarda más en dibujarse. Y el gusto sigue siendo tuyo: por eso cada video trae cinco cambios platicando con ella.

Si quieres verla trabajar, entra a [video.ghosty.studio](https://video.ghosty.studio) y cuéntale una idea. El primer video cuesta $199 MXN, se paga una sola vez y lo bajas en HD sin marca de agua. Mientras lo hace, en la pantalla vas leyendo en qué va, también cuando se pone a revisar.

Abrazo. @blissito
