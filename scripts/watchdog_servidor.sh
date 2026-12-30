#!/bin/bash
# Watchdog (Job 544512) - verifica y revive el servidor en modo produccion.
# Nota del entorno: la via de produccion real de este proyecto es el
# standalone (next start falla con output:standalone); bun run dev es
# el ultimo recurso segun la instruccion del job.
CHECK='curl -s --noproxy "*" -o /dev/null -w "%{http_code}" --max-time 5 http://127.0.0.1:3000/'
C=$(eval $CHECK)
if [ "$C" = "200" ]; then echo "servidor vivo (producción)"; exit 0; fi

# Intento 1 (según el job): bun run start
cd /home/z/my-project
setsid nohup bun run start >/tmp/wd_bun_start.log 2>&1 < /dev/null &
BPID=$!
for i in $(seq 1 20); do
  sleep 3
  C=$(eval $CHECK)
  [ "$C" = "200" ] && { echo "servidor reiniciado y vivo (producción)"; exit 0; }
  kill -0 $BPID 2>/dev/null || break
done

# Intento 2: modo produccion real del proyecto (standalone)
cd /home/z/my-project/.next/standalone
setsid env PORT=3000 HOSTNAME=0.0.0.0 nohup node server.js >> dev.log 2>&1 &
for i in $(seq 1 20); do
  sleep 3
  C=$(eval $CHECK)
  [ "$C" = "200" ] && { echo "servidor reiniciado y vivo (producción)"; exit 0; }
done

# Intento 3 (fallback del job): bun run dev
cd /home/z/my-project
setsid nohup bun run dev >/tmp/wd_bun_dev.log 2>&1 < /dev/null &
for i in $(seq 1 20); do
  sleep 3
  C=$(eval $CHECK)
  [ "$C" = "200" ] && { echo "servidor vivo (fallback dev)"; exit 0; }
done

echo "servidor CAÍDO"
