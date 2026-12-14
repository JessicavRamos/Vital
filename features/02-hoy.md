# Feature 02 · Hoy

## Historia de usuario

**Como** dueña de Pet Garden
**quiero** ver en una sola pantalla las citas del día y los clientes que ya deben volver
**para** atender a tiempo y escribirles por WhatsApp a quienes toca recordar.

## Reglas de negocio

1. **Saludo y resumen** (arriba, en lugar de los recuadros de cifras):
   - Título: "Buenos días / Buenas tardes / Buenas noches, {primer nombre}" según la hora de Bogotá (antes de 12 / antes de 19 / después). Sin nombre guardado: solo el saludo.
   - Debajo, una frase: fecha, cuántas citas hay hoy (sin canceladas), cuántas terminaron y cuántas quedan por atender, cuánto falta por cobrar (suma del precio de las pendientes) y cuántos servicios van en el mes.
2. **La jornada**: las citas de hoy van en una línea de tiempo ordenada por hora. Todas miden lo mismo (no se usa la duración). Cada una muestra hora, ícono de perro o gato, mascota (enlace a la ficha), "Medicado" si aplica, dueño, servicio, guía y precio.
   - Punto sobre el hilo: verde con chulo = terminada; círculo vacío = pendiente; aro turquesa = la cita **actual**.
   - Cita **actual**: la última cita pendiente cuya hora ya llegó. Se resalta con fondo suave y su botón "Terminar" es el principal.
3. Precio mostrado: si la cita está **realizada** → `precio_cobrado`; si no → `precio_acordado` o, si no hay, el precio sugerido.
4. Citas **pendientes**: botón Terminar, botón de WhatsApp para recordar la cita (solo ícono) y menú (⋯). Citas **realizadas**: "Terminada", botón Avisar y menú.
5. **A quién buscar hoy** se ordena por más días de retraso primero. El retraso va dentro de la frase:
   - `dias_de_retraso <= 0` → "le toca hoy"
   - `1` → "1 día tarde"
   - `> 1` → "N días tarde" (amarillo hasta 30 días, rojo después)
   - El botón de WhatsApp es solo ícono (verde) con su texto para lectores de pantalla.
   - **Ícono de especie**: perro o gato según `mascotas.especie`. Lo traen las vistas `agenda` y `pendientes` desde el **sql-v19**; si la vista no trae la especie, no se muestra ícono.
6. Los clientes inactivos no aparecen en "A quién buscar" (lo resuelve la vista `pendientes`).
7. **WhatsApp**: abre `wa.me` en otra pestaña. Si el teléfono tiene 10 dígitos se le antepone `57` (Colombia). El mensaje incluye nombre del cliente, nombre del negocio, nombre de la mascota, fecha de la última visita y grupo del servicio.
8. **Agendar** desde un pendiente lleva a "Agendar" con la mascota y el teléfono ya llenos.

## Escenarios

```gherkin
# language: es
Característica: Pantalla Hoy

  Antecedentes:
    Dado que inicié sesión
    Y estoy en la pantalla "Hoy"

  Escenario: Saludo y resumen del día
    Dado que son las 3:00 p. m. y me llamo "Jessica"
    Y hoy hay 3 citas pendientes, 1 realizada y 1 cancelada
    Entonces el título dice "Buenas tardes, Jessica"
    Y el resumen dice "Tienes 4 citas: una ya terminó y quedan 3 por atender."

  Escenario: Cita actual resaltada
    Dado que hay citas pendientes a las 9:00 a. m. y a la 1:00 p. m.
    Y son las 11:20 a. m.
    Entonces la cita de las 9:00 a. m. se ve resaltada con "Terminar" como botón principal

  Escenario: Ícono de perro o gato
    Dado que "Luna" es perro y "Simba" es gato
    Entonces junto a "Luna" veo el ícono de perro
    Y junto a "Simba" veo el ícono de gato

  Escenario: Sin citas para hoy
    Dado que no hay citas para hoy
    Entonces veo "No tienes citas para hoy."

  Escenario: Cita pendiente con botón Terminar
    Dado que hay una cita pendiente de "Toby" a las 10:00 a. m.
    Entonces la veo con la hora, el dueño, el servicio y el precio acordado
    Y veo el botón "Terminar"

  Escenario: Cita realizada muestra el precio cobrado
    Dado que la cita de "Toby" está realizada con precio cobrado $35.000
    Entonces veo $35.000 y "Terminada"
    Y no veo el botón "Terminar"

  Escenario: Terminar una cita desde Hoy
    Cuando presiono "Terminar" en una cita pendiente
    Entonces se abre la ventana "Terminar cita"
    Y al marcarla como realizada la lista de Hoy se actualiza

  Escenario: Abrir la ficha de una mascota
    Cuando hago clic en el nombre de una mascota
    Entonces se abre su ficha e historial en una ventana

  Esquema del escenario: Etiqueta de retraso en "A quién buscar"
    Dado una mascota pendiente con <dias> días de retraso
    Entonces en la frase veo "<etiqueta>"

    Ejemplos:
      | dias | etiqueta     |
      | 0    | le toca hoy  |
      | -2   | le toca hoy  |
      | 1    | 1 día tarde  |
      | 12   | 12 días tarde|

  Escenario: Orden de "A quién buscar"
    Dado pendientes con 2, 15 y 7 días de retraso
    Entonces se muestran en orden 15, 7, 2

  Escenario: Nadie por buscar
    Dado que la vista de pendientes está vacía
    Entonces veo "Nadie por buscar por ahora."

  Escenario: Enviar recordatorio por WhatsApp con número de 10 dígitos
    Dado un pendiente "Luna" del cliente "Ana" con teléfono "3001234567"
    Cuando presiono "WhatsApp"
    Entonces se abre una pestaña nueva con "https://wa.me/573001234567?text=..."
    Y el mensaje incluye "Ana", "Pet Garden", "Luna" y la fecha de la última visita

  Escenario: Número que ya tiene indicativo
    Dado un pendiente con teléfono "+573001234567"
    Cuando presiono "WhatsApp"
    Entonces el enlace usa "573001234567" sin duplicar el 57

  Escenario: Agendar desde un pendiente
    Dado un pendiente "Luna" con teléfono "3001234567"
    Cuando presiono "Agendar"
    Entonces voy a la pantalla "Agendar cita"
    Y los campos mascota y teléfono vienen llenos
    Y la mascota existente se reconoce y se completan sus datos

  Escenario: Error al cargar
    Dado que no hay conexión con la base de datos
    Entonces en "Citas de hoy" veo "No hay conexión con la base de datos. Revisa tu internet y los datos de config.js."
```

## Novedades v3

### Reglas
1. **Descartar**: cada mascota de "A quién buscar" tiene el botón **Descartar**. La saca de la lista **solo en este ciclo**: cuando tenga un servicio nuevo y le vuelva a tocar, aparece otra vez.
2. Se guarda en `pendientes_descartados` (mascota, grupo y fecha del último servicio).
3. Tras descartar aparece el aviso con el botón **Deshacer** durante 7 segundos.
4. El número junto a "A quién buscar hoy (N)" no cuenta a los descartados. (El recuadro "Clientes por buscar" se quitó con el diseño La jornada.)
5. Casilla **"Ver los que salieron de la lista (N)"** para verlos (con el motivo, la fecha y quién fue) y devolverlos con **"Volver a la lista"**.
6. **WhatsApp saca de la lista**: al tocar el botón de WhatsApp se abre el chat con el mensaje y la mascota sale sola de la lista hasta su próximo servicio, igual que con Descartar. Queda guardada como "Le escribiste" (motivo `whatsapp`, v21) y aparece el aviso con **Deshacer**.
6. Las citas **realizadas** de hoy tienen el botón **📲 Avisar** (WhatsApp para recoger la mascota).
7. Al **Terminar** una cita se abre "✔ Servicio terminado" con el botón **📲 Avisar por WhatsApp** (ver Feature 04).

```gherkin
# language: es
Característica: Descartar de "A quién buscar"

  Antecedentes:
    Dado que inicié sesión y estoy en "Hoy"
    Y "Simba" y "Luna" (de Ana) aparecen en "A quién buscar"

  Escenario: Descartar una mascota
    Cuando presiono "Descartar" en "Simba"
    Entonces "Simba" desaparece de la lista
    Y veo "Simba salió de la lista hasta su próximo servicio." con el botón "Deshacer"

  Escenario: Deshacer
    Dado que acabo de descartar a "Simba"
    Cuando presiono "Deshacer"
    Entonces "Simba" vuelve a la lista

  Escenario: Contador de A quién buscar
    Dado que "Simba" y "Luna" aparecen en "A quién buscar hoy (2)"
    Cuando descarto solo a "Simba"
    Entonces veo "A quién buscar hoy (1)"

  Escenario: Ver y restaurar descartados
    Dado que descarté a "Simba"
    Cuando marco "Ver descartados (1)"
    Entonces veo a "Simba" con el botón "Volver a la lista"
    Cuando lo presiono
    Entonces "Simba" vuelve a "A quién buscar"

  Escenario: Reaparece en el siguiente ciclo
    Dado que descarté a "Simba"
    Cuando "Simba" tiene un servicio nuevo y pasan sus 30 días
    Entonces vuelve a aparecer en "A quién buscar"

  Escenario: Avisar recogida desde Hoy
    Dado una cita de hoy en estado "realizada"
    Cuando presiono "📲 Avisar"
    Entonces se abre la ventana "✔ Servicio terminado" con el botón "📲 Avisar por WhatsApp"
```

## Novedades v4

1. Botones más pequeños y ordenados. En "Citas de hoy" hay una acción principal (Terminar o 📲 Avisar) y el menú **⋯** con Editar, Corregir y **Cancelar** (con motivo y registro; ver Feature 04).
2. En "A quién buscar", **Descartar** es el botón pequeño **✕** (al pasar el mouse dice "Descartar").
3. Una cita cancelada desde Hoy desaparece de "Citas de hoy" y queda en la Agenda con su registro.

```gherkin
# language: es
Característica: Hoy v4

  Escenario: Cancelar desde Hoy
    Dado una cita pendiente de hoy
    Cuando abro ⋯, elijo "✖ Cancelar cita" y doy un motivo
    Entonces la cita sale de "Citas de hoy"
    Y en la Agenda aparece cancelada con quién y por qué

  Escenario: Descartar con el botón ✕
    Cuando presiono ✕ en "Simba"
    Entonces "Simba" sale de "A quién buscar" y aparece "Deshacer"
```

## Novedades v5: mensajes de WhatsApp sin emojis

1. El recordatorio de "A quién buscar" ya no lleva emojis (mismo texto, sin íconos).
2. El aviso de servicio terminado dice exactamente: **"¡Hola, {cliente}! Ya puedes venir por {mascota} en Pet Garden. ¡Te esperamos!"** El nombre del negocio sale de `NOMBRE_NEGOCIO`.
3. La ventana "Servicio terminado" muestra el mensaje antes de enviarlo.

```gherkin
# language: es
Característica: Mensaje de recogida

  Escenario: Texto del mensaje
    Dado que terminé la cita de "Luna" (dueña Ana)
    Cuando presiono "Avisar por WhatsApp"
    Entonces WhatsApp se abre con el texto "¡Hola, Ana! Ya puedes venir por Luna en Pet Garden. ¡Te esperamos!"
    Y el mensaje no tiene emojis

  Escenario: Recordatorio sin emojis
    Cuando presiono "WhatsApp" en "A quién buscar"
    Entonces el mensaje no tiene emojis
```

## Nota sobre "A quién buscar" (v7)

La vista `pendientes` calcula, para cada mascota de un cliente activo y cada grupo de recordatorio, **último servicio terminado + días del grupo**. Si esa fecha ya pasó, la mascota aparece.

- Una mascota **sin servicios terminados** nunca aparece.
- Antes de la v7 el servicio guardaba el día en que se presionó "Terminar". Por eso las visitas viejas parecían recientes y casi nadie aparecía. Desde la v7 se guarda el día de la cita.

```gherkin
# language: es
Característica: Quién aparece en "A quién buscar"

  Esquema del escenario: Aparece o no según su último servicio
    Dado que hoy es 18/10/2026 y el grupo Spa es de 30 días
    Y el último servicio terminado de la mascota fue el <ultimo>
    Entonces la mascota <aparece> en "A quién buscar"

    Ejemplos:
      | ultimo     | aparece                         |
      | 30/06/2026 | aparece con 81 días de retraso  |
      | 18/09/2026 | aparece con "Toca hoy"          |
      | 10/10/2026 | no aparece                      |
      | (ninguno)  | no aparece                      |

  Escenario: Cliente inactivo
    Dado que el cliente está marcado como inactivo
    Entonces sus mascotas no aparecen aunque ya les toque
```

## Novedades v18 (ronda E2E · B02)

### Reglas
1. «A quién buscar» **no muestra** una mascota que ya tiene una **cita pendiente de hoy en adelante** para un servicio del **mismo grupo de recordatorio** (ej. Spa).
2. Una cita pendiente **sin servicio** cuenta para todos los grupos de esa mascota.
3. Si la cita se cancela o pasa su fecha sin terminarse, la mascota vuelve a aparecer.

```gherkin
# language: es
Característica: No buscar a quien ya agendó

  Escenario: Ya tiene cita del mismo grupo
    Dado que "Max" aparece en "A quién buscar" por el grupo Spa
    Cuando le agendo un "Corte y baño" para mañana
    Entonces "Max" ya no aparece en "A quién buscar"

  Escenario: Tiene cita de otro grupo
    Dado que "Max" debe volver por Spa
    Y tiene una cita pendiente de "Desparasitación" (otro grupo)
    Entonces "Max" sigue apareciendo en "A quién buscar" por Spa

  Escenario: La cita ya pasó sin terminarse
    Dado que "Max" tenía una cita de Spa ayer que nadie terminó
    Entonces "Max" vuelve a aparecer en "A quién buscar"
```

## Novedades v19: listas de Hoy más ordenadas

### Reglas
1. «A quién buscar hoy» muestra el total en el título y se divide en tres pestañas con su cantidad: **Hasta 30 días**, **1 a 3 meses** y **Más de 3 meses** (según los días de retraso).
2. Se abre en la primera pestaña que tenga mascotas. Las pestañas vacías se ven apagadas.
3. Se muestran **10 a la vez**; «Ver 10 más (quedan N)» carga las siguientes.
4. El buscador «Buscar mascota o dueño en la lista» busca en **toda** la lista (sin importar tildes ni mayúsculas) y apaga las pestañas mientras tenga texto.
5. Cada mascota es una tarjeta: nombre, etiqueta de retraso, y debajo dueño · grupo · último servicio. Los botones WhatsApp (verde), Agendar y ✕ van a la derecha si caben, o debajo.
6. Colores de la etiqueta: **Toca hoy** azul, hasta 30 días amarillo, más de 30 días rojo.
7. «Citas de hoy» usa el mismo diseño con la hora a la izquierda.

```gherkin
# language: es
Característica: A quién buscar sin una lista interminable

  Escenario: Se abre en lo más reciente
    Dado 12 mascotas con hasta 30 días de retraso, 30 con 1 a 3 meses y 58 con más de 3 meses
    Cuando abro Hoy
    Entonces el título dice "A quién buscar hoy (100)"
    Y está elegida la pestaña "Hasta 30 días (12)"
    Y veo 10 mascotas y el botón "Ver 2 más (quedan 2)"

  Escenario: Cambiar de tramo
    Cuando elijo "Más de 3 meses"
    Entonces veo las 10 primeras de ese tramo y "Ver 10 más (quedan 48)"

  Escenario: Buscar a alguien
    Cuando escribo "garzon" en el buscador de la lista
    Entonces veo las mascotas de "Sara Garzón" de cualquier tramo

  Escenario: Nadie coincide
    Cuando escribo "zzz"
    Entonces veo "Nadie coincide con «zzz»."
```

## Filtros de "A quién buscar hoy"

1. Dos listas desplegables: **Tiempo sin volver** (Todos, Hasta 30 días, 1 a 3 meses, Más de 3 meses) y **Servicio** (Todos y cada servicio con recordatorio: Spa, Desparasitación, Antipulgas…).
2. Cada opción muestra cuántos hay, contando lo elegido en la otra lista.
3. Los servicios salen de los grupos de recordatorio: si se crea uno nuevo, aparece solo.
4. El buscador de texto busca en toda la lista (sin importar el tiempo), respetando el servicio elegido.


## Cumpleaños esta semana (v25)

1. En Hoy, arriba de "A quién buscar", aparece **Cumpleaños esta semana**: las mascotas que cumplen años hoy o en los próximos 6 días, según su fecha de nacimiento. Solo desde el primer año (los bebés no salen) y solo de clientes activos.
2. Cada una muestra cuántos años cumple y cuándo ("hoy", "mañana", "el sábado 12 de diciembre"). La de hoy dice **¡Hoy!**.
3. **WhatsApp** abre el chat con el mensaje de cumpleaños de la empresa (Catálogos → Mensajes) y la mascota sale de la lista (con **Deshacer**). Queda registrado quién la felicitó y cuándo. Una mascota no se felicita dos veces el mismo cumpleaños.
4. **Ver los ya felicitados** las muestra y permite **Volver a la lista**.
5. **Agendar** abre Agendar con la mascota y el teléfono.
6. Con sedes, cada sede ve los cumpleaños de las mascotas cuyo último servicio fue en ella (como A quién buscar).
7. Si nadie cumple esta semana, la sección no aparece. Va con el módulo de recordatorios del plan.
8. Quien nació un 29 de febrero celebra el 28 en los años que no son bisiestos.
9. La ficha de la mascota y Agendar muestran la insignia "¡Hoy cumple 3 años!" o "Cumple 3 años el sábado 12 de diciembre".

```gherkin
# language: es
Característica: Cumpleaños esta semana

  Escenario: Ver quién cumple
    Dado que Luna (de Ana) nació hace 3 años hoy y Simba cumple 1 año en 3 días
    Cuando abro Hoy
    Entonces veo "Cumpleaños esta semana (2)" con Luna primero
    Y Luna dice "¡Hoy! Cumple 3 años hoy. De Ana."

  Escenario: Felicitar
    Cuando toco WhatsApp en Luna
    Entonces se abre WhatsApp con "¡Hola, Ana!" y "Luna cumple 3 años hoy", sin emojis
    Y Luna sale de la lista con el aviso "Felicitaste a Luna: salió de la lista de cumpleaños."
    Y puedo tocar "Deshacer" para devolverla

  Escenario: Bebés y clientes inactivos
    Dado que Toby nació hace 2 días o su dueño está inactivo
    Entonces no aparece en Cumpleaños esta semana
```

### Cumpleaños primero en "A quién buscar" (v25)

- En "A quién buscar hoy", las mascotas que cumplen años esta semana van **arriba** (la que cumple más pronto, primero) con su insignia 🎂. El resto sigue en su orden de siempre.

## Hoy simplificado (diciembre 2026)

1. Arriba: saludo, fecha y **un botón principal: Agendar cita** (solo si la persona puede agendar).
2. Las cifras del día son **4 tarjetas**: Citas de hoy, Por atender, Cobrado y Por cobrar.
3. A la izquierda, **Citas de hoy**: cada cita tiene **una sola acción visible** (Terminar o Avisar). Recordar por WhatsApp, editar, ver ficha y cancelar están en ⋯.
4. A la derecha, tarjetas que **se abren y se cierran**: **Cumpleaños esta semana** (abierta), **A quién buscar hoy** (cerrada) y **Nómina** (cerrada; solo administrador y solo si hay avisos). Cerradas muestran una línea de resumen (ej. "Luna (5 días tarde), Simba (10 días tarde)").
5. Vital **recuerda** cómo dejó cada persona sus tarjetas (en ese navegador).
