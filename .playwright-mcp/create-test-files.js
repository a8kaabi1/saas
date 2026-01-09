const fs = require('fs');

// Create a 15MB file (larger than 10MB limit)
fs.writeFileSync('/Users/abdullaai/Documents/ASS/TrustAudit/.playwright-mcp/large_file.pdf', Buffer.alloc(15 * 1024 * 1024));
console.log('Created large_file.pdf (15MB)');

// Create an unsupported file type
fs.writeFileSync('/Users/abdullaai/Documents/ASS/TrustAudit/.playwright-mcp/test.exe', 'test content');
console.log('Created test.exe (unsupported type)');
