# InMaSys

Plataforma SaaS multiempresa. El primer módulo es **Inventario**; la estructura
está pensada para colgar más módulos sin tocar los cimientos.

> **Configuración local.** Copia `web/.env.example` a `web/.env.local` y
> complétalo con los datos de tu proyecto Firebase. Ese archivo no se versiona.

---

## Cómo está montado

```
Inventario/
├── shared/            Modelo de dominio y contratos zod (lo usan web y functions)
├── functions/         Cloud Functions v2 — altas, roles y custom claims
├── web/               Aplicación React (Vite)
├── scripts/           Utilidades de administración
├── firestore.rules    Autorización de datos
├── firestore.indexes.json
└── storage.rules
```

### La decisión que sostiene todo lo demás

**La autorización vive en los custom claims del ID token, no en Firestore.**

Cuando alguien inicia sesión, su token trae:

| Claim  | Significado                                        |
| ------ | -------------------------------------------------- |
| `sa`   | Super administrador de plataforma                    |
| `tid`  | Cuenta cliente a la que pertenece                    |
| `role` | `owner` › `admin` › `manager` › `viewer`             |
| `act`  | Acceso vigente (cuenta activa y usuario habilitado) |

De ahí salen tres propiedades que costaría mucho recuperar después:

- **Seguridad.** Las reglas comparan `tid` contra la ruta del documento. No hay
  forma de leer datos de otra empresa aunque se conozca el id.
- **Coste.** Ninguna regla hace `get()`, así que autorizar no genera lecturas
  facturables. El patrón alternativo (rol en Firestore) cobra una lectura por
  cada operación.
- **Latencia.** No hay ida y vuelta extra antes de resolver un permiso.

El precio es que solo el servidor puede escribir claims: cualquier cambio de rol
pasa por una Cloud Function. Está en `functions/src/lib/claims.ts`, que es el
único archivo autorizado a llamar a `setCustomUserClaims`.

### Estructura de datos

```
/users/{uid}                        Índice global uid → tenant (resuelve el login con 1 lectura)
/slugs/{slug}                       Reserva de identificadores únicos
/platform/**                        Catálogos globales

/tenants/{tenantId}                 Cuenta cliente — raíz de TODO su dato
    ├── members/{uid}               Equipo y roles
    ├── auditLogs/{logId}           Bitácora de acciones sensibles
    ├── counters/{counterId}        Agregados que mantiene el servidor
    │
    ├── items/{itemId}              ── módulo inventario ──
    │     └── stock/{locationId}    Existencias por almacén
    ├── categories/{categoryId}
    ├── locations/{locationId}
    ├── suppliers/{supplierId}
    └── movements/{movementId}      Kardex (documentos inmutables)
```

Un módulo nuevo son subcolecciones nuevas bajo `/tenants/{tenantId}` más una
clave en `MODULES` (`shared/tenant.ts`). Nada del núcleo cambia.

---

## Puesta en marcha

### 1. Requisitos

- Node 22+
- `npm i -g firebase-tools` (ya instalado)
- Proyecto Firebase en **plan Blaze** (las Cloud Functions lo exigen)

### 2. Instalar

```bash
npm run setup
```

Instala las dependencias de la raíz, de `web/` y de `functions/`.

### 3. Habilitar los métodos de acceso

En **Firebase Console → Authentication → Sign-in method**, activa:

- Correo electrónico / contraseña
- Google

### 4. Poner un techo de gasto

Antes de desplegar nada, en **Google Cloud Console → Billing → Budgets &
alerts** crea un presupuesto con aviso al 50 %, 90 % y 100 %. Blaze no tiene
límite duro; esta es la única red que existe.

### 5. Desplegar reglas, índices y funciones

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
npm run deploy:functions
```

### 6. Crear tu cuenta de super administrador

Entra una vez a la app con Google para que exista la cuenta, y después:

```bash
gcloud auth application-default login     # una sola vez
npm run grant:superadmin -- tu@correo.com
```

Cierra sesión y vuelve a entrar: el token nuevo ya trae `sa: true` y aterrizas
en la consola de plataforma.

> No existe una Cloud Function que reparta el rol de super admin. Sería una
> puerta trasera permanente. Se concede desde una máquina con credenciales de
> administrador del proyecto, o desde ningún sitio.

### 7. Desarrollo

**Todo local, con un solo comando:**

```bash
npm run dev:local
```

Levanta los emuladores de Auth, Firestore y Functions, siembra un super
administrador, arranca Vite apuntando a los emuladores y abre el navegador.
`Ctrl+C` cierra todo de una vez.

```
App          http://localhost:5173
Emuladores   http://localhost:4000
Acceso       admin@inmasys.test / Emulador123!
```

Nada de esto toca el proyecto real: la base vive en memoria y se borra al salir.
Para conservarla entre sesiones:

```bash
npm run dev:local -- --persist   # guarda en ./emulator-data (ignorado por git)
npm run dev:local -- --no-open   # no abre el navegador
```

**Comandos sueltos:**

```bash
npm run dev             # Vite contra el proyecto REAL
npm run emulators       # Solo los emuladores
npm run seed:emulator   # Solo la siembra (con los emuladores ya arriba)
npm run emulators:kill  # Cierra emuladores colgados ("port taken")
npm run build           # web + functions
npm run typecheck
npm run validate:rules  # Compila firestore.rules y storage.rules
```

`validate:rules` existe porque arrancar el emulador **no** valida las reglas: se
levanta igual con un archivo roto y el fallo no aparece hasta el despliegue. El
script las manda al compilador del emulador y devuelve los errores con línea y
columna. Conviene ejecutarlo antes de cada `firebase deploy`.

Para trabajar contra los emuladores, pon `VITE_USE_EMULATORS=true` en
`web/.env.local`.

---

## Cómo funciona el alta de un cliente

1. En la consola de plataforma, **Clientes → Nuevo cliente**.
2. `createTenant` hace, en una sola transacción: reserva el slug, crea el
   documento del tenant, da de alta al propietario, crea su documento de miembro
   y deja lista una ubicación de almacén por defecto. Si algo falla después de
   crear la cuenta de Auth, se deshace: no quedan usuarios huérfanos.
3. Se escriben los claims del propietario y se devuelve un **enlace de un solo
   uso** para que defina su contraseña.
4. Le pasas ese enlace. También puede entrar con Google si el correo coincide.

Todavía no hay envío de correo: el enlace se entrega a mano. Cuando toque
automatizarlo, la extensión *Trigger Email* o Resend encajan sin tocar el resto.

### Suspender y eliminar

- **Suspender** pone `act: false` en los claims de todos los miembros y revoca
  sus sesiones. El cliente escucha su propio documento de perfil y refresca el
  token en cuanto cambia, así que el corte es inmediato para quien esté conectado.
- **Eliminar** borra el árbol completo del tenant, libera el slug y da de baja
  las cuentas de Auth. Exige escribir el identificador a mano. No hay papelera.

---

## Rendimiento y coste

Lo que ya está aplicado:

- **Caché persistente de Firestore** (IndexedDB, multi-pestaña). Volver a una
  pantalla ya visitada no genera lecturas.
- **TanStack Query** con `staleTime` de 5 min y sin refetch al enfocar la
  ventana. Alt-tab no cuesta dinero.
- **Contadores denormalizados** (`counters.members`, `counters.items`) en vez de
  consultas de agregación en cada carga.
- **Rutas y módulos con carga diferida.** Un operador de almacén nunca descarga
  la consola de plataforma.
- **Chunks separados para Firebase**, que se cachean entre despliegues.
- **`maxInstances: 10`** en las funciones, como techo de gasto.
- **Índices recortados** a las consultas que existen, y campos de texto libre
  excluidos del índice automático para abaratar cada escritura.

Pendiente para producción:

- **App Check.** Registra una clave reCAPTCHA v3 y ponla en
  `VITE_RECAPTCHA_SITE_KEY`. El código ya la usa si está presente. Sin App Check,
  cualquiera puede hablar con tu Firestore desde fuera de la app.
- **Blocking functions.** Hoy cualquiera puede crear una cuenta con Google; se
  queda sin acceso, pero ensucia el directorio de Auth. Con Identity Platform se
  puede rechazar en el momento del registro.
- **Envío de correo** para invitaciones y restablecimientos.

---

## Sistema de diseño

Las reglas están escritas en `web/src/index.css` y se aplican en todo el producto:

- Cero degradados. Todo color es plano.
- Redondeo sutil: 4 / 6 / 8 px.
- La jerarquía se construye con borde y superficie, no con sombra. Solo las
  capas que flotan de verdad (diálogos, menús) llevan sombra.
- Iconografía de línea de 1.5 px (lucide), a 16–18 px.
- Tema claro y oscuro con los mismos tokens.

Los componentes de formulario se apoyan en primitivas de Radix, así que el foco,
el teclado y los lectores de pantalla funcionan sin trabajo extra.

---

## Qué falta

El módulo de inventario tiene **esquema, reglas e índices desplegados**, pero la
interfaz llega en la siguiente entrega: catálogo de artículos, existencias por
almacén, kardex, categorías y proveedores.
