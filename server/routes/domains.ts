import { Router, type Request, type Response } from 'express';
import { db } from '../db.ts';

const router = Router();

// GET /api/domains
router.get('/', (req: Request, res: Response) => {
  const projects = db.getProjects();
  const domains = projects
    .filter((p) => p.assignedPort || p.port)
    .map((p) => ({
      projectId: p.id,
      projectName: p.name,
      port: p.assignedPort || p.port,
      publicUrl: p.publicUrl || `/proxy/${p.id}/`,
      status: p.status,
      type: p.type,
      updatedAt: p.updatedAt,
    }));
  res.json(domains);
});

export default router;
