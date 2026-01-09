import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Shield, CheckCircle, XCircle, AlertTriangle, Calendar, Building2, FileText, Award, Search } from 'lucide-react';

interface CertificateVerification {
  valid: boolean;
  status: 'valid' | 'expired' | 'revoked';
  statusMessage: string;
  certificate: {
    certificateNumber: string;
    organizationName: string;
    auditName: string;
    certificationLevel: string;
    overallScore: number;
    frameworks: string[];
    aiSystems: string[];
    issueDate: string;
    expiryDate: string;
    isTrial: boolean;
  };
}

export function VerifyCertificate() {
  const { certNumber } = useParams<{ certNumber?: string }>();
  const [certificateNumber, setCertificateNumber] = useState(certNumber || '');
  const [verification, setVerification] = useState<CertificateVerification | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (certNumber) {
      verifyCertificate(certNumber);
    }
  }, [certNumber]);

  const verifyCertificate = async (certNum: string) => {
    if (!certNum.trim()) {
      setError('Please enter a certificate number');
      return;
    }

    setLoading(true);
    setError(null);
    setSearched(true);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:3001'}/api/public/verify-certificate/${encodeURIComponent(certNum.trim())}`);
      const data = await response.json();

      if (response.ok) {
        setVerification(data);
      } else {
        setVerification(null);
        setError(data.message || 'Certificate not found');
      }
    } catch (err) {
      setVerification(null);
      setError('Failed to verify certificate. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyCertificate(certificateNumber);
  };

  const getStatusIcon = () => {
    if (!verification) return null;

    switch (verification.status) {
      case 'valid':
        return <CheckCircle className="h-16 w-16 text-green-500" />;
      case 'expired':
        return <AlertTriangle className="h-16 w-16 text-yellow-500" />;
      case 'revoked':
        return <XCircle className="h-16 w-16 text-red-500" />;
    }
  };

  const getStatusColor = () => {
    if (!verification) return '';

    switch (verification.status) {
      case 'valid':
        return 'bg-green-50 border-green-200';
      case 'expired':
        return 'bg-yellow-50 border-yellow-200';
      case 'revoked':
        return 'bg-red-50 border-red-200';
    }
  };

  const getLevelBadgeColor = (level: string) => {
    switch (level.toLowerCase()) {
      case 'gold':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'silver':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'bronze':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-xl font-bold text-primary">
            <Shield className="h-8 w-8" />
            <span>TrustAudit</span>
          </Link>
          <Link
            to="/login"
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Sign In
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-12">
        {/* Title Section */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Certificate Verification
          </h1>
          <p className="text-gray-600">
            Verify the authenticity of an AI compliance certificate
          </p>
        </div>

        {/* Search Form */}
        <form onSubmit={handleSubmit} className="max-w-lg mx-auto mb-8">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="text"
                placeholder="Enter certificate number (e.g., CERT-2024-XXXXXX)"
                value={certificateNumber}
                onChange={(e) => setCertificateNumber(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Verifying...' : 'Verify'}
            </button>
          </div>
        </form>

        {/* Results */}
        {error && searched && (
          <div className="max-w-lg mx-auto bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <XCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-red-800 mb-2">Certificate Not Found</h3>
            <p className="text-red-600">{error}</p>
          </div>
        )}

        {verification && (
          <div className="space-y-6">
            {/* Status Card */}
            <div className={`rounded-lg border-2 p-6 text-center ${getStatusColor()}`}>
              <div className="flex justify-center mb-4">
                {getStatusIcon()}
              </div>
              <h2 className="text-2xl font-bold mb-2 capitalize">
                Certificate {verification.status}
              </h2>
              <p className="text-gray-700">{verification.statusMessage}</p>
            </div>

            {/* Certificate Details */}
            <div className="bg-white rounded-lg border shadow-sm overflow-hidden">
              <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <p className="text-blue-100 text-sm mb-1">Certificate Number</p>
                    <p className="text-xl font-mono font-bold">
                      {verification.certificate.certificateNumber}
                    </p>
                  </div>
                  <span className={`px-4 py-2 rounded-full text-sm font-semibold border ${getLevelBadgeColor(verification.certificate.certificationLevel)}`}>
                    {verification.certificate.certificationLevel} Level
                  </span>
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* Organization & Audit */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex items-start gap-3">
                    <Building2 className="h-5 w-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-500">Organization</p>
                      <p className="font-semibold">{verification.certificate.organizationName}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <FileText className="h-5 w-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-500">Audit Name</p>
                      <p className="font-semibold">{verification.certificate.auditName}</p>
                    </div>
                  </div>
                </div>

                {/* Score */}
                <div className="flex items-start gap-3">
                  <Award className="h-5 w-5 text-gray-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm text-gray-500">Overall Score</p>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 max-w-xs bg-gray-200 rounded-full h-3">
                        <div
                          className={`h-3 rounded-full ${
                            verification.certificate.overallScore >= 90
                              ? 'bg-green-500'
                              : verification.certificate.overallScore >= 70
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                          }`}
                          style={{ width: `${verification.certificate.overallScore}%` }}
                        />
                      </div>
                      <span className="font-bold text-lg">{verification.certificate.overallScore}%</span>
                    </div>
                  </div>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex items-start gap-3">
                    <Calendar className="h-5 w-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-500">Issue Date</p>
                      <p className="font-semibold">
                        {new Date(verification.certificate.issueDate).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Calendar className="h-5 w-5 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-gray-500">Expiry Date</p>
                      <p className="font-semibold">
                        {new Date(verification.certificate.expiryDate).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Frameworks */}
                {verification.certificate.frameworks.length > 0 && (
                  <div>
                    <p className="text-sm text-gray-500 mb-2">Compliance Frameworks</p>
                    <div className="flex flex-wrap gap-2">
                      {verification.certificate.frameworks.map((framework, index) => (
                        <span
                          key={index}
                          className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm"
                        >
                          {framework}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* AI Systems */}
                {verification.certificate.aiSystems.length > 0 && (
                  <div>
                    <p className="text-sm text-gray-500 mb-2">Certified AI Systems</p>
                    <div className="flex flex-wrap gap-2">
                      {verification.certificate.aiSystems.map((system, index) => (
                        <span
                          key={index}
                          className="px-3 py-1 bg-purple-100 text-purple-800 rounded-full text-sm"
                        >
                          {system}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Trial Badge */}
                {verification.certificate.isTrial && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 text-yellow-600" />
                    <p className="text-yellow-800 text-sm">
                      This is a trial certificate issued during the evaluation period.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Help Text */}
        {!searched && (
          <div className="text-center text-gray-500 text-sm mt-8">
            <p>Enter the certificate number found on your compliance certificate.</p>
            <p>Certificate numbers typically follow the format: CERT-YYYY-XXXXXX</p>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t bg-white mt-auto">
        <div className="max-w-4xl mx-auto px-4 py-6 text-center text-sm text-gray-500">
          <p>&copy; {new Date().getFullYear()} TrustAudit. All rights reserved.</p>
          <p className="mt-1">
            Questions? Contact us at{' '}
            <a href="mailto:support@trustaudit.com" className="text-primary hover:underline">
              support@trustaudit.com
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
