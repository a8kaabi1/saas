import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from backend directory
dotenv.config({ path: path.join(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  // Get the first organization with a completed audit
  const audit = await prisma.audit.findFirst({
    where: { status: 'completed' },
    include: { organization: true }
  });

  if (!audit) {
    console.log('No completed audit found. Looking for any audit...');
    const anyAudit = await prisma.audit.findFirst({
      include: { organization: true }
    });

    if (!anyAudit) {
      console.error('No audits found in database');
      process.exit(1);
    }

    // Update this audit to completed
    await prisma.audit.update({
      where: { id: anyAudit.id },
      data: { status: 'completed', overallScore: 85 }
    });

    console.log(`Updated audit ${anyAudit.name} to completed`);

    // Create the certificate
    const cert = await createCertificate(anyAudit.id, anyAudit.organizationId);
    console.log(`Created certificate: ${cert.certificateNumber}`);
    return;
  }

  // Check if certificate already exists
  const existingCert = await prisma.certificate.findFirst({
    where: { auditId: audit.id }
  });

  if (existingCert) {
    console.log(`Certificate already exists: ${existingCert.certificateNumber}`);
    console.log(`Test URL: http://localhost:5173/verify-certificate/${existingCert.certificateNumber}`);
    return;
  }

  const cert = await createCertificate(audit.id, audit.organizationId);
  console.log(`Created certificate: ${cert.certificateNumber}`);
  console.log(`Test URL: http://localhost:5173/verify-certificate/${cert.certificateNumber}`);
}

async function createCertificate(auditId: string, organizationId: string) {
  const certNumber = `CERT-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  const issueDate = new Date();
  const expiryDate = new Date();
  expiryDate.setFullYear(expiryDate.getFullYear() + 1);

  return prisma.certificate.create({
    data: {
      certificateNumber: certNumber,
      auditId,
      organizationId,
      certificationLevel: 'gold',
      overallScore: 85,
      frameworks: ['EU AI Act', 'NIST AI RMF'],
      aiSystems: ['Test AI System'],
      issueDate,
      expiryDate,
      status: 'valid',
      isTrial: false,
    }
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
