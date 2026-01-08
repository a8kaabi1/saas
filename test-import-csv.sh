#!/bin/bash

# Login and get token
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@testcompany.com","password":"TestPass123!"}' | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)

echo "Token obtained: ${TOKEN:0:20}..."

# Test 1: Import with duplicateMode=skip (default)
echo ""
echo "=== Test 1: Import with duplicateMode=skip ==="
curl -s -X POST "http://localhost:3001/api/ai-systems/import?duplicateMode=skip" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/Users/abdullaai/Documents/ASS/TrustAudit/test-ai-systems.csv"

echo ""
echo ""
echo "=== Listing AI Systems after skip import ==="
curl -s http://localhost:3001/api/ai-systems \
  -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; d=json.load(sys.stdin); print('AI Systems:', len(d['aiSystems'])); [print(f\"  - {s['name']}: {s.get('systemOwner','N/A')}\") for s in d['aiSystems']]"

# Test 2: Import again with duplicateMode=update to update IMPORT_DUP_TEST
echo ""
echo "=== Test 2: Import with duplicateMode=update ==="
curl -s -X POST "http://localhost:3001/api/ai-systems/import?duplicateMode=update" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/Users/abdullaai/Documents/ASS/TrustAudit/test-ai-systems.csv"

echo ""
echo ""
echo "=== Listing AI Systems after update import ==="
curl -s http://localhost:3001/api/ai-systems \
  -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; d=json.load(sys.stdin); print('AI Systems:', len(d['aiSystems'])); [print(f\"  - {s['name']}: {s.get('systemOwner','N/A')}, riskTier={s.get('riskTier','N/A')}\") for s in d['aiSystems']]"

# Test 3: Test duplicateMode=error
echo ""
echo "=== Test 3: Import with duplicateMode=error ==="
curl -s -X POST "http://localhost:3001/api/ai-systems/import?duplicateMode=error" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/Users/abdullaai/Documents/ASS/TrustAudit/test-ai-systems.csv"
