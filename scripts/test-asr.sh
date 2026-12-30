#!/bin/bash
# Prueba de extremo a extremo del endpoint /api/asr con audio TTS en español.
# Uso: bash scripts/test-asr.sh
set -e
WAV="${1:-scripts/tmp/voz-test.wav}"
B64=$(base64 -w 0 "$WAV")
PAYLOAD="scripts/tmp/asr-payload.json"
printf '{"audio":"data:audio/wav;base64,%s","durationSec":8}' "$B64" > "$PAYLOAD"
echo "Enviando audio ($(stat -c%s "$WAV") bytes) a /api/asr …"
START=$(date +%s%N)
RESP=$(curl -s -X POST http://localhost:3000/api/asr \
  -H 'Content-Type: application/json' \
  --data-binary @"$PAYLOAD" \
  --max-time 60)
END=$(date +%s%N)
echo "Tiempo: $(( (END - START) / 1000000 )) ms"
echo "Respuesta: $RESP"
