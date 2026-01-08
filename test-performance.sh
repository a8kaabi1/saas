#!/bin/bash

# Login and get token
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@testcompany.com","password":"TestPass123!"}' | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)

echo "Token obtained: ${TOKEN:0:20}..."

# Import 100 AI Systems
echo ""
echo "=== Importing 97 AI Systems ==="
curl -s -X POST "http://localhost:3001/api/ai-systems/import?duplicateMode=skip" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/Users/abdullaai/Documents/ASS/TrustAudit/test-100-systems.csv"

# Verify count
echo ""
echo ""
echo "=== Verifying AI Systems count ==="
curl -s http://localhost:3001/api/ai-systems \
  -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; d=json.load(sys.stdin); print('Total AI Systems:', len(d['aiSystems']))"

# Measure API load time
echo ""
echo "=== Measuring API response time ==="
START=$(date +%s%3N)
curl -s -o /dev/null http://localhost:3001/api/ai-systems -H "Authorization: Bearer $TOKEN"
END=$(date +%s%3N)
ELAPSED=$((END - START))
echo "API response time: ${ELAPSED}ms"

if [ "$ELAPSED" -lt 3000 ]; then
  echo "PASS: API responds under 3 seconds (${ELAPSED}ms)"
else
  echo "FAIL: API took longer than 3 seconds (${ELAPSED}ms)"
fi
