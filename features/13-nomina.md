# Feature 13 · Nómina y turnos

Marcación de llegada y salida, turnos por sede, calendario y pago quincenal por turnos.
Requisitos de origen: NOM-01 a NOM-16 en *Requisitos del panel Pet Garden*.
Base: `sql-v20-nomina.sql`. Pantalla: `nomina.js`.

## Historias de usuario

**Como** colaborador o administrador
**quiero** marcar mi llegada y mi salida desde cualquier equipo
**para** que mis turnos queden registrados sin anotarlos a mano.

**Como** administradora
**quiero** ver quién cubrió cada turno, corregir marcaciones y saber cuánto pagarle a cada persona cada quincena
**para** pagar a tiempo, sin cuentas a mano y con registro de todo.

## Reglas de negocio

### Marcación (NOM-01, NOM-02, NOM-14)
1. El botón **Registrar llegada** está en la barra de arriba (todas las pantallas) y en **Mi perfil** (clic en tu nombre), para todos los roles. Con un toque se registra, sale el aviso "Hora de llegada registrada a las 9:17 a. m." (se va solo; la hora es la que guardó el sistema) y el botón cambia a **Registrar salida**, que avisa "Hora de salida registrada a las …". Después de la salida ya no hay botón. Fuera de ese aviso no se muestran horas.
2. Una sola llegada y una sola salida por persona y día. No hay salida sin llegada.
3. La hora es la del servidor, no la del equipo. Nadie marca por otro: la base usa siempre el usuario de la sesión.
4. Si el navegador da permiso, se guarda la ubicación (latitud, longitud y precisión). Sin permiso, se marca igual.
5. La llegada queda en la sede en la que se está trabajando (selector de sede de arriba).
6. En pausa, o si el plan no incluye el módulo, el botón no aparece.

### Turnos y valores (NOM-03, NOM-04, NOM-10)
1. Los turnos se configuran por sede: nombre, horario, cómo se reconoce y valor.
2. Pet Garden (en cada sede): Mañana 8:00 a. m. a 2:15 p. m. ($38.000), Tarde 2:15 p. m. a 9:00 p. m. ($38.000), Doble 9:00 a. m. a 9:00 p. m. ($70.000). Domingos y festivos se pagan igual.
3. Al marcar la salida se reconoce el turno con las horas reales y las horas de corte de la empresa (11:30 a. m. y 5:30 p. m.):

   | Llegada | Salida | Turno |
   |---|---|---|
   | antes de 11:30 a. m. | desde 5:30 p. m. | Doble |
   | cualquiera | antes de 5:30 p. m. | Mañana |
   | desde 11:30 a. m. | desde 5:30 p. m. | Tarde |

4. Turnos de clase "Otro horario" (otras empresas) se reconocen por el horario más parecido.
5. Llegar tarde o salir antes no cambia el turno: se calcula contra el horario del turno reconocido y solo genera un descuento sugerido.
6. Un valor nuevo aplica desde una fecha. Lo ya pagado no cambia, y un valor usado en una quincena pagada no se puede borrar.

### Correcciones (NOM-05, NOM-06)
1. Solo el administrador corrige horas o turno, con motivo obligatorio. Queda registro de quién, cuándo, por qué, y cómo estaba antes y después.
2. Con turno "Automático", el turno se vuelve a reconocer con las horas corregidas.
3. Un día sin salida aparece como alerta en Hoy y en Nómina. Mientras exista, esa quincena no se puede pagar.
4. El administrador puede agregar un día que la persona olvidó marcar por completo.
5. **Turno incompleto (v24)**: si alguien trabaja menos de la mitad de su turno, sale en "Para revisar" (Nómina y Hoy), no se suma a la liquidación y la quincena no se puede pagar hasta que el administrador lo revise. Se revisa corrigiéndolo: ajustando las horas o confirmándolas con un motivo (por ejemplo "revisado, se paga completo").

### Liquidación y pago (NOM-08, NOM-09, NOM-15, NOM-16)
1. Quincenas: del 1 al 15 se paga el 15; del 16 al fin de mes se paga el 1 del mes siguiente.
2. Un solo pago por persona, con el detalle de turnos por sede. Es un pago por turnos: no incluye seguridad social ni prestaciones.
3. Descuento sugerido (no se aplica solo):
   - **Llegar tarde:** 10 minutos de gracia; desde el minuto 11, $500 por cada 10 minutos completos (15 min tarde = $500; 25 min tarde = $1.000). Configurable por empresa.
   - **Salir antes (v27):** sin gracia y completo: se descuenta la parte del turno que no trabajó = valor del turno × minutos que salió antes ÷ minutos que dura el turno, redondeado a $100 (Tarde 14:15–21:00 de $38.000, sale 7:30 p. m. → 90 de 405 min → $8.400). Nunca más que el valor del turno.
   - Un turno incompleto sin revisar no suma descuento (ese día no se paga hasta revisarlo).
   - Más de 60 minutos tarde es alerta.
4. Ajustes manuales: sumar o restar, con nota obligatoria.
5. **Ya le pagamos** guarda medio de pago, fecha y quién pagó, y congela la liquidación. Si después se corrige un turno de esa quincena, la diferencia pasa como ajuste automático a la siguiente quincena sin pagar.

### Calendario, historial y aviso (NOM-07, NOM-11, NOM-12)
1. Calendario mensual con quién cubrió cada turno cada día, filtrable por sede y por persona.
2. Historial de pagos filtrable por mes y por persona, con el detalle de cada pago.
3. Desde el día anterior a cada día de pago, Hoy le muestra al administrador cuánto pagarle a cada persona. El aviso sigue hasta que se paga.

### Seguridad (NOM-13, SEG-05, SEG-18)
1. El colaborador solo marca y ve sus horas de hoy. No recibe marcaciones, turnos, valores, liquidaciones ni pagos: la base no se los entrega.
2. Todo lo que mueve plata lo calcula la base, no el navegador.

## Hallazgos de QA (10/12/2026)

| Hallazgo | Arreglo |
|---|---|
| Los mensajes de la base salían como "No se pudo completar…" | Todo mensaje propio de la base (código P0001) se muestra tal cual |
| El aviso de la hora terminaba con doble punto ("a. m..") | Corregido |
| "Nuevo valor" de un turno no se guardaba (faltaba permiso) | v23 |
| Un turno de pocos minutos se contaba como turno completo | v24: turno incompleto |

## Escenarios

```gherkin
# language: es
Característica: Nómina y turnos

  Escenario: Marcar llegada y salida
    Dado que soy colaborador de "Sede principal"
    Cuando toco "Registrar llegada"
    Entonces veo el aviso "Hora de llegada registrada a las <hora en que toqué el botón>" y el botón cambia a "Registrar salida"
    Y no puedo registrar otra llegada hoy

  Escenario: Reconocer el turno al marcar la salida
    Dado que llegué a las 8:05 a. m.
    Cuando marco salida a las 2:20 p. m.
    Entonces el turno queda como "Mañana"

  Escenario: Pagar una quincena con descuento sugerido
    Dado que Andrés tiene 2 turnos Mañana y 1 Doble en la quincena, y llegó 25 minutos tarde un día
    Cuando abro Nómina
    Entonces veo un total de $146.000 y un descuento sugerido de $1.000
    Cuando toco "Ya le pagamos", elijo Nequi y aplico el descuento
    Entonces la quincena de Andrés queda pagada por $145.000 y congelada

  Escenario: Corregir después de pagar
    Dado que la quincena de Andrés ya está pagada
    Cuando corrijo un día de Mañana a Doble
    Entonces se crea un ajuste automático de +$32.000 en la siguiente quincena

  Escenario: El colaborador no ve la nómina
    Dado que soy colaborador
    Cuando entro a "#/nomina"
    Entonces vuelvo a Hoy con el aviso "Esa sección es solo para el administrador."
```

## Novedades v26: quincenas Q1/Q2, días por persona y tiempos fáciles de leer

1. Las quincenas se llaman **Q1** (del 1 al 15) y **Q2** (del 16 al fin de mes): "Q1 diciembre 2026 · del 1 al 15 · actual".
2. Nómina abre siempre la **quincena actual**: hasta el 15 es Q1; desde el 16, Q2. Si eliges otra, aparece el botón **Ir a la actual**.
3. El aviso de Hoy "Ver liquidación" abre la quincena que está por pagar (ej.: el 1 de enero abre Q2 diciembre).
4. Cada persona muestra **Días trabajados**, un día por renglón: arriba el día y el turno resaltado con color (Mañana amarillo, Tarde azul, Doble morado), debajo "Entrada 8:00 a. m. · Salida 2:15 p. m." y, si aplica, cuánto llegó tarde o salió antes; a la derecha el valor del día. Los días sin salida o incompletos dicen eso en lugar del valor.
5. Debajo del total, en pequeño: **"Descontando llegadas tarde y salidas antes ($1.000): $145.000"**. El descuento sugerido suma las dos cosas (llegar tarde: 10 minutos de gracia y $500 por cada bloque de 10 minutos, se cambia en Turnos → Reglas; salir antes: la parte proporcional del turno, sin gracia, desde v27). Cada día dice cuánto es por cada cosa: "llegó 15 minutos tarde ($500) · salió 1 hora y media antes ($8.400)". Es solo una referencia: se aplica (o no) al pagar.
6. Los tiempos se leen fácil: menos de una hora en minutos exactos ("55 minutos"); desde una hora, al cuarto de hora más cercano ("1 hora", "1 hora y 15", "1 hora y media", "2 horas"). Ej.: "Llegó 1 hora y media tarde." (antes "Llegó 86 minutos tarde.").

```gherkin
# language: es
Característica: Quincena y detalle por persona

  Escenario: Abre la quincena actual
    Dado que hoy es 10 de diciembre
    Cuando abro Nómina
    Entonces está elegida "Q1 diciembre 2026 · del 1 al 15 · actual"

  Escenario: Día 16
    Dado que hoy es 16 de diciembre
    Entonces está elegida "Q2 diciembre 2026 · del 16 al 31 · actual"

  Escenario: Días de cada persona
    Dado que Andrés trabajó Mañana el 1, Doble el 2 y Mañana el 3 (25 minutos tarde)
    Entonces su tarjeta dice "Días trabajados (3)"
    Y "Martes 1 de diciembre" con el turno "Mañana", "Entrada 8:00 a. m. · Salida 2:15 p. m." y "$38.000"
    Y debajo del total "Descontando llegadas tarde y salidas antes ($1.000): $145.000"
```

### Ajustes de lectura (v26)

- El detalle de cada persona se llama **Jornadas trabajadas (N)** y siempre aparece **cerrado** (se abre con un clic). Mañana o Tarde = 1 jornada; Doble = 2. Los días sin salida o incompletos no suman hasta corregirlos y se muestran como "· 1 por revisar".
- Mañana y Tarde tienen el mismo color; Doble, otro.
- Las fechas de días en Nómina (alertas, días trabajados, descuentos, ajustes, avisos de Hoy) se escriben así: **"lunes 16 diciembre"**. Ej.: "Miércoles 9 diciembre · Jessica Viviana: Llegó 2 horas tarde."

## Novedades v27: salir antes se descuenta completo (16/12/2026)

```gherkin
# language: es
Característica: Descuento por salir antes

  Escenario: Sale antes de terminar el turno
    Dado que Valentina tiene turno Tarde de 2:15 p. m. a 9:00 p. m. que vale $38.000
    Cuando sale a las 7:30 p. m.
    Entonces el descuento sugerido de ese día es $8.400 (90 de 405 minutos)
    Y el detalle dice "salió 1 hora y media antes ($8.400)"

  Escenario: Salir antes no tiene gracia
    Dado un turno Doble de $70.000 (12 horas)
    Cuando sale 5 minutos antes
    Entonces el descuento sugerido es $500

  Escenario: Llegar tarde sigue con gracia
    Cuando llega 10 minutos tarde, no hay descuento
    Y cuando llega 15 minutos tarde, el descuento es $500
```
