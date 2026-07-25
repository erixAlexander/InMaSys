# Super administrador

## Qué hace a alguien super admin

Un campo dentro del **token de sesión**, no un documento de Firestore.

Al iniciar sesión, Firebase entrega un token firmado. El de un super admin lleva:

```json
{ "sa": true }
```

Las reglas de seguridad leen ese `sa` directamente del token. Eso es todo lo que
hay.

> El documento `users/{uid}` tiene un campo `superAdmin: true`, pero es
> **decorativo**: sirve para verlo de un vistazo en la consola de Firebase. En
> todo el código ese campo se escribe y nunca se lee para decidir permisos.
> Aunque alguien lo pusiera en `true` no ganaría nada — y de hecho no puede,
> porque la colección `/users` tiene la escritura bloqueada para clientes.

## Por qué está así

Guardar el rol en el token, y no en la base de datos, da tres cosas a la vez:

- **Seguridad.** Las reglas comparan contra un token firmado por Google, que el
  navegador no puede falsificar.
- **Coste.** Ninguna regla necesita hacer un `get()` a Firestore, así que
  autorizar no genera lecturas facturables. Con el rol en la base, cada
  operación costaría una lectura extra.
- **Velocidad.** No hay ida y vuelta adicional antes de resolver un permiso.

El precio: solo el servidor puede escribir claims. Todo cambio de rol pasa por
`functions/src/lib/claims.ts`, el único archivo autorizado a llamar a
`setCustomUserClaims`.

## Cómo se crea uno nuevo

Tres pasos, en este orden:

1. La persona **entra una vez** en la app con Google o con correo. Verá la
   pantalla de *"Tu cuenta aún no tiene acceso"*. Es correcto: eso solo crea su
   usuario en Firebase Auth.

2. Desde una máquina con credenciales de administrador del proyecto:

   ```bash
   npm run grant:superadmin -- correo@ejemplo.com
   ```

3. Cierra sesión y vuelve a entrar, para recibir el token nuevo.

Para retirar el rol:

```bash
npm run grant:superadmin -- correo@ejemplo.com --revoke
```

El script también invalida las sesiones abiertas, así que el cambio surte efecto
en cuanto el navegador renueve el token.

> El paso 1 no se puede saltar. El script concede el rol a una cuenta que ya
> existe; no la inventa.

## Quién puede volverse super admin

| Vía | ¿Posible? |
| --- | --- |
| Desde la consola de Firebase | **No.** No existe ninguna pantalla para editar custom claims |
| Desde la aplicación | **No.** No hay botón ni Cloud Function que lo conceda |
| Con el Admin SDK | Solo con credenciales de dueño del proyecto |

**No existe una Cloud Function que reparta este rol, y es deliberado.** Una
función capaz de conceder super admin sería una puerta trasera permanente en
producción, por muy protegida que estuviera. Se concede desde una máquina con
credenciales del proyecto, o desde ningún sitio.

En la práctica, el único camino real es que alguien acceda a la cuenta de Google
del dueño del proyecto.

## Cómo mantenerlo cerrado

1. **Verificación en dos pasos** en la cuenta de Google del dueño. Es el 90 % de
   la seguridad aquí; todo lo demás cuelga de eso.
2. **No añadir a nadie** con rol *Owner* ni *Editor* en el proyecto de Google
   Cloud.
3. **Nunca generar una clave `.json`** de cuenta de servicio. Ese archivo sí es
   una llave copiable que salta todas las reglas. Las claves internas que
   gestiona Google no se pueden descargar y no son un riesgo.

Para revisar quién tiene poder sobre el proyecto:

```bash
gcloud projects get-iam-policy inmasys-1806d \
  --flatten="bindings[].members" \
  --format="table(bindings.role,bindings.members)"
```

Y para comprobar que no hay claves descargables:

```bash
gcloud iam service-accounts keys list \
  --iam-account=firebase-adminsdk-fbsvc@inmasys-1806d.iam.gserviceaccount.com \
  --project inmasys-1806d
```

Si en `KEY_TYPE` solo aparece `SYSTEM_MANAGED`, todo bien: esas son de Google y
nadie puede bajárselas. Un `USER_MANAGED` significa que alguien generó un
archivo de credenciales en algún momento.
