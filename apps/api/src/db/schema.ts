import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  decimal,
  boolean,
  timestamp,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// ── Enums ─────────────────────────────────────────────────────────────────────

export const orgPlanEnum = pgEnum('org_plan', ['starter', 'growth', 'enterprise']);

export const projectStatusEnum = pgEnum('project_status', [
  'active',
  'archived',
  'indexing',
  'error',
]);

export const specStatusEnum = pgEnum('spec_status', ['draft', 'approved', 'rejected']);

export const taskTypeEnum = pgEnum('task_type', ['requirements', 'build', 'monitoring']);

export const taskStatusEnum = pgEnum('task_status', [
  'pending',
  'running',
  'completed',
  'failed',
  'cancelled',
]);

export const agentErrorTypeEnum = pgEnum('agent_error_type', [
  'TIMEOUT',
  'RATE_LIMIT',
  'INVALID_OUTPUT',
  'DEPENDENCY_FAILURE',
  'CONTEXT_EXCEEDED',
  'AUTHENTICATION_FAILURE',
  'UNKNOWN',
]);

export const incidentStatusEnum = pgEnum('incident_status', [
  'open',
  'investigating',
  'resolved',
  'ignored',
]);

export const incidentSourceEnum = pgEnum('incident_source', [
  'cloudwatch',
  'datadog',
  'sentry',
  'pagerduty',
  'manual',
]);

export const prStatusEnum = pgEnum('pr_status', ['open', 'approved', 'merged', 'closed']);

export const userRoleEnum = pgEnum('user_role', ['owner', 'admin', 'engineer', 'viewer']);

// ── Organizations ─────────────────────────────────────────────────────────────

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull(),
    plan: orgPlanEnum('plan').notNull().default('starter'),
    creditsRemaining: integer('credits_remaining').notNull().default(1000),
    ssoConfig: jsonb('sso_config').$type<Record<string, unknown>>(),
    workosOrgId: varchar('workos_org_id', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    workosOrgIdIdx: uniqueIndex('organizations_workos_org_id_idx').on(t.workosOrgId),
  }),
);

// ── Users ─────────────────────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 320 }).notNull(),
    role: userRoleEnum('role').notNull().default('engineer'),
    workosUserId: varchar('workos_user_id', { length: 255 }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    emailOrgIdx: uniqueIndex('users_email_org_idx').on(t.email, t.orgId),
    orgIdIdx: index('users_org_id_idx').on(t.orgId),
  }),
);

// ── Projects ──────────────────────────────────────────────────────────────────

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    repoUrl: varchar('repo_url', { length: 2048 }).notNull(),
    platformMd: text('platform_md'),
    indexedAt: timestamp('indexed_at', { withTimezone: true }),
    status: projectStatusEnum('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdIdx: index('projects_org_id_idx').on(t.orgId),
    statusIdx: index('projects_status_idx').on(t.status),
  }),
);

// ── Specs ─────────────────────────────────────────────────────────────────────

export const specs = pgTable(
  'specs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 512 }).notNull(),
    content: text('content').notNull(),
    status: specStatusEnum('status').notNull().default('draft'),
    provenance: text('provenance'),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    projectIdIdx: index('specs_project_id_idx').on(t.projectId),
    statusIdx: index('specs_status_idx').on(t.status),
  }),
);

// ── Agent Tasks ───────────────────────────────────────────────────────────────

export const agentTasks = pgTable(
  'agent_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    type: taskTypeEnum('type').notNull(),
    status: taskStatusEnum('status').notNull().default('pending'),
    modelUsed: varchar('model_used', { length: 255 }),
    tokensUsed: integer('tokens_used'),
    costUsd: decimal('cost_usd', { precision: 12, scale: 6 }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    errorType: agentErrorTypeEnum('error_type'),
    errorMessage: text('error_message'),
    agentId: varchar('agent_id', { length: 255 }),
    inputPayload: jsonb('input_payload').$type<Record<string, unknown>>(),
    outputPayload: jsonb('output_payload').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    projectIdIdx: index('agent_tasks_project_id_idx').on(t.projectId),
    statusIdx: index('agent_tasks_status_idx').on(t.status),
    typeIdx: index('agent_tasks_type_idx').on(t.type),
    createdAtIdx: index('agent_tasks_created_at_idx').on(t.createdAt),
  }),
);

// ── Incidents ─────────────────────────────────────────────────────────────────

export const incidents = pgTable(
  'incidents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    source: incidentSourceEnum('source').notNull(),
    alertData: jsonb('alert_data').$type<Record<string, unknown>>().notNull(),
    rootCause: text('root_cause'),
    fixPrUrl: varchar('fix_pr_url', { length: 2048 }),
    status: incidentStatusEnum('status').notNull().default('open'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    projectIdIdx: index('incidents_project_id_idx').on(t.projectId),
    statusIdx: index('incidents_status_idx').on(t.status),
    sourceIdx: index('incidents_source_idx').on(t.source),
    createdAtIdx: index('incidents_created_at_idx').on(t.createdAt),
  }),
);

// ── Activity Log ──────────────────────────────────────────────────────────────

export const activityLog = pgTable(
  'activity_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    taskId: uuid('task_id').references(() => agentTasks.id, { onDelete: 'set null' }),
    agentId: varchar('agent_id', { length: 255 }),
    modelUsed: varchar('model_used', { length: 255 }),
    tokensUsed: integer('tokens_used'),
    costUsd: decimal('cost_usd', { precision: 12, scale: 6 }),
    action: varchar('action', { length: 512 }).notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdIdx: index('activity_log_org_id_idx').on(t.orgId),
    projectIdIdx: index('activity_log_project_id_idx').on(t.projectId),
    taskIdIdx: index('activity_log_task_id_idx').on(t.taskId),
    timestampIdx: index('activity_log_timestamp_idx').on(t.timestamp),
  }),
);

// ── Pull Requests ─────────────────────────────────────────────────────────────

export const pullRequests = pgTable(
  'pull_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id').references(() => agentTasks.id, { onDelete: 'set null' }),
    prUrl: varchar('pr_url', { length: 2048 }).notNull(),
    status: prStatusEnum('status').notNull().default('open'),
    securityPassed: boolean('security_passed'),
    mergedAt: timestamp('merged_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    projectIdIdx: index('pull_requests_project_id_idx').on(t.projectId),
    statusIdx: index('pull_requests_status_idx').on(t.status),
    taskIdIdx: index('pull_requests_task_id_idx').on(t.taskId),
  }),
);

// ── Relations ─────────────────────────────────────────────────────────────────

export const organizationsRelations = relations(organizations, ({ many }) => ({
  projects: many(projects),
  users: many(users),
  activityLog: many(activityLog),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [projects.orgId],
    references: [organizations.id],
  }),
  specs: many(specs),
  agentTasks: many(agentTasks),
  incidents: many(incidents),
  pullRequests: many(pullRequests),
  activityLog: many(activityLog),
}));

export const specsRelations = relations(specs, ({ one }) => ({
  project: one(projects, {
    fields: [specs.projectId],
    references: [projects.id],
  }),
  approver: one(users, {
    fields: [specs.approvedBy],
    references: [users.id],
  }),
}));

export const agentTasksRelations = relations(agentTasks, ({ one, many }) => ({
  project: one(projects, {
    fields: [agentTasks.projectId],
    references: [projects.id],
  }),
  pullRequests: many(pullRequests),
  activityLog: many(activityLog),
}));

export const incidentsRelations = relations(incidents, ({ one }) => ({
  project: one(projects, {
    fields: [incidents.projectId],
    references: [projects.id],
  }),
}));

export const activityLogRelations = relations(activityLog, ({ one }) => ({
  organization: one(organizations, {
    fields: [activityLog.orgId],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [activityLog.projectId],
    references: [projects.id],
  }),
  task: one(agentTasks, {
    fields: [activityLog.taskId],
    references: [agentTasks.id],
  }),
}));

export const pullRequestsRelations = relations(pullRequests, ({ one }) => ({
  project: one(projects, {
    fields: [pullRequests.projectId],
    references: [projects.id],
  }),
  task: one(agentTasks, {
    fields: [pullRequests.taskId],
    references: [agentTasks.id],
  }),
}));

// ── Type exports ──────────────────────────────────────────────────────────────

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Spec = typeof specs.$inferSelect;
export type NewSpec = typeof specs.$inferInsert;
export type AgentTask = typeof agentTasks.$inferSelect;
export type NewAgentTask = typeof agentTasks.$inferInsert;
export type Incident = typeof incidents.$inferSelect;
export type NewIncident = typeof incidents.$inferInsert;
export type ActivityLogRow = typeof activityLog.$inferSelect;
export type NewActivityLogRow = typeof activityLog.$inferInsert;
export type PullRequest = typeof pullRequests.$inferSelect;
export type NewPullRequest = typeof pullRequests.$inferInsert;
