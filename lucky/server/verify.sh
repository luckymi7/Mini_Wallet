#!/usr/bin/env bash
# End-to-end verification of all mission requirements against the running API (:4000)
set -e
BASE=http://localhost:4000/api
jqget() { python3 -c "import sys,json;print(json.load(sys.stdin)$1)"; }

ts=$(date +%s)
A="carol_$ts@test.com"
B="dave_$ts@test.com"

echo "===== 1. REGISTER (creates unique wallet) ====="
TA=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"Carol\",\"email\":\"$A\",\"password\":\"secret1\",\"currency\":\"USD\"}" | jqget "['token']")
TB=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"Dave\",\"email\":\"$B\",\"password\":\"secret1\",\"currency\":\"EUR\"}" | jqget "['token']")
echo "Carol token: ${TA:0:12}...  Dave token: ${TB:0:12}..."

echo "===== 1. LOGIN + GET /me ====="
curl -s $BASE/auth/me -H "Authorization: Bearer $TA"; echo

echo "===== 2. BALANCE (empty wallet) ====="
curl -s $BASE/wallet/balance -H "Authorization: Bearer $TA"; echo

echo "===== 3 + F1. DEPOSIT 1000 EUR into USD wallet (multi-currency convert) ====="
curl -s -X POST $BASE/wallet/deposit -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' \
  -d '{"amount":1000,"currency":"EUR"}'; echo

echo "===== 3. WITHDRAW 200 USD ====="
curl -s -X POST $BASE/wallet/withdraw -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' \
  -d '{"amount":200}'; echo

echo "===== 3. TRANSFER 100 USD to Dave (EUR wallet) ====="
curl -s -X POST $BASE/wallet/transfer -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' \
  -d "{\"toEmail\":\"$B\",\"amount\":100}"; echo
echo "Dave balance after receiving:"
curl -s $BASE/wallet/balance -H "Authorization: Bearer $TB"; echo

echo "===== 4. TRANSACTION HISTORY (Carol) ====="
curl -s $BASE/wallet/transactions -H "Authorization: Bearer $TA"; echo

echo "===== F2. FRAUD: daily limit ($10,000) — deposit big, then over-withdraw ====="
curl -s -X POST $BASE/wallet/deposit  -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' -d '{"amount":20000}' >/dev/null
echo "Withdraw 11000 (should be BLOCKED by daily limit):"
curl -s -X POST $BASE/wallet/withdraw -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' -d '{"amount":11000}'; echo

echo "===== F2. FRAUD: suspicious velocity (many high-value debits fast) ====="
# fresh user to avoid daily-limit interfering
C="erin_$ts@test.com"
TC=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"Erin\",\"email\":\"$C\",\"password\":\"secret1\",\"currency\":\"USD\"}" | jqget "['token']")
curl -s -X POST $BASE/wallet/deposit -H "Authorization: Bearer $TC" -H 'Content-Type: application/json' -d '{"amount":9000}' >/dev/null
for i in 1 2 3 4; do
  echo -n "high-value withdraw #$i: "
  curl -s -X POST $BASE/wallet/withdraw -H "Authorization: Bearer $TC" -H 'Content-Type: application/json' -d '{"amount":1500}'; echo
done

echo "===== F3. RATE LIMITING (fire 65 requests, expect some 429) ====="
codes=$(for i in $(seq 1 65); do
  curl -s -o /dev/null -w "%{http_code}\n" $BASE/wallet/balance -H "Authorization: Bearer $TB"
done)
echo "200 responses: $(echo "$codes" | grep -c 200)"
echo "429 responses: $(echo "$codes" | grep -c 429)"

echo "===== DONE ====="
