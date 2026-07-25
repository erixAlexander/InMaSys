# Plan del producto

## Decisiones tomadas

Cuatro decisiones que condicionan todo lo demás y que ya están cerradas:

| Decisión | Elegido | Por qué importa |
| --- | --- | --- |
| **Costeo** | Promedio ponderado | Es lo menos reversible del módulo. Si no se calcula al registrar cada entrada, el inventario no se puede valorizar hacia atrás |
| **Trazabilidad** | Lotes y caducidad desde el inicio | Cambia las existencias de "cantidad por almacén" a "cantidad por lote dentro de un almacén". Añadirlo después obligaría a migrar todo el historial |
| **Uso real** | Almacén con lector + oficina | Las pantallas de escaneo son prioritarias, no un extra |
| **Arranque** | Fases 0 y 1 completas | Al terminarlas se puede cargar un inventario real desde Excel y verlo en pantalla |

### Cómo funciona el promedio ponderado

```
Tienes 10 pz a $100  ->  costo promedio $100
Entran 10 pz a $120  ->  costo promedio $110   (1000 + 1200) / 20
Salen  5 pz          ->  costo de salida $110  (el promedio no cambia)
Quedan 15 pz valorizadas en $1,650
```

Cada movimiento guarda el costo unitario con el que se registró y el promedio
resultante. Así el kardex es auditable línea por línea, sin recalcular nada.

---

## Fases

### Fase 0 — Cimientos ✅

- Navegación modular con mega menú
- **Motor de movimientos**: el único camino por el que cambia el stock. Una
  transacción que valida, calcula costo, actualiza existencias y escribe el
  kardex de forma atómica
- Folios consecutivos por tipo de documento
- Modelo de datos completo, con la dimensión de lote incluida

### Fase 1 — Catálogo ✅

Artículos con códigos de barras, presentaciones, costo y mínimos · Categorías ·
Unidades · Almacenes y ubicaciones · Proveedores · **Importador CSV** con vista
previa y validación

### Fase 2 — Operación diaria ✅

Entradas · Salidas · Ajustes con motivo obligatorio · Traspasos entre
almacenes · Escaneo de códigos · Kardex · Existencias por almacén y lote ·
Bajo mínimo · Valorización

### Fase 3 — Control ◐

Hecho: **conteos físicos** con foto del almacén, captura por línea y generación
automática de ajustes · **Caducidades**: vencido y por vencer, con horizonte
configurable · Punto de reorden y bajo mínimo (desde la fase 2)

Pendiente:

- **Números de serie.** El modelo los contempla (`tracking: 'serial'`), pero
  llevarlos de verdad significa una unidad por documento, con su estado y su
  historial. Es un módulo aparte, no un campo más.
- **Stock comprometido.** El campo `reserved` existe y se muestra, pero nada lo
  llena todavía: una reserva nace de un pedido, y los pedidos llegan con
  compras y ventas. Implementarlo antes sería inventar el origen.
- **Alertas.** Hay dónde mirar —bajo mínimo, caducidades— pero no quién avisa.
  Requiere decidir el canal: correo, notificación en la app, o ambos.

### Fase 4 — Compras ◐

Hecho: **órdenes de compra** con estados · **recepciones parciales** ·
**prorrateo de flete y aduana** en el costo · **pendiente de recibir** por
artículo, visible en bajo mínimo

Pendiente: **devoluciones a proveedor** con su documento propio. Hoy se
registran como una salida normal con el motivo *Devolución a proveedor* y el
folio de la orden en la referencia. Funciona y queda en el kardex, pero no
descuenta lo recibido en la orden.

### Fase 5 — Inteligencia

Rotación · Análisis ABC · Artículos sin movimiento · Etiquetas para imprimir ·
Exportaciones

### Fase 6 — Módulo Administración

Usuarios y grupos · Roles personalizados · Horarios de acceso · Automatizaciones

---

## Cómo opera el módulo hoy

### El stock solo cambia por un sitio

Las reglas de Firestore prohíben escribir `stock`, `lots` y `movements` desde el
navegador. La única vía es la función `postMovement`, que dentro de una sola
transacción reserva el folio, calcula el costo, actualiza la existencia por
ubicación y lote, ajusta los totales del artículo y escribe la línea de kardex.

O se escribe todo, o no se escribe nada. Un kardex que no cuadra con el stock es
peor que un error visible.

### Escaneo

El campo de artículo acepta un lector USB directamente: esos aparatos se
comportan como un teclado, escriben el código y pulsan Enter. Lo primero que
hace Enter es buscar por código exacto; si acierta, selecciona el artículo sin
más clics. Si no, cae en la búsqueda por nombre.

No hace falta cámara ni permisos del navegador.

### Cantidades y presentaciones

Se captura en la presentación que se maneja —10 cajas— y el sistema guarda la
unidad base —120 piezas—. La conversión la hace el servidor con el factor del
artículo, no la pantalla.

### Folios

Cada tipo lleva su consecutivo: `ENT-000001`, `SAL-000001`, `AJU-000001`,
`TRA-000001`. El contador se reserva dentro de la misma transacción, así que no
hay huecos ni repetidos.

### Conteos físicos

Un conteo es una **hoja de trabajo**, no un movimiento. Al abrirlo se toma una
foto de las existencias del almacén; teclear cantidades no mueve nada. Solo al
aplicarlo se generan los ajustes, uno por línea con diferencia, cada uno con su
folio en el kardex y referencia al folio del conteo.

Tres decisiones que conviene recordar:

- **Una línea en blanco no se toca.** No es lo mismo «no la conté» que «hay
  cero». Contar media bodega y aplicar no debe vaciar la otra media.
- **El ajuste se calcula contra la existencia del momento de aplicar**, no
  contra la foto inicial. Si hubo movimientos durante el conteo, igual se llega
  a lo contado: el conteo físico es la verdad. El sistema avisa cuántas líneas
  cambiaron por el camino.
- **Un almacén no admite dos conteos abiertos.** Dos hojas sobre el mismo stock
  se pisarían al aplicarse.

La captura de cantidades sí escribe directo a Firestore, sin pasar por función:
es una hoja de trabajo, y en una bodega se teclean cientos de líneas seguidas.
Las reglas limitan qué campos se pueden tocar.

### Compras y costo de aterrizaje

Una orden de compra **no mueve inventario**: es un compromiso. Lo único que
cambia al enviarla es el *pendiente de recibir* de cada artículo, que aparece en
**Bajo mínimo** y descuenta del faltante. Sin ese dato, la pantalla de
reposición hace comprar dos veces lo mismo.

El flete, la aduana y las maniobras se capturan en la orden y **se reparten
entre las líneas al recibir**, en proporción al valor de cada una:

```
Subtotal de la orden   $4,000
Flete y aduana           $400   ->  tasa del 10 %

Línea a $10 el kilo    entra a $11.00
Línea a $150 el litro  entra a $165.00
```

Ese costo con indirectos incorporados es el que alimenta el promedio ponderado.
Ignorarlo es la forma más común de vender por debajo del costo sin enterarse.

El reparto es por valor y no por peso o volumen: es el criterio estándar y el
único que no exige datos que nadie captura.

### Lo que el sistema no deja hacer

- Dejar una existencia en negativo
- Sacar de un lote que no tiene mercancía en ese almacén
- Registrar un artículo con trazabilidad sin indicar el lote
- Guardar un ajuste sin motivo
- Modificar o borrar un movimiento ya registrado

Un error se corrige con un movimiento inverso, nunca reescribiendo el historial.

---

## Lo que suele faltar en un inventario

Anotado aquí para no perderlo de vista según avancen las fases.

| Pieza | Por qué duele si falta |
| --- | --- |
| Costeo desde el primer movimiento | No se puede valorizar hacia atrás |
| Unidades y conversiones | Compras en caja, vendes en pieza. Sin esto la gente falsea números para cuadrar |
| Importar desde Excel | Todos vienen de una hoja de cálculo. Sin importador, no migran |
| Motivo obligatorio en ajustes | Un ajuste sin motivo es un agujero contable |
| Folio consecutivo | "Movimiento #a3f9c2" no le sirve a nadie en una auditoría |
| Stock comprometido | Tener 10 no es tener 10 disponibles si 8 están apartadas |
| Punto de reorden | El mínimo dice "estás mal"; el reorden dice "pide ahora" |
| Escaneo de códigos | Un almacenista no teclea SKUs |
| Traspasos en tránsito | La mercancía que salió y no llegó tiene que estar en algún sitio |

---

## Límites conocidos

Escritos aquí para decidirlos a tiempo, no cuando exploten:

- **Búsqueda de artículos.** Se resuelve con prefijos guardados en el propio
  documento. Funciona bien hasta unos 10 000 artículos por cuenta; más allá hace
  falta un servicio de búsqueda dedicado.
- **Folios consecutivos.** Un contador es un documento, y Firestore admite
  alrededor de una escritura por segundo sobre el mismo documento. Da de sobra
  para una bodega normal; con varios almacenes escaneando a la vez habría que
  repartir el contador.
- **Movimientos sin conexión.** El catálogo se lee de la caché local, pero
  registrar un movimiento exige conexión: el costo y el folio los calcula el
  servidor. Una cola local es trabajo aparte.
