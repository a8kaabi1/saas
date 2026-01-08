#!/bin/bash

# Login and get token
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@testcompany.com","password":"TestPass123!"}' | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)

echo "Token obtained: ${TOKEN:0:20}..."

# Create AI System with name IMPORT_DUP_TEST
echo ""
echo "=== Creating AI System IMPORT_DUP_TEST ==="
curl -s -X POST http://localhost:3001/api/ai-systems \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"IMPORT_DUP_TEST","description":"Test system for duplicate import testing","riskTier":"medium"}'

echo ""
echo ""
echo "=== Listing AI Systems ==="
curl -s http://localhost:3001/api/ai-systems \
  -H "Authorization: Bearer $TOKEN"
