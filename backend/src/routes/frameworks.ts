import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();

// GET /api/frameworks - List all frameworks
router.get('/', async (req: Request, res: Response) => {
  try {
    const frameworks = await prisma.framework.findMany({
      where: {
        isActive: true,
      },
      orderBy: {
        name: 'asc',
      },
    });

    res.json({ frameworks });
  } catch (error) {
    console.error('Get frameworks error:', error);
    res.status(500).json({ message: 'Failed to get frameworks' });
  }
});

// GET /api/frameworks/:id - Get framework details with controls and questions
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const framework = await prisma.framework.findUnique({
      where: { id },
      include: {
        controls: {
          orderBy: {
            sortOrder: 'asc',
          },
          include: {
            questions: {
              orderBy: {
                sortOrder: 'asc',
              },
            },
          },
        },
      },
    });

    if (!framework) {
      return res.status(404).json({ message: 'Framework not found' });
    }

    res.json({ framework });
  } catch (error) {
    console.error('Get framework error:', error);
    res.status(500).json({ message: 'Failed to get framework' });
  }
});

export default router;
