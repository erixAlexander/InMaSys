# Entorno local

## Todo con un comando

```bash
npm run dev:local
```

Levanta los emuladores de Auth, Firestore y Functions, siembra un super
administrador, arranca la aplicación apuntando a los emuladores y abre el
navegador. `Ctrl+C` cierra todo.

```
App          http://localhost:5173
Emuladores   http://localhost:4000
Acceso       admin@inmasys.test / Emulador123!
```

**Nada de esto toca el proyecto real.** Los datos viven en memoria y se borran
al salir. Es un cajón de arena: se puede romper lo que sea.

### Variantes

```bash
npm run dev:local -- --persist   # conserva los datos en ./emulator-data
npm run dev:local -- --no-open   # no abre el navegador
```

`--persist` sirve cuando se trabaja varios días sobre los mismos datos de
prueba. La carpeta está ignorada por git.

## Local contra real

| Comando | Apunta a |
| --- | --- |
| `npm run dev:local` | Emuladores, en esta máquina |
| `npm run dev` | Firebase de producción |

El archivo `web/.env.local` dice siempre `VITE_USE_EMULATORS=false`. El script
de desarrollo local pasa esa variable **en memoria** solo al proceso que arranca,
así que desaparece al cerrarlo.

Está hecho así a propósito: si el script editara el archivo, un cierre brusco
dejaría el `true` guardado y al día siguiente uno creería estar trabajando
contra la nube estando en local.

## Otros comandos

```bash
npm run seed:emulator   # Solo la siembra, con los emuladores ya arriba
npm run emulators       # Solo los emuladores
npm run emulators:kill  # Cierra emuladores colgados
npm run validate:rules  # Compila las reglas de seguridad
npm run build           # Compila web y functions
npm run typecheck
```

### Si un puerto se queda ocupado

Un `Ctrl+C` normal apaga todo. Pero si la terminal se cierra de golpe o el
equipo se suspende, el emulador de Firestore —que es un proceso Java aparte—
puede sobrevivir y dejar el puerto 8080 tomado. El síntoma:

```
Error: Could not start Firestore Emulator, port taken.
```

Se resuelve con:

```bash
npm run emulators:kill
```

Solo cierra procesos de Firebase; nunca toca algo ajeno que use el mismo puerto.

## El emulador no exige índices compuestos

Es la trampa más peligrosa de trabajar con emuladores, y no la cubre ninguna
prueba de extremo a extremo: **una consulta que funciona en local puede fallar
en producción** con `FAILED_PRECONDITION` porque le falta su índice.

Por eso existe:

```bash
npm run audit:indexes
```

Ejecuta cada forma de consulta de la aplicación contra el proyecto **real** —
solo lectura, sin escribir nada— y reporta las que no tienen índice desplegado,
con el enlace para crearlo. Firestore evalúa el requisito antes de mirar los
datos, así que funciona igual con la base vacía.

Conviene pasarlo después de cada `firebase deploy --only firestore:indexes` y
cada vez que se añada un filtro nuevo a una pantalla.

## Validar las reglas antes de desplegar

```bash
npm run validate:rules
```

Existe porque **arrancar el emulador no valida las reglas**: se levanta igual
con un archivo roto y el fallo no aparece hasta el despliegue. Este comando las
manda al compilador y devuelve los errores con línea y columna.

Conviene ejecutarlo antes de cada `firebase deploy`.
