import type { TAiPermission } from '../config/ai';
import type { IAiContext } from './aiActions';

/** Действие MCP: что видит нейросеть и что выполняется. */
export interface ITool {
  name: string;
  description: string;
  permission: TAiPermission;
  schema: object;
  run: (ctx: IAiContext, args: Record<string, unknown>) => Promise<unknown>;
}

export const str = (description: string) => ({ type: 'string', description });
