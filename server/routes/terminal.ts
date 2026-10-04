import { Router, type Request, type Response } from 'express';
import { db } from '../db.ts';
import { daytona } from '../daytona.ts';
import { processService } from '../process-service.ts';

const router = Router();

// GET /api/projects/:id/terminal/session - Status of project's interactive terminal
router.get('/:id/terminal/session', (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const runtime = processService.getRuntime(project.id);
  const ptySession = daytona.getPTYSession(project.id);

  res.json({
    projectId: project.id,
    sandboxId: project.sandboxId,
    sandboxType: project.sandboxType,
    status: project.status,
    hasActiveProcess: Boolean(runtime?.localProcess || ptySession?.active),
    mode: project.status === 'running' ? 'process' : 'shell',
  });
});

// POST /api/projects/:id/terminal/input - Send input directly to process stdin (for OTP, 2FA, interactive prompts)
router.post('/:id/terminal/input', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { input } = req.body;
    if (typeof input !== 'string') {
      return res.status(400).json({ error: 'String "input" is required' });
    }

    const payload = input.endsWith('\n') ? input : input + '\n';
    await processService.writeStdin(project.id, payload);

    res.json({ success: true, message: 'Input sent to process stdin' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/terminal/resize - Resize project PTY
router.post('/:id/terminal/resize', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { cols, rows } = req.body;
    if (typeof cols === 'number' && typeof rows === 'number') {
      await daytona.resizePTY(project, cols, rows);
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/terminal/command - Execute auxiliary shell command inside project's dedicated sandbox
router.post('/:id/terminal/command', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { command } = req.body;
    if (!command || typeof command !== 'string') {
      return res.status(400).json({ error: 'Command string is required' });
    }

    const trimmed = command.trim();
    if (!trimmed) {
      return res.json({ stdout: '', stderr: '', exitCode: 0 });
    }

    processService.emitLog(project.id, 'info', 'runtime', `$ ${trimmed}`);

    const result = await daytona.executeCommand(project, trimmed, project.env, (chunk) => {
      processService.emitLog(project.id, 'info', 'runtime', chunk.trimEnd());
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/terminal - Legacy / smart multiplexer endpoint
router.post('/:id/terminal', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { command, input } = req.body;

    // Direct input mode
    if (input !== undefined) {
      const payload = typeof input === 'string' && input.endsWith('\n') ? input : `${input}\n`;
      await processService.writeStdin(project.id, payload);
      return res.json({ success: true, message: 'Input sent to process stdin' });
    }

    if (!command || typeof command !== 'string') {
      return res.status(400).json({ error: 'Command string is required' });
    }

    const trimmed = command.trim();
    if (!trimmed) {
      return res.json({ stdout: '', stderr: '', exitCode: 0 });
    }

    // Smart routing:
    // If the project is running and the user input looks like a Telegram confirmation code
    // (e.g. 5-6 digits like 79474) or phone number, write to STDIN instead of running bash -c!
    const isTelegramOtpOrInput = /^\d{4,7}$/.test(trimmed) || /^\+?\d{9,15}$/.test(trimmed);
    const runtime = processService.getRuntime(project.id);
    const hasRunningProcess = project.status === 'running' && Boolean(runtime?.localProcess || daytona.getPTYSession(project.id)?.active);

    if (hasRunningProcess && isTelegramOtpOrInput) {
      processService.emitLog(project.id, 'info', 'runtime', `[Sending confirmation code to process stdin: ********]`);
      await processService.writeStdin(project.id, `${trimmed}\n`);
      return res.json({ stdout: 'Sent to process stdin', stderr: '', exitCode: 0 });
    }

    // Otherwise, execute as shell command inside dedicated sandbox
    processService.emitLog(project.id, 'info', 'runtime', `$ ${trimmed}`);

    const result = await daytona.executeCommand(project, trimmed, project.env, (chunk) => {
      processService.emitLog(project.id, 'info', 'runtime', chunk.trimEnd());
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
