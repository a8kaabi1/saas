import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
dotenv.config();

const prisma = new PrismaClient();

async function main() {
  const cert = await prisma.certificate.findFirst({
    include: { organization: true, audit: true }
  });

  if (cert) {
    console.log('Certificate found:');
    console.log(JSON.stringify({
      certificateNumber: cert.certificateNumber,
      organization: cert.organization.name,
      audit: cert.audit.name,
      status: cert.status,
      certificationLevel: cert.certificationLevel,
      overallScore: cert.overallScore
    }, null, 2));
  } else {
    console.log('No certificate found in database');
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
