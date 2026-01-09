import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import prisma from '../utils/prisma';
import { authenticate, authorize, requireActiveSubscription } from '../middleware/auth';

const router = Router();

// Configure multer for evidence file upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads', 'evidence');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
  },
  fileFilter: (req, file, cb) => {
    // Allow common document and image types
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/png',
      'image/jpeg',
      'image/gif',
      'text/plain',
      'text/csv',
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: PDF, Word, Excel, Images, Text, CSV'));
    }
  },
});

// All routes require authentication
router.use(authenticate);

// GET /api/audits - List audits for the organization
router.get('/', async (req: Request, res: Response) => {
  try {
    const audits = await prisma.audit.findMany({
      where: {
        organizationId: req.user!.organizationId,
      },
      include: {
        package: {
          select: {
            name: true,
          },
        },
        createdBy: {
          select: {
            fullName: true,
          },
        },
        frameworks: {
          include: {
            framework: {
              select: {
                name: true,
              },
            },
          },
        },
        aiSystems: {
          include: {
            aiSystem: {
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

    res.json({ audits });
  } catch (error) {
    console.error('Get audits error:', error);
    res.status(500).json({ message: 'Failed to get audits' });
  }
});

// GET /api/audits/:id - Get audit details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        package: true,
        createdBy: {
          select: {
            fullName: true,
            email: true,
          },
        },
        frameworks: {
          include: {
            framework: true,
          },
        },
        aiSystems: {
          include: {
            aiSystem: true,
          },
        },
        responses: {
          include: {
            question: true,
          },
        },
        evidenceFiles: true,
      },
    });

    if (!audit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    res.json({ audit });
  } catch (error) {
    console.error('Get audit error:', error);
    res.status(500).json({ message: 'Failed to get audit' });
  }
});

// POST /api/audits - Create a new audit (org_admin or audit_manager only, requires active subscription)
router.post('/', authorize('org_admin', 'audit_manager'), requireActiveSubscription, async (req: Request, res: Response) => {
  try {
    const { name, description, packageId, aiSystemIds, frameworkIds } = req.body;

    if (!name || !packageId) {
      return res.status(400).json({ message: 'Name and package are required' });
    }

    // Get the package to check limits
    const packageInfo = await prisma.package.findUnique({
      where: { id: packageId },
    });

    if (!packageInfo) {
      return res.status(400).json({ message: 'Invalid package selected' });
    }

    // Check framework limits (999 or -1 means unlimited)
    const frameworkCount = frameworkIds?.length || 0;
    if (packageInfo.maxFrameworks !== 999 && packageInfo.maxFrameworks !== -1 && frameworkCount > packageInfo.maxFrameworks) {
      return res.status(403).json({
        message: `Your ${packageInfo.name} plan allows a maximum of ${packageInfo.maxFrameworks} framework${packageInfo.maxFrameworks !== 1 ? 's' : ''} per audit. Please upgrade to add more frameworks.`,
        code: 'PACKAGE_LIMIT_EXCEEDED',
        limitType: 'frameworks',
        currentLimit: packageInfo.maxFrameworks,
        requested: frameworkCount,
        requiresUpgrade: true,
      });
    }

    // Check AI systems limits (999 or -1 means unlimited)
    const aiSystemCount = aiSystemIds?.length || 0;
    if (packageInfo.maxAiSystemsPerAudit !== 999 && packageInfo.maxAiSystemsPerAudit !== -1 && aiSystemCount > packageInfo.maxAiSystemsPerAudit) {
      return res.status(403).json({
        message: `Your ${packageInfo.name} plan allows a maximum of ${packageInfo.maxAiSystemsPerAudit} AI system${packageInfo.maxAiSystemsPerAudit !== 1 ? 's' : ''} per audit. Please upgrade to add more AI systems.`,
        code: 'PACKAGE_LIMIT_EXCEEDED',
        limitType: 'aiSystems',
        currentLimit: packageInfo.maxAiSystemsPerAudit,
        requested: aiSystemCount,
        requiresUpgrade: true,
      });
    }

    // Get the subscription to check if it's in trial
    const subscription = await prisma.subscription.findFirst({
      where: {
        organizationId: req.user!.organizationId,
      },
    });

    const audit = await prisma.audit.create({
      data: {
        name,
        description: description || null,
        organizationId: req.user!.organizationId,
        packageId,
        createdById: req.user!.id,
        status: 'draft',
        isTrial: subscription?.status === 'trial',
      },
    });

    // Link AI systems if provided
    if (aiSystemIds && aiSystemIds.length > 0) {
      await prisma.auditAiSystem.createMany({
        data: aiSystemIds.map((aiSystemId: string) => ({
          auditId: audit.id,
          aiSystemId,
        })),
      });
    }

    // Link frameworks if provided
    if (frameworkIds && frameworkIds.length > 0) {
      await prisma.auditFramework.createMany({
        data: frameworkIds.map((frameworkId: string) => ({
          auditId: audit.id,
          frameworkId,
          complianceStatus: 'pending',
        })),
      });
    }

    res.status(201).json({ audit });
  } catch (error) {
    console.error('Create audit error:', error);
    res.status(500).json({ message: 'Failed to create audit' });
  }
});

// PUT /api/audits/:id - Update an audit (org_admin or audit_manager only)
router.put('/:id', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, status } = req.body;

    // Verify audit belongs to organization
    const existingAudit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingAudit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    const audit = await prisma.audit.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
      },
    });

    res.json({ audit });
  } catch (error) {
    console.error('Update audit error:', error);
    res.status(500).json({ message: 'Failed to update audit' });
  }
});

// DELETE /api/audits/:id - Delete an audit (org_admin or audit_manager only)
router.delete('/:id', authorize('org_admin', 'audit_manager'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const existingAudit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!existingAudit) {
      return res.status(404).json({ message: 'Audit not found' });
    }

    // Delete related records first (due to foreign key constraints)
    await prisma.auditResponse.deleteMany({ where: { auditId: id } });
    await prisma.auditFramework.deleteMany({ where: { auditId: id } });
    await prisma.auditAiSystem.deleteMany({ where: { auditId: id } });
    await prisma.evidenceFile.deleteMany({ where: { auditId: id } });

    await prisma.audit.delete({ where: { id } });

    res.json({ message: 'Audit deleted successfully' });
  } catch (error) {
    console.error('Delete audit error:', error);
    res.status(500).json({ message: 'Failed to delete audit' });
  }
});

// GET /api/audits/:id/policy-evidence - Get policies linked as evidence
router.get('/:id/policy-evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    const policyEvidence = await prisma.auditPolicyEvidence.findMany({
      where: { auditId: id },
      include: {
        policy: {
          select: {
            id: true,
            title: true,
            summary: true,
            status: true,
            category: true,
            effectiveDate: true,
            owner: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
        linkedBy: {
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

    res.json({ policyEvidence });
  } catch (error) {
    console.error('Get policy evidence error:', error);
    res.status(500).json({ message: 'Failed to get policy evidence' });
  }
});

// POST /api/audits/:id/policy-evidence - Link a policy as evidence
router.post('/:id/policy-evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { policyId, description } = req.body;

    if (!policyId) {
      res.status(400).json({ message: 'Policy ID is required' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Verify policy belongs to organization and is published
    const policy = await prisma.policy.findFirst({
      where: {
        id: policyId,
        organizationId: req.user!.organizationId,
        status: 'published',
      },
    });

    if (!policy) {
      res.status(404).json({ message: 'Published policy not found' });
      return;
    }

    // Check if already linked
    const existing = await prisma.auditPolicyEvidence.findFirst({
      where: {
        auditId: id,
        policyId,
      },
    });

    if (existing) {
      res.status(400).json({ message: 'Policy is already linked as evidence' });
      return;
    }

    const evidence = await prisma.auditPolicyEvidence.create({
      data: {
        auditId: id,
        policyId,
        description: description || null,
        linkedById: req.user!.id,
      },
      include: {
        policy: {
          select: {
            id: true,
            title: true,
            summary: true,
            status: true,
            category: true,
          },
        },
        linkedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    res.status(201).json({ evidence, message: 'Policy linked as evidence' });
  } catch (error) {
    console.error('Link policy evidence error:', error);
    res.status(500).json({ message: 'Failed to link policy as evidence' });
  }
});

// DELETE /api/audits/:id/policy-evidence/:policyId - Unlink a policy from evidence
router.delete('/:id/policy-evidence/:policyId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, policyId } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Find and delete the evidence link
    const evidence = await prisma.auditPolicyEvidence.findFirst({
      where: {
        auditId: id,
        policyId,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Policy evidence link not found' });
      return;
    }

    await prisma.auditPolicyEvidence.delete({
      where: { id: evidence.id },
    });

    res.json({ message: 'Policy unlinked from evidence' });
  } catch (error) {
    console.error('Unlink policy evidence error:', error);
    res.status(500).json({ message: 'Failed to unlink policy from evidence' });
  }
});

// GET /api/audits/:id/available-policies - Get published policies that can be linked
router.get('/:id/available-policies', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Get already linked policy IDs
    const linkedPolicies = await prisma.auditPolicyEvidence.findMany({
      where: { auditId: id },
      select: { policyId: true },
    });

    const linkedPolicyIds = linkedPolicies.map(p => p.policyId);

    // Get published policies not yet linked
    const policies = await prisma.policy.findMany({
      where: {
        organizationId: req.user!.organizationId,
        status: 'published',
        id: {
          notIn: linkedPolicyIds.length > 0 ? linkedPolicyIds : ['none'],
        },
      },
      select: {
        id: true,
        title: true,
        summary: true,
        category: true,
        effectiveDate: true,
        owner: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        title: 'asc',
      },
    });

    res.json({ policies });
  } catch (error) {
    console.error('Get available policies error:', error);
    res.status(500).json({ message: 'Failed to get available policies' });
  }
});

// GET /api/audits/:id/questions - Get questions for the audit's frameworks
router.get('/:id/questions', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        frameworks: {
          include: {
            framework: {
              include: {
                controls: {
                  orderBy: { sortOrder: 'asc' },
                  include: {
                    questions: {
                      orderBy: { sortOrder: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
        responses: true,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Flatten questions from all frameworks
    const questions = audit.frameworks.flatMap(af =>
      af.framework.controls.flatMap(control =>
        control.questions.map(q => ({
          ...q,
          controlCode: control.code,
          controlTitle: control.title,
          frameworkName: af.framework.name,
          frameworkId: af.framework.id,
        }))
      )
    );

    // Map responses by questionId for easy lookup
    const responseMap = new Map(
      audit.responses.map(r => [r.questionId, r])
    );

    // Add response status to each question
    const questionsWithStatus = questions.map(q => {
      const response = responseMap.get(q.id);
      return {
        ...q,
        response: response || null,
        answered: response ? !response.skipped : false,
        skipped: response?.skipped || false,
      };
    });

    // Count answered (non-skipped) and skipped questions
    const answeredCount = audit.responses.filter(r => !r.skipped).length;
    const skippedCount = audit.responses.filter(r => r.skipped).length;

    res.json({
      questions: questionsWithStatus,
      totalQuestions: questions.length,
      answeredQuestions: answeredCount,
      skippedQuestions: skippedCount,
    });
  } catch (error) {
    console.error('Get audit questions error:', error);
    res.status(500).json({ message: 'Failed to get audit questions' });
  }
});

// POST /api/audits/:id/responses - Submit a response for a question
router.post('/:id/responses', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { questionId, responseValue } = req.body;

    if (!questionId || responseValue === undefined) {
      res.status(400).json({ message: 'Question ID and response value are required' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Verify the question exists and belongs to a framework in this audit
    const question = await prisma.question.findFirst({
      where: { id: questionId },
      include: {
        control: {
          include: {
            framework: true,
          },
        },
      },
    });

    if (!question) {
      res.status(404).json({ message: 'Question not found' });
      return;
    }

    // Verify the question's framework is linked to this audit
    const auditFramework = await prisma.auditFramework.findFirst({
      where: {
        auditId: id,
        frameworkId: question.control.framework.id,
      },
    });

    if (!auditFramework) {
      res.status(400).json({ message: 'Question does not belong to this audit\'s frameworks' });
      return;
    }

    // Validate response based on question type
    const validationError = validateResponse(question.questionType, responseValue, question.options);
    if (validationError) {
      res.status(400).json({ message: validationError });
      return;
    }

    // Check if response already exists (upsert)
    const existingResponse = await prisma.auditResponse.findFirst({
      where: {
        auditId: id,
        questionId,
      },
    });

    let response;
    if (existingResponse) {
      response = await prisma.auditResponse.update({
        where: { id: existingResponse.id },
        data: {
          responseValue,
          answeredAt: new Date(),
        },
        include: {
          question: true,
        },
      });
    } else {
      response = await prisma.auditResponse.create({
        data: {
          auditId: id,
          questionId,
          responseValue,
          answeredById: req.user!.id,
          answeredAt: new Date(),
        },
        include: {
          question: true,
        },
      });
    }

    // Update audit status if needed
    if (audit.status === 'draft') {
      await prisma.audit.update({
        where: { id },
        data: { status: 'questionnaire_in_progress' },
      });
    }

    res.status(existingResponse ? 200 : 201).json({
      response,
      message: existingResponse ? 'Response updated' : 'Response submitted',
    });
  } catch (error) {
    console.error('Submit audit response error:', error);
    res.status(500).json({ message: 'Failed to submit response' });
  }
});

// Helper function to validate response based on question type
function validateResponse(
  questionType: string,
  responseValue: any,
  options: any
): string | null {
  switch (questionType) {
    case 'yes_no':
      if (typeof responseValue !== 'object' || !['yes', 'no'].includes(responseValue.answer?.toLowerCase())) {
        return 'Yes/No question requires an answer of "yes" or "no"';
      }
      break;
    case 'multiple_choice':
      if (typeof responseValue !== 'object' || !responseValue.answer) {
        return 'Multiple choice question requires an answer';
      }
      // Validate that the selected option is in the options list if options exist
      if (options && Array.isArray(options)) {
        const selectedOption = responseValue.answer;
        if (!options.includes(selectedOption)) {
          return `Invalid option selected. Valid options are: ${options.join(', ')}`;
        }
      }
      break;
    case 'free_text':
      if (typeof responseValue !== 'object' || typeof responseValue.answer !== 'string') {
        return 'Free text question requires a text answer';
      }
      break;
    case 'numeric':
      if (typeof responseValue !== 'object' || typeof responseValue.answer !== 'number') {
        return 'Numeric question requires a number answer';
      }
      break;
    default:
      return 'Unknown question type';
  }
  return null;
}

// GET /api/audits/:id/responses - Get all responses for an audit
router.get('/:id/responses', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    const responses = await prisma.auditResponse.findMany({
      where: { auditId: id },
      include: {
        question: {
          include: {
            control: {
              include: {
                framework: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
        answeredBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        answeredAt: 'desc',
      },
    });

    res.json({ responses });
  } catch (error) {
    console.error('Get audit responses error:', error);
    res.status(500).json({ message: 'Failed to get responses' });
  }
});

// POST /api/audits/:id/skip - Skip a question
router.post('/:id/skip', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { questionId, skipReason } = req.body;

    if (!questionId) {
      res.status(400).json({ message: 'Question ID is required' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Verify the question exists and belongs to a framework in this audit
    const question = await prisma.question.findFirst({
      where: { id: questionId },
      include: {
        control: {
          include: {
            framework: true,
          },
        },
      },
    });

    if (!question) {
      res.status(404).json({ message: 'Question not found' });
      return;
    }

    // Verify the question's framework is linked to this audit
    const auditFramework = await prisma.auditFramework.findFirst({
      where: {
        auditId: id,
        frameworkId: question.control.framework.id,
      },
    });

    if (!auditFramework) {
      res.status(400).json({ message: 'Question does not belong to this audit\'s frameworks' });
      return;
    }

    // Check if response already exists (upsert)
    const existingResponse = await prisma.auditResponse.findFirst({
      where: {
        auditId: id,
        questionId,
      },
    });

    let response;
    if (existingResponse) {
      response = await prisma.auditResponse.update({
        where: { id: existingResponse.id },
        data: {
          skipped: true,
          skipReason: skipReason || null,
          responseValue: { skipped: true },
          answeredAt: new Date(),
        },
        include: {
          question: true,
        },
      });
    } else {
      response = await prisma.auditResponse.create({
        data: {
          auditId: id,
          questionId,
          skipped: true,
          skipReason: skipReason || null,
          responseValue: { skipped: true },
          answeredById: req.user!.id,
          answeredAt: new Date(),
        },
        include: {
          question: true,
        },
      });
    }

    // Update audit status if needed
    if (audit.status === 'draft') {
      await prisma.audit.update({
        where: { id },
        data: { status: 'questionnaire_in_progress' },
      });
    }

    res.status(existingResponse ? 200 : 201).json({
      response,
      message: existingResponse ? 'Question skip status updated' : 'Question skipped',
    });
  } catch (error) {
    console.error('Skip question error:', error);
    res.status(500).json({ message: 'Failed to skip question' });
  }
});

// GET /api/audits/:id/skipped - Get all skipped questions for an audit
router.get('/:id/skipped', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    const skippedResponses = await prisma.auditResponse.findMany({
      where: {
        auditId: id,
        skipped: true,
      },
      include: {
        question: {
          include: {
            control: {
              include: {
                framework: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
        answeredBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: {
        answeredAt: 'desc',
      },
    });

    res.json({
      skippedQuestions: skippedResponses,
      count: skippedResponses.length,
    });
  } catch (error) {
    console.error('Get skipped questions error:', error);
    res.status(500).json({ message: 'Failed to get skipped questions' });
  }
});

// POST /api/audits/:id/unskip - Unskip a question (mark it as pending again)
router.post('/:id/unskip', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { questionId } = req.body;

    if (!questionId) {
      res.status(400).json({ message: 'Question ID is required' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Find and delete the skipped response
    const existingResponse = await prisma.auditResponse.findFirst({
      where: {
        auditId: id,
        questionId,
        skipped: true,
      },
    });

    if (!existingResponse) {
      res.status(404).json({ message: 'Skipped question not found' });
      return;
    }

    // Delete the response so it shows as unanswered
    await prisma.auditResponse.delete({
      where: { id: existingResponse.id },
    });

    res.json({ message: 'Question unskipped successfully' });
  } catch (error) {
    console.error('Unskip question error:', error);
    res.status(500).json({ message: 'Failed to unskip question' });
  }
});

// ============================================================
// Evidence Endpoints
// ============================================================

// POST /api/audits/:id/evidence - Upload evidence file
router.post('/:id/evidence', upload.single('file'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { description } = req.body;

    if (!req.file) {
      res.status(400).json({ message: 'No file uploaded' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        package: true,
        evidenceFiles: true,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Check evidence file limit
    if (audit.package.maxEvidenceFiles !== 999 && audit.package.maxEvidenceFiles !== -1) {
      if (audit.evidenceFiles.length >= audit.package.maxEvidenceFiles) {
        res.status(403).json({
          message: `Your ${audit.package.name} plan allows a maximum of ${audit.package.maxEvidenceFiles} evidence files. Please upgrade to add more.`,
          code: 'PACKAGE_LIMIT_EXCEEDED',
          limitType: 'evidenceFiles',
          currentLimit: audit.package.maxEvidenceFiles,
          requiresUpgrade: true,
        });
        return;
      }
    }

    const evidence = await prisma.evidenceFile.create({
      data: {
        organizationId: req.user!.organizationId,
        auditId: id,
        fileName: req.file.originalname,
        fileType: req.file.mimetype,
        fileSize: req.file.size,
        storageKey: req.file.filename,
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
        questionLinks: {
          include: {
            question: true,
          },
        },
      },
    });

    res.status(201).json({ evidence, message: 'Evidence uploaded successfully' });
  } catch (error) {
    console.error('Upload evidence error:', error);
    res.status(500).json({ message: 'Failed to upload evidence' });
  }
});

// GET /api/audits/:id/evidence - Get all evidence files for an audit
router.get('/:id/evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    const evidenceFiles = await prisma.evidenceFile.findMany({
      where: { auditId: id },
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        questionLinks: {
          include: {
            question: {
              include: {
                control: {
                  select: {
                    code: true,
                    title: true,
                  },
                },
              },
            },
          },
        },
        controlLinks: {
          include: {
            control: {
              select: {
                id: true,
                code: true,
                title: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ evidenceFiles });
  } catch (error) {
    console.error('Get evidence files error:', error);
    res.status(500).json({ message: 'Failed to get evidence files' });
  }
});

// DELETE /api/audits/:id/evidence/:evidenceId - Delete evidence file
router.delete('/:id/evidence/:evidenceId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, evidenceId } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Find evidence file
    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        auditId: id,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Evidence file not found' });
      return;
    }

    // Delete file from filesystem
    const filePath = path.join(process.cwd(), 'uploads', 'evidence', evidence.storageKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Delete from database (cascade will delete links)
    await prisma.evidenceFile.delete({
      where: { id: evidenceId },
    });

    res.json({ message: 'Evidence file deleted successfully' });
  } catch (error) {
    console.error('Delete evidence error:', error);
    res.status(500).json({ message: 'Failed to delete evidence' });
  }
});

// POST /api/audits/:id/evidence/:evidenceId/link-question - Link evidence to a question
router.post('/:id/evidence/:evidenceId/link-question', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, evidenceId } = req.params;
    const { questionId } = req.body;

    if (!questionId) {
      res.status(400).json({ message: 'Question ID is required' });
      return;
    }

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Verify evidence file belongs to this audit
    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        auditId: id,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Evidence file not found' });
      return;
    }

    // Verify question exists
    const question = await prisma.question.findUnique({
      where: { id: questionId },
    });

    if (!question) {
      res.status(404).json({ message: 'Question not found' });
      return;
    }

    // Check if link already exists
    const existingLink = await prisma.evidenceQuestionLink.findFirst({
      where: {
        evidenceId,
        questionId,
      },
    });

    if (existingLink) {
      res.status(400).json({ message: 'Evidence is already linked to this question' });
      return;
    }

    const link = await prisma.evidenceQuestionLink.create({
      data: {
        evidenceId,
        questionId,
      },
      include: {
        question: {
          include: {
            control: {
              select: {
                code: true,
                title: true,
              },
            },
          },
        },
      },
    });

    res.status(201).json({ link, message: 'Evidence linked to question' });
  } catch (error) {
    console.error('Link evidence to question error:', error);
    res.status(500).json({ message: 'Failed to link evidence to question' });
  }
});

// DELETE /api/audits/:id/evidence/:evidenceId/link-question/:questionId - Unlink evidence from question
router.delete('/:id/evidence/:evidenceId/link-question/:questionId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, evidenceId, questionId } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Verify evidence belongs to this audit
    const evidence = await prisma.evidenceFile.findFirst({
      where: {
        id: evidenceId,
        auditId: id,
      },
    });

    if (!evidence) {
      res.status(404).json({ message: 'Evidence file not found' });
      return;
    }

    // Find and delete link
    const link = await prisma.evidenceQuestionLink.findFirst({
      where: {
        evidenceId,
        questionId,
      },
    });

    if (!link) {
      res.status(404).json({ message: 'Link not found' });
      return;
    }

    await prisma.evidenceQuestionLink.delete({
      where: { id: link.id },
    });

    res.json({ message: 'Evidence unlinked from question' });
  } catch (error) {
    console.error('Unlink evidence from question error:', error);
    res.status(500).json({ message: 'Failed to unlink evidence from question' });
  }
});

// GET /api/audits/:id/questions/:questionId/evidence - Get evidence linked to a specific question
router.get('/:id/questions/:questionId/evidence', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id, questionId } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Get evidence files linked to this question for this audit
    const evidenceLinks = await prisma.evidenceQuestionLink.findMany({
      where: {
        questionId,
        evidence: {
          auditId: id,
        },
      },
      include: {
        evidence: {
          include: {
            uploadedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    const evidenceFiles = evidenceLinks.map(link => link.evidence);

    res.json({ evidenceFiles });
  } catch (error) {
    console.error('Get question evidence error:', error);
    res.status(500).json({ message: 'Failed to get evidence for question' });
  }
});

// ============================================================
// Analysis Endpoints
// ============================================================

// Store SSE clients by audit ID for broadcasting progress updates
const sseClients = new Map<string, Response[]>();

// POST /api/audits/:id/analyze - Start audit analysis
router.post('/:id/analyze', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { simulateFailure } = req.body; // For testing purposes

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        responses: true,
        frameworks: true,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Check if there are any responses to analyze
    if (audit.responses.length === 0) {
      res.status(400).json({ message: 'No questionnaire responses to analyze. Please complete the questionnaire first.' });
      return;
    }

    // Check if already analyzing
    if (audit.status === 'analysis_in_progress') {
      const existingJob = await prisma.analysisJob.findFirst({
        where: {
          auditId: id,
          status: { in: ['queued', 'processing'] },
        },
      });
      if (existingJob) {
        res.status(400).json({
          message: 'Analysis already in progress',
          jobId: existingJob.id,
          progress: existingJob.progress,
        });
        return;
      }
    }

    // Create analysis job
    const job = await prisma.analysisJob.create({
      data: {
        auditId: id,
        jobType: 'overall_scoring',
        status: 'processing',
        progress: 0,
        startedAt: new Date(),
      },
    });

    // Update audit status
    await prisma.audit.update({
      where: { id },
      data: { status: 'analysis_in_progress' },
    });

    // Start async analysis (simulated for now)
    runAnalysis(id, job.id, simulateFailure === true);

    res.status(202).json({
      message: 'Analysis started',
      jobId: job.id,
      status: 'processing',
    });
  } catch (error) {
    console.error('Start analysis error:', error);
    res.status(500).json({ message: 'Failed to start analysis' });
  }
});

// GET /api/audits/:id/analysis/progress - SSE endpoint for real-time progress
router.get('/:id/analysis/progress', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');

    // Add client to the list
    if (!sseClients.has(id)) {
      sseClients.set(id, []);
    }
    sseClients.get(id)!.push(res);

    // Send current status immediately
    const job = await prisma.analysisJob.findFirst({
      where: {
        auditId: id,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (job) {
      res.write(`data: ${JSON.stringify({
        type: 'status',
        jobId: job.id,
        status: job.status,
        progress: job.progress,
        completedAt: job.completedAt,
      })}\n\n`);
    }

    // Handle client disconnect
    req.on('close', () => {
      const clients = sseClients.get(id);
      if (clients) {
        const index = clients.indexOf(res);
        if (index > -1) {
          clients.splice(index, 1);
        }
        if (clients.length === 0) {
          sseClients.delete(id);
        }
      }
    });
  } catch (error) {
    console.error('SSE setup error:', error);
    res.status(500).json({ message: 'Failed to setup progress stream' });
  }
});

// GET /api/audits/:id/analysis/status - Get current analysis status
router.get('/:id/analysis/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    const job = await prisma.analysisJob.findFirst({
      where: {
        auditId: id,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!job) {
      res.json({
        status: 'not_started',
        message: 'No analysis has been started for this audit',
      });
      return;
    }

    res.json({
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      errorMessage: job.errorMessage,
      canRetry: job.status === 'failed',
    });
  } catch (error) {
    console.error('Get analysis status error:', error);
    res.status(500).json({ message: 'Failed to get analysis status' });
  }
});

// POST /api/audits/:id/analyze/retry - Retry a failed analysis
router.post('/:id/analyze/retry', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Verify audit belongs to organization
    const audit = await prisma.audit.findFirst({
      where: {
        id,
        organizationId: req.user!.organizationId,
      },
      include: {
        responses: true,
      },
    });

    if (!audit) {
      res.status(404).json({ message: 'Audit not found' });
      return;
    }

    // Get the latest job
    const latestJob = await prisma.analysisJob.findFirst({
      where: {
        auditId: id,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Check if there's a failed job to retry
    if (!latestJob) {
      res.status(400).json({ message: 'No analysis job found to retry' });
      return;
    }

    if (latestJob.status !== 'failed') {
      res.status(400).json({
        message: `Cannot retry analysis. Current status is '${latestJob.status}'. Only failed analyses can be retried.`,
        currentStatus: latestJob.status,
      });
      return;
    }

    // Check if there are any responses to analyze
    if (audit.responses.length === 0) {
      res.status(400).json({ message: 'No questionnaire responses to analyze. Please complete the questionnaire first.' });
      return;
    }

    // Create a new analysis job
    const job = await prisma.analysisJob.create({
      data: {
        auditId: id,
        jobType: 'overall_scoring',
        status: 'processing',
        progress: 0,
        attempts: (latestJob.attempts || 0) + 1,
        startedAt: new Date(),
      },
    });

    // Update audit status back to analysis_in_progress
    await prisma.audit.update({
      where: { id },
      data: { status: 'analysis_in_progress' },
    });

    // Start async analysis
    runAnalysis(id, job.id);

    res.status(202).json({
      message: 'Analysis retry started',
      jobId: job.id,
      status: 'processing',
      attemptNumber: job.attempts,
    });
  } catch (error) {
    console.error('Retry analysis error:', error);
    res.status(500).json({ message: 'Failed to retry analysis' });
  }
});

// Helper function to broadcast progress to SSE clients
function broadcastProgress(auditId: string, data: any): void {
  const clients = sseClients.get(auditId);
  if (clients) {
    const message = `data: ${JSON.stringify(data)}\n\n`;
    clients.forEach(client => {
      client.write(message);
    });
  }
}

// Simulated analysis function (in production this would call AI services)
async function runAnalysis(auditId: string, jobId: string, simulateFailure: boolean = false): Promise<void> {
  try {
    // Get audit with responses, frameworks, and AI systems
    const audit = await prisma.audit.findUnique({
      where: { id: auditId },
      include: {
        responses: {
          include: {
            question: true,
          },
        },
        frameworks: {
          include: {
            framework: true,
          },
        },
        aiSystems: {
          include: {
            aiSystem: {
              include: {
                frameworks: true,
              },
            },
          },
        },
      },
    });

    if (!audit) return;

    const totalResponses = audit.responses.filter(r => !r.skipped).length;
    let processed = 0;

    // Process each response (simulate AI scoring)
    for (const response of audit.responses) {
      if (response.skipped) continue;

      processed++;
      const progress = Math.round((processed / totalResponses) * 90); // 90% for response scoring

      // Simulate failure at 30% progress if requested
      if (simulateFailure && progress >= 30) {
        throw new Error('Simulated AI service connection failure - unable to reach analysis backend');
      }

      // Update job progress
      await prisma.analysisJob.update({
        where: { id: jobId },
        data: { progress },
      });

      // Broadcast progress
      broadcastProgress(auditId, {
        type: 'progress',
        jobId,
        progress,
        message: `Analyzing response ${processed} of ${totalResponses}`,
      });

      // Simulate AI processing time
      await new Promise(resolve => setTimeout(resolve, 200));

      // Generate simulated score (in production, this would call Claude API)
      const score = Math.floor(Math.random() * 40) + 60; // Random score 60-100
      const feedback = generateFeedback(response.question.questionType, score);
      const recommendations = generateRecommendations(score);

      await prisma.auditResponse.update({
        where: { id: response.id },
        data: {
          aiScore: score,
          aiFeedback: feedback,
          aiRecommendations: recommendations,
        },
      });
    }

    // Calculate overall score
    broadcastProgress(auditId, {
      type: 'progress',
      jobId,
      progress: 95,
      message: 'Calculating overall compliance score...',
    });

    const scoredResponses = await prisma.auditResponse.findMany({
      where: {
        auditId,
        skipped: false,
        aiScore: { not: null },
      },
      include: {
        question: true,
      },
    });

    // Calculate weighted average
    let totalWeight = 0;
    let weightedSum = 0;

    for (const response of scoredResponses) {
      const weight = Number(response.question.weight) || 1;
      const score = Number(response.aiScore) || 0;
      totalWeight += weight;
      weightedSum += score * weight;
    }

    const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

    // Determine certification level
    let certificationLevel: 'platinum' | 'gold' | 'silver' | 'bronze' | 'none' = 'none';
    if (overallScore >= 95) certificationLevel = 'platinum';
    else if (overallScore >= 85) certificationLevel = 'gold';
    else if (overallScore >= 75) certificationLevel = 'silver';
    else if (overallScore >= 60) certificationLevel = 'bronze';

    // Update audit with final scores
    await prisma.audit.update({
      where: { id: auditId },
      data: {
        status: 'completed',
        overallScore,
        certificationLevel,
        completedAt: new Date(),
      },
    });

    // Update framework scores
    for (const framework of audit.frameworks) {
      const frameworkResponses = scoredResponses.filter(r => {
        // This is a simplified check - in production, would need proper framework-question mapping
        return true;
      });

      const frameworkScore = overallScore; // Simplified - same as overall

      await prisma.auditFramework.update({
        where: { id: framework.id },
        data: {
          score: frameworkScore,
          complianceStatus: frameworkScore >= 75 ? 'compliant' : frameworkScore >= 50 ? 'partial' : 'non_compliant',
        },
      });
    }

    // Update AI system framework compliance status based on audit results
    for (const auditAiSystem of audit.aiSystems) {
      const aiSystem = auditAiSystem.aiSystem;

      // For each framework in the audit, update the corresponding AI system framework
      for (const auditFramework of audit.frameworks) {
        // Find the AI system framework mapping
        const aiSystemFramework = aiSystem.frameworks.find(
          asf => asf.frameworkId === auditFramework.frameworkId
        );

        if (aiSystemFramework) {
          // Determine compliance status based on audit score
          const complianceStatus = overallScore >= 75
            ? 'compliant'
            : overallScore >= 50
              ? 'in_progress'
              : 'non_compliant';

          await prisma.aiSystemFramework.update({
            where: { id: aiSystemFramework.id },
            data: {
              complianceStatus,
              lastAssessedAt: new Date(),
            },
          });
        }
      }

      // Update AI system's last audit date and score
      await prisma.aiSystem.update({
        where: { id: aiSystem.id },
        data: {
          lastAuditDate: new Date(),
          lastAuditScore: overallScore,
        },
      });
    }

    // Mark job as complete
    await prisma.analysisJob.update({
      where: { id: jobId },
      data: {
        status: 'completed',
        progress: 100,
        completedAt: new Date(),
        result: {
          overallScore,
          certificationLevel,
          responsesAnalyzed: scoredResponses.length,
        },
      },
    });

    // Broadcast completion
    broadcastProgress(auditId, {
      type: 'complete',
      jobId,
      progress: 100,
      message: 'Analysis complete!',
      overallScore,
      certificationLevel,
    });

  } catch (error) {
    console.error('Analysis error:', error);

    // Mark job as failed
    await prisma.analysisJob.update({
      where: { id: jobId },
      data: {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        completedAt: new Date(),
      },
    });

    // Update audit status
    await prisma.audit.update({
      where: { id: auditId },
      data: { status: 'review_pending' },
    });

    // Broadcast error
    broadcastProgress(auditId, {
      type: 'error',
      jobId,
      message: 'Analysis failed. Please try again.',
    });
  }
}

// Helper functions for simulated AI responses
function generateFeedback(questionType: string, score: number): string {
  if (score >= 85) {
    return 'Excellent response demonstrating strong compliance practices.';
  } else if (score >= 70) {
    return 'Good response with room for improvement in documentation or implementation.';
  } else if (score >= 50) {
    return 'Partial compliance detected. Key areas need attention.';
  } else {
    return 'Significant gaps identified. Immediate action recommended.';
  }
}

function generateRecommendations(score: number): string[] {
  const recommendations: string[] = [];

  if (score < 85) {
    recommendations.push('Review and update relevant documentation');
  }
  if (score < 70) {
    recommendations.push('Implement additional controls or safeguards');
    recommendations.push('Consider conducting internal audit review');
  }
  if (score < 50) {
    recommendations.push('Develop comprehensive remediation plan');
    recommendations.push('Engage stakeholders for process improvements');
  }

  return recommendations;
}

export default router;
