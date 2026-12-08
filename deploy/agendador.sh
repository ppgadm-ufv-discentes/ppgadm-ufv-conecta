#!/bin/sh
# Agendador para instalação com Docker Compose (servidor próprio).
#  - a cada 15 min: /api/cron/tick (o portal decide se há horário de busca pendente)
#  - segundas-feiras após 7h: boletim semanal; dia 1º após 7h: boletim mensal
#  - diariamente após 3h: backup criptografado do PostgreSQL em /backups (mantém 30 dias)
# Horários em Brasília (UTC-3, sem horário de verão).
set -u
APP_URL="${APP_URL:-http://app:3000}"
STATE=/backups/.agendador
mkdir -p "$STATE"
export TZ='<-03>3'

if ! command -v openssl >/dev/null 2>&1; then
  apk add --no-cache openssl >/dev/null 2>&1 || echo "[agendador] aviso: openssl indisponível; backups desativados"
fi

call() {
  wget -q -O - -T 330 --header "Authorization: Bearer ${CRON_SECRET}" "${APP_URL}$1" || echo "[agendador] falha ao chamar $1"
  echo
}

once_per_day() { # $1 = nome da tarefa; retorna 0 se ainda não rodou hoje
  today=$(date +%Y-%m-%d)
  [ "$(cat "$STATE/$1" 2>/dev/null)" = "$today" ] && return 1
  echo "$today" > "$STATE/$1"
  return 0
}

backup() {
  if [ -z "${BACKUP_PASSPHRASE:-}" ] || ! command -v openssl >/dev/null 2>&1; then
    echo "[agendador] backup ignorado: defina BACKUP_PASSPHRASE (backups nunca são gravados sem criptografia)"
    return
  fi
  f="/backups/ppgadm-$(date +%Y-%m-%d).dump.enc"
  if pg_dump -h db -U ppgadm -d ppgadm -Fc | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$f"; then
    chmod 600 "$f"
    echo "[agendador] backup gravado: $f"
  else
    rm -f "$f"
    echo "[agendador] falha no backup"
  fi
  find /backups -name 'ppgadm-*.dump.enc' -mtime +30 -delete
}

echo "[agendador] iniciado; portal em $APP_URL"
sleep 60
while true; do
  call /api/cron/tick
  hour=$(date +%H)
  if [ "$hour" -ge 7 ]; then
    [ "$(date +%u)" = "1" ] && once_per_day boletim-semanal && call "/api/cron/boletim?periodo=semanal"
    [ "$(date +%d)" = "01" ] && once_per_day boletim-mensal && call "/api/cron/boletim?periodo=mensal"
  fi
  if [ "$hour" -ge 3 ] && once_per_day backup; then backup; fi
  sleep 900
done
