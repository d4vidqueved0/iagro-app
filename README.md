# IAgro — Registro fitosanitario y alerta preventiva de roya amarilla en trigo

Aplicación móvil **offline-first** para Android que registra predios (con límite y subparcelas
de cultivo), observaciones de campo con fotografías georreferenciadas, tratamientos y clima.
Incluye clasificación visual **orientativa** de 5 enfermedades foliares del trigo
(EfficientNetB0 en CPU), validación por un agrónomo asignado, prescripción restringida al
catálogo SAG vigente y alertas preventivas de roya amarilla.

> Las predicciones del modelo de IA **son orientativas y no constituyen diagnóstico
> agronómico**: toda observación requiere validación profesional.

**Manual de usuario:** [docs/IAgro_Manual_Usuario.pdf](docs/IAgro_Manual_Usuario.pdf)
(perfiles Agricultor y Agrónomo, versión 1.0.0).

## Arquitectura

```text
App Android (React Native + Expo, SQLite cifrada con SQLCipher)
   │  HTTPS
   ├──► Supabase (PostgreSQL + PostGIS, Auth, Storage privado, RLS, Realtime)
   └──► API FastAPI de inferencia (PyTorch CPU, EfficientNetB0) ──► Supabase
        en Google Cloud Run (producción) o en Render (opción gratuita)
```

| Carpeta | Contenido |
|---|---|
| `mobile/` | App React Native 0.88 + Expo SDK 58 (TypeScript, Expo Router, NativeWind, MapLibre) |
| `backend/` | API FastAPI + inferencia PyTorch CPU, checkpoint del modelo en `weights/` y scripts de despliegue en `deploy/` (Cloud Run y Hugging Face) |
| `supabase/` | `config.toml`, migraciones SQL, semilla del catálogo SAG, plantilla de correo y `snippets/` de administración |
| `docs/` | Manual de usuario |

## 1. Instalación

### Requisitos

| Herramienta | Versión |
|---|---|
| Node.js | `22.13.x` (ver `.nvmrc`) |
| Python | `3.12` |
| JDK | 17 |
| Android SDK | con `adb` en el `PATH` (Android Studio) |
| Docker Desktop | solo para levantar Supabase en local |
| Google Cloud SDK (`gcloud`) | solo para desplegar el backend en Cloud Run |
| Cuentas en Render y Hugging Face | solo para desplegar el backend con la opción gratuita |
| Dispositivo | Android 7.0 o superior (API 24); objetivo de gama de entrada con 4 GB de RAM |

La app usa SQLCipher, por lo que **no funciona en Expo Go**: se ejecuta siempre como
*Development Build* o como APK.

Los comandos están escritos para PowerShell en Windows y se ejecutan desde la raíz del
repositorio.

```powershell
git clone <url-de-este-repositorio> C:\dev\iagro
cd C:\dev\iagro
```

> En Windows, clona en una ruta corta (como la del ejemplo): la compilación nativa de Android
> falla con rutas largas.

### Dependencias del backend

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt -r requirements-ml.txt
cd ..
```

### Dependencias de la app

```powershell
cd mobile
npm install        # también aplica los parches de mobile/patches/
cd ..
```

### Checkpoint del modelo

El checkpoint ya viene en el repositorio: `backend/weights/efficientnetb0_mejor.pth`
(versión `effb0-2026-11-11-e11`). Para comprobar que llegó completo:

```powershell
(Get-FileHash backend\weights\efficientnetb0_mejor.pth -Algorithm SHA256).Hash.ToLower()
# debe dar 73974143446ac5c7d3a898a72b19761aea0bf720433729f81f479413eb33c199
```

## 2. Configuración

### 2.1 Base de datos (Supabase)

Cada instalación usa **su propio proyecto** de Supabase: el repositorio no trae URL ni llaves
de ningún proyecto existente.

**Proyecto en la nube (para publicar la app):**

1. Crea un proyecto en [supabase.com](https://supabase.com) (el plan gratuito alcanza) y
   guarda la contraseña de la base de datos. El *ref* del proyecto es el subdominio de su URL,
   `https://<ref>.supabase.co`.
2. Aplica las migraciones (PostGIS, tablas, RLS, el bucket privado `evidencias-campo` y
   Realtime) y carga el catálogo SAG:

   ```powershell
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push --remote --yes      # pide la contraseña de la base de datos
   npx supabase db query --remote --yes -f supabase/seed/seed_sag_trigo.sql
   ```

3. Configura Auth en el panel (*Authentication*):
   - **Email Templates → Reset Password:** el cuerpo debe incluir `{{ .Token }}`, porque la
     app recupera la contraseña con un código de 6 dígitos. Puedes usar como base
     `supabase/templates/recovery.html`.
   - **SMTP propio** (*Settings → SMTP*, por ejemplo Brevo o SendGrid): el correo incluido en
     Supabase admite muy pocos envíos por hora y solo sirve para pruebas.
   - **Confirmar correo** (*Sign In / Providers → Email → Confirm email*): la app funciona con
     esta opción activada o desactivada.
4. Copia las llaves (*Project Settings → API Keys*):
   - la llave pública `anon` (o `sb_publishable_…`), para la app y el backend;
   - la llave **`service_role`** de la pestaña *Legacy API Keys*, **solo** para el backend.
     Las llaves nuevas `sb_secret_…` no sirven, porque el backend la envía como
     `Authorization: Bearer`.

**Supabase en local (con Docker), para desarrollo:**

```powershell
npx supabase start      # levanta Postgres, Auth, Storage y Studio; imprime la URL y las llaves
npx supabase db reset   # aplica las migraciones y la semilla SAG
```

Anota la `API URL` (`http://127.0.0.1:54321`), la `anon key` y la `service_role key` (se
pueden volver a ver con `npx supabase status`). Los correos locales, como el código de
recuperación de contraseña, se leen en Mailpit: `http://127.0.0.1:54324`.

### 2.2 Variables del backend (`backend/.env`)

```powershell
Copy-Item backend\.env.example backend\.env
```

| Variable | Valor |
|---|---|
| `SUPABASE_URL` | `https://<ref>.supabase.co` (local: `http://127.0.0.1:54321`) |
| `SUPABASE_JWKS_URL` | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` (local: `http://127.0.0.1:54321/auth/v1/.well-known/jwks.json`). Sin ella, la API responde «Token inválido» a todo usuario. |
| `SUPABASE_JWT_SECRET` | Solo si el proyecto aún firma los tokens con HS256 |
| `SUPABASE_JWT_AUDIENCE` | `authenticated` |
| `SUPABASE_SERVICE_ROLE_KEY` | Llave `service_role`. Solo backend: nunca en la app |
| `SUPABASE_ANON_KEY` | Llave pública; la necesitan el dictamen y la prescripción |
| `STORAGE_BUCKET` | `evidencias-campo` |
| `MODEL_CHECKPOINT_PATH`, `CHECKPOINT_VERSION`, `CHECKPOINT_SHA256` | Ya vienen completas en la plantilla |
| `MODEL_REQUIRED` | `true` en producción: así la API no arranca sin el modelo |

### 2.3 Variables de la app (`mobile/.env` y `mobile/.env.production`)

```powershell
Copy-Item mobile\.env.example mobile\.env                         # desarrollo
Copy-Item mobile\.env.production.example mobile\.env.production   # APK de release
```

| Variable | Valor |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Llave pública (`anon`) |
| `EXPO_PUBLIC_INFERENCE_API_URL` | URL del backend. En el APK de release debe ser `https` (la de Cloud Run o la de Render) |
| `EXPO_PUBLIC_PERMITIR_RED_LOCAL` | Vacía. Solo para un APK de prueba contra un backend en la red local |

La app y el backend deben apuntar siempre al **mismo** proyecto Supabase. **Nunca subas los
archivos `.env` reales** (Git ya los ignora).

## 3. Ejecución

### 3.1 Backend en local

```powershell
cd backend
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Comprueba `http://localhost:8000/health`: debe responder `"model_loaded": true` con la
versión del checkpoint. La documentación OpenAPI queda en `http://localhost:8000/docs`.

### 3.2 Backend en producción (Google Cloud Run)

`backend/deploy/cloudrun.ps1` despliega la API con 1 vCPU, 2 GiB de RAM y concurrencia 1,
escalando desde 0 instancias. La imagen se construye en la nube con Cloud Build (no requiere
Docker local) e incluye el checkpoint.

Requisitos: un proyecto de Google Cloud **con facturación vinculada**, `gcloud` con sesión
iniciada (`gcloud auth login`) y `backend/.env` completo.

```powershell
cd backend
.\deploy\cloudrun.ps1 -Proyecto <id-del-proyecto-gcp>
```

El script habilita las APIs necesarias, crea el repositorio de Artifact Registry, guarda la
llave `service_role` en Secret Manager, despliega, comprueba `/health` y crea una alerta de
presupuesto. Parámetros opcionales: `-Region`, `-Servicio`, `-MaxInstancias` y
`-PresupuestoUsd`. La URL que entrega al final va en `EXPO_PUBLIC_INFERENCE_API_URL`.

### 3.3 Backend gratuito (Render + Hugging Face)

Sirve para publicar el backend sin costo y sin tarjeta de crédito. Se combinan dos servicios:

- **Render** ejecuta la API como *web service* Docker gratuito (512 MB de RAM, 0,1 CPU),
  construido desde tu repositorio de GitHub. El consumo medido de la API es de unos 310 MB.
- **Hugging Face** guarda el checkpoint en un **repositorio de modelo privado**. La API lo
  descarga al arrancar con un token de solo lectura, con la revisión fijada y verificando el
  SHA-256.

> Como este repositorio ya trae el checkpoint, la imagen que construye Render lo incluye y la
> API no descarga nada: en ese caso puedes saltarte los pasos 1 y 2 y las variables `HF_*`.
> Hugging Face hace falta si quitas el `.pth` de tu repositorio (por ejemplo, para que el
> modelo no quede público).

1. **Subir el checkpoint a Hugging Face** (una vez, y de nuevo solo si cambias el modelo).
   Inicia sesión con un token de **escritura** y ejecuta el script, que crea el repositorio
   privado `roya-trigo-modelo` en tu usuario:

   ```powershell
   cd backend
   .venv\Scripts\hf auth login
   .venv\Scripts\python deploy\hfspace.py --solo-modelo
   ```

   Al terminar imprime los valores de `HF_MODEL_REPO` y `HF_MODEL_REVISION`.
2. **Crear un token de lectura** en huggingface.co (*Settings → Access Tokens →
   Fine-grained*), con permiso solo de lectura sobre ese repositorio.
3. **Crear el servicio en Render:** *New → Web Service* desde tu repositorio de GitHub, rama
   `main`, runtime **Docker**, *Root Directory* `backend`, instancia **Free** y *Health Check
   Path* `/health`.
4. **Configurar las variables del servicio en Render** (*Environment*):

   | Variable | Valor |
   |---|---|
   | `SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `SUPABASE_JWKS_URL` | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` |
   | `SUPABASE_JWT_AUDIENCE` | `authenticated` |
   | `SUPABASE_ANON_KEY` | Llave pública |
   | `STORAGE_BUCKET` | `evidencias-campo` |
   | `HF_MODEL_REPO`, `HF_MODEL_REVISION` | Los que imprimió el paso 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | **Secreto:** llave `service_role` |
   | `HF_TOKEN` | **Secreto:** el token de lectura del paso 2 |

5. Cuando termine el primer despliegue, abre `https://<tu-servicio>.onrender.com/health`:
   debe responder `"model_loaded": true`. Esa URL va en `EXPO_PUBLIC_INFERENCE_API_URL`.

Cada push a `main` vuelve a desplegar el servicio. El plan gratuito lo **duerme tras 15 minutos
sin tráfico** y la siguiente petición tarda alrededor de un minuto en despertarlo. La app lo
despierta por adelantado con `GET /health` y espera hasta 90 s cada clasificación, dictamen o
prescripción, así que el usuario solo ve el mensaje «El servidor se está activando…».

### 3.4 App en desarrollo (teléfono por USB)

```powershell
cd mobile
npx expo prebuild -p android
npx expo run:android      # compila e instala el Development Build y abre Metro
```

Con Supabase y el backend en el PC, en `mobile/.env` usa `http://127.0.0.1:54321` y
`http://localhost:8000`, y redirige los puertos al teléfono (repetirlo cada vez que se
reconecta):

```powershell
adb reverse tcp:54321 tcp:54321   # Supabase local
adb reverse tcp:8000 tcp:8000     # backend local
```

Para volver a abrir la app después, basta con `npm start`.

### 3.5 APK de release (sin PC ni Metro)

1. Completa `mobile/.env.production` con tu proyecto Supabase y la URL `https` de Cloud Run o de Render.
   En release, la app rechaza `http`, `localhost` e IP privadas.
2. Compila con esas variables cargadas en el entorno:

   ```powershell
   cd mobile
   Get-Content .env.production | Where-Object { $_ -match '^[A-Z_]+=' } | ForEach-Object { $k, $v = $_ -split '=', 2; Set-Item "env:$k" $v }
   $env:NODE_ENV = 'production'
   npx expo prebuild -p android --clean
   cd android; .\gradlew.bat app:assembleRelease -Pandroid.enableMinifyInReleaseBuilds=false
   ```

   El APK queda en `mobile/android/app/build/outputs/apk/release/app-release.apk`. Para
   instalarlo directo en el teléfono conectado: `npm run android:release`.

> El APK se firma con la clave de debug y sirve para pruebas. Para distribuirlo en una tienda
> hace falta un keystore propio.

### 3.6 Cuentas y roles

1. Regístrate desde la app: toda cuenta nueva es `agricultor`.
2. Asigna el primer administrador ejecutando `supabase/snippets/asignar_admin.sql` (cambia el
   correo) en el SQL Editor de Supabase.
3. Quien sea agrónomo solicita el perfil desde *Cuenta*; el administrador lo aprueba en
   *Cuenta → Solicitudes de agrónomos* (alternativa manual:
   `supabase/snippets/aprobar_agronomo.sql`). El agrónomo no tiene predios propios.
4. El agricultor invita a su agrónomo por correo desde la ficha del predio, y el agrónomo
   acepta la invitación en *Cuenta → Invitaciones de predios*.

El uso diario de la app está descrito en el [manual de usuario](docs/IAgro_Manual_Usuario.pdf).
