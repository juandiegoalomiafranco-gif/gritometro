# CRM del Gritómetro (Supabase)

Guía para el equipo del evento: qué datos se guardan, cómo verlos, cómo dar acceso a una persona del staff y cómo cumplir con la ley de datos personales. No hace falta saber programar.

> [!IMPORTANT]
> El texto de autorización de datos que ve el jugador es un **BORRADOR**. El área legal de Tecnoquímicas debe aprobarlo antes del evento. Ver [Privacidad](#privacidad-y-ley-1581-de-2012).

---

## 1. Qué guarda el CRM

Todo vive en un proyecto de Supabase (una base de datos en la nube). Estas son las tablas:

| Tabla | Qué guarda | Quién la puede ver |
|---|---|---|
| `partidas` | Una fila por cada juego: nombre (máx. 12 letras), dificultad (fácil, intermedio, difícil), nivel alcanzado (por ejemplo «¡Megagrito!»), puntaje, pico de volumen, duración, fecha y hora, día (hora de Colombia) y el tótem que la registró. | Solo el staff. |
| `contactos` | Solo si el jugador lo autoriza: celular y/o correo, la fecha y hora en que aceptó y la versión del texto de autorización que aceptó. | Solo el staff. |
| `staff` | La lista de correos que pueden entrar al CRM. | Nadie desde la app. Se edita en Supabase. |
| `autorizaciones` | Cada versión del texto de autorización, con su texto exacto. Un contacto solo se guarda si su versión está aquí. | Solo el staff. Se edita con una migración. |
| `dispositivos` | Los tótems registrados (`totem-1`...). Solo ellos pueden registrar partidas y solo sus partidas salen en el Top. | Solo el staff. Se edita en Supabase. |
| `nombres_bloqueados` | Palabras ofensivas: si el nombre las contiene, se guarda como «JUGADOR». | Solo el staff. Se edita en Supabase. |

Lo que ve el público en el tótem es el **Top del día**: nombre, puntaje y nivel. Nunca se muestran celulares ni correos.

## 2. Cómo funciona si se cae el internet

El tótem no depende del internet para jugar.

1. Apenas el jugador guarda su nombre, la partida queda en una **cola dentro del propio tótem** (aunque se cierre el navegador, no se pierde). Mientras decide si deja su contacto, esa copia espera hasta 5 minutos.
2. Al terminar, el tótem la envía a Supabase (espera unos 4 segundos). Si no hay conexión o Supabase no responde, sigue en la cola.
3. El tótem reintenta solo: apenas vuelve el internet y, además, cada 30 segundos.
4. Cada partida tiene un identificador único, así que aunque se reenvíe varias veces **nunca queda duplicada**.

Cosas a tener en cuenta:

- Mientras no haya internet, el Top del día que ve el público no puede consultar la nube; el juego sigue funcionando con lo que tiene el tótem.
- **No borres los datos del navegador del tótem** (ni reinstales Fully Kiosk) si todavía hay partidas pendientes por enviar: se perderían.
- **El tótem debe tener la hora automática.** Si su reloj está desfasado, Supabase lo corrige al recibir la partida (el tótem envía la hora a la que la manda). Aun así, una partida que tarde más de 3 días en enviarse cuenta para el día en que llegó.
- Los celulares y correos que no se pudieron enviar se borran de la cola del tótem a los **7 días** (la partida se conserva). Sin las variables de Supabase, el tótem no guarda contactos en la cola.
- Si un tótem no está registrado en la tabla `dispositivos`, sus partidas se quedan en la cola hasta que se registre. Para agregar uno: Supabase → **Table Editor → dispositivos → Insert row** con el mismo nombre que `NEXT_PUBLIC_DISPOSITIVO`.
- Cada tótem puede registrar como máximo 20 partidas nuevas por minuto. Si se supera (por ejemplo, al vaciar una cola grande), el resto se envía en los siguientes reintentos.
- **Cierre del evento:** en el panel de staff, pestaña **Tótem → Datos del CRM en este tótem → Vaciar datos locales del tótem**. Solo se habilita cuando no hay partidas pendientes.

## 3. Cómo ver el resumen del día

Hay dos formas:

**En el tótem**
1. Toca **5 veces seguidas la esquina superior derecha** de la pantalla de inicio.
2. Escribe el **PIN** del staff.
3. Entra a **Resumen del día** e inicia sesión con tu correo y contraseña de staff.

En el tótem la sesión **no se guarda**: se cierra al tocar **Salir**, cuando el panel se bloquea por inactividad (2 minutos y medio) o al salir del panel. Ahí no hay botón de CSV ni de borrar, y `/crm` no se abre desde el tótem.

**Desde el celular o el computador**
1. Abre `https://<dominio>/crm` (el dominio donde está publicado el juego en Vercel).
2. Inicia sesión con tu correo y contraseña de staff.

En `/crm` cada partida tiene un botón **Borrar** (dos toques). Sirve para moderar: por ejemplo, quitar del Top un nombre ofensivo que no atrapó el filtro. Borra también su contacto y no se puede deshacer.

El resumen muestra: partidas jugadas, jugadores distintos, contactos autorizados, puntaje promedio, el récord del día, la primera y la última partida, cómo les fue en cada dificultad, cuántos llegaron a cada nivel, partidas por hora y el histórico de los últimos 60 días.

> [!NOTE]
> El PIN del tótem es solo una barrera para curiosos. La protección real de los datos es el inicio de sesión con correo y contraseña: sin una cuenta de staff no se ve ni un dato.

### Descargar los datos en Excel (CSV)

1. En el resumen, elige el día.
2. Toca **Descargar CSV**.
3. Ábrelo con Excel. Los celulares con indicativo (`+57...`) llevan un apóstrofo delante para que Excel no los convierta en número. El archivo usa punto y coma (`;`) como separador y tildes en UTF-8, que es lo que espera Excel en español, así que las columnas se abren separadas y los nombres con tilde se ven bien.

El CSV trae celulares y correos: guárdalo solo en equipos de la empresa, no lo reenvíes por chats personales y bórralo cuando ya no lo necesites.

## 4. Cómo dar acceso a una persona del staff

Se hace en dos pasos. Los dos son obligatorios: crear la cuenta **y** ponerla en la lista de staff.

### Paso 1 · Crear el usuario

1. Entra a [supabase.com](https://supabase.com) y abre el proyecto del Gritómetro.
2. Menú de la izquierda: **Authentication → Users**.
3. Botón **Add user → Create new user**.
4. Escribe el **correo** y una **contraseña** segura (mínimo 12 caracteres). Entrégale la contraseña a la persona por un canal privado.
5. Marca **Auto Confirm User** (así no tiene que confirmar el correo).
6. **Create user**.

### Paso 2 · Ponerla en la lista de staff

Opción A, con la tabla:
1. Menú de la izquierda: **Table Editor → staff**.
2. **Insert → Insert row**.
3. En `email` escribe el mismo correo, **todo en minúsculas**. Deja `creado_en` vacío.
4. **Save**.

Opción B, con SQL (menú **SQL Editor**):

```sql
insert into public.staff (email) values ('correo@dominio.com');
```

Listo: la persona ya puede entrar al Resumen del día.

### Quitarle el acceso a alguien

```sql
delete from public.staff where email = 'correo@dominio.com';
```

Y si ya no debe tener cuenta: **Authentication → Users →** los tres puntos al lado del usuario **→ Delete user**.

### Obligatorio: cerrar los registros públicos ANTES de llenar `staff`

> [!WARNING]
> Hoy los registros públicos están abiertos. Si alguien se registra con el correo de una persona del staff antes de que el administrador le cree la cuenta, y esa persona hace clic en el correo de confirmación, la cuenta queda con la contraseña del atacante. Ciérralos antes de agregar correos a `staff`:

**Authentication → Sign In / Providers →** desactiva **Allow new users to sign up** → **Save**. Deja también activada la confirmación de correo (no actives «autoconfirm»).

La base, además, solo acepta como staff a usuarios con el **correo confirmado**.

Los usuarios creados a mano desde **Add user** siguen funcionando igual.

## 5. Variables para Vercel

En Vercel: proyecto del juego → **Settings → Environment Variables**. Se necesitan estas tres:

| Variable | Valor | Dónde se saca |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<id-del-proyecto>.supabase.co` | Supabase → **Project Settings → API** (Project URL) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_<...>` | Supabase → **Project Settings → API Keys** (Publishable key) |
| `NEXT_PUBLIC_DISPOSITIVO` | `totem-1` | Nombre libre del tótem. Si hay varios, uno distinto por tótem (`totem-1`, `totem-2`...). |

Además ya existe `NEXT_PUBLIC_STAFF_PIN` (el PIN del panel del tótem).

- Usa **solo la llave publicable** (`sb_publishable_...`). **Nunca** pongas la llave secreta (`sb_secret_...` o `service_role`) en Vercel ni en el código: esa sí abre toda la base.
- El juego es un sitio estático: después de cambiar una variable hay que **volver a desplegar** (Deployments → Redeploy) para que tome el valor nuevo.
- En el computador de desarrollo, las mismas variables van en `.env.local` (no se sube a Git). Hay una plantilla en `.env.example`.

### ¿Por qué la llave publicable puede estar a la vista?

Porque está hecha para eso. Cualquiera puede verla en el código del sitio, y con ella solo se puede hacer lo que la base permite al público:

- Registrar una partida (con sus validaciones: nombre de 1 a 12 letras, puntaje de 0 a 200, solo desde tótems registrados, máximo 20 por minuto, nombres ofensivos reemplazados).
- Ver el Top del día, **sin** celulares, correos ni identificadores internos de las partidas.

Como la llave es pública, alguien con conocimientos podría registrar partidas falsas desde un tótem registrado. Por eso existen el límite por minuto, el filtro de nombres y el botón **Borrar** del CRM para moderar.

Leer las tablas, ver contactos o ver el resumen exige iniciar sesión con una cuenta que esté en la lista de staff. Eso lo controlan las reglas de seguridad de la base (RLS, *Row Level Security*), no el secreto de la llave.

## 6. Privacidad y Ley 1581 de 2012

En Colombia, recoger celulares y correos es tratamiento de datos personales: aplica la **Ley 1581 de 2012** y el **Decreto 1377 de 2013** (hoy compilado en el Decreto 1074 de 2015).

Cómo lo cumple el juego:

- **Es opcional.** Se puede jugar y salir en el ranking sin dar celular ni correo.
- **Autorización previa, expresa e informada.** El jugador debe marcar que acepta el texto de autorización. Sin esa marca, el contacto no se guarda (la base lo descarta y solo queda la partida).
- **Prueba de la autorización.** Por cada contacto queda la fecha y hora en que aceptó (validada por el servidor: debe estar junto a la partida) y la versión exacta del texto que aceptó (`version_autorizacion`, que apunta al texto guardado en `autorizaciones`).
- **Nadie puede pegar un contacto a la partida de otra persona.** El Top público no muestra los identificadores de las partidas y el contacto solo se acepta junto con la partida recién creada en el mismo tótem.
- **Acceso restringido.** Solo el staff con cuenta puede ver los contactos.

> [!WARNING]
> **El texto de autorización es un BORRADOR.** Está en `lib/crm/autorizacion.ts`. Antes del evento, el área legal de Tecnoquímicas debe revisarlo y aprobarlo: responsable del tratamiento, finalidades (por ejemplo, contacto comercial y promociones de Noraver), derechos del titular, canal para ejercerlos y enlace a la política de tratamiento de datos de Tecnoquímicas. Si cambia el texto, también hay que cambiar la versión (`AUTORIZACION_VERSION`) y registrar la versión nueva con su texto en `public.autorizaciones` (una migración nueva; la prueba `lib/crm/autorizacion.test.ts` falla si no coinciden). Hoy una sola casilla cubre dos finalidades (contacto por premio e información comercial) y el texto solo pide autodeclarar la mayoría de edad: legal debe decidir si se separan en dos casillas y si se agrega «Soy mayor de edad». El panel de staff muestra un aviso mientras el texto siga en borrador.

### Cómo atender una solicitud de borrado

Si una persona pide que borren sus datos (derecho de supresión), entra a Supabase → **SQL Editor** y usa una de estas consultas. Primero **mira** qué se va a borrar:

```sql
-- 1) Ver qué hay de esa persona
select p.jugado_en, p.nombre, p.puntaje, c.celular, c.correo
from public.contactos c
join public.partidas p on p.id = c.partida_id
where c.celular = '3001234567'            -- solo números, sin espacios ni guiones
   or c.correo  = 'persona@correo.com';   -- en minúsculas
```

Si eso es lo que se debe borrar:

```sql
-- 2) Borrar sus partidas y sus contactos (el contacto se borra junto con la partida)
delete from public.partidas
where id in (
  select partida_id from public.contactos
  where celular = '3001234567'
     or correo  = 'persona@correo.com'
);
```

Notas:

- El celular se guarda solo con números (y el `+` si lo escribió con indicativo, por ejemplo `+573001234567`). Si no aparece, prueba también con `+57` adelante.
- El correo se guarda en minúsculas.
- El borrado **no se puede deshacer**. Responde a la persona confirmando la supresión dentro de los plazos de la ley (máximo 15 días hábiles para reclamos).
- Si la persona jugó sin dejar contacto, sus partidas solo tienen un apodo de 12 letras y no se pueden ligar a ella con certeza; en ese caso se busca por `nombre` y fecha con cuidado.

## 7. Para el equipo técnico

- El SQL completo del CRM está en `supabase/migrations/`, en orden: `20261201000000_crm_inicial.sql` y `20261201120000_crm_endurecimiento_revision.sql`. Sirven para recrear todo en otro proyecto de Supabase: SQL Editor → pegar y ejecutar cada uno en orden.
- Funciones públicas (las usa el tótem sin iniciar sesión): `registrar_partida(p jsonb)` (acepta `enviado_en` para corregir el reloj; errores `PT403` = tótem no registrado y `PT429` = límite por minuto, que el cliente trata como transitorios) y `top_del_dia(p_dificultad, p_limite, p_mi_id)` (devuelve `ref` opaca y `es_mia`, nunca el id).
- El juego usa un cliente de Supabase **sin sesión**; el panel usa otro con sesión (en memoria en el tótem, guardada en el navegador en `/crm`).
- Función de staff: `resumen_dia(p_dia)`. Responde con error `42501` si quien la llama no está en la lista de staff.
- El código del lado de la app está en `lib/crm/`.
