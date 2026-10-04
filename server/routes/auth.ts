import { Router, type Request, type Response } from 'express';

const router = Router();

// GET /api/auth/me
router.get('/me', (req: Request, res: Response) => {
  res.json({
    id: 'user_admin',
    name: 'Administrator',
    email: 'admin@hostweb11.internal',
    role: 'superadmin',
    permissions: ['all'],
  });
});

export default router;
