import { Router, Request, Response } from 'express';
import prisma from '../utils/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();

// GET /api/packages - List all available packages
router.get('/', async (req: Request, res: Response) => {
  try {
    const packages = await prisma.package.findMany({
      where: {
        isActive: true,
      },
      orderBy: {
        sortOrder: 'asc',
      },
    });

    res.json({ packages });
  } catch (error) {
    console.error('Get packages error:', error);
    res.status(500).json({ message: 'Failed to get packages' });
  }
});

// GET /api/packages/:id - Get package details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const pkg = await prisma.package.findUnique({
      where: { id },
    });

    if (!pkg) {
      return res.status(404).json({ message: 'Package not found' });
    }

    res.json({ package: pkg });
  } catch (error) {
    console.error('Get package error:', error);
    res.status(500).json({ message: 'Failed to get package' });
  }
});

export default router;
