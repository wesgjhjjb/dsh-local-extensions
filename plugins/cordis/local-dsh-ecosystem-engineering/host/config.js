import z from '@deepseek-ai/schemastery';
export const Config=z.object({
 auditRoots:z.array(z.string()).default([]).description('Operator-authorized local directories for read-only package and character audits.'),
 gitlab:z.object({
  enabled:z.boolean().default(false),
  url:z.string(),cwd:z.string(),stateDir:z.string(),
  webhookSecretEnv:z.string().default('DSH_GITLAB_WEBHOOK_SECRET'),
  apiTokenEnv:z.string().default('DSH_GITLAB_API_TOKEN'),
  allowedProjectIds:z.array(z.number()),allowedUserIds:z.array(z.number()),
  commandPrefix:z.string().default('/dsh'),
  agentPreset:z.string(),timeoutMs:z.number().default(60000),
  host:z.string().default('127.0.0.1'),port:z.number(),
  allowOutbound:z.boolean().default(false),autoRun:z.boolean().default(false)
 }).default({enabled:false})
});
