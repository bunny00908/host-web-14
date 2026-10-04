import { Router, type Request, type Response } from 'express';
import { db } from '../db.ts';
import { processService } from '../process-service.ts';

const router = Router();

// GET /api/projects/:id/logs
router.get('/:id/logs', (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const limit = parseInt((req.query.limit as string) || '1000', 10);
  const logs = db.getLogs(project.id, limit);
  res.json(logs);
});

// GET /api/projects/:id/logs/stream - Server-Sent Events (SSE)
router.get('/:id/logs/stream', (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  // Send initial historical logs
  const existing = db.getLogs(project.id, 200);
  res.write(`data: ${JSON.stringify({ type: 'init', logs: existing })}\n\n`);

  // Subscribe to live log emissions
  const unsubscribe = processService.subscribeLogs(project.id, (entry) => {
    res.write(`data: ${JSON.stringify({ type: 'log', entry })}\n\n`);
  });

  // Keep-alive ping every 15 seconds
  const pingInterval = setInterval(() => {
    res.write(': ping\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(pingInterval);
    unsubscribe();
  });
});

// POST /api/projects/:id/logs/clear
router.post('/:id/logs/clear', (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  db.clearLogs(project.id);
  res.json({ success: true, message: 'Logs cleared.' });
});

export default router;
