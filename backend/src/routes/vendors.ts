import { Router, Request, Response, NextFunction } from 'express';
import multer, { MulterError } from 'multer';
import path from 'path';
import fs from 'fs';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Configure multer for evidence file upload
const uploadDir = path.join(__dirname, '../../uploads/vendor-evidence');
// Ensure upload directory exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (_req, file, cb) => {
    // Allow common document types
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/msword',
      'application/vnd.ms-excel',
      'image/png',
      'image/jpeg',
      'text/plain',
      'text/csv'
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: PDF, DOCX, XLSX, DOC, XLS, PNG, JPG, TXT, CSV'));
    }
  }
});

// Non-viewer roles that can modify vendors
const NON_VIEWER_ROLES = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager'] as const;

// Wrapper to handle multer errors with clear messages
const handleUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err: any) => {
    if (err) {
      if (err instanceof MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ message: 'File too large. Maximum size is 10MB.' });
        }
        return res.status(400).json({ message: `Upload error: ${err.message}` });
      }
      // Custom error from fileFilter
      return res.status(400).json({ message: err.message });
    }
    next();
  });
};

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/vendors - List vendors for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const { hasDpa, status, riskTier } = req.query;

    const where: any = {
      organizationId: req.user!.organizationId,
    };

    // Filter by DPA status
    if (hasDpa !== undefined) {
      where.hasDpa = hasDpa === 'true';
    }

    // Filter by vendor status
    if (status) {
      where.status = status;
    }

    // Filter by risk tier
    if (riskTier) {
      where.riskTier = riskTier;
    }

    const vendors = await prisma.vendor.findMany({
      where,
      include: {
        aiSystemLinks: {
          include: {
            aiSystem: {
              select: {
                name: true,
              },
            },
          },
        },
        assessments: {
          select: {
            id: true,
            riskLevel: true,
            assessmentDate: true,
          },
          orderBy: {
            assessmentDate: 'desc',
          },
          take: 1,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ vendors });
  } catch (error) {
    console.error('Get vendors error:', error);
    res.status(500).json({ message: 'Failed to get vendors' });
  }
});

// GET /api/vendors/export/csv - Export vendor register as CSV (must be before /:id route)
router.get('/export/csv', async (req: Request, res: Response) => {
  try {
    const vendors = await prisma.vendor.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        aiSystemLinks: {
          include: {
            aiSystem: {
              select: {
                name: true,
              },
            },
          },
        },
        assessments: {
          select: {
            id: true,
            riskLevel: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Generate CSV header
    const headers = [
      'ID',
      'Name',
      'Services Provided',
      'Category',
      'Risk Tier',
      'Contract Start Date',
      'Contract End Date',
      'Renewal Terms',
      'Has DPA',
      'Status',
      'Notes',
      'Linked AI Systems',
      'Assessments Count',
      'Latest Risk Level',
      'Created At',
      'Updated At',
    ];

    // Generate CSV rows
    const rows = vendors.map((vendor: any) => {
      const linkedSystems = vendor.aiSystemLinks.map((link: any) => link.aiSystem.name).join('; ');
      const latestAssessment = vendor.assessments[0];

      return [
        vendor.id,
        `"${(vendor.name || '').replace(/"/g, '""')}"`,
        `"${(vendor.servicesProvided || '').replace(/"/g, '""')}"`,
        vendor.category || '',
        vendor.riskTier || '',
        vendor.contractStartDate ? new Date(vendor.contractStartDate).toISOString().split('T')[0] : '',
        vendor.contractEndDate ? new Date(vendor.contractEndDate).toISOString().split('T')[0] : '',
        `"${(vendor.renewalTerms || '').replace(/"/g, '""')}"`,
        vendor.hasDpa ? 'Yes' : 'No',
        vendor.status || '',
        `"${(vendor.notes || '').replace(/"/g, '""')}"`,
        `"${linkedSystems}"`,
        vendor.assessments.length,
        latestAssessment?.riskLevel || '',
        new Date(vendor.createdAt).toISOString().split('T')[0],
        new Date(vendor.updatedAt).toISOString().split('T')[0],
      ];
    });

    // Build CSV content
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(',')),
    ].join('\n');

    // Set headers for CSV download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="vendor-register-${Date.now()}.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export vendors CSV error:', error);
    res.status(500).json({ message: 'Failed to export vendors' });
  }
});

// GET /api/vendors/:id - Get vendor details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        aiSystemLinks: {
          include: {
            aiSystem: true,
          },
        },
        assessments: {
          orderBy: {
            assessmentDate: 'desc',
          },
        },
        evidence: {
          include: {
            uploadedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    res.json({ vendor });
  } catch (error) {
    console.error('Get vendor error:', error);
    res.status(500).json({ message: 'Failed to get vendor' });
  }
});

// POST /api/vendors - Create a new vendor (non-viewer roles only)
router.post('/', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const {
      name,
      servicesProvided,
      category,
      contractStartDate,
      contractEndDate,
      renewalTerms,
      riskTier,
      hasDpa,
      notes,
    } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const vendor = await prisma.vendor.create({
      data: {
        name,
        servicesProvided: servicesProvided || null,
        category: category || null,
        contractStartDate: contractStartDate ? new Date(contractStartDate) : null,
        contractEndDate: contractEndDate ? new Date(contractEndDate) : null,
        renewalTerms: renewalTerms || null,
        riskTier: riskTier || 'medium',
        hasDpa: hasDpa || false,
        notes: notes || null,
        status: 'active',
        organizationId: req.user!.organizationId,
      },
    });

    res.status(201).json({ vendor });
  } catch (error) {
    console.error('Create vendor error:', error);
    res.status(500).json({ message: 'Failed to create vendor' });
  }
});

// PUT /api/vendors/:id - Update a vendor (non-viewer roles only)
router.put('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Verify vendor belongs to organization
    const existingVendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingVendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Remove non-updatable fields
    delete updateData.id;
    delete updateData.organizationId;
    delete updateData.createdAt;

    // Handle date fields
    if (updateData.contractStartDate) {
      updateData.contractStartDate = new Date(updateData.contractStartDate);
    }
    if (updateData.contractEndDate) {
      updateData.contractEndDate = new Date(updateData.contractEndDate);
    }

    const vendor = await prisma.vendor.update({
      where: { id },
      data: updateData,
    });

    res.json({ vendor });
  } catch (error) {
    console.error('Update vendor error:', error);
    res.status(500).json({ message: 'Failed to update vendor' });
  }
});

// POST /api/vendors/:id/ai-systems - Link vendor to AI system (non-viewer roles only)
router.post('/:id/ai-systems', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { aiSystemId } = req.body;

    if (!aiSystemId) {
      return res.status(400).json({ message: 'AI system ID is required' });
    }

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Verify AI system belongs to organization
    const aiSystem = await prisma.aiSystem.findFirst({
      where: {
        id: aiSystemId,
        organizationId: req.user!.organizationId,
      },
    });

    if (!aiSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    // Create link (will fail if already exists due to unique constraint)
    const link = await prisma.vendorAiSystemLink.create({
      data: {
        vendorId: id,
        aiSystemId,
      },
      include: {
        aiSystem: {
          select: {
            name: true,
          },
        },
      },
    });

    res.status(201).json({ link });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return res.status(400).json({ message: 'Link already exists' });
    }
    console.error('Link vendor to AI system error:', error);
    res.status(500).json({ message: 'Failed to link vendor to AI system' });
  }
});

// DELETE /api/vendors/:id/ai-systems/:aiSystemId - Unlink vendor from AI system (non-viewer roles only)
router.delete('/:id/ai-systems/:aiSystemId', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id, aiSystemId } = req.params;

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Delete the link
    await prisma.vendorAiSystemLink.deleteMany({
      where: {
        vendorId: id,
        aiSystemId,
      },
    });

    res.json({ message: 'AI system unlinked successfully' });
  } catch (error) {
    console.error('Unlink vendor from AI system error:', error);
    res.status(500).json({ message: 'Failed to unlink vendor from AI system' });
  }
});

// DELETE /api/vendors/:id - Delete a vendor (non-viewer roles only)
router.delete('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify vendor belongs to organization
    const existingVendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingVendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }

    // Delete related records first
    await prisma.vendorEvidence.deleteMany({ where: { vendorId: id } });
    await prisma.vendorAssessment.deleteMany({ where: { vendorId: id } });
    await prisma.vendorAiSystemLink.deleteMany({ where: { vendorId: id } });

    await prisma.vendor.delete({ where: { id } });

    res.json({ message: 'Vendor deleted successfully' });
  } catch (error) {
    console.error('Delete vendor error:', error);
    res.status(500).json({ message: 'Failed to delete vendor' });
  }
});

// GET /api/vendors/:id/assessments - Get assessments for a vendor
router.get('/:id/assessments', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      res.status(404).json({ message: 'Vendor not found' });
      return;
    }

    const assessments = await prisma.vendorAssessment.findMany({
      where: { vendorId: id },
      include: {
        assessedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        assessmentDate: 'desc',
      },
    });

    res.json({ assessments });
  } catch (error) {
    console.error('Get vendor assessments error:', error);
    res.status(500).json({ message: 'Failed to get vendor assessments' });
  }
});

// POST /api/vendors/:id/assessments - Create vendor assessment
router.post('/:id/assessments', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { score, riskLevel, findings } = req.body;

    if (score === undefined || !riskLevel) {
      res.status(400).json({ message: 'Score and risk level are required' });
      return;
    }

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      res.status(404).json({ message: 'Vendor not found' });
      return;
    }

    // Create assessment
    const assessment = await prisma.vendorAssessment.create({
      data: {
        vendorId: id,
        assessmentDate: new Date(),
        score,
        riskLevel,
        findings: findings || null,
        assessedById: req.user!.id,
      },
      include: {
        assessedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // Update vendor risk tier to match latest assessment
    await prisma.vendor.update({
      where: { id },
      data: { riskTier: riskLevel },
    });

    res.status(201).json({ assessment, message: 'Assessment created successfully' });
  } catch (error) {
    console.error('Create vendor assessment error:', error);
    res.status(500).json({ message: 'Failed to create vendor assessment' });
  }
});

// GET /api/vendors/:id/evidence - Get evidence files for a vendor
router.get('/:id/evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      res.status(404).json({ message: 'Vendor not found' });
      return;
    }

    const evidence = await prisma.vendorEvidence.findMany({
      where: { vendorId: id },
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ evidence });
  } catch (error) {
    console.error('Get vendor evidence error:', error);
    res.status(500).json({ message: 'Failed to get vendor evidence' });
  }
});

// POST /api/vendors/:id/evidence - Upload evidence file for a vendor
router.post('/:id/evidence', authorize(...NON_VIEWER_ROLES), handleUpload, async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { description } = req.body;
    const file = req.file;

    if (!file) {
      res.status(400).json({ message: 'No file uploaded' });
      return;
    }

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      // Clean up uploaded file
      if (file.path) {
        fs.unlinkSync(file.path);
      }
      res.status(404).json({ message: 'Vendor not found' });
      return;
    }

    // Create evidence record
    const evidence = await prisma.vendorEvidence.create({
      data: {
        vendorId: id,
        fileName: file.originalname,
        fileType: file.mimetype,
        storageKey: file.filename,
        description: description || null,
        uploadedById: req.user!.id,
      },
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    res.status(201).json({ evidence, message: 'Evidence uploaded successfully' });
  } catch (error) {
    console.error('Upload vendor evidence error:', error);
    // Clean up uploaded file on error
    if (req.file?.path) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {}
    }
    res.status(500).json({ message: 'Failed to upload vendor evidence' });
  }
});

// GET /api/vendors/:id/evidence/:evidenceId/download - Download evidence file
router.get('/:id/evidence/:evidenceId/download', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, evidenceId } = req.params;

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      res.status(404).json({ message: 'Vendor not found' });
      return;
    }

    // Get evidence record
    const evidence = await prisma.vendorEvidence.findFirst({
      where: {
        id: evidenceId,
        vendorId: id,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Evidence not found' });
      return;
    }

    const filePath = path.join(uploadDir, evidence.storageKey);

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ message: 'File not found on server' });
      return;
    }

    res.setHeader('Content-Disposition', `attachment; filename="${evidence.fileName}"`);
    res.setHeader('Content-Type', evidence.fileType);
    res.sendFile(filePath);
  } catch (error) {
    console.error('Download vendor evidence error:', error);
    res.status(500).json({ message: 'Failed to download evidence' });
  }
});

// DELETE /api/vendors/:id/evidence/:evidenceId - Delete evidence file
router.delete('/:id/evidence/:evidenceId', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, evidenceId } = req.params;

    // Verify vendor belongs to organization
    const vendor = await prisma.vendor.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!vendor) {
      res.status(404).json({ message: 'Vendor not found' });
      return;
    }

    // Get evidence record
    const evidence = await prisma.vendorEvidence.findFirst({
      where: {
        id: evidenceId,
        vendorId: id,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Evidence not found' });
      return;
    }

    // Delete file from disk
    const filePath = path.join(uploadDir, evidence.storageKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Delete database record
    await prisma.vendorEvidence.delete({
      where: { id: evidenceId },
    });

    res.json({ message: 'Evidence deleted successfully' });
  } catch (error) {
    console.error('Delete vendor evidence error:', error);
    res.status(500).json({ message: 'Failed to delete evidence' });
  }
});

export default router;
