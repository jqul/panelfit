# Análisis de técnica por vídeo: especificación (Fase 4)

Estado: **borrador para decidir**. No hay código nuevo en este documento. Su objetivo es fijar qué se puede afirmar,
cómo se valida y qué hace falta para que el cliente vea resultados (el PR #242 está bloqueado hasta cumplir lo de la
sección 9). Fecha: 2026-12-28.

## 1. Qué existe hoy (lo que hay que tomar como punto de partida)

- Herramienta **del entrenador** (ficha del cliente → Progreso → Vídeos): «Análisis de técnica (beta)», para sentadilla,
  press banca y peso muerto **con barra**, grabados **de lado**. Se hace en el dispositivo (el vídeo no se sube) y solo se
  guardan números en `analisis_tecnica`, privados del entrenador salvo que pulse «Compartir».
- Cómo mide: un detector de postura (MediaPipe, `@mediapipe/tasks-vision`, Apache 2.0, modelo descargado de
  `storage.googleapis.com` al usarlo) da los puntos del cuerpo; la **barra** no la da el detector: se sigue **el disco**
  con visión propia (`lib/tecnica/disco.ts`) y su **escala sale de suponer que el disco mide 45 cm**.
- Qué calcula por repetición (`lib/tecnica/analisis.ts`): recorrido (cm), tiempos de bajada, pausa y subida, velocidad
  media y pico de la subida (m/s), desvío horizontal de la barra, pérdida de velocidad frente a la mejor repetición,
  ángulos (rodilla, cadera, codo, antebrazo) y una lista de comprobaciones por ejercicio con umbrales fijos, de las que
  sale una **nota 0–100**. Tres comprobaciones se declaran «míralo tú» (profundidad, dónde toca la barra, espalda recta):
  no se automatizan.
- **Nada de esto está validado** contra una referencia: ni los m/s ni los centímetros ni los umbrales ni la nota. Los umbrales
  son valores de trabajo.

## 2. Principios (no negociables)

1. **El análisis y la demostración son cosas distintas.** La demostración (vídeo/foto de cómo se hace) no depende de este
   analizador y no se mezcla con él.
2. **Mejor ninguna medida que una equivocada.** Si la calidad de la toma no alcanza, no se emite resultado y se dice por qué.
3. **No se afirma lo que no se ha validado.** Nada de «velocidad real» ni «estabilidad» (ni de «nota» como medida de calidad
   técnica) en pantalla hasta que la métrica tenga definición escrita y validación superada (sección 6).
4. **Una cámara no da metros por segundo físicos sin escala.** Lo que hoy se llama «m/s» depende de que el disco sea de 45 cm
   y esté bien detectado. Mientras no se valide, es «velocidad relativa de la barra en esta grabación».
5. **El análisis informa; no decide.** Nunca cambia el plan, el peso ni los objetivos de forma automática. Solo la persona
   (entrenador) cambia el plan.
6. **Privacidad por defecto:** se procesa en el dispositivo, el vídeo no sale de él, lo guardado son números y es privado.

## 3. Qué ve cada rol

| Rol | Qué ve | Condición |
| --- | --- | --- |
| Entrenador | Todo (m/s, cm, ángulos, comprobaciones por repetición), marcado como **beta/sin validar** | Hoy |
| Cliente | Solo señales **cualitativas por repetición** («los codos se abren desde la repetición 8», «la cadera cae al final»), **sin nota global y sin m/s**, con aviso de que es orientativo | Solo tras cumplir la sección 9 |
| Nadie | Cambios automáticos en el plan | Nunca |

La **nota global** (p. ej. «86/100») es la cifra más fácil de malinterpretar: resume cosas distintas en un número sin
significado físico. No se enseña al cliente. Lo útil de otros analizadores públicos, y lo que se adopta, es el formato **por
repetición** (en qué repeticiones aparece cada fallo) y el contador de «repeticiones que llegan a la profundidad objetivo».

## 4. Definición de cada métrica (qué es, qué no es)

Toda métrica que llegue a pantalla necesita estas cuatro líneas escritas antes de ser visible: **definición**, **unidad y
rango**, **cuándo no es fiable** y **cómo se validó**. Estado actual:

| Métrica | Definición operativa | Depende de | Estado |
| --- | --- | --- | --- |
| Recorrido (cm) | Desplazamiento vertical del centro del disco entre el punto más bajo y el más alto de la repetición | Escala (disco = 45 cm) | Sin validar |
| Velocidad media de la subida (m/s) | Recorrido de la fase concéntrica / su duración | Escala + velocidad de fotogramas | Sin validar |
| Pérdida de velocidad (%) | Caída de esa velocidad frente a la mejor repetición de la serie | Lo anterior (es relativa: no depende de la escala) | Sin validar (la más defendible: es una razón) |
| Desvío horizontal (cm) | Rango lateral del disco durante la subida | Escala + ángulo de cámara | Sin validar |
| Ángulos articulares (°) | Ángulo en 3D entre tres puntos del detector (suavizados) | Detector, visibilidad del punto, ángulo de cámara | Sin validar |
| Nota 0–100 | Resta por comprobaciones fuera de umbral | Todas las anteriores + umbrales de trabajo | **No es una medida**; fuera del cliente |
| Profundidad, dónde toca la barra, espalda recta | — | — | No automatizadas («míralo tú») |

Regla de lectura: las **razones y los ángulos** (pérdida de velocidad, ángulo de codo, proporciones) son más defendibles con
una sola cámara que las **magnitudes absolutas** (m/s, cm), porque no necesitan escala.

## 5. Primer ejercicio (empezar por uno solo)

Criterio de elección: que sus señales sean **angulares o proporcionales** (sin escala), con definición clara y fácil de
etiquetar a mano para validar. Candidatos, de más a menos defendible:

1. **Flexión (de rodillas o estándar)**, sin barra ni disco. Señales: codos que se abren (ángulo brazo–tronco, mejor de
   frente), cadera que cae o sube (desviación respecto a la línea hombro–tobillo, como % de la longitud del tronco) y
   profundidad (ángulo de codo en el punto bajo; contador de repeticiones que llegan al umbral). Admite grabar la serie
   **desde dos ángulos** (el de frente ve mejor los codos; el de lado, la cadera).
2. Sentadilla con barra, de lado: ya existe, pero su parte más fuerte (velocidad) depende de la escala del disco; para el
   cliente solo serían defendibles los ángulos.
3. Press banca y peso muerto: dependen de la barra/disco y de más comprobaciones sin automatizar.

**Propuesta: flexión.** Es lo más defendible, no exige material y es un ejercicio que los clientes hacen en casa. **Decisión
del entrenador (pendiente):** ¿es el ejercicio que más les importa a sus clientes para empezar? Si no, se elige otro con los
mismos criterios.

## 6. Cómo se valida (antes de enseñarlo al cliente)

Se define **antes de probar**, para no ajustar el criterio al resultado. Cifras **propuestas** (a aprobar por el entrenador;
no son resultados):

- **Muestra:** al menos 30 series reales por ejercicio, de varias personas, con **al menos 3 modelos de móvil**, luz buena y
  mala, ropa ajustada y holgada, y los dos ángulos recomendados.
- **Verdad de referencia:** etiquetado manual por un entrenador, repetición a repetición (¿alcanzó la profundidad?, ¿se abrieron
  los codos?, ¿cayó la cadera?), hecho **sin ver** lo que dijo el analizador. Para velocidad: comparar con un velocímetro
  de referencia (sensor lineal) en una muestra menor.
- **Criterio de aceptación (propuesta):** acuerdo con el etiquetado ≥ 90 % por repetición en cada señal cualitativa, y en
  velocidad un error medio ≤ 0,05 m/s con sesgo no sistemático. Una señal que no llegue **no se muestra** (solo se muestran
  las que pasan; una señal aprobada no arrastra a las demás).
- **Informe:** se publica qué se midió, con cuántas series, y qué quedó sin validar (p. ej. ropa holgada, poca luz, cámara
  a más de 3 m).

## 7. Condiciones de toma y cuándo rechazar

El analizador **no emite resultado** (y lo dice, con la causa) si: el cuerpo no es visible en la mayor parte de los
fotogramas, la visibilidad de los puntos clave baja de un umbral, la velocidad de fotogramas es insuficiente, el encuadre
corta al cuerpo, el ángulo de cámara se desvía demasiado del pedido, o (si usa disco) este no se detecta con confianza. Para
el cliente, antes de grabar: una guía de colocación (altura, distancia, ángulo, ropa) con ejemplo; es lo que más mejora la
fiabilidad sin cambiar nada del algoritmo.

## 8. Privacidad y datos

- El vídeo se procesa en el dispositivo y no se sube para analizarlo. Lo que se guarda son números por repetición
  (`analisis_tecnica`), privados del entrenador; compartirlos con el cliente es una acción suya.
- **Dependencia externa en uso:** el modelo del detector se descarga de `storage.googleapis.com` (un tercero) la primera
  vez. Si se quiere eliminar esa petición, alojar el modelo propio; decisión pendiente.
- Un vídeo de la ejecución del cliente sigue siendo un dato personal: conserva el mismo trato que `client-videos` (privado,
  incluido en la exportación y el borrado RGPD). El análisis no cambia eso.
- `LogSet.velocity` es **solo entrada manual** (VBT). El análisis por vídeo no escribe ahí.

## 9. Condiciones para desbloquear el PR #242 (análisis para el cliente)

Hoy el #242 mostraría al cliente la nota y los m/s. Se desbloquea cuando se cumpla **todo** esto:

1. Esta especificación aprobada, con el primer ejercicio elegido (sección 5).
2. Para ese ejercicio, las señales que se enseñen han **pasado la validación** (sección 6) y solo se enseñan esas.
3. El #242 se adapta: **sin nota global y sin m/s** para el cliente; señales cualitativas por repetición; aviso «orientativo»;
   rechazo explícito de tomas malas (sección 7); guía de colocación.
4. La activación sigue siendo por cliente y decidida por el entrenador, y nada se guarda ni se envía por defecto.
5. Se informa de lo que queda sin validar.

## 10. Decisiones que necesito del entrenador

1. ¿Flexión como primer ejercicio, u otro?
2. ¿Aprobáis las cifras de validación de la sección 6 (30 series, 3 móviles, ≥ 90 % de acuerdo, ≤ 0,05 m/s), o las cambiáis?
3. ¿Quién etiqueta las repeticiones de referencia (el entrenador) y cuándo hay tiempo para grabar la muestra?
4. ¿Se aloja el modelo del detector en nuestro almacenamiento para no depender de un tercero?
5. ¿El cliente verá solo señales cualitativas (propuesta), o también alguna cifra (p. ej. pérdida de velocidad) cuando esté validada?
