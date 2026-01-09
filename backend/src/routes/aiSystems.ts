import { Router, Request, Response } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import prisma from '../utils/prisma';
import { authenticate, authorize } from '../middleware/auth';

// Non-viewer roles that can modify AI systems
const NON_VIEWER_ROLES = ['org_admin', 'audit_manager', 'contributor', 'risk_vendor_manager'] as const;

// Configure multer for CSV upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  },
});

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/ai-systems - List AI systems for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const aiSystems = await prisma.aiSystem.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        frameworks: {
          include: {
            framework: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ aiSystems });
  } catch (error) {
    console.error('Get AI systems error:', error);
    res.status(500).json({ message: 'Failed to get AI systems' });
  }
});

// GET /api/ai-systems/export - Export AI systems to CSV (must be before /:id route)
router.get('/export', async (req: Request, res: Response) => {
  try {
    // Parse filter parameters
    const { search, riskTier, stage } = req.query;

    // Build where clause with filters
    const whereClause: any = {
      organizationId: req.user!.organizationId,
    };

    // Apply risk tier filter
    if (riskTier && riskTier !== 'all') {
      whereClause.riskTier = riskTier;
    }

    // Apply deployment stage filter
    if (stage && stage !== 'all') {
      whereClause.deploymentStage = stage;
    }

    // Apply search filter
    if (search && typeof search === 'string' && search.trim()) {
      const searchTerm = search.trim();
      whereClause.OR = [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { description: { contains: searchTerm, mode: 'insensitive' } },
        { systemOwner: { contains: searchTerm, mode: 'insensitive' } },
        { businessUnit: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    const aiSystems = await prisma.aiSystem.findMany({
      where: whereClause,
      orderBy: {
        name: 'asc',
      },
    });

    // Build CSV headers
    const headers = [
      'name', 'description', 'systemOwner', 'businessUnit', 'deploymentStage',
      'environment', 'isThirdParty', 'vendorName', 'modelProvider', 'modelVersion',
      'dataSourcesDescription', 'dataSensitivity', 'riskTier', 'euAiActCategory',
      'impactDomain', 'lifecycleStatus', 'startDate',
    ];

    // Build CSV content
    const rows = aiSystems.map((system: any) => {
      return headers.map(header => {
        let value = system[header];
        if (value === null || value === undefined) return '';
        if (value instanceof Date) return value.toISOString().split('T')[0];
        if (typeof value === 'boolean') return value ? 'true' : 'false';
        // Escape quotes and wrap in quotes if contains comma or quotes
        const strValue = String(value);
        if (strValue.includes(',') || strValue.includes('"') || strValue.includes('\n')) {
          return `"${strValue.replace(/"/g, '""')}"`;
        }
        return strValue;
      }).join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="ai-systems-export.csv"');
    res.send(csvContent);
  } catch (error) {
    console.error('Export AI systems error:', error);
    res.status(500).json({ message: 'Failed to export AI systems' });
  }
});

// GET /api/ai-systems/:id - Get AI system details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const aiSystem = await prisma.aiSystem.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        frameworks: {
          include: {
            framework: true,
          },
        },
        auditAiSystems: {
          include: {
            audit: {
              select: {
                id: true,
                name: true,
                status: true,
                overallScore: true,
                completedAt: true,
              },
            },
          },
        },
        vendorAiSystemLinks: {
          include: {
            vendor: {
              select: {
                id: true,
                name: true,
                category: true,
                status: true,
              },
            },
          },
        },
        riskAiSystemLinks: {
          include: {
            risk: {
              select: {
                id: true,
                title: true,
                category: true,
                likelihood: true,
                impact: true,
                riskScore: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!aiSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    res.json({ aiSystem });
  } catch (error) {
    console.error('Get AI system error:', error);
    res.status(500).json({ message: 'Failed to get AI system' });
  }
});

// POST /api/ai-systems - Create a new AI system (non-viewer roles only)
router.post('/', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const {
      name,
      description,
      systemOwner,
      businessUnit,
      deploymentStage,
      environment,
      isThirdParty,
      vendorName,
      modelProvider,
      modelVersion,
      dataSourcesDescription,
      dataSensitivity,
      riskTier,
      euAiActCategory,
      impactDomain,
      lifecycleStatus,
      startDate,
    } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const aiSystem = await prisma.aiSystem.create({
      data: {
        name,
        description: description || null,
        systemOwner: systemOwner || null,
        businessUnit: businessUnit || null,
        deploymentStage: deploymentStage || 'research',
        environment: environment || 'cloud',
        isThirdParty: isThirdParty || false,
        vendorName: vendorName || null,
        modelProvider: modelProvider || null,
        modelVersion: modelVersion || null,
        dataSourcesDescription: dataSourcesDescription || null,
        dataSensitivity: dataSensitivity || 'internal',
        riskTier: riskTier || 'low',
        euAiActCategory: euAiActCategory || 'minimal',
        impactDomain: impactDomain || null,
        lifecycleStatus: lifecycleStatus || 'active',
        startDate: startDate ? new Date(startDate) : null,
        organizationId: req.user!.organizationId,
      },
    });

    // Log the creation
    await prisma.auditLog.create({
      data: {
        organizationId: req.user!.organizationId,
        userId: req.user!.id,
        action: 'ai_system_created',
        resourceType: 'ai_system',
        resourceId: aiSystem.id,
        details: { name: aiSystem.name },
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    res.status(201).json({ aiSystem });
  } catch (error) {
    console.error('Create AI system error:', error);
    res.status(500).json({ message: 'Failed to create AI system' });
  }
});

// PUT /api/ai-systems/:id - Update an AI system (non-viewer roles only)
router.put('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Verify AI system belongs to organization
    const existingSystem = await prisma.aiSystem.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    // Remove non-updatable fields
    delete updateData.id;
    delete updateData.organizationId;
    delete updateData.createdAt;

    const aiSystem = await prisma.aiSystem.update({
      where: { id },
      data: updateData,
    });

    // Log the update
    await prisma.auditLog.create({
      data: {
        organizationId: req.user!.organizationId,
        userId: req.user!.id,
        action: 'ai_system_updated',
        resourceType: 'ai_system',
        resourceId: aiSystem.id,
        details: { name: aiSystem.name, updatedFields: Object.keys(updateData) },
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    res.json({ aiSystem });
  } catch (error) {
    console.error('Update AI system error:', error);
    res.status(500).json({ message: 'Failed to update AI system' });
  }
});

// POST /api/ai-systems/bulk-delete - Bulk delete multiple AI systems (non-viewer roles only)
router.post('/bulk-delete', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'No AI system IDs provided' });
    }

    // Verify all AI systems belong to this organization
    const systems = await prisma.aiSystem.findMany({
      where: {
        id: { in: ids },
        organizationId: req.user!.organizationId,
      },
      select: { id: true, name: true },
    });

    if (systems.length !== ids.length) {
      return res.status(404).json({
        message: 'Some AI systems not found or not in your organization',
        found: systems.length,
        requested: ids.length,
      });
    }

    // Delete related records for all systems
    await prisma.aiSystemFramework.deleteMany({ where: { aiSystemId: { in: ids } } });
    await prisma.auditAiSystem.deleteMany({ where: { aiSystemId: { in: ids } } });
    await prisma.riskAiSystemLink.deleteMany({ where: { aiSystemId: { in: ids } } });
    await prisma.vendorAiSystemLink.deleteMany({ where: { aiSystemId: { in: ids } } });

    // Delete the AI systems
    const deleteResult = await prisma.aiSystem.deleteMany({
      where: { id: { in: ids } }
    });

    // Log the bulk deletion
    await prisma.auditLog.create({
      data: {
        organizationId: req.user!.organizationId,
        userId: req.user!.id,
        action: 'ai_systems_bulk_deleted',
        resourceType: 'ai_system',
        resourceId: ids.join(','),
        details: {
          count: deleteResult.count,
          names: systems.map(s => s.name)
        },
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    res.json({
      message: `Successfully deleted ${deleteResult.count} AI system(s)`,
      deleted: deleteResult.count,
    });
  } catch (error) {
    console.error('Bulk delete AI systems error:', error);
    res.status(500).json({ message: 'Failed to delete AI systems' });
  }
});

// DELETE /api/ai-systems/:id - Delete an AI system (non-viewer roles only)
router.delete('/:id', authorize(...NON_VIEWER_ROLES), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify AI system belongs to organization
    const existingSystem = await prisma.aiSystem.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingSystem) {
      return res.status(404).json({ message: 'AI system not found' });
    }

    // Store name for audit log before deletion
    const systemName = existingSystem.name;

    // Delete related records first
    await prisma.aiSystemFramework.deleteMany({ where: { aiSystemId: id } });
    await prisma.auditAiSystem.deleteMany({ where: { aiSystemId: id } });
    await prisma.riskAiSystemLink.deleteMany({ where: { aiSystemId: id } });
    await prisma.vendorAiSystemLink.deleteMany({ where: { aiSystemId: id } });

    await prisma.aiSystem.delete({ where: { id } });

    // Log the deletion
    await prisma.auditLog.create({
      data: {
        organizationId: req.user!.organizationId,
        userId: req.user!.id,
        action: 'ai_system_deleted',
        resourceType: 'ai_system',
        resourceId: id,
        details: { name: systemName },
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || null,
      },
    });

    res.json({ message: 'AI system deleted successfully' });
  } catch (error) {
    console.error('Delete AI system error:', error);
    res.status(500).json({ message: 'Failed to delete AI system' });
  }
});

// Valid enum values for validation
const VALID_DEPLOYMENT_STAGES = ['research', 'pilot', 'production'];
const VALID_ENVIRONMENTS = ['cloud', 'on_premise', 'hybrid'];
const VALID_DATA_SENSITIVITIES = ['public', 'internal', 'confidential', 'restricted'];
const VALID_RISK_TIERS = ['low', 'medium', 'high'];
const VALID_EU_AI_ACT_CATEGORIES = ['minimal', 'limited', 'high_risk', 'prohibited'];
const VALID_LIFECYCLE_STATUSES = ['active', 'deprecated', 'retired'];

// POST /api/ai-systems/import - Bulk import AI systems from CSV
router.post('/import', authorize(...NON_VIEWER_ROLES), upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No CSV file provided' });
    }

    // Get duplicate handling mode from query param (default: skip)
    // Options: skip (default), update, error
    const duplicateMode = (req.query.duplicateMode as string) || 'skip';
    if (!['skip', 'update', 'error'].includes(duplicateMode)) {
      return res.status(400).json({ message: 'Invalid duplicateMode. Use: skip, update, or error' });
    }

    // Parse CSV
    const csvContent = req.file.buffer.toString('utf-8');
    let records: any[];

    try {
      records = parse(csvContent, {
        columns: true, // Use first row as headers
        skip_empty_lines: true,
        trim: true,
      });
    } catch (parseError: any) {
      return res.status(400).json({
        message: 'Failed to parse CSV file',
        error: parseError.message,
      });
    }

    if (records.length === 0) {
      return res.status(400).json({ message: 'CSV file is empty' });
    }

    // Track results
    const results = {
      total: records.length,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: [] as { row: number; name: string; error: string }[],
      duplicates: [] as { row: number; name: string; action: string }[],
    };

    // Get existing AI systems for this organization (for duplicate checking)
    const existingSystems = await prisma.aiSystem.findMany({
      where: { organizationId: req.user!.organizationId },
      select: { id: true, name: true },
    });
    const existingByName = new Map(existingSystems.map(s => [s.name.toLowerCase(), s]));

    // If duplicateMode is 'error', check for any duplicates first
    if (duplicateMode === 'error') {
      const duplicateNames: string[] = [];
      for (let i = 0; i < records.length; i++) {
        const record = records[i];
        const name = record.name?.trim();
        if (name && existingByName.has(name.toLowerCase())) {
          duplicateNames.push(name);
        }
      }
      if (duplicateNames.length > 0) {
        return res.status(409).json({
          message: `Import aborted: ${duplicateNames.length} duplicate(s) found`,
          duplicates: duplicateNames,
        });
      }
    }

    // Process each record
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const rowNum = i + 2; // +2 because row 1 is headers, and we're 0-indexed

      try {
        // Validate required fields
        const name = record.name?.trim();
        if (!name) {
          results.errors.push({ row: rowNum, name: '[empty]', error: 'Name is required' });
          continue;
        }

        // Check for duplicate
        const existing = existingByName.get(name.toLowerCase());
        if (existing) {
          if (duplicateMode === 'skip') {
            results.skipped++;
            results.duplicates.push({ row: rowNum, name, action: 'skipped' });
            continue;
          } else if (duplicateMode === 'update') {
            // Update existing record
            const updateData = buildAiSystemData(record);
            if (updateData.error) {
              results.errors.push({ row: rowNum, name, error: updateData.error });
              continue;
            }

            await prisma.aiSystem.update({
              where: { id: existing.id },
              data: updateData.data!,
            });
            results.updated++;
            results.duplicates.push({ row: rowNum, name, action: 'updated' });
            continue;
          }
        }

        // Validate and build data for new record
        const createData = buildAiSystemData(record);
        if (createData.error) {
          results.errors.push({ row: rowNum, name, error: createData.error });
          continue;
        }

        // Create new AI system
        const newSystem = await prisma.aiSystem.create({
          data: {
            ...createData.data!,
            name, // Ensure name is set
            organizationId: req.user!.organizationId,
          },
        });

        // Add to existing map so we can detect duplicates within the CSV
        existingByName.set(name.toLowerCase(), { id: newSystem.id, name: newSystem.name });
        results.created++;
      } catch (error: any) {
        results.errors.push({
          row: rowNum,
          name: record.name || '[unknown]',
          error: error.message || 'Unknown error',
        });
      }
    }

    // Build response message
    let message = `Import completed: ${results.created} created`;
    if (results.updated > 0) message += `, ${results.updated} updated`;
    if (results.skipped > 0) message += `, ${results.skipped} skipped (duplicates)`;
    if (results.errors.length > 0) message += `, ${results.errors.length} errors`;

    res.json({
      message,
      results,
    });
  } catch (error: any) {
    console.error('Import AI systems error:', error);
    res.status(500).json({ message: 'Failed to import AI systems', error: error.message });
  }
});

// Helper function to build AI system data from CSV record
function buildAiSystemData(record: any): { data?: any; error?: string } {
  const data: any = {};

  // Map CSV columns to database fields
  if (record.description) data.description = record.description.trim();
  if (record.systemOwner || record.system_owner) {
    data.systemOwner = (record.systemOwner || record.system_owner).trim();
  }
  if (record.businessUnit || record.business_unit) {
    data.businessUnit = (record.businessUnit || record.business_unit).trim();
  }

  // Validate enum fields
  if (record.deploymentStage || record.deployment_stage) {
    const stage = (record.deploymentStage || record.deployment_stage).toLowerCase().trim();
    if (!VALID_DEPLOYMENT_STAGES.includes(stage)) {
      return { error: `Invalid deploymentStage: ${stage}. Valid values: ${VALID_DEPLOYMENT_STAGES.join(', ')}` };
    }
    data.deploymentStage = stage;
  }

  if (record.environment) {
    const env = record.environment.toLowerCase().trim();
    if (!VALID_ENVIRONMENTS.includes(env)) {
      return { error: `Invalid environment: ${env}. Valid values: ${VALID_ENVIRONMENTS.join(', ')}` };
    }
    data.environment = env;
  }

  if (record.isThirdParty !== undefined || record.is_third_party !== undefined) {
    const val = (record.isThirdParty || record.is_third_party || '').toString().toLowerCase().trim();
    data.isThirdParty = val === 'true' || val === 'yes' || val === '1';
  }

  if (record.vendorName || record.vendor_name) {
    data.vendorName = (record.vendorName || record.vendor_name).trim();
  }
  if (record.modelProvider || record.model_provider) {
    data.modelProvider = (record.modelProvider || record.model_provider).trim();
  }
  if (record.modelVersion || record.model_version) {
    data.modelVersion = (record.modelVersion || record.model_version).trim();
  }
  if (record.dataSourcesDescription || record.data_sources_description) {
    data.dataSourcesDescription = (record.dataSourcesDescription || record.data_sources_description).trim();
  }

  if (record.dataSensitivity || record.data_sensitivity) {
    const sens = (record.dataSensitivity || record.data_sensitivity).toLowerCase().trim();
    if (!VALID_DATA_SENSITIVITIES.includes(sens)) {
      return { error: `Invalid dataSensitivity: ${sens}. Valid values: ${VALID_DATA_SENSITIVITIES.join(', ')}` };
    }
    data.dataSensitivity = sens;
  }

  if (record.riskTier || record.risk_tier) {
    const tier = (record.riskTier || record.risk_tier).toLowerCase().trim();
    if (!VALID_RISK_TIERS.includes(tier)) {
      return { error: `Invalid riskTier: ${tier}. Valid values: ${VALID_RISK_TIERS.join(', ')}` };
    }
    data.riskTier = tier;
  }

  if (record.euAiActCategory || record.eu_ai_act_category) {
    const cat = (record.euAiActCategory || record.eu_ai_act_category).toLowerCase().trim();
    if (!VALID_EU_AI_ACT_CATEGORIES.includes(cat)) {
      return { error: `Invalid euAiActCategory: ${cat}. Valid values: ${VALID_EU_AI_ACT_CATEGORIES.join(', ')}` };
    }
    data.euAiActCategory = cat;
  }

  if (record.impactDomain || record.impact_domain) {
    data.impactDomain = (record.impactDomain || record.impact_domain).trim();
  }

  if (record.lifecycleStatus || record.lifecycle_status) {
    const status = (record.lifecycleStatus || record.lifecycle_status).toLowerCase().trim();
    if (!VALID_LIFECYCLE_STATUSES.includes(status)) {
      return { error: `Invalid lifecycleStatus: ${status}. Valid values: ${VALID_LIFECYCLE_STATUSES.join(', ')}` };
    }
    data.lifecycleStatus = status;
  }

  if (record.startDate || record.start_date) {
    const dateStr = (record.startDate || record.start_date).trim();
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return { error: `Invalid startDate: ${dateStr}. Use ISO format (YYYY-MM-DD)` };
    }
    data.startDate = date;
  }

  return { data };
}

export default router;
