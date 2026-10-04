import { type Request, type Response } from 'express';
import http from 'http';
import { db } from './db.ts';
import { processService } from './process-service.ts';

export function createProxyHandler() {
  return (req: Request, res: Response) => {
    const projectId = req.params.projectId;
    const project = db.getProject(projectId);

    if (!project) {
      return res.status(404).send(`Project ${projectId} not found`);
    }

    if (project.status !== 'running') {
      return res.status(503).send(`
        <html>
          <body style="background:#09090b;color:#f4f4f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
            <div style="text-align:center;padding:24px;border:1px solid #27272a;border-radius:12px;background:#18181b;">
              <h2 style="margin:0 0 12px 0;">Project "${project.name}" is ${project.status}</h2>
              <p style="color:#a1a1aa;margin:0;">Please start or deploy the application from the Host Web 11 dashboard.</p>
            </div>
          </body>
        </html>
      `);
    }

    const port = project.assignedPort || project.port;
    if (!port) {
      return res.status(400).send('This project does not have an exposed web port.');
    }

    // Strip `/proxy/:projectId` prefix from URL to proxy upstream
    let subPath = req.url;
    const prefix = `/proxy/${projectId}`;
    if (subPath.startsWith(prefix)) {
      subPath = subPath.slice(prefix.length) || '/';
    }

    const proxyReq = http.request(
      {
        host: '127.0.0.1',
        port,
        path: subPath,
        method: req.method,
        headers: {
          ...req.headers,
          host: `127.0.0.1:${port}`,
          'x-forwarded-for': req.ip,
          'x-forwarded-proto': req.protocol,
        },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', (err) => {
      res.status(502).send(`
        <html>
          <body style="background:#09090b;color:#f4f4f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
            <div style="text-align:center;padding:24px;border:1px solid #ef4444;border-radius:12px;background:#18181b;">
              <h2 style="color:#ef4444;margin:0 0 12px 0;">502 Bad Gateway</h2>
              <p style="color:#a1a1aa;margin:0;">Unable to connect to internal application on port ${port}.</p>
              <pre style="margin-top:12px;color:#f87171;font-size:12px;">${err.message}</pre>
            </div>
          </body>
        </html>
      `);
    });

    req.pipe(proxyReq);
  };
}
