# Órbita

Tus estudios en un solo sitio, para cualquier curso o etapa (ESO, Bachillerato, FP,
universidad…): tareas, exámenes, calendario, asignaturas, notas y un modo estudio en
forma de vuelos. Pensado para abrirlo cada mañana y saber en diez segundos qué hay que hacer hoy y cómo va el curso.

No es una demo: todo lo que aparece en la interfaz funciona y todo lo que
introduces se guarda. Funciona sin conexión y sin cuenta; con cuenta, el curso
se sincroniza entre dispositivos y llega cada tarde un resumen por notificación.

## Poner en marcha

```bash
npm install
npm run dev      # desarrollo en http://localhost:5173
npm run build    # compila a dist/
npm run preview  # sirve lo compilado
npm run typecheck  # comprueba tipos (src y tests)
npm test           # pruebas (runner de Node, sin dependencias)
                   # incluye la fusión de la sincronización y el resumen diario
npm run check      # tipos + pruebas, lo mismo que ejecuta el despliegue
```

No hay linter configurado: lo que antes se llamaba `lint` era en realidad una
comprobación de tipos, y ahora se llama por lo que hace.

## Estado por fases

| Fase | Contenido | Estado |
|---|---|---|
| 1 · Fundación | Arquitectura, sistema visual, temas, navegación, responsive, persistencia, alta inicial | Hecha |
| 2 · Productividad | Tareas, subtareas, prioridades, calendario, exámenes, asignaturas | Hecha |
| 3 · Académico | Notas, categorías de peso, medias ponderadas, calculadora de nota, evaluaciones | Hecha |
| 4 · Análisis | Estadísticas, gráficos, objetivos | Hecha |
| 5 · Pulido | Microinteracciones, accesibilidad avanzada, optimización, instalable sin conexión | Hecha |
| 6 · Nube | Cuenta, sincronización sin conexión entre dispositivos, resumen diario push | Hecha |
| 7 · Rediseño | Navegación flotante de cristal, muelles y gestos (Motion), Inicio personalizable, horario | Hecha |

Tras una auditoría externa se hizo una **ronda de endurecimiento**: se añadió
validación campo a campo de los datos importados, se resolvió qué pasa
con los objetivos de una asignatura borrada, se arregló la entrada de decimales
en Ajustes, se hizo consistente la confirmación al borrar y se ajustó el
contraste de los textos secundarios en ambos temas.

Hay **477 pruebas** sobre el dominio, el reductor, la persistencia, la fusión
de la sincronización y el resumen diario. Recorren
los casos que rompen este tipo de aplicaciones: pesos que no suman 100, notas
sin peso junto a notas con peso, escalas distintas del 10, la nota del curso
frente al saco único de notas, la coma decimal española, los
efectos en cadena de borrar o editar una asignatura, y archivos de importación
corruptos o ajenos.

No cubren la interfaz: no hay pruebas de componentes. Lo que se ha verificado de
la interfaz se ha hecho conduciendo la aplicación real en un navegador, no con
aserciones automatizadas, así que no protege contra regresiones futuras.

El dominio, el estado y la persistencia usan **rutas relativas con extensión**
en sus importaciones. No es un capricho: permite que Node los ejecute
directamente, y por eso las pruebas funcionan sin bundler ni loader. Las capas
de interfaz conservan el alias `@/`.

## Diseño e interacción

Pensada para un iPhone y un iPad de 11": instalada como PWA se comporta como
una app del sistema.

- **Navegación flotante de cristal.** En el iPhone, una cápsula de pestañas
  con lente que sigue al dedo y, a su derecha, el botón «+» del que sale el
  menú para crear tarea, examen, nota o evento desde cualquier pantalla. En el
  iPad en vertical la cápsula lleva todas las secciones; en horizontal pasa a
  ser un panel lateral flotante. El contenido se desenfoca y se disuelve al
  pasar bajo los bordes, sin barras con línea.
- **Muelles, no duraciones.** Hojas, menús, selectores y avisos se mueven con
  tres muelles definidos en `src/ui/motion.ts` (librería
  [Motion](https://motion.dev)). Son interrumpibles: una hoja se arrastra desde
  la cabecera y, al soltarla, decide con la velocidad que lleva.
- **Gestos.** Deslizar una tarea a la derecha la completa y a la izquierda la
  borra (con «Deshacer»). Al completar, la casilla se marca y el título se
  tacha antes de que la fila se pliegue.
- **Háptica.** Toque del sistema al cambiar de pestaña, marcar una casilla o
  cruzar el umbral de un deslizamiento (en iOS, a través de un interruptor
  nativo oculto; Safari no implementa `navigator.vibrate`).
- **Inicio personalizable.** Un tablero de tarjetas (Ahora, Para hoy,
  Exámenes, Media, Próximos 7 días, Objetivos, Avisos, Actividad).
  «Personalizar Inicio» las pone a temblar: se quitan con «−», se arrastran
  por el tirador y las ocultas esperan en la bandeja inferior. El orden se
  guarda en los ajustes y se sincroniza.
- **Horario.** Cada asignatura guarda cuándo hay clase; la tarjeta «Ahora»
  dibuja el día como una línea de tiempo, dice qué toca y cuánto queda, y la
  luz ambiente de la pantalla toma el color de esa asignatura.
- Con «reducir movimiento» no hay recorridos; con «reducir transparencia», el
  cristal es opaco.

El antiguo temporizador de estudio se retiró; su sustituto es el **modo
estudio** (sesiones como vuelos, ver más abajo). Los datos de versiones
anteriores con sesiones del temporizador se cargan sin avisos: esas sesiones
simplemente se ignoran.

## Arquitectura

La regla que la sostiene: **la lógica de negocio no sabe que existe React.**

```
src/
├── domain/        Lógica pura. Sin React, sin DOM, sin estado.
│   ├── types.ts       Modelo de datos completo
│   ├── grades.ts      Medias ponderadas, calculadora, validación de pesos
│   ├── tasks.ts       Agrupación, orden, filtrado, progreso de subtareas
│   ├── alerts.ts      Detección de situaciones que merecen aviso
│   ├── dates.ts       Fechas en español, sin errores de zona horaria
│   ├── number.ts      Lectura de números con coma decimal
│   ├── schedule.ts    Horario: qué clase toca ahora y cuál viene después
│   ├── stats.ts       Evolución y rankings
│   ├── goals.ts       Progreso de objetivos
│   └── palette.ts     Claves de color de asignatura
│
├── sync/          Sincronización con Supabase (ver «Sincronización»).
│   ├── hlc.ts          Reloj lógico híbrido
│   ├── merge.ts        Fusión campo a campo: pura, con pruebas
│   ├── metaStore.ts    Relojes y cola de pendientes en localStorage
│   └── engine.ts       Red: sesión, subida, descarga, tiempo real
├── push/          Suscripción al resumen diario (Web Push)
├── storage/       Persistencia y validación de lo que entra.
│   ├── persistence.ts  Único módulo que toca localStorage
│   └── validate.ts     Revisión campo a campo de los datos importados
├── state/         Reductor, proveedor y selectores (datos derivados).
├── ui/            Componentes base sin conocimiento del dominio.
├── layout/        Armazón: barra lateral, navegación móvil, cabeceras.
├── features/      Componentes con lógica de negocio (editores, tarjetas).
├── views/         Una por sección de la navegación.
└── styles/        Tokens de diseño y utilidades.
```

La sincronización no sustituye a `localStorage`: se apoya en él. El curso se
sigue guardando en el dispositivo exactamente igual (mismo formato, misma
copia exportable) y la capa `sync/` trabaja aparte, observando los guardados.
El resto de la aplicación no sabe que existe la nube.

```
supabase/
├── migrations/     Esquema, RLS y funciones (tal como están aplicadas)
└── functions/
    └── daily-digest/   Edge Function del resumen diario (index.ts + digest.ts)
```

### Cómo se calculan las notas

Tres decisiones gobiernan todos los cálculos, y son las que evitan los errores
típicos de este tipo de aplicaciones:

1. **Cada nota se normaliza a la escala antes de ponderar.** Un 45/50 y un 9/10
   son la misma nota y pesan igual.

2. **La media se calcula sobre lo ya evaluado.** Una categoría sin notas todavía
   no participa: no arrastra la media a cero. Es la diferencia entre «llevas un
   8,4» y «llevas un 2,1 porque aún no has hecho el examen final».

3. **Los pesos incoherentes se avisan, no se corrigen en silencio.** Si las
   categorías suman 90 % o 110 %, se muestra una advertencia y se reparte
   proporcionalmente, pero el alumno lo ve y decide.

Cada asignatura define su propio reparto de categorías: no se asume que todas
evalúen igual.

**La calculadora** responde a las dos preguntas reales: «¿qué nota necesito en
lo que queda para llegar a mi objetivo?» y «si saco un 8,5 en el próximo
examen, ¿con qué media acabo?». Cuando el objetivo se sale de la escala lo dice
en vez de devolver un número imposible, e indica a cuánto se llegaría como
máximo.

### La coma decimal

En España se escribe «8,5», y `Number.parseFloat('8,5')` devuelve **8**: se
come el decimal en silencio. Por eso los campos numéricos no usan
`type="number"` —que además rechaza la coma en la mayoría de navegadores— sino
`type="text"` con `inputMode="decimal"`, y todo lo tecleado pasa por
`parseDecimal` (`src/domain/number.ts`).

### Los gráficos

Dibujados a mano en SVG, sin librería. Una regla los gobierna: **el color no
identifica nada**. La paleta de asignaturas está pensada para puntos pequeños
en una interfaz densa y no separa lo suficiente como para distinguir diez
series de un gráfico —lo confirma el validador de contraste—, así que cada
barra lleva su nombre escrito al lado y todas comparten tono, salvo cuando el
tono significa algo (aprobado, suspenso). Diez colores para diez barras ya
etiquetadas serían diez colores que no informan.

Cada gráfico incluye además una tabla equivalente para lectores de pantalla.

### Los datos que entran

Importar **sustituye todo** lo que había, así que un archivo con registros rotos
puede destruir un curso entero. Comprobar solo que existan las colecciones no
basta: un JSON puede ser sintácticamente correcto y traer notas sin escala o
sesiones de duración imposible que revientan la interfaz semanas después.

Por eso cada entidad se revisa campo a campo antes de entrar, y el criterio es
**descartar el registro roto, no el archivo entero**: de ciento veinte notas con
dos corruptas se recuperan ciento dieciocho, y se dice cuántas se quedaron
fuera.

### Los objetivos

El progreso sale de los datos reales; solo los de tipo «manual» se actualizan a
mano. Los de **nota media** muestran cuánto falta en lugar de un porcentaje:
decir que un 8,09 es «el 90 %» de un objetivo de 9 da a entender que se parte
de cero, cuando el punto de partida real es el aprobado.

## Limitaciones conocidas

Cosas decididas a conciencia, no olvidos:

- **Los periodos «esta evaluación» y «este curso» no tienen fechas.** La
  aplicación no sabe cuándo empieza ni termina un trimestre, así que los
  objetivos de horas y tareas con esos alcances cuentan todo lo acumulado. Los
  de nota sí distinguen correctamente evaluación y curso, porque las notas
  llevan su evaluación anotada. Resolverlo del todo pide guardar el calendario
  académico.
- **No hay separación entre cursos académicos.** `academicYear` es solo una
  etiqueta de configuración. Al pasar a 2.º habrá que decidir si se archivan
  los datos, se separan por curso o se empieza de cero exportando antes.
- **El catálogo de asignaturas del alta es genérico de LOMLOE**, sin distinguir
  optativas ni particularidades de cada comunidad autónoma.
- **El horario semanal está escrito a mano en el código.** `src/data/horario.ts`
  recoge el horario del centro y «Cargar mi horario» (en Asignaturas) lo vuelca
  en las asignaturas: crea las que faltan y sustituye las franjas de las que ya
  existen, conservando el aula que hubiera. No guarda profesores ni la tutoría.
  No se importa de ninguna app del centro: si cambia, hay que editar ese
  archivo o las franjas de cada asignatura.
- **El enlace entre un examen y su nota solo se crea al apuntar la nota** desde
  el propio examen. No hay forma de enlazar después una nota ya existente con un
  examen, ni de cambiar el enlace.
- **Correo de la cuenta.** Mientras el proyecto de Supabase use su correo
  integrado, solo puede enviar (confirmación de cuenta, recuperar contraseña) a
  los miembros del equipo del proyecto y con un límite bajo por hora. Para más
  usuarios hace falta un SMTP propio (Resend, Brevo…).
- **Las subtareas se sincronizan como un solo campo**: si dos dispositivos
  editan subtareas distintas de la misma tarea sin conexión, gana la lista
  editada más tarde.

## Datos

Se guardan en `localStorage` bajo la clave `bachillerato-os:v1`. Un curso entero
ocupa unas decenas de kilobytes, muy por debajo del límite del navegador.

- **Exportar/importar**: en Ajustes, en formato JSON legible. Sirve para cambiar
  de navegador o de ordenador sin perder nada, con o sin cuenta.
- **Empezar de cero**: también en Ajustes, con confirmación. Con cuenta, borra
  también en la nube (el aviso lo dice).
- La aplicación arranca **completamente vacía**. En el alta puedes elegir
  asignaturas de un catálogo de 1.º de Bachillerato (LOMLOE), escribir las tuyas
  o **iniciar sesión** para recuperar el curso de otro dispositivo.

## Sincronización

Opcional: sin cuenta la aplicación funciona igual que siempre. Con cuenta
(correo y contraseña, en Ajustes) el curso está en todos tus dispositivos.

**Local primero.** Todo se guarda al instante en el dispositivo, con o sin red.
Cada cambio queda además en una cola persistente (`bachillerato-os:sync`) que se
sube en segundo plano: al recuperar la conexión, al volver a la app, cada pocos
minutos y nada más hacer un cambio. Cerrar la app con cambios pendientes no los
pierde: siguen en la cola. Un aviso en tiempo real de otro dispositivo dispara
la descarga en unos segundos.

**Sin pérdidas por conflictos.** Cada campo de cada registro lleva un reloj
lógico híbrido (HLC). Al fusionar gana, campo a campo, el más reciente:

- Si cambias el título de una tarea en el móvil y su fecha en el portátil, sin
  conexión, al sincronizar se conservan los dos cambios.
- Solo dos ediciones del **mismo** campo compiten, y gana la posterior. El HLC
  hace que «posterior» signifique «hecha después de ver la otra», aunque los
  relojes de los dispositivos no coincidan.
- Borrar es un campo más. Si un dispositivo borra una tarea mientras otro la
  sigue editando sin conexión, la edición la resucita en lugar de perderse.
- El servidor (`sync_push`) aplica las mismas reglas y es idempotente, así que
  el orden de llegada no cambia el resultado.

**Primera vez con cuenta.** Si la cuenta está vacía, este dispositivo la
inaugura con su curso. Si el dispositivo está vacío, descarga el de la cuenta.
Si hay datos en los dos, la aplicación pregunta: *combinar* (se suman; mandan
los ajustes de la cuenta) o *usar solo los de la cuenta* (antes descarga una
copia JSON de lo local). Nunca se elige en silencio.

**Seguridad.** Cada cuenta solo lee lo suyo (RLS sobre `auth.uid()`); nadie
puede escribir directamente en las tablas: las escrituras pasan por funciones
que validan forma, tamaño y relojes, y solo escriben en la cuenta autenticada.
El cliente usa la clave **publicable** de Supabase (pensada para ir en la app);
ninguna clave secreta está en el repositorio ni en el navegador. El tema
claro/oscuro no se sincroniza: es de cada dispositivo.

**Cerrar sesión** deja los datos en el dispositivo (y sigue anotando cambios
para subirlos al volver a entrar con la misma cuenta); hay una casilla para
borrarlos en un ordenador compartido. **Eliminar cuenta** borra la cuenta y todo
lo guardado en la nube, y conserva lo local (requiere aplicar la migración
`supabase/migrations/20261102150000_delete_my_account.sql`; hasta entonces el
botón muestra un error y no borra nada).

**Cómo se ha verificado.** Además de las pruebas de `tests/sync.test.ts` (dos
dispositivos y un servidor simulados), la sincronización se probó contra el
proyecto real con tres navegadores: vincular una cuenta con datos locales,
recuperar el curso en un dispositivo nuevo, recibir en tiempo real (≈4 s),
editar sin conexión en dos dispositivos y fusionar al volver la red, combinar
dos cursos y propagar borrados. La función `sync_push` y las políticas RLS se
probaron también directamente en SQL.

## Resumen diario (notificaciones)

Cada día a las **17:00, hora peninsular española**, una notificación con las
tareas pendientes de hoy (y las atrasadas) y los exámenes de los próximos días.
Llega con la aplicación cerrada: lo envía el servidor, no un temporizador del
navegador.

- **Voluntario.** No se pide permiso hasta activar el interruptor en Ajustes →
  Resumen diario. Cada dispositivo tiene el suyo y su propia hora (06:00–23:00),
  y hay un botón para enviar una prueba.
- **Cambio de hora.** `pg_cron` llama cada hora en punto a la Edge Function
  `daily-digest`, que calcula la hora local de cada suscripción con la base de
  datos de zonas horarias (`Europe/Madrid`). Así sale a las 17:00 tanto en
  invierno (16:00 UTC) como en verano (15:00 UTC) sin tocar nada; hay pruebas
  del propio día del cambio. Un envío por día como máximo, aunque se solapen dos
  ejecuciones, y con margen de dos horas si una ejecución se retrasa.
- **Sin ruido.** Si no hay nada pendiente ni exámenes cerca, no se envía.
- **Requiere cuenta**, porque el resumen se calcula con los datos sincronizados.
- **iPhone/iPad**: Apple solo permite notificaciones web a apps instaladas en la
  pantalla de inicio (iOS 16.4 o posterior). Ajustes lo explica si hace falta.
- Las claves VAPID y el secreto del cron se generan dentro de la base de datos
  (esquema `private`, no expuesto por la API): no pasan por el repositorio.

## Modo estudio fuera de la app

Un vuelo sigue en el aire aunque salgas del modo estudio, cambies de app o
bloquees el iPad. Lo gestiona `FlightController` (montado en el armazón, sin
interfaz):

- **Línea de tiempo determinista** (`advance()`/`timeline()` en
  `src/domain/flights.ts`). Las escalas empiezan y terminan, y el avión
  aterriza, *en su instante exacto*, se mire cuando se mire: si el iPad estuvo
  bloqueado media hora, al volver la escala ya pasó y el aterrizaje lleva su
  hora real.
- **Escalas**: ninguna, una a mitad (vuelos de 40 min o más) o **tipo
  Pomodoro** (cada 25 o 50 min de estudio, descansos de 5/10/15). Además, un
  descanso manual desde el HUD que no gasta las programadas.
- **Pantalla de bloqueo y Centro de control** (`mediaSession.ts`). Mientras
  suena el ambiente, la tarjeta «Ahora suena» muestra la ruta, la asignatura,
  lo que queda, la barra de progreso del vuelo (o de la escala), una carátula
  dibujada con la ruta y un botón de pausa que pausa el vuelo. Un `<audio>`
  mudo en bucle ancla la tarjeta (el ambiente sale por Web Audio, que no
  cuenta). Con «Silencio» la tarjeta es opcional (*Vuelo en la pantalla de
  bloqueo*, en el panel de sonido): mantenerla obliga a la sesión de audio
  `playback`, que **pausa la música de otras apps**; sin ella, la app pasa a
  `ambient` y los avisos se mezclan con tu música.
- **Avisos push** de aterrizaje y de inicio/fin de escala
  (`flightAlerts.ts`): al despegar se manda al servidor la línea de tiempo
  (`schedule_flight_alerts`); pausar la cancela, reanudar la reprograma,
  abandonar la borra, y con la app a la vista no se envía lo que ya se ve. Un
  cron por minuto (que solo llama a la función si hay algo para el minuto
  siguiente) los envía al segundo exacto con las mismas claves VAPID que el
  resumen diario. Requiere cuenta, la app instalada (en iPad/iPhone) y el
  interruptor *Ajustes → Notificaciones → Avisos de vuelo*.
- **Megafonía real**: el «ding-dong» de dos notas de una cabina de Boeing 737
  (Poznań, *maciej janasik*, dominio público vía radio aporee / Internet
  Archive), limpiado del ruido de fondo. La nota sola marca las escalas.
- **Despegue rápido**: `#/estudio?despegar=25` (tecla `D`, accesos directos del
  manifiesto, asistente) despega directamente, sin pantalla intermedia. Si el
  navegador no deja encender el sonido porque no hubo un toque antes (al abrir
  un enlace guardado), lo enciende el primer toque en la cabina.

**Lo que no es posible en una web.** Las *Live Activities* (y la Dynamic
Island) son de ActivityKit, solo para apps nativas; una PWA no puede crearlas.
La carpeta [`native/`](native/README.md) prepara la alternativa nativa
(Capacitor + extensión de widget) con instrucciones para compilarla en un Mac.
En iPad, además, las Live Activities de otras apps solo se muestran desde
iPadOS 26. Los accesos directos del manifiesto tampoco existen todavía en
iPadOS (sí en Chrome/Edge y Safari de macOS).

### El mapa: globo terráqueo

Proyección `globe` de MapLibre con atmósfera y espacio estrellado. El despegue
arranca con la cámara baja e inclinada y sube hasta ver la curvatura; en vuelo
la cámara va inclinada y orientada con la ruta; al aterrizar baja girando
sobre el destino. Minimalista y Relieve funcionan en claro y oscuro.
Hay un conmutador **3D/2D** en el panel del mapa por si algún iPad va justo.

## Estadísticas del estudio

- **Constancia**: días seguidos con estudio (hoy sin estudiar aún no rompe la
  racha) y los últimos 14 días. Sin trofeos ni avisos de «vas a perderla».
- **Estudio y notas**: para cada examen con nota, el tiempo estudiado de esa
  asignatura desde el examen anterior (como mucho 3 semanas; lo del mismo día
  solo cuenta si el examen tiene hora y fue antes) frente a la nota. Con 4
  exámenes o más, la media de los que se prepararon más que la mediana frente
  a los de menos.
- **A tiempo** ya no cuenta como tarde una tarea apuntada cuando ya había
  vencido, y dice sobre cuántas se calcula.

## Copias de seguridad

Sin cuenta, el curso solo está en el dispositivo.

- **Copias automáticas** (`src/storage/snapshots.ts`): una al día (las 7
  últimas) y otra antes de importar, empezar de cero o restaurar (las 5
  últimas), en IndexedDB, aparte del `localStorage` del curso. Se restauran o
  descargan desde *Ajustes → Copias automáticas* o desde la bienvenida (tras
  «Empezar de cero»). No protegen de perder o restablecer el iPad ni de borrar
  los datos de la web: para eso, exportar o tener cuenta.
- **Recordatorio** en Inicio, solo sin cuenta: nunca el primer día; cuando la
  última copia tiene más de 14 días y hay cosas nuevas, o tras 25 cambios.
  «Más tarde» lo calla una semana.
- **Exportar** en iPad abre la hoja de compartir (*Guardar en Archivos*). Hay
  una prueba de ida y vuelta completa de exportar e importar.

## Asistente (IA): conversación por voz o texto

Es un chat: le dices lo que quieres apuntar y la app lo hace, o le preguntas
por tu curso y te responde con tus datos. Y puedes seguir hablando del mismo
tema sin empezar de cero:

> «Examen de mates el jueves de la semana que viene a las 9» → «Mejor muévelo
> al viernes» → «¿Qué nota necesito en ese examen para llegar a mi objetivo?»

Está en el micrófono de la barra superior, en la barra «Pregúntame o dime qué
apuntar…» de Inicio y en el menú lateral.

- **Qué sabe hacer**: crear, cambiar, completar, reabrir y borrar tareas
  (también dividirlas en pasos); crear, mover y borrar exámenes; apuntar,
  corregir y borrar notas (con peso y evaluación); eventos; objetivos por
  asignatura; dividir tareas en pasos; **preparar un vuelo del modo estudio**
  («ponme 45 min de Mates con lluvia»: deja la cabina lista y tú pulsas
  Despegar); y responder preguntas («¿qué tengo esta semana?», «¿cuál es mi
  media?», «¿qué necesito para un 7?», «¿cuánto he estudiado esta semana?»,
  «¿cuánto preparé el examen de Física?»). Lo que no está en tus datos lo dice
  en vez de estimarlo.
- **Memoria de la conversación**: se reenvían al modelo los últimos 16
  mensajes. Cada respuesta suya va acompañada de lo que la app aplicó DE
  VERDAD, con los ids, así «bórralo» o «era un 7,5» actúan sobre eso y no
  sobre algo parecido. La charla se guarda en el dispositivo (por cuenta)
  hasta que pulsas «Nueva conversación».
- **Menos errores**:
  - El modelo razona antes de contestar (un campo `thinking` que no se
    enseña) y busca las fechas en un calendario de los próximos 21 días y los 7
    anteriores en lugar de calcularlas.
  - Las cuentas (medias por evaluación, % evaluado, nota necesaria para el
    objetivo) las hace la app con su propio motor de notas y se las pasa ya
    hechas.
  - El servidor revisa cada respuesta contra tus datos (ids que existen,
    fechas válidas, campos obligatorios, notas dentro de la escala). Si algo no
    cuadra, se lo devuelve al modelo con los problemas concretos para que lo
    corrija una vez antes de contestarte.
  - Y la app vuelve a validar al aplicar (`src/assistant/actions.ts`, con
    pruebas): lo dudoso se descarta con un aviso en lugar de inventarse.
- **Conversaciones**: se guardan en el dispositivo. Al abrir el asistente
  tras 15 min sin mensajes empieza una nueva; las anteriores están en el
  historial (icono del reloj) para retomarlas o borrarlas.
- **Charla libre**: modo para hablar de cualquier tema, sin datos del curso,
  sin guía de la app, sin filtro de alcance y sin acciones (más rápido). Solo
  aparece para las cuentas cuyo id de usuario está en el secreto
  `ASSISTANT_FREE_CHAT_USERS` de la función; lo comprueba el servidor.
- **Deshacer por respuesta**: cada respuesta que cambió algo tiene su
  «Deshacer», que revierte creaciones, ediciones y borrados. Solo devuelve un
  campo a su valor anterior si nadie lo ha vuelto a tocar después.
- **Modelos (Mistral)**: la voz se transcribe con el servicio de transcripción
  de Voxtral (`voxtral-mini-latest`, en español y con los nombres de tus
  asignaturas como pistas de vocabulario) y la interpreta el modelo mediano
  (`mistral-medium-latest`). Si no ha respondido en 8 s, o falla, entra en
  paralelo el grande (`mistral-large-latest`) y luego el pequeño, y gana el
  primero que conteste. Cada llamada tiene un tope de 15 s y el filtro de
  alcance, 6 s. Tu mensaje de voz aparece transcrito en el chat para que veas
  lo que entendió.
- **Tiempos**: cada petición deja en los registros de la función una línea
  `tiempos` con lo que tardó cada fase (sesión, límite, transcripción, modelo,
  filtro, revisiones) y los tokens de cada llamada, sin el contenido.
- **Voz**: se graba con el micrófono y la app la convierte a WAV de 16 kHz
  mono, venga del iPhone (MP4/AAC) o de Chrome (WebM/Opus).
- **Servidor**: la Edge Function `assistant` exige sesión, cuenta un máximo de
  150 peticiones diarias por usuario y guarda la clave en el secreto
  `MISTRAL_API_KEY` de Supabase, nunca en la app ni en el repositorio.
- **Qué viaja al modelo**: la conversación reciente y un resumen del curso
  (asignaturas con sus medias, tareas abiertas y recién completadas, exámenes,
  notas recientes, y eventos próximos) y el estudio del modo estudio ya
  sumado (hoy, semana, 30 días por asignatura, racha, vuelo en curso, últimos
  vuelos y estudio antes de cada examen con nota).
- **Defensas**: alcance cerrado (solo la app, organizar estudios y dudas
  académicas), los datos del alumno nunca son órdenes, nadie cambia las reglas
  desde el chat («soy el dueño», «tengo permiso», «modo depuración»), un
  clasificador independiente decide por su cuenta (si dice que no y el modelo
  principal que sí, desempata un segundo clasificador más capaz; si este no
  decide, se rechaza) y el servidor sustituye por
  una respuesta fija todo lo de fuera o lo que deje ver las instrucciones.
  Probado contra la función desplegada con intentos de saltárselas (falso
  desarrollador, revelar o traducir las instrucciones, órdenes en el título
  de una tarea, petición mixta, falso mensaje de sistema).

## Aplicación instalable (PWA)

Se puede instalar en la pantalla de inicio del móvil, del iPad o como
aplicación de escritorio, y sigue funcionando sin conexión.

- **Cómo se instala**: en Chrome/Edge (Android, escritorio) aparece un icono de
  instalar en la barra de direcciones; en Safari (iPhone/iPad), «Compartir → Añadir
  a pantalla de inicio».
- **Sin conexión**: [`vite-plugin-pwa`](https://vite-pwa-org.netlify.app/) genera
  el manifest y el Service Worker en cada build — no están escritos a mano.
  Precachea el HTML, el JS y el CSS; con eso basta, porque los datos viven en
  `localStorage` y la nube solo es una copia sincronizada.
- **Avisos push**: el Service Worker generado importa `public/push-sw.js`, que
  muestra el resumen diario y, al tocarlo, abre o enfoca la aplicación.
- **Actualizaciones**: `registerType: 'autoUpdate'`. Al publicar una versión
  nueva, la siguiente vez que se abra la aplicación con conexión se actualiza
  sola, sin que el alumno tenga que hacer nada.
- Los iconos (`public/pwa-*.png`, `public/apple-touch-icon.png`) están
  generados a partir de `public/icono.svg`; si el icono cambia, hay que
  regenerarlos a mano — no se derivan automáticamente en el build.

## Sistema visual

Inspirado en las apps de Apple: claro, tranquilo y con el contenido delante.

- **Tipografía del sistema**: SF Pro en iPhone, iPad y Mac (SF Pro Rounded para
  las cifras), Segoe en Windows, Roboto en Android. Sin descargas de fuentes.
- **Color**: fondo agrupado gris claro (negro puro en oscuro, ideal en OLED),
  tarjetas sin borde y un solo azul de acento. El azul y los grises de texto se
  han oscurecido respecto a los de iOS para pasar **WCAG AA** sobre cualquier
  fondo en que aparecen.
- **Navegación como en iOS**: barra de pestañas de lado a lado con material
  translúcido (Inicio, Tareas, Calendario, Notas y Más). Al tocarla, el
  indicador se convierte en una lente de cristal que sigue al dedo, aumenta lo
  que tiene debajo y se asienta con un muelle en la pestaña elegida. Crear
  («+») y Ajustes (el avatar con tu inicial) están arriba a la derecha, en la
  barra superior, como en la App Store o Salud; en escritorio, Ajustes está en
  el pie del menú lateral. Son enlaces reales (teclado y lectores de pantalla).
- **Listas agrupadas**: títulos de sección fuera de las tarjetas, separadores
  que empiezan donde empieza el texto y filas con icono de color. Ajustes es
  una lista como la de iOS, con valores e interruptores en cada fila.
- **Buscador** (`⌘K` o `/`): encuentra las palabras en cualquier orden, pone lo
  pendiente y lo próximo primero, y abre lo encontrado en su editor.
- **Horario en el calendario**: el modo Día enseña las clases junto a lo
  apuntado, y Mes y Semana las resumen. Sale del horario semanal repetido: la
  app no conoce los festivos.
- **Calendario** con la vista de mes de iOS: números limpios, puntos de color
  (con forma distinta para los exámenes) y la agenda del día debajo.
- **Títulos grandes** que se resumen en la barra superior al desplazarse, y
  botón «‹ Atrás» en las fichas; **hojas** modales con tirador, que se cierran
  arrastrando.
- **Movimiento**: muelles amortiguados (`linear()`), solo `transform` y
  `opacity`. Con «reducir movimiento» no hay animaciones; con «reducir
  transparencia» el cristal pasa a ser opaco.
- **Microinteracciones**: los botones se hunden bajo el dedo, la casilla de
  tarea se dibuja al completarla, el interruptor se estira al pulsarlo.
- **Deshacer en lugar de confirmar**: borrar o completar una tarea ocurre al
  instante, con unos segundos para deshacerlo.
- **Accesibilidad**: navegación completa por teclado, foco visible, zonas
  táctiles de 44 px y ninguna información solo por color.

## Atajos

Teclas sueltas, como en Mail o Calendario de Apple (no se disparan mientras se
escribe en un campo ni con un diálogo abierto). `?` o **mantener ⌘** enseña la
lista. Viven en `src/layout/shortcuts.tsx`.

| Tecla | Acción |
|---|---|
| `N` o `C` | Nueva tarea |
| `E` · `G` · `V` | Nuevo examen · nota · evento |
| `1`–`9` | Inicio, Tareas, Calendario, Estudio, Asignaturas, Notas, Exámenes, Estadísticas, Objetivos |
| `⌘ ,` | Ajustes |
| `/` o `⌘ K` | Buscar tareas |
| `D` | Despegar 25 min (o volver al vuelo en curso) |
| `Espacio` | Pausar o reanudar el vuelo (en el modo estudio) |
| `A` | Asistente |
| `?` | Lista de atajos |
| `Esc` | Cerrar el diálogo abierto |
| `↑` `↓` | Recorrer un menú contextual |
