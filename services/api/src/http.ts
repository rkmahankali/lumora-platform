import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';

export const fail = (status: 400 | 401 | 403 | 404 | 409 | 410, message: string): never => {
  throw new HTTPException(status, { message });
};

export async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  const raw = await c.req.json().catch(() => fail(400, 'Request body must be JSON'));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) fail(400, z.prettifyError(parsed.error));
  return parsed.data as z.output<T>;
}
