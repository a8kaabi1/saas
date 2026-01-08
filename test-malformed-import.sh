#!/bin/bash

# Login and get token
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@testcompany.com","password":"TestPass123!"}' | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)

echo "Token obtained: ${TOKEN:0:20}..."

# Count existing AI systems before
echo ""
echo "=== AI Systems before import ==="
BEFORE=$(curl -s http://localhost:3001/api/ai-systems \
  -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d['aiSystems']))")
echo "Count: $BEFORE"

# Test: Import malformed CSV (missing name column)
echo ""
echo "=== Importing malformed CSV (missing 'name' column) ==="
curl -s -X POST "http://localhost:3001/api/ai-systems/import?duplicateMode=skip" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/Users/abdullaai/Documents/ASS/TrustAudit/test-malformed.csv"

# Count existing AI systems after
echo ""
echo ""
echo "=== AI Systems after import attempt ==="
AFTER=$(curl -s http://localhost:3001/api/ai-systems \
  -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d['aiSystems']))")
echo "Count: $AFTER"

if [ "$BEFORE" == "$AFTER" ]; then
  echo ""
  echo "SUCCESS: No partial import occurred (count unchanged: $BEFORE -> $AFTER)"
else
  echo ""
  echo "FAILURE: Import should not have added any records (count changed: $BEFORE -> $AFTER)"
fi
