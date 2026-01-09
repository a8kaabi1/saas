import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import fetch from 'node-fetch';

const router = Router();
const prisma = new PrismaClient();

// All routes require authentication
router.use(authenticate);

// Get Slack integration config for current org
router.get('/config', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { organizationId: true },
    });

    if (!user?.organizationId) {
      return res.status(400).json({ message: 'User not associated with an organization' });
    }

    const integration = await prisma.slackIntegration.findUnique({
      where: { organizationId: user.organizationId },
    });

    if (!integration) {
      return res.json({
        configured: false,
        config: null
      });
    }

    res.json({
      configured: true,
      config: {
        id: integration.id,
        channelName: integration.channelName,
        notificationTriggers: integration.notificationTriggers,
        isActive: integration.isActive,
        // Don't expose full webhook URL for security - just show if it's set
        hasWebhookUrl: !!integration.webhookUrl,
        createdAt: integration.createdAt,
        updatedAt: integration.updatedAt,
      }
    });
  } catch (error) {
    console.error('Error fetching Slack config:', error);
    res.status(500).json({ message: 'Failed to fetch Slack configuration' });
  }
});

// Save/Update Slack integration config
router.post('/config', async (req: Request, res: Response) => {
  try {
    const { webhookUrl, channelName, notificationTriggers, isActive } = req.body;

    // Validate webhook URL format
    if (webhookUrl && !webhookUrl.startsWith('https://hooks.slack.com/')) {
      return res.status(400).json({ message: 'Invalid Slack webhook URL format' });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { organizationId: true, role: true },
    });

    if (!user?.organizationId) {
      return res.status(400).json({ message: 'User not associated with an organization' });
    }

    // Only org_admin can configure integrations
    if (user.role !== 'org_admin') {
      return res.status(403).json({ message: 'Only organization admins can configure integrations' });
    }

    // Check if integration exists
    const existing = await prisma.slackIntegration.findUnique({
      where: { organizationId: user.organizationId },
    });

    let integration;
    if (existing) {
      // Update existing
      integration = await prisma.slackIntegration.update({
        where: { organizationId: user.organizationId },
        data: {
          ...(webhookUrl && { webhookUrl }),
          ...(channelName && { channelName }),
          ...(notificationTriggers !== undefined && { notificationTriggers }),
          ...(isActive !== undefined && { isActive }),
        },
      });
    } else {
      // Create new
      if (!webhookUrl || !channelName) {
        return res.status(400).json({ message: 'Webhook URL and channel name are required' });
      }
      integration = await prisma.slackIntegration.create({
        data: {
          organizationId: user.organizationId,
          webhookUrl,
          channelName,
          notificationTriggers: notificationTriggers || [],
          isActive: isActive ?? true,
        },
      });
    }

    res.json({
      message: 'Slack integration saved successfully',
      config: {
        id: integration.id,
        channelName: integration.channelName,
        notificationTriggers: integration.notificationTriggers,
        isActive: integration.isActive,
        hasWebhookUrl: !!integration.webhookUrl,
      }
    });
  } catch (error) {
    console.error('Error saving Slack config:', error);
    res.status(500).json({ message: 'Failed to save Slack configuration' });
  }
});

// Test Slack webhook
router.post('/test', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { organizationId: true, role: true },
    });

    if (!user?.organizationId) {
      return res.status(400).json({ message: 'User not associated with an organization' });
    }

    const integration = await prisma.slackIntegration.findUnique({
      where: { organizationId: user.organizationId },
    });

    if (!integration) {
      return res.status(400).json({ message: 'Slack integration not configured' });
    }

    // Send test message to Slack
    const testMessage = {
      text: '🎉 *AuditAI Test Message*',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '🎉 *AuditAI Test Message*\n\nYour Slack integration is working correctly! You will receive notifications for the events you\'ve configured.',
          },
        },
        {
          type: 'context',
          elements: [
            {
              type: 'mrkdwn',
              text: `Sent at ${new Date().toLocaleString()}`,
            },
          ],
        },
      ],
    };

    const response = await fetch(integration.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testMessage),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Slack API error:', errorText);
      return res.status(400).json({ message: 'Failed to send test message to Slack. Please check your webhook URL.' });
    }

    res.json({ message: 'Test message sent successfully! Check your Slack channel.' });
  } catch (error) {
    console.error('Error testing Slack:', error);
    res.status(500).json({ message: 'Failed to test Slack integration' });
  }
});

// Delete Slack integration
router.delete('/config', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { organizationId: true, role: true },
    });

    if (!user?.organizationId) {
      return res.status(400).json({ message: 'User not associated with an organization' });
    }

    if (user.role !== 'org_admin') {
      return res.status(403).json({ message: 'Only organization admins can delete integrations' });
    }

    await prisma.slackIntegration.delete({
      where: { organizationId: user.organizationId },
    });

    res.json({ message: 'Slack integration removed successfully' });
  } catch (error) {
    console.error('Error deleting Slack config:', error);
    res.status(500).json({ message: 'Failed to delete Slack configuration' });
  }
});

export default router;
