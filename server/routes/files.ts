import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { db } from '../db.ts';
import { daytona } from '../daytona.ts';
import { fileService } from '../file-service.ts';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// GET /api/projects/:id/files - Tree
router.get('/:id/files', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const sandbox = await daytona.getOrCreateSandbox(project);
    const tree = fileService.getFileTree(sandbox.workspacePath);
    res.json(tree);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/projects/:id/files/content
router.get('/:id/files/content', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: 'Path is required' });

    const sandbox = await daytona.getOrCreateSandbox(project);
    const content = fileService.readFile(sandbox.workspacePath, filePath);
    res.json({ content });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/files/content
router.post('/:id/files/content', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { path: filePath, content } = req.body;
    if (!filePath || content === undefined) {
      return res.status(400).json({ error: 'Path and content are required' });
    }

    const sandbox = await daytona.getOrCreateSandbox(project);
    fileService.writeFile(sandbox.workspacePath, filePath, content);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/files/upload
router.post('/:id/files/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const sandbox = await daytona.getOrCreateSandbox(project);
    const isZip =
      req.file.mimetype === 'application/zip' ||
      req.file.mimetype === 'application/x-zip-compressed' ||
      req.file.originalname.endsWith('.zip');

    if (isZip) {
      fileService.extractZipBuffer(sandbox.workspacePath, req.file.buffer);
    } else {
      const relPath = req.body.path || req.file.originalname;
      fileService.writeFile(sandbox.workspacePath, relPath, req.file.buffer.toString('utf-8'));
    }

    res.json({ success: true, message: 'Upload processed successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/projects/:id/files
router.delete('/:id/files', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: 'Path is required' });

    const sandbox = await daytona.getOrCreateSandbox(project);
    fileService.deletePath(sandbox.workspacePath, filePath);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
