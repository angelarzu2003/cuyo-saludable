#!/usr/bin/env bash
# Pruebas de regresión en Android: vuelve a ejecutar sobre el APK final las demostraciones de cada entrega
# (v2.0 integración, v2.1 geolocalización, v2.2 sensores, v2.3 reglas de contexto) y registra si cada una termina bien.
#
# Uso: E2E=<carpeta con node_modules de playwright-core> SERIAL=emulator-5554 bash regresion-android.sh <salida> [demo...]
# Requisitos: el emulador indicado encendido con el APK instalado, la API de prueba en :8099 (ver pruebas-api.py).
set -u
OUT="$1"
shift
# Rutas al estilo de Windows (C:/...): Python y Node de Windows no entienden /c/...
REPO="$(cd "$(dirname "$0")/../.." && pwd -W)"
ADB="${ADB:-D:/Android/platform-tools/adb.exe}"
export ADB ANDROID_SERIAL="$SERIAL" API_URL="${API_URL:-http://10.0.2.2:8099/proyecto/api}" MSYS_NO_PATHCONV=1
# Una demo que se queda colgada no debe detener la regresión completa
LIMIT_S="${LIMIT_S:-480}"
mkdir -p "$OUT"
LOG="$OUT/regresion.log"
touch "$LOG"

run() {
  local name="$1" script="$2" prepare="$3"
  # Protección: no se sigue si el disco C: está casi lleno
  local free_mb
  free_mb=$(df -m /c | awk 'NR==2 {print $4}')
  if [ "$free_mb" -lt 2048 ]; then
    echo "OMITIDA  $name (solo ${free_mb} MB libres en C:)" | tee -a "$LOG"
    return
  fi
  # Base de prueba limpia (y, para la v2.0, Pelusa con historial: su demo dibuja la gráfica de puntajes).
  # Se prepara desde la PC (127.0.0.1): API_URL apunta a 10.0.2.2, que solo existe dentro del emulador
  API_URL=http://127.0.0.1:8099/proyecto/api python "$REPO/docs/auditoria/pruebas-api.py" --preparar $prepare > "$OUT/$name-base.txt" 2>&1 || {
    echo "FALLA    $name  (no se pudo preparar la base; ver $name-base.txt)" | tee -a "$LOG"
    return
  }
  rm -rf "${OUT:?}/$name"
  cp "$REPO/$script" "$E2E/"
  local start=$SECONDS
  (cd "$E2E" && timeout "$LIMIT_S" node "$(basename "$script")" "$OUT/$name" > "$OUT/$name.txt" 2>&1)
  local code=$? shots
  shots=$(find "$OUT/$name" -name '*.png' ! -name '*error*' 2>/dev/null | wc -l)
  if [ $code -eq 0 ] && ! find "$OUT/$name" -name '*error*.png' | grep -q .; then
    echo "PASA     $name  ($shots capturas, $((SECONDS - start)) s)" | tee -a "$LOG"
  elif [ $code -eq 124 ]; then
    echo "FALLA    $name  (no terminó en $LIMIT_S s; ver $name.txt)" | tee -a "$LOG"
  else
    echo "FALLA    $name  (código $code; ver $name.txt)" | tee -a "$LOG"
  fi
}

DEMOS=("$@")
want_demo() { [ ${#DEMOS[@]} -eq 0 ] || [[ " ${DEMOS[*]} " == *" $1 "* ]]; }

want_demo v2-integracion && run v2-integracion docs/v2/generar-demo-android.mjs --historial
want_demo v2.1-geolocalizacion && run v2.1-geolocalizacion docs/geolocalizacion/generar-demo-geolocalizacion.mjs ""
want_demo v2.2-sensores && run v2.2-sensores docs/sensores/generar-demo-sensores.mjs ""
want_demo v2.3-reglas-de-contexto && run v2.3-reglas-de-contexto docs/reglas/generar-demo-reglas.mjs ""
echo "Espacio libre en C: al terminar: $(df -h /c | awk 'NR==2 {print $4}')" | tee -a "$LOG"
