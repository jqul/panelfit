# Análisis de técnica por vídeo: especificación (Fase 4)

Estado: **borrador para decidir**. No hay código nuevo en este documento. Su objetivo es fijar qué se puede afirmar,
cómo se valida y qué hace falta para que el cliente vea resultados. Decisión de partida (2026-12-28): **empezar por análisis
cualitativo de postura con un piloto mínimo**; la velocidad de barra **no** forma parte de ese piloto y, si es la prioridad,
tiene su propia validación (sección 11). El PR #242 sigue bloqueado (sección 9). Fecha: 2026-12-28.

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
| Cliente | Solo **señales cualitativas por repetición** que hayan pasado la validación del piloto, con aviso de que es orientativo. **Nunca nota global ni m/s** hasta que esas cifras tengan su propia validación específica | Tras cumplir la sección 9 |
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

## 5. Piloto inicial: lo mínimo que se puede validar

Principio: validar **poco y bien** antes de ampliar. El piloto tiene **un ángulo de cámara y una o dos señales**, de postura
(cualitativas). No valida la velocidad de la barra ni el análisis con disco: que el piloto salga bien **no dice nada** de
las herramientas de barra, y no se usará como argumento para enseñarlas.

**Ejercicio:** **flexión estándar** (en el suelo, apoyo en manos y puntas de los pies), sin barra ni disco: es lo más defendible
con una cámara (las señales son angulares o proporcionales, no necesitan escala) y lo que los clientes hacen en casa. **Una sola
variante:** la **flexión de rodillas queda fuera** del piloto y se validará por separado, porque la línea hombro–tobillo no es su
referencia corporal (el apoyo y la línea del cuerpo son otros: tocaría definir hombro–rodilla).

**Ángulo de cámara:** uno solo, **de lado**.

**Señales (dos), con su definición cerrada. Estas definiciones y sus umbrales se escriben, con fecha, ANTES de etiquetar ni
probar nada, y no se retocan con las series de validación** (si hay que cambiarlos, se valida de nuevo con series nuevas):

1. **Profundidad.** Por repetición: ángulo del codo (hombro–codo–muñeca) en su punto más bajo. Cuenta como «llega» si es
   **≤ 90°** (valor de partida, a confirmar con las grabaciones de prueba antes de fijarlo). Se informa de cuántas repeticiones
   llegan.
2. **Cadera cae o sube.** Se mide **en cada fotograma** contra la línea de ese mismo fotograma, así el desplazamiento de toda la
   persona por el encuadre (o un giro leve de la cámara) no cuenta como desviación:
   - *Distancia del fotograma:* `d(f)` = distancia de la cadera a la línea hombro–tobillo **de ese fotograma**, medida
     perpendicular a la línea y **con signo** (hacia el suelo = positiva = «cae»; hacia arriba = negativa = «sube»), dividida
     por la longitud hombro–cadera **de ese mismo fotograma** (así no depende del tamaño en pantalla ni de la distancia).
   - *Valor de referencia:* `d_ref` = la mediana de `d(f)` en la **posición de arriba** (brazos extendidos) de la primera
     repetición de la serie. Es la forma «recta» de esa persona (nadie tiene una cadera exactamente sobre la línea).
   - *Desviación de la repetición:* el **máximo en valor absoluto** de `d(f) − d_ref`, con `d` suavizada, durante esa
     repetición. Se expresa en **% del tronco**.
   - *Umbral de aviso (valor de partida, a confirmar antes de fijarlo):* **10 %**, en cualquiera de los dos sentidos.
   - *No es fiable si:* la cadera, el hombro o el tobillo no son visibles, la cámara no está de lado, o no hay posición de
     arriba clara en la primera repetición: en esos casos no se emite señal.
   - *Qué queda sin cubrir:* un giro de la persona hacia la cámara cambia las distancias proyectadas; se rechaza la toma si la
     anchura de hombros aparente cambia más de lo tolerable (umbral a fijar con las grabaciones de prueba).

**Fuera del piloto (a propósito):** codos que se abren (necesita grabar de frente: segundo ángulo), nota global, cualquier
m/s, comparaciones entre personas y cualquier otro ejercicio. Cada una entrará solo con su propio piloto.

**Decidido:** piloto solo con **flexión estándar**; la de rodillas se valida aparte, con su propia referencia corporal. Queda
por confirmar (sección 10) que es el ejercicio más útil para empezar; si no, se elige otro con los mismos criterios (angular,
sin escala, fácil de etiquetar a mano).

## 6. Cómo se validan las señales del piloto (exploratorio, antes de enseñarlas al cliente)

Se define **antes de probar**, para no ajustar el criterio al resultado.

- **Muestra (umbrales exploratorios, no garantía estadística):** 30 series reales, grabadas con **3 modelos de móvil** y
  de **varias personas** (propuesta: al menos 5), con luz buena y mala y ropa ajustada y holgada. 30 series de pocas
  personas sirven para **detectar problemas**, no para afirmar que funciona para cualquiera: el informe lo dirá así.
- **Verdad de referencia:** etiquetado manual por un entrenador, repetición a repetición (¿llegó a la profundidad?, ¿cayó la
  cadera?), hecho **sin ver** lo que dijo el analizador.
- **Resultados desglosados, nunca un único porcentaje:** una tabla por señal con el acuerdo con el etiquetado **por persona
  y por móvil** (más el total). Plantilla:

  | Señal | Persona | Móvil | Repeticiones | Acuerdo | Falsos avisos | Avisos no detectados |
  | --- | --- | --- | --- | --- | --- | --- |
  | (por cada señal × persona × móvil) | | | | | | |

- **Criterio de aceptación por señal (propuesta), con tres indicadores a la vez, no solo el acuerdo:**
  - **Acuerdo global** con el etiquetado ≥ 90 %.
  - **Falsos avisos** = repeticiones que el analizador marcó como fallo **entre** las etiquetadas como correctas por el
    entrenador. ≤ 10 %.
  - **Avisos no detectados** = repeticiones que el analizador no marcó **entre** las etiquetadas como fallo por el entrenador.
    ≤ 10 %.
  - En el informe se da siempre el recuento completo (por ejemplo «3 de 52 correctas marcadas por error; 4 de 21 con fallo no
    detectadas»), no solo el porcentaje.
  - Además, **ninguna persona ni ningún móvil por debajo del 80 %** de acuerdo.
  - Si en la muestra hay **menos de 20 repeticiones con fallo etiquetado** de una señal, su tasa de avisos no detectados no es
    concluyente y la señal **no se aprueba**: hay que reunir más series con ese fallo (se pueden provocar a propósito).
  - Si un desglose falla, **se investiga, no se promedia**: una señal que falla con un móvil o con una persona concreta no se
    muestra tal cual (se limita a lo que sí funciona o se descarta). Una señal aprobada no arrastra a la otra.
- **Informe:** qué se midió, con cuántas series, personas y móviles, y qué quedó sin validar (ropa holgada, poca luz, distancia
  de la cámara…). Lo no validado se dice en pantalla (aviso de orientativo), no solo en el informe.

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

## 9. El PR #242 sigue bloqueado: condiciones para tocarlo

Hoy el #242 enseñaría al cliente la **nota global y los m/s** de sentadilla, banca y peso muerto con barra. Eso **no se
enseña** hasta tener validación específica de esas cifras (sección 11). Por tanto:

1. El #242 **no se fusiona** en su forma actual. Para desbloquearlo hay que **quitarle la nota global y los m/s para el
   cliente** y limitarlo a señales cualitativas que hayan pasado su validación.
2. Las señales del piloto (flexión) **no existen aún en el analizador** (hoy solo analiza sentadilla, banca y peso muerto con
   barra): hace falta código nuevo, de postura sin barra. Por eso lo más probable es que el #242 se **rehaga** sobre ese
   módulo en lugar de arreglarse; se decidirá cuando el piloto pase.
3. La activación sigue siendo por cliente y decidida por el entrenador, y nada se guarda ni se envía por defecto.
4. Se informa de lo que queda sin validar.

## 10. Decisiones que necesito del entrenador

1. ¿Flexión estándar como piloto (la de rodillas después, por separado)? ¿O prefieres otro ejercicio?
2. ¿Apruebas la muestra exploratoria (30 series, 3 móviles, al menos 5 personas) y el criterio por señal (acuerdo ≥ 90 %, falsos
   avisos ≤ 10 %, avisos no detectados ≤ 10 %, ≥ 80 % por persona y por móvil), o los cambias?
3. ¿Confirmas los valores de partida de las definiciones (codo ≤ 90°, cadera 10 % del tronco) tras ver unas grabaciones de prueba?
4. ¿Quién etiqueta las repeticiones de referencia y cuándo hay tiempo para grabar la muestra?
5. ¿Se aloja el modelo del detector en nuestro almacenamiento para no depender de un tercero?
6. ¿Quieres abrir ya también la validación de velocidad de barra (sección 11), o va después del piloto?

## 11. Si la prioridad es la velocidad de barra: validación aparte

La velocidad de barra por vídeo es **otro problema** (depende de la escala y de seguir bien el disco) y no se valida con
la flexión. Si es la primera prioridad, se hace una validación propia, **con un velocímetro de referencia**:

- **Ejercicio:** press banca o sentadilla con barra, **un solo levantamiento** primero. Propuesta: **banca** (la barra se
  mueve poco en horizontal y es más fácil de grabar de lado); la sentadilla después.
- **Referencia:** un velocímetro de barra (encoder lineal) que el entrenador pueda conseguir prestado, grabando **a la vez**
  que el vídeo, en las mismas series.
- **Diseño:** series con **cargas repartidas** (ligera, media y pesada), varias personas y 3 móviles; mismo tamaño mínimo
  exploratorio (30 series). Se compara la velocidad media de la fase concéntrica **repetición a repetición**.
- **Qué se mira:** sesgo y error por repetición, **desglosado por carga, persona y móvil**, y acuerdo de los límites (Bland–Altman),
  no solo la media. Criterio de aceptación a aprobar por el entrenador antes de empezar (propuesta inicial: error medio
  absoluto ≤ 0,05 m/s sin sesgo sistemático; es una propuesta, no un resultado).
- **Escala:** el análisis actual supone un disco de 45 cm. **No todos los discos miden eso** (hay discos de hierro más
  pequeños): la validación debe incluir discos de distintos tamaños o exigir y comprobar el tamaño del disco.
- **Mientras no pase:** los m/s del vídeo siguen siendo «velocidad relativa en esta grabación», solo para el entrenador, y no
  alimentan el 1RM por velocidad ni ninguna sugerencia (el VBT manual usa solo lo que el cliente apunta).
- Es **independiente** del piloto de postura: ninguno bloquea al otro, pero ninguno valida al otro.
