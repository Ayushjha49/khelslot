import { Router } from 'express';

// No controller/service here on purpose: there's no business logic to separate.
// Every real feature module follows routes -> controller -> service (see docs/CONVENTIONS.md).
export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({ success: true, data: { status: 'ok' } });
});
