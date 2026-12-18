<#
.SYNOPSIS
  Despliega la API de inferencia en Google Cloud Run DENTRO DEL FREE TIER: 1 vCPU, 2 GiB,
  concurrencia 1, de 0 a 1 instancia. La imagen se construye en la nube con Cloud Build:
  no requiere Docker local.

.DESCRIPTION
  Resguardos de costo (el free tier es una cuota mensual, no un límite: lo que la exceda se
  cobra a la facturación vinculada):
  - Región us-central1: el free tier de Cloud Run incluye 1 GB de salida solo desde
    regiones de Norteamérica.
  - Máximo 1 instancia, escala a cero y CPU solo durante las peticiones.
  - Código fuente y registros de Cloud Build en un bucket REGIONAL de us-central1 (free tier
    de Cloud Storage: 5 GB en buckets regionales de EE. UU.), borrados a los 3 días.
  - Tras desplegar se eliminan las imágenes anteriores: Artifact Registry regala 0,5 GB y
    cada imagen con PyTorch CPU pesa unos 0,3 GB. Además, una política de limpieza conserva
    solo la última.
  - Alerta de presupuesto de USD 1 (avisa por correo; NO detiene el gasto).

  Requisitos: gcloud con sesión iniciada, proyecto con facturación vinculada y backend/.env
  con SUPABASE_URL, SUPABASE_JWKS_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY. El
  checkpoint debe estar en backend/weights/.

  La service role key va a Secret Manager (nunca en la imagen ni como variable en texto
  plano). Se lee de backend/.env sin mostrarla. Solo se crea o actualiza si el secreto no
  existe o con -ActualizarSecreto.

  El servicio es público (--allow-unauthenticated) porque la app llama con el JWT de
  Supabase, que la API valida en cada petición (401/403) antes de tocar datos.

.EXAMPLE
  .\deploy\cloudrun.ps1 -Proyecto roya-amarilla-app
#>
param(
  [Parameter(Mandatory = $true)][string]$Proyecto,
  [string]$Region = 'us-central1',
  [string]$Servicio = 'roya-trigo-api',
  [string]$Repositorio = 'roya',
  [string]$Secreto = 'supabase-service-role-key',
  [int]$MaxInstancias = 1,
  [int]$PresupuestoUsd = 1,
  [switch]$ActualizarSecreto,
  [switch]$SinPresupuesto
)

$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot

# gcloud recién instalado puede no estar en el PATH de la sesión actual.
$script:gcloud = (Get-Command gcloud -ErrorAction SilentlyContinue).Source
if (-not $script:gcloud) {
  $script:gcloud = Join-Path $env:LOCALAPPDATA 'Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'
}
if (-not (Test-Path $script:gcloud)) { throw 'gcloud no está instalado.' }

function Invoke-Gcloud {
  # gcloud escribe progreso en stderr; se evalúa solo el código de salida.
  & $script:gcloud @args
  if ($LASTEXITCODE -ne 0) { throw "gcloud $($args -join ' ') falló (código $LASTEXITCODE)" }
}

function Get-Gcloud {
  $salida = & $script:gcloud @args 2>$null
  if ($LASTEXITCODE -ne 0) { return $null }
  return ($salida | Out-String).Trim()
}

function Read-EnvValue([string]$Nombre) {
  $linea = Get-Content (Join-Path $backend '.env') | Where-Object { $_ -match "^$Nombre=" } | Select-Object -First 1
  if (-not $linea) { return '' }
  return ($linea -replace "^$Nombre=", '').Trim().Trim('"')
}

function Write-TempJson([string]$Contenido) {
  $tmp = [System.IO.Path]::GetTempFileName()
  [System.IO.File]::WriteAllText($tmp, $Contenido, (New-Object System.Text.UTF8Encoding($false)))
  return $tmp
}

# ---------------------------------------------------------------------------------------
# Comprobaciones previas: nada se crea si falta algo.
# ---------------------------------------------------------------------------------------
$checkpoint = Get-ChildItem (Join-Path $backend 'weights') -Filter *.pth | Select-Object -First 1
if (-not $checkpoint) { throw 'No hay checkpoint .pth en backend/weights/.' }
$supabaseUrl = Read-EnvValue 'SUPABASE_URL'
$jwksUrl = Read-EnvValue 'SUPABASE_JWKS_URL'
$anonKey = Read-EnvValue 'SUPABASE_ANON_KEY'
if (-not $supabaseUrl -or -not $jwksUrl -or -not $anonKey) {
  throw 'Faltan SUPABASE_URL, SUPABASE_JWKS_URL o SUPABASE_ANON_KEY en backend/.env.'
}

$facturacion = Get-Gcloud billing projects describe $Proyecto --format 'value(billingEnabled,billingAccountName)'
if (-not $facturacion -or -not $facturacion.StartsWith('True')) {
  throw "El proyecto $Proyecto no tiene facturación vinculada (Cloud Run la exige incluso en el free tier)."
}
$cuentaFacturacion = ($facturacion -split '\s+')[1] -replace '^billingAccounts/', ''

Write-Host "== Proyecto $Proyecto · región $Region · máx. $MaxInstancias instancia(s)"
Invoke-Gcloud config set project $Proyecto --quiet
Invoke-Gcloud services enable run.googleapis.com artifactregistry.googleapis.com `
  cloudbuild.googleapis.com secretmanager.googleapis.com storage.googleapis.com --quiet

# ---------------------------------------------------------------------------------------
# Alerta de presupuesto (avisa; no detiene el gasto).
# ---------------------------------------------------------------------------------------
if (-not $SinPresupuesto) {
  Write-Host "== Alerta de presupuesto: USD $PresupuestoUsd"
  Invoke-Gcloud services enable billingbudgets.googleapis.com --quiet
  $nombrePresupuesto = "roya-trigo-free-tier"
  $existentes = Get-Gcloud billing budgets list --billing-account $cuentaFacturacion --format 'value(displayName)'
  if (-not $existentes -or -not ($existentes -split "`n" | Where-Object { $_.Trim() -eq $nombrePresupuesto })) {
    Invoke-Gcloud billing budgets create --billing-account $cuentaFacturacion `
      --display-name $nombrePresupuesto --budget-amount "$($PresupuestoUsd)USD" `
      --filter-projects "projects/$Proyecto" `
      --threshold-rule percent=0.01 --threshold-rule percent=0.5 --threshold-rule percent=1.0 --quiet
  }
}

# ---------------------------------------------------------------------------------------
# Bucket regional (free tier) para el código fuente y los registros de Cloud Build.
# ---------------------------------------------------------------------------------------
$bucket = "gs://$Proyecto-build-$Region"
if (-not (Get-Gcloud storage buckets describe $bucket --format 'value(name)')) {
  Write-Host "== Bucket regional $bucket"
  Invoke-Gcloud storage buckets create $bucket --location $Region --default-storage-class STANDARD `
    --uniform-bucket-level-access --public-access-prevention --quiet
  $ciclo = Write-TempJson '{"rule":[{"action":{"type":"Delete"},"condition":{"age":3}}]}'
  try { Invoke-Gcloud storage buckets update $bucket "--lifecycle-file=$ciclo" --quiet }
  finally { Remove-Item $ciclo -Force -ErrorAction SilentlyContinue }
}

# ---------------------------------------------------------------------------------------
# Artifact Registry con limpieza automática (conserva solo la última imagen).
# ---------------------------------------------------------------------------------------
if (-not (Get-Gcloud artifacts repositories describe $Repositorio --location $Region --format 'value(name)')) {
  Write-Host '== Artifact Registry'
  Invoke-Gcloud artifacts repositories create $Repositorio --repository-format docker `
    --location $Region --description 'Imágenes de la API Roya Trigo' --quiet
}
$politica = Write-TempJson ('[{"name":"conservar-ultima","action":{"type":"Keep"},' +
  '"mostRecentVersions":{"keepCount":1}},' +
  '{"name":"borrar-resto","action":{"type":"Delete"},"condition":{"tagState":"ANY"}}]')
try {
  Invoke-Gcloud artifacts repositories set-cleanup-policies $Repositorio --location $Region `
    "--policy=$politica" --quiet
} finally { Remove-Item $politica -Force -ErrorAction SilentlyContinue }

# ---------------------------------------------------------------------------------------
# Secret Manager
# ---------------------------------------------------------------------------------------
Write-Host '== Secret Manager'
$existe = [bool](Get-Gcloud secrets describe $Secreto --format 'value(name)')
if (-not $existe -or $ActualizarSecreto) {
  $clave = Read-EnvValue 'SUPABASE_SERVICE_ROLE_KEY'
  if (-not $clave) { throw 'SUPABASE_SERVICE_ROLE_KEY está vacía en backend/.env.' }
  if (-not $existe) { Invoke-Gcloud secrets create $Secreto --replication-policy automatic --quiet }
  # Archivo temporal SIN salto de línea final (la tubería de PowerShell 5.1 agregaría CRLF y la
  # clave quedaría inválida); la clave no aparece en la línea de comandos y el archivo se borra.
  $tmp = [System.IO.Path]::GetTempFileName()
  try {
    [System.IO.File]::WriteAllText($tmp, $clave, (New-Object System.Text.UTF8Encoding($false)))
    Invoke-Gcloud secrets versions add $Secreto "--data-file=$tmp" --quiet
  } finally {
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    $clave = $null
  }
}
$numero = Get-Gcloud projects describe $Proyecto --format 'value(projectNumber)'
Invoke-Gcloud secrets add-iam-policy-binding $Secreto `
  --member "serviceAccount:$numero-compute@developer.gserviceaccount.com" `
  --role roles/secretmanager.secretAccessor --quiet *> $null

# ---------------------------------------------------------------------------------------
# Build en la nube y despliegue
# ---------------------------------------------------------------------------------------
$etiqueta = Get-Date -Format 'yyyyMMdd-HHmm'
$repoPath = "$Region-docker.pkg.dev/$Proyecto/$Repositorio/$Servicio"
$imagen = "$repoPath`:$etiqueta"
Write-Host "== Cloud Build: $imagen (PyTorch CPU: ~5-10 min; free tier: 2.500 min/mes)"
Invoke-Gcloud builds submit $backend --tag $imagen --timeout 1800s `
  --gcs-source-staging-dir "$bucket/source" --gcs-log-dir "$bucket/logs" --quiet

Write-Host '== Cloud Run'
# La anon key es pública (no va a Secret Manager): el dictamen y la prescripción llaman a las RPC
# con ella y el JWT del usuario, para que Postgres vuelva a validar.
$envVars = "SUPABASE_URL=$supabaseUrl,SUPABASE_JWKS_URL=$jwksUrl,SUPABASE_ANON_KEY=$anonKey,SUPABASE_JWT_AUDIENCE=authenticated,STORAGE_BUCKET=evidencias-campo"
Invoke-Gcloud run deploy $Servicio --image $imagen --region $Region `
  --cpu 1 --memory 2Gi --concurrency 1 --min-instances 0 --max-instances $MaxInstancias `
  --cpu-throttling --cpu-boost --timeout 60 --allow-unauthenticated `
  --set-env-vars $envVars --set-secrets "SUPABASE_SERVICE_ROLE_KEY=$Secreto`:latest" `
  --startup-probe 'httpGet.path=/health,initialDelaySeconds=5,periodSeconds=5,failureThreshold=24' --quiet

# Solo queda la imagen desplegada: las anteriores consumirían la cuota gratuita de 0,5 GB.
$desplegada = Get-Gcloud artifacts docker images describe $imagen --format 'value(image_summary.digest)'
$todas = Get-Gcloud artifacts docker images list $repoPath --format 'value(version)'
if ($desplegada -and $todas) {
  foreach ($digest in ($todas -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -ne $desplegada })) {
    Write-Host "== Borrando imagen anterior $digest"
    Invoke-Gcloud artifacts docker images delete "$repoPath@$digest" --delete-tags --quiet
  }
}
$tamano = Get-Gcloud artifacts repositories describe $Repositorio --location $Region --format 'value(sizeBytes)'
if ($tamano) {
  $gb = [math]::Round([double]$tamano / 1GB, 2)
  Write-Host "== Artifact Registry: $gb GB (free tier: 0,5 GB)"
  if ($gb -gt 0.5) { Write-Warning 'El repositorio supera los 0,5 GB gratuitos: revisar imágenes.' }
}

$url = Get-Gcloud run services describe $Servicio --region $Region --format 'value(status.url)'
Write-Host "== Servicio: $url"
$salud = Invoke-RestMethod "$url/health" -TimeoutSec 120
Write-Host ("== /health: model_loaded={0} checkpoint={1}" -f $salud.model_loaded, $salud.checkpoint_version)
Write-Host "Para la build de release: EXPO_PUBLIC_INFERENCE_API_URL=$url en mobile/.env.production"
