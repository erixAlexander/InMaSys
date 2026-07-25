# Clientes y cuentas

Cada cliente es un **tenant**: un espacio de datos completamente aislado bajo
`/tenants/{tenantId}`. Todo lo suyo —artículos, movimientos, almacenes,
usuarios— cuelga de ahí.

## Alta de un cliente

En **Clientes → Nuevo cliente**. En una sola operación el servidor:

1. Reserva el identificador (`slug`) para que nadie más lo use.
2. Crea el documento del tenant con su plan, límites y configuración.
3. Da de alta la cuenta de acceso del propietario.
4. Crea su documento de miembro con rol `owner`.
5. Deja lista una ubicación de almacén por defecto, para que el inventario
   funcione desde el primer día.

Si algo falla después de crear la cuenta de acceso, se deshace todo. No quedan
usuarios huérfanos sin empresa.

### El enlace de contraseña

Al terminar, la aplicación muestra un **enlace de un solo uso** para que el
propietario defina su contraseña.

**Se muestra una sola vez.** Al cerrar el diálogo no hay forma de recuperarlo.
Si se pierde, se genera otro desde la ficha del usuario.

Todavía no hay envío automático de correo: el enlace se entrega a mano. El
propietario también puede entrar con Google si usa el mismo correo.

## Estados de una cuenta

| Estado | Qué significa |
| --- | --- |
| **Prueba** | Acceso completo con fecha de caducidad |
| **Activo** | Cuenta de pago, sin vencimiento |
| **Suspendido** | Nadie de esa empresa puede entrar |
| **Archivado** | Como suspendido, pero fuera de la operación diaria |

Las pruebas vencidas se suspenden solas: hay una tarea programada que corre
todos los días a las 4:00 (hora de Ciudad de México).

## Suspender

Al suspender, el servidor recorre a todos los miembros, les pone `act: false` en
el token y **revoca sus sesiones**.

Quien esté conectado en ese momento pierde el acceso enseguida: la aplicación
vigila su propio documento de perfil y refresca el token en cuanto cambia.

## Eliminar

Borra **todo**: artículos, movimientos, almacenes, proveedores, la bitácora y
las cuentas de acceso de la empresa. Libera el identificador para que pueda
reutilizarse.

**No hay papelera.** Por eso el diálogo obliga a escribir el identificador a
mano: es fricción deliberada.

Si lo que quieres es cortar el acceso sin perder los datos, usa **Suspender**.

## Gestionar los usuarios de un cliente

Desde la ficha del cliente, en **Equipo**, el super admin puede hacer lo mismo
que un administrador de esa empresa, sin necesidad de pertenecer a ella:

| Acción | Efecto |
| --- | --- |
| **Agregar** | Crea la cuenta y devuelve su enlace de contraseña |
| **Cambiar rol** | Administrador, Operador o Solo lectura |
| **Bloquear acceso** | No puede entrar, pero su cuenta y su historial se conservan |
| **Restablecer contraseña** | Genera un enlace de un solo uso |
| **Eliminar usuario** | Le quita el acceso y da de baja su cuenta |

Dos límites que el servidor aplica siempre:

- **El propietario no se toca.** No se le cambia el rol ni se le elimina. Lo
  único disponible sobre él es restablecer su contraseña, que es ayuda, no un
  cambio de poder. Para sustituirlo, se cambia el propietario de la cuenta.
- **Nadie edita su propio acceso.** Aplica también dentro del área de cliente.

### Sobre las contraseñas

**Nadie puede ver la contraseña de otra persona.** Ni tú, ni Firebase, ni
nosotros: solo se guarda un resumen criptográfico irreversible.

Lo que existe es generar un enlace para que **esa persona** fije una nueva. Si
lo que quieres es cortar el acceso ya mismo, **Bloquear acceso** es más directo:
surte efecto en cuanto su navegador renueve el token, sin depender de que abra
ningún enlace.

## Qué puede tocar el cliente y qué no

Desde su propia cuenta, un administrador del cliente puede cambiar sus
preferencias regionales y sus datos de contacto. Nada más.

El plan, los límites, el estado y los módulos activos son decisiones
comerciales: se cambian solo desde esta consola. Las reglas de Firestore
rechazan cualquier intento desde el lado del cliente, aunque alguien manipule la
aplicación.
