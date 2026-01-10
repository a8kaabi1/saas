import express from 'express';
import { prisma } from '../utils/prisma';
import { authenticateToken, authorize } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// ============================================================
// Dashboard
// ============================================================

// GET /api/gdpr/dashboard - Get GDPR dashboard metrics
router.get('/dashboard', async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Get or create dashboard metrics
    let metrics = await prisma.gdprDashboardMetrics.findUnique({
      where: { organizationId }
    });

    if (!metrics) {
      // Calculate metrics from scratch
      const [
        totalDataInventories,
        activeDataInventories,
        totalDataFlows,
        crossBorderTransfers,
        activeConsents,
        totalConsentRecords,
        openDsars,
        overdueDsars,
        completedDsars30d,
        activeProcessors,
        processorsDpaExpiring
      ] = await Promise.all([
        prisma.gdprDataInventory.count({ where: { organizationId } }),
        prisma.gdprDataInventory.count({ where: { organizationId, status: 'active' } }),
        prisma.gdprDataFlow.count({ where: { dataInventory: { organizationId } } }),
        prisma.gdprCrossBorderTransfer.count({ where: { dataInventory: { organizationId } } }),
        prisma.gdprConsent.count({ where: { organizationId, isActive: true } }),
        prisma.gdprConsentRecord.count({ where: { consent: { organizationId } } }),
        prisma.gdprDsar.count({ where: { organizationId, status: { notIn: ['completed', 'rejected'] } } }),
        prisma.gdprDsar.count({ where: { organizationId, slaStatus: 'overdue' } }),
        prisma.gdprDsar.count({
          where: {
            organizationId,
            status: 'completed',
            completedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        }),
        prisma.gdprDataProcessor.count({ where: { organizationId, status: 'active' } }),
        prisma.gdprDataProcessor.count({
          where: {
            organizationId,
            status: 'active',
            dpaExpiresAt: {
              lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
            }
          }
        })
      ]);

      // Get lawful basis distribution
      const dataByLawfulBasis = await prisma.gdprDataInventory.groupBy({
        by: ['lawfulBasis'],
        where: { organizationId },
        _count: { id: true }
      });

      // Get DSAR types distribution
      const dsarsByType = await prisma.gdprDsar.groupBy({
        by: ['requestType'],
        where: { organizationId },
        _count: { id: true }
      });

      metrics = await prisma.gdprDashboardMetrics.create({
        data: {
          organizationId,
          totalDataInventories,
          activeDataInventories,
          totalDataFlows,
          crossBorderTransfers,
          activeConsents,
          totalConsentRecords,
          openDsars,
          overdueDsars,
          completedDsars30d,
          averageDsarResolutionDays: 0,
          activeProcessors,
          processorsDpaExpiring30d: processorsDpaExpiring,
          dataByLawfulBasis: dataByLawfulBasis.reduce((acc: any, item) => {
            acc[item.lawfulBasis] = item._count.id;
            return acc;
          }, {}),
          dsarsByType: dsarsByType.reduce((acc: any, item) => {
            acc[item.requestType] = item._count.id;
            return acc;
          }, {})
        }
      });
    }

    // Get recent DSARs
    const recentDsars = await prisma.gdprDsar.findMany({
      where: { organizationId },
      orderBy: { receivedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        referenceNumber: true,
        requestType: true,
        status: true,
        dataSubjectName: true,
        receivedAt: true,
        deadlineAt: true,
        slaStatus: true,
        slaDaysRemaining: true
      }
    });

    // Get expiring DPAs
    const expiringDpas = await prisma.gdprDataProcessor.findMany({
      where: {
        organizationId,
        status: 'active',
        dpaExpiresAt: {
          lte: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
        }
      },
      orderBy: { dpaExpiresAt: 'asc' },
      take: 5,
      select: {
        id: true,
        name: true,
        dpaExpiresAt: true,
        riskRating: true
      }
    });

    res.json({
      metrics,
      recentDsars,
      expiringDpas
    });
  } catch (error) {
    console.error('Error fetching GDPR dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch GDPR dashboard' });
  }
});

// POST /api/gdpr/dashboard/refresh - Refresh dashboard metrics
router.post('/dashboard/refresh', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const organizationId = user.organizationId;

    // Recalculate all metrics (similar to above)
    const [
      totalDataInventories,
      activeDataInventories,
      totalDataFlows,
      crossBorderTransfers,
      activeConsents,
      totalConsentRecords,
      openDsars,
      overdueDsars,
      completedDsars30d,
      activeProcessors,
      processorsDpaExpiring
    ] = await Promise.all([
      prisma.gdprDataInventory.count({ where: { organizationId } }),
      prisma.gdprDataInventory.count({ where: { organizationId, status: 'active' } }),
      prisma.gdprDataFlow.count({ where: { dataInventory: { organizationId } } }),
      prisma.gdprCrossBorderTransfer.count({ where: { dataInventory: { organizationId } } }),
      prisma.gdprConsent.count({ where: { organizationId, isActive: true } }),
      prisma.gdprConsentRecord.count({ where: { consent: { organizationId } } }),
      prisma.gdprDsar.count({ where: { organizationId, status: { notIn: ['completed', 'rejected'] } } }),
      prisma.gdprDsar.count({ where: { organizationId, slaStatus: 'overdue' } }),
      prisma.gdprDsar.count({
        where: {
          organizationId,
          status: 'completed',
          completedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      }),
      prisma.gdprDataProcessor.count({ where: { organizationId, status: 'active' } }),
      prisma.gdprDataProcessor.count({
        where: {
          organizationId,
          status: 'active',
          dpaExpiresAt: {
            lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          }
        }
      })
    ]);

    const dataByLawfulBasis = await prisma.gdprDataInventory.groupBy({
      by: ['lawfulBasis'],
      where: { organizationId },
      _count: { id: true }
    });

    const dsarsByType = await prisma.gdprDsar.groupBy({
      by: ['requestType'],
      where: { organizationId },
      _count: { id: true }
    });

    const metrics = await prisma.gdprDashboardMetrics.upsert({
      where: { organizationId },
      update: {
        totalDataInventories,
        activeDataInventories,
        totalDataFlows,
        crossBorderTransfers,
        activeConsents,
        totalConsentRecords,
        openDsars,
        overdueDsars,
        completedDsars30d,
        activeProcessors,
        processorsDpaExpiring30d: processorsDpaExpiring,
        dataByLawfulBasis: dataByLawfulBasis.reduce((acc: any, item) => {
          acc[item.lawfulBasis] = item._count.id;
          return acc;
        }, {}),
        dsarsByType: dsarsByType.reduce((acc: any, item) => {
          acc[item.requestType] = item._count.id;
          return acc;
        }, {}),
        lastUpdatedAt: new Date()
      },
      create: {
        organizationId,
        totalDataInventories,
        activeDataInventories,
        totalDataFlows,
        crossBorderTransfers,
        activeConsents,
        totalConsentRecords,
        openDsars,
        overdueDsars,
        completedDsars30d,
        averageDsarResolutionDays: 0,
        activeProcessors,
        processorsDpaExpiring30d: processorsDpaExpiring,
        dataByLawfulBasis: dataByLawfulBasis.reduce((acc: any, item) => {
          acc[item.lawfulBasis] = item._count.id;
          return acc;
        }, {}),
        dsarsByType: dsarsByType.reduce((acc: any, item) => {
          acc[item.requestType] = item._count.id;
          return acc;
        }, {})
      }
    });

    res.json({ message: 'Dashboard metrics refreshed', metrics });
  } catch (error) {
    console.error('Error refreshing GDPR dashboard:', error);
    res.status(500).json({ error: 'Failed to refresh GDPR dashboard' });
  }
});

// ============================================================
// Data Inventory (ROPA)
// ============================================================

// GET /api/gdpr/data-inventory - List all data inventories
router.get('/data-inventory', async (req, res) => {
  try {
    const user = (req as any).user;
    const { status, category, lawfulBasis, search } = req.query;

    const where: any = { organizationId: user.organizationId };

    if (status) where.status = status;
    if (category) where.dataCategory = category;
    if (lawfulBasis) where.lawfulBasis = lawfulBasis;
    if (search) {
      where.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { description: { contains: search as string, mode: 'insensitive' } },
        { purpose: { contains: search as string, mode: 'insensitive' } }
      ];
    }

    const inventories = await prisma.gdprDataInventory.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            dataFlows: true,
            transfers: true,
            consents: true
          }
        }
      }
    });

    res.json(inventories);
  } catch (error) {
    console.error('Error fetching data inventories:', error);
    res.status(500).json({ error: 'Failed to fetch data inventories' });
  }
});

// GET /api/gdpr/data-inventory/:id - Get a specific data inventory
router.get('/data-inventory/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const inventory = await prisma.gdprDataInventory.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        dataFlows: { orderBy: { createdAt: 'desc' } },
        transfers: { orderBy: { createdAt: 'desc' } },
        consents: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!inventory) {
      return res.status(404).json({ error: 'Data inventory not found' });
    }

    res.json(inventory);
  } catch (error) {
    console.error('Error fetching data inventory:', error);
    res.status(500).json({ error: 'Failed to fetch data inventory' });
  }
});

// POST /api/gdpr/data-inventory - Create a data inventory
router.post('/data-inventory', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      name,
      description,
      dataCategory,
      dataSubjects,
      dataElements,
      lawfulBasis,
      lawfulBasisDetails,
      purpose,
      processingActivities,
      retentionPeriod,
      retentionJustification,
      sourceOfData,
      automatedDecision,
      automatedDecisionDetails,
      securityMeasures,
      isThirdPartyShared,
      thirdParties,
      aiSystemId,
      departmentOwner,
      dataOwnerId
    } = req.body;

    const inventory = await prisma.gdprDataInventory.create({
      data: {
        organizationId: user.organizationId,
        name,
        description,
        dataCategory: dataCategory || 'personal_data',
        dataSubjects: dataSubjects || [],
        dataElements: dataElements || [],
        lawfulBasis: lawfulBasis || 'legitimate_interests',
        lawfulBasisDetails,
        purpose,
        processingActivities: processingActivities || [],
        retentionPeriod,
        retentionJustification,
        sourceOfData,
        automatedDecision: automatedDecision || false,
        automatedDecisionDetails,
        securityMeasures: securityMeasures || [],
        isThirdPartyShared: isThirdPartyShared || false,
        thirdParties: thirdParties || [],
        aiSystemId,
        departmentOwner,
        dataOwnerId,
        status: 'active'
      }
    });

    res.status(201).json(inventory);
  } catch (error) {
    console.error('Error creating data inventory:', error);
    res.status(500).json({ error: 'Failed to create data inventory' });
  }
});

// PUT /api/gdpr/data-inventory/:id - Update a data inventory
router.put('/data-inventory/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.gdprDataInventory.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Data inventory not found' });
    }

    const inventory = await prisma.gdprDataInventory.update({
      where: { id },
      data: req.body
    });

    res.json(inventory);
  } catch (error) {
    console.error('Error updating data inventory:', error);
    res.status(500).json({ error: 'Failed to update data inventory' });
  }
});

// DELETE /api/gdpr/data-inventory/:id - Archive a data inventory
router.delete('/data-inventory/:id', authorize('org_admin'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const result = await prisma.gdprDataInventory.updateMany({
      where: { id, organizationId: user.organizationId },
      data: { status: 'archived' }
    });

    if (result.count === 0) {
      return res.status(404).json({ error: 'Data inventory not found' });
    }

    res.json({ message: 'Data inventory archived' });
  } catch (error) {
    console.error('Error archiving data inventory:', error);
    res.status(500).json({ error: 'Failed to archive data inventory' });
  }
});

// ============================================================
// Data Flows
// ============================================================

// POST /api/gdpr/data-inventory/:id/flows - Add a data flow
router.post('/data-inventory/:inventoryId/flows', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { inventoryId } = req.params;

    // Verify ownership
    const inventory = await prisma.gdprDataInventory.findFirst({
      where: { id: inventoryId, organizationId: user.organizationId }
    });

    if (!inventory) {
      return res.status(404).json({ error: 'Data inventory not found' });
    }

    const flow = await prisma.gdprDataFlow.create({
      data: {
        dataInventoryId: inventoryId,
        ...req.body
      }
    });

    res.status(201).json(flow);
  } catch (error) {
    console.error('Error creating data flow:', error);
    res.status(500).json({ error: 'Failed to create data flow' });
  }
});

// ============================================================
// Cross-Border Transfers
// ============================================================

// GET /api/gdpr/transfers - Get all transfers
router.get('/transfers', async (req, res) => {
  try {
    const user = (req as any).user;

    const transfers = await prisma.gdprCrossBorderTransfer.findMany({
      where: { dataInventory: { organizationId: user.organizationId } },
      orderBy: { createdAt: 'desc' },
      include: {
        dataInventory: {
          select: { name: true }
        }
      }
    });

    res.json(transfers);
  } catch (error) {
    console.error('Error fetching transfers:', error);
    res.status(500).json({ error: 'Failed to fetch transfers' });
  }
});

// POST /api/gdpr/data-inventory/:id/transfers - Add a transfer
router.post('/data-inventory/:inventoryId/transfers', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { inventoryId } = req.params;

    const inventory = await prisma.gdprDataInventory.findFirst({
      where: { id: inventoryId, organizationId: user.organizationId }
    });

    if (!inventory) {
      return res.status(404).json({ error: 'Data inventory not found' });
    }

    const transfer = await prisma.gdprCrossBorderTransfer.create({
      data: {
        dataInventoryId: inventoryId,
        ...req.body,
        validFrom: req.body.validFrom ? new Date(req.body.validFrom) : new Date(),
        validUntil: req.body.validUntil ? new Date(req.body.validUntil) : null
      }
    });

    res.status(201).json(transfer);
  } catch (error) {
    console.error('Error creating transfer:', error);
    res.status(500).json({ error: 'Failed to create transfer' });
  }
});

// ============================================================
// Consent Management
// ============================================================

// GET /api/gdpr/consents - Get all consents
router.get('/consents', async (req, res) => {
  try {
    const user = (req as any).user;
    const { active } = req.query;

    const where: any = { organizationId: user.organizationId };
    if (active === 'true') where.isActive = true;

    const consents = await prisma.gdprConsent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { records: true }
        },
        dataInventory: {
          select: { name: true }
        }
      }
    });

    res.json(consents);
  } catch (error) {
    console.error('Error fetching consents:', error);
    res.status(500).json({ error: 'Failed to fetch consents' });
  }
});

// POST /api/gdpr/consents - Create a consent
router.post('/consents', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;

    const consent = await prisma.gdprConsent.create({
      data: {
        organizationId: user.organizationId,
        ...req.body,
        version: req.body.version || '1.0'
      }
    });

    res.status(201).json(consent);
  } catch (error) {
    console.error('Error creating consent:', error);
    res.status(500).json({ error: 'Failed to create consent' });
  }
});

// POST /api/gdpr/consents/:id/records - Record a consent
router.post('/consents/:consentId/records', async (req, res) => {
  try {
    const user = (req as any).user;
    const { consentId } = req.params;

    const consent = await prisma.gdprConsent.findFirst({
      where: { id: consentId, organizationId: user.organizationId }
    });

    if (!consent) {
      return res.status(404).json({ error: 'Consent not found' });
    }

    const record = await prisma.gdprConsentRecord.create({
      data: {
        consentId,
        ...req.body,
        givenAt: new Date()
      }
    });

    // Update consent count
    await prisma.gdprConsent.update({
      where: { id: consentId },
      data: { totalGiven: { increment: 1 } }
    });

    res.status(201).json(record);
  } catch (error) {
    console.error('Error recording consent:', error);
    res.status(500).json({ error: 'Failed to record consent' });
  }
});

// PUT /api/gdpr/consents/:id/records/:recordId/withdraw - Withdraw consent
router.put('/consents/:consentId/records/:recordId/withdraw', async (req, res) => {
  try {
    const user = (req as any).user;
    const { consentId, recordId } = req.params;

    const consent = await prisma.gdprConsent.findFirst({
      where: { id: consentId, organizationId: user.organizationId }
    });

    if (!consent) {
      return res.status(404).json({ error: 'Consent not found' });
    }

    const record = await prisma.gdprConsentRecord.update({
      where: { id: recordId },
      data: { withdrawnAt: new Date() }
    });

    // Update consent count
    await prisma.gdprConsent.update({
      where: { id: consentId },
      data: { totalWithdrawn: { increment: 1 } }
    });

    res.json(record);
  } catch (error) {
    console.error('Error withdrawing consent:', error);
    res.status(500).json({ error: 'Failed to withdraw consent' });
  }
});

// ============================================================
// DSAR Management
// ============================================================

// GET /api/gdpr/dsars - Get all DSARs
router.get('/dsars', async (req, res) => {
  try {
    const user = (req as any).user;
    const { status, slaStatus, type } = req.query;

    const where: any = { organizationId: user.organizationId };
    if (status) where.status = status;
    if (slaStatus) where.slaStatus = slaStatus;
    if (type) where.requestType = type;

    const dsars = await prisma.gdprDsar.findMany({
      where,
      orderBy: [{ slaStatus: 'desc' }, { deadlineAt: 'asc' }],
      include: {
        _count: {
          select: { activities: true }
        }
      }
    });

    res.json(dsars);
  } catch (error) {
    console.error('Error fetching DSARs:', error);
    res.status(500).json({ error: 'Failed to fetch DSARs' });
  }
});

// GET /api/gdpr/dsars/:id - Get a specific DSAR
router.get('/dsars/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const dsar = await prisma.gdprDsar.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        activities: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!dsar) {
      return res.status(404).json({ error: 'DSAR not found' });
    }

    res.json(dsar);
  } catch (error) {
    console.error('Error fetching DSAR:', error);
    res.status(500).json({ error: 'Failed to fetch DSAR' });
  }
});

// POST /api/gdpr/dsars - Create a DSAR
router.post('/dsars', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const {
      requestType,
      dataSubjectName,
      dataSubjectEmail,
      dataSubjectId,
      requestDetails,
      assignedToId
    } = req.body;

    const now = new Date();
    const deadline = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // Generate reference number
    const count = await prisma.gdprDsar.count({
      where: { organizationId: user.organizationId }
    });
    const referenceNumber = `DSAR-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const dsar = await prisma.gdprDsar.create({
      data: {
        organizationId: user.organizationId,
        referenceNumber,
        requestType,
        dataSubjectName,
        dataSubjectEmail,
        dataSubjectId,
        requestDetails,
        receivedAt: now,
        deadlineAt: deadline,
        slaDaysRemaining: 30,
        slaStatus: 'on_track',
        assignedToId,
        status: 'pending'
      }
    });

    // Create initial activity
    await prisma.gdprDsarActivity.create({
      data: {
        dsarId: dsar.id,
        activityType: 'status_change',
        description: 'DSAR request received and registered',
        performedById: user.id
      }
    });

    res.status(201).json(dsar);
  } catch (error) {
    console.error('Error creating DSAR:', error);
    res.status(500).json({ error: 'Failed to create DSAR' });
  }
});

// PUT /api/gdpr/dsars/:id - Update a DSAR
router.put('/dsars/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.gdprDsar.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'DSAR not found' });
    }

    const updates: any = { ...req.body };

    // Handle status changes
    if (req.body.status && req.body.status !== existing.status) {
      if (req.body.status === 'completed') {
        updates.completedAt = new Date();
      }
      if (req.body.status === 'identity_verification' && !existing.identityVerified) {
        updates.identityVerified = true;
        updates.identityVerifiedAt = new Date();
      }

      // Log activity
      await prisma.gdprDsarActivity.create({
        data: {
          dsarId: id,
          activityType: 'status_change',
          description: `Status changed from ${existing.status} to ${req.body.status}`,
          performedById: user.id
        }
      });
    }

    // Recalculate SLA
    const deadline = updates.extendedDeadlineAt || existing.extendedDeadlineAt || existing.deadlineAt;
    const daysRemaining = Math.ceil((new Date(deadline).getTime() - Date.now()) / (24 * 60 * 60 * 1000));
    updates.slaDaysRemaining = daysRemaining;
    updates.slaStatus = daysRemaining < 0 ? 'overdue' : daysRemaining <= 5 ? 'at_risk' : 'on_track';

    const dsar = await prisma.gdprDsar.update({
      where: { id },
      data: updates
    });

    res.json(dsar);
  } catch (error) {
    console.error('Error updating DSAR:', error);
    res.status(500).json({ error: 'Failed to update DSAR' });
  }
});

// POST /api/gdpr/dsars/:id/extend - Request deadline extension
router.post('/dsars/:id/extend', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { reason } = req.body;

    const existing = await prisma.gdprDsar.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'DSAR not found' });
    }

    if (existing.extendedDeadlineAt) {
      return res.status(400).json({ error: 'Extension already granted' });
    }

    // Extend by 30 days (max 60 days total from original deadline)
    const newDeadline = new Date(existing.deadlineAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    const daysRemaining = Math.ceil((newDeadline.getTime() - Date.now()) / (24 * 60 * 60 * 1000));

    const dsar = await prisma.gdprDsar.update({
      where: { id },
      data: {
        status: 'extended',
        extendedDeadlineAt: newDeadline,
        extensionReason: reason,
        slaDaysRemaining: daysRemaining,
        slaStatus: daysRemaining < 0 ? 'overdue' : daysRemaining <= 5 ? 'at_risk' : 'on_track'
      }
    });

    // Log activity
    await prisma.gdprDsarActivity.create({
      data: {
        dsarId: id,
        activityType: 'extension_requested',
        description: `Deadline extended by 30 days. Reason: ${reason}`,
        performedById: user.id
      }
    });

    res.json(dsar);
  } catch (error) {
    console.error('Error extending DSAR:', error);
    res.status(500).json({ error: 'Failed to extend DSAR deadline' });
  }
});

// POST /api/gdpr/dsars/:id/activities - Add activity/note
router.post('/dsars/:id/activities', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    const { activityType, description, metadata } = req.body;

    const dsar = await prisma.gdprDsar.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!dsar) {
      return res.status(404).json({ error: 'DSAR not found' });
    }

    const activity = await prisma.gdprDsarActivity.create({
      data: {
        dsarId: id,
        activityType: activityType || 'note_added',
        description,
        performedById: user.id,
        metadata: metadata || {}
      }
    });

    res.status(201).json(activity);
  } catch (error) {
    console.error('Error adding activity:', error);
    res.status(500).json({ error: 'Failed to add activity' });
  }
});

// ============================================================
// Data Processor Registry
// ============================================================

// GET /api/gdpr/processors - Get all processors
router.get('/processors', async (req, res) => {
  try {
    const user = (req as any).user;
    const { status, riskRating } = req.query;

    const where: any = { organizationId: user.organizationId };
    if (status) where.status = status;
    if (riskRating) where.riskRating = riskRating;

    const processors = await prisma.gdprDataProcessor.findMany({
      where,
      orderBy: [{ riskRating: 'desc' }, { name: 'asc' }]
    });

    res.json(processors);
  } catch (error) {
    console.error('Error fetching processors:', error);
    res.status(500).json({ error: 'Failed to fetch processors' });
  }
});

// GET /api/gdpr/processors/:id - Get a specific processor
router.get('/processors/:id', async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const processor = await prisma.gdprDataProcessor.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!processor) {
      return res.status(404).json({ error: 'Processor not found' });
    }

    res.json(processor);
  } catch (error) {
    console.error('Error fetching processor:', error);
    res.status(500).json({ error: 'Failed to fetch processor' });
  }
});

// POST /api/gdpr/processors - Create a processor
router.post('/processors', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;

    const processor = await prisma.gdprDataProcessor.create({
      data: {
        organizationId: user.organizationId,
        ...req.body,
        dpaSignedAt: req.body.dpaSignedAt ? new Date(req.body.dpaSignedAt) : null,
        dpaExpiresAt: req.body.dpaExpiresAt ? new Date(req.body.dpaExpiresAt) : null
      }
    });

    res.status(201).json(processor);
  } catch (error) {
    console.error('Error creating processor:', error);
    res.status(500).json({ error: 'Failed to create processor' });
  }
});

// PUT /api/gdpr/processors/:id - Update a processor
router.put('/processors/:id', authorize('org_admin', 'audit_manager'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const existing = await prisma.gdprDataProcessor.findFirst({
      where: { id, organizationId: user.organizationId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Processor not found' });
    }

    const processor = await prisma.gdprDataProcessor.update({
      where: { id },
      data: {
        ...req.body,
        dpaSignedAt: req.body.dpaSignedAt ? new Date(req.body.dpaSignedAt) : undefined,
        dpaExpiresAt: req.body.dpaExpiresAt ? new Date(req.body.dpaExpiresAt) : undefined
      }
    });

    res.json(processor);
  } catch (error) {
    console.error('Error updating processor:', error);
    res.status(500).json({ error: 'Failed to update processor' });
  }
});

// DELETE /api/gdpr/processors/:id - Terminate a processor
router.delete('/processors/:id', authorize('org_admin'), async (req, res) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;

    const result = await prisma.gdprDataProcessor.updateMany({
      where: { id, organizationId: user.organizationId },
      data: {
        status: 'terminated',
        terminationDate: new Date()
      }
    });

    if (result.count === 0) {
      return res.status(404).json({ error: 'Processor not found' });
    }

    res.json({ message: 'Processor terminated' });
  } catch (error) {
    console.error('Error terminating processor:', error);
    res.status(500).json({ error: 'Failed to terminate processor' });
  }
});

export default router;
