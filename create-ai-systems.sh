#!/bin/bash

TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI5ODQ3ZjczNy03NGY3LTRkOTMtYmNjZi01ZGM3ODdiMTQxMmEiLCJvcmdhbml6YXRpb25JZCI6IjVkODZhY2I1LWZhMjQtNDY2ZC04NWYxLTJmMTkxNDYzMWZhYiIsInJvbGUiOiJvcmdfYWRtaW4iLCJpYXQiOjE3Njc5NjM5NzksImV4cCI6MTc2Nzk2NDg3OX0.ibYcyTA7rBN2osMA75hj4_41LEREYCLEqkkTPRgxQt4"

for i in {1..12}; do
  echo "Creating AI System $i..."
  curl -s -X POST http://localhost:3001/api/ai-systems \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"name\":\"AI System $i\",\"description\":\"Test AI system number $i for pagination testing\",\"deploymentStage\":\"production\",\"environment\":\"cloud\",\"riskTier\":\"medium\"}"
  echo ""
done

echo "Done creating 12 AI systems"
