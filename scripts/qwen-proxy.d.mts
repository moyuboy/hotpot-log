import type { IncomingMessage, ServerResponse } from 'node:http';
export function handleQwenProxy(req: IncomingMessage, res: ServerResponse): Promise<boolean>;
