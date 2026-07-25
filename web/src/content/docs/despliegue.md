# Despliegue y costes

## Desplegar

```bash
npm run validate:rules                                          # primero, siempre
firebase deploy --only firestore:rules,firestore:indexes,storage
npm run deploy:functions
npm run deploy:hosting
```

O todo junto:

```bash
npm run deploy
```

## Qué está hecho para que la factura no se dispare

- **Autorización sin lecturas.** Los roles viven en el token, así que ninguna
  regla de seguridad hace `get()`. Este es el ahorro más grande de todos: el
  patrón alternativo cobra una lectura por cada operación.
- **Caché persistente de Firestore** en el navegador (IndexedDB, multi-pestaña).
  Volver a una pantalla ya visitada no genera lecturas.
- **Caché de consultas** de 5 minutos, sin recargar al volver a la ventana.
  Cambiar de pestaña y regresar no cuesta dinero.
- **Contadores denormalizados** en vez de consultas de agregación en cada carga.
- **Carga diferida por rutas.** Un operador de almacén nunca descarga la consola
  de plataforma.
- **`maxInstances: 10`** en las funciones, como techo de gasto ante un pico o un
  bucle accidental.
- **Índices recortados** a las consultas que existen de verdad, y campos de texto
  libre excluidos del índice automático para abaratar cada escritura.
- **Limpieza de imágenes a 3 días** en Artifact Registry, para que los
  contenedores de las funciones no se acumulen.

## Techo de gasto

El plan Blaze **no tiene límite duro**. La única red es un presupuesto con
alertas:

**Google Cloud Console → Billing → Budgets & alerts** → presupuesto con avisos
al 50 %, 90 % y 100 %.

## Pendiente antes de tener clientes reales

### App Check

Sin App Check, cualquiera puede hablar con tu Firestore desde un script fuera de
la aplicación y consumir tu cuota.

Se registra una clave reCAPTCHA v3 y se pone en `web/.env.local`:

```
VITE_RECAPTCHA_SITE_KEY=...
```

El código ya la usa si está presente. Sin clave, App Check queda desactivado.

### Envío de correo

Hoy los enlaces de contraseña se entregan a mano. Para automatizarlo encaja la
extensión *Trigger Email* de Firebase o un servicio como Resend, sin tocar el
resto del sistema.

### Registro abierto

Cualquiera puede crear una cuenta con Google. Se queda sin acceso —verá la
pantalla de *"sin acceso"*— pero su usuario aparece en el directorio de Auth.
Para rechazarlo en el momento del registro hacen falta *blocking functions*, que
requieren activar Identity Platform.

## Estructura de datos

```
/users/{uid}              Índice global uid -> empresa
/tenants/{tenantId}       Raíz de TODO el dato de una empresa
    ├── members/{uid}     Equipo y roles
    ├── auditLogs         Bitácora de acciones sensibles
    ├── counters          Agregados que mantiene el servidor
    └── items ─ stock/, categories, locations, suppliers, movements
```

Añadir un módulo nuevo es añadir subcolecciones bajo `/tenants/{tenantId}` y una
clave en `MODULES`. El núcleo no cambia.
