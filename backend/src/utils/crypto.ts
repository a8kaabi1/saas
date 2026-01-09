import crypto from 'crypto';

// Ed25519 signing utility for certificates
// In production, keys should be stored securely (e.g., HSM, vault)
// For now, we generate a key pair on startup or use environment variables

// Get or generate Ed25519 key pair
let privateKey: crypto.KeyObject;
let publicKey: crypto.KeyObject;

function initializeKeys(): void {
  // Check if keys are provided via environment
  if (process.env.CERTIFICATE_PRIVATE_KEY && process.env.CERTIFICATE_PUBLIC_KEY) {
    try {
      privateKey = crypto.createPrivateKey({
        key: Buffer.from(process.env.CERTIFICATE_PRIVATE_KEY, 'base64'),
        format: 'der',
        type: 'pkcs8',
      });
      publicKey = crypto.createPublicKey({
        key: Buffer.from(process.env.CERTIFICATE_PUBLIC_KEY, 'base64'),
        format: 'der',
        type: 'spki',
      });
      console.log('[Crypto] Loaded Ed25519 keys from environment');
      return;
    } catch (error) {
      console.warn('[Crypto] Failed to load keys from environment, generating new ones');
    }
  }

  // Generate new key pair (in production, should persist these)
  const { publicKey: pubKey, privateKey: privKey } = crypto.generateKeyPairSync('ed25519');
  privateKey = privKey;
  publicKey = pubKey;
  console.log('[Crypto] Generated new Ed25519 key pair');
}

// Initialize keys on module load
initializeKeys();

/**
 * Creates a digital signature for certificate data using Ed25519
 * @param certificateData Object containing certificate fields to sign
 * @returns Base64 encoded signature string
 */
export function signCertificate(certificateData: {
  certificateNumber: string;
  organizationId: string;
  auditId: string;
  certificationLevel: string;
  overallScore: number;
  issueDate: Date;
  expiryDate: Date;
}): string {
  // Create canonical representation of certificate data to sign
  const dataToSign = JSON.stringify({
    certificateNumber: certificateData.certificateNumber,
    organizationId: certificateData.organizationId,
    auditId: certificateData.auditId,
    certificationLevel: certificateData.certificationLevel,
    overallScore: certificateData.overallScore,
    issueDate: certificateData.issueDate.toISOString(),
    expiryDate: certificateData.expiryDate.toISOString(),
  }, Object.keys(certificateData).sort());

  const signature = crypto.sign(null, Buffer.from(dataToSign), privateKey);
  return signature.toString('base64');
}

/**
 * Verifies a certificate's digital signature
 * @param certificateData Object containing certificate fields that were signed
 * @param signature Base64 encoded signature to verify
 * @returns boolean indicating if signature is valid
 */
export function verifyCertificateSignature(
  certificateData: {
    certificateNumber: string;
    organizationId: string;
    auditId: string;
    certificationLevel: string;
    overallScore: number;
    issueDate: Date;
    expiryDate: Date;
  },
  signature: string
): boolean {
  try {
    // Create same canonical representation
    const dataToVerify = JSON.stringify({
      certificateNumber: certificateData.certificateNumber,
      organizationId: certificateData.organizationId,
      auditId: certificateData.auditId,
      certificationLevel: certificateData.certificationLevel,
      overallScore: certificateData.overallScore,
      issueDate: certificateData.issueDate.toISOString(),
      expiryDate: certificateData.expiryDate.toISOString(),
    }, Object.keys(certificateData).sort());

    const signatureBuffer = Buffer.from(signature, 'base64');
    return crypto.verify(null, Buffer.from(dataToVerify), publicKey, signatureBuffer);
  } catch (error) {
    console.error('[Crypto] Signature verification error:', error);
    return false;
  }
}

/**
 * Gets the public key in PEM format for certificate verification
 * @returns PEM encoded public key string
 */
export function getPublicKeyPem(): string {
  return publicKey.export({ format: 'pem', type: 'spki' }) as string;
}

/**
 * Gets the public key in Base64 encoded DER format (compact)
 * @returns Base64 encoded public key
 */
export function getPublicKeyBase64(): string {
  const derBuffer = publicKey.export({ format: 'der', type: 'spki' });
  return Buffer.from(derBuffer).toString('base64');
}
