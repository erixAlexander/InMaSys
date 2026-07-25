# Roles y permisos

## Los cuatro roles

Dentro de cada empresa hay una jerarquía. Cada rol puede hacer todo lo del rol
inferior.

| Rol | Puede |
| --- | --- |
| **Propietario** | Todo, incluida la facturación y la transferencia de la cuenta |
| **Administrador** | Gestionar el equipo, los catálogos y la configuración |
| **Operador** | Registrar movimientos y editar el catálogo. No gestiona usuarios |
| **Solo lectura** | Consultar información y reportes. No modifica nada |

El **super administrador** de plataforma está por encima de todo esto y no
pertenece a ninguna empresa. Es un rol nuestro, no del cliente.

## Dónde vive el rol

En el token de sesión, igual que el super admin:

```json
{ "tid": "abc123", "role": "admin", "act": true }
```

- `tid` — la empresa a la que pertenece
- `role` — su rol dentro de ella
- `act` — si su acceso está vigente (empresa activa y usuario habilitado)

Las reglas de Firestore comparan `tid` contra la ruta del documento. Por eso
nadie puede leer datos de otra empresa aunque conozca su identificador.

## Un usuario, una empresa

Cada cuenta pertenece a **una sola** empresa. Un correo que ya está en una
empresa no se puede añadir a otra: el servidor lo rechaza.

Esto mantiene los permisos simples y evita el selector de empresa. Si algún día
hace falta soportar consultores que trabajan con varios clientes, se puede
ampliar sin migrar datos.

## Candados de seguridad

Tres reglas que el servidor aplica siempre, pase lo que pase en la interfaz:

- **Nadie edita su propio acceso.** Evita que alguien se auto-promocione o se
  bloquee a sí mismo.
- **El propietario no se toca** desde la gestión de equipo. Ni se le cambia el
  rol ni se le elimina.
- **Los cambios de rol pasan siempre por el servidor.** La colección de miembros
  tiene la escritura bloqueada para clientes, porque cambiar un rol implica
  reescribir el token.

## Quitar a alguien del equipo

Se borra su documento de miembro y **también su cuenta de acceso**. Con un
usuario por empresa, una cuenta sin empresa no puede entrar a ningún sitio y
solo ensucia el directorio.

Los movimientos que esa persona registró se conservan: el historial no se toca.

## Límites por plan

| Plan | Usuarios | Artículos | Almacenes |
| --- | --- | --- | --- |
| Starter | 3 | 500 | 1 |
| Pro | 15 | 10 000 | 5 |
| Business | 100 | 200 000 | 50 |

El límite de usuarios lo comprueba el servidor dentro de una transacción, no la
interfaz. Al llegar al tope, el botón de añadir se desactiva y la operación
falla igualmente si alguien la fuerza.
