BEGIN;
-- CreateEnum
CREATE TYPE "VersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "VisibilityMode" AS ENUM ('ALL_EMPLOYEES', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "StepType" AS ENUM ('APPROVAL', 'END');

-- CreateEnum
CREATE TYPE "AssignmentStrategy" AS ENUM ('SPECIFIC_USER', 'COMPANY', 'REQUESTER_DEPARTMENT');

-- CreateEnum
CREATE TYPE "TerminalOutcome" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TransitionEvent" AS ENUM ('APPROVE', 'REJECT');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ApprovalTaskStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EmailDeliveryStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "companies" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "can_manage_processes" BOOLEAN NOT NULL DEFAULT false,
    "can_manage_users" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "department_id" INTEGER,
    "role_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "invite_token_hash" TEXT,
    "invite_expires_at" TIMESTAMPTZ(3),
    "auth_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processes" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "processes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "process_versions" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "process_id" INTEGER NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" "VersionStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility_mode" "VisibilityMode" NOT NULL DEFAULT 'ALL_EMPLOYEES',
    "form_schema" JSONB NOT NULL DEFAULT '{"fields":[]}',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(3),

    CONSTRAINT "process_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "process_role_visibility" (
    "company_id" INTEGER NOT NULL,
    "process_version_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,

    CONSTRAINT "process_role_visibility_pkey" PRIMARY KEY ("company_id","process_version_id","role_id")
);

-- CreateTable
CREATE TABLE "process_department_visibility" (
    "company_id" INTEGER NOT NULL,
    "process_version_id" INTEGER NOT NULL,
    "department_id" INTEGER NOT NULL,

    CONSTRAINT "process_department_visibility_pkey" PRIMARY KEY ("company_id","process_version_id","department_id")
);

-- CreateTable
CREATE TABLE "workflow_steps" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "process_version_id" INTEGER NOT NULL,
    "assigned_role_id" INTEGER,
    "assigned_user_id" INTEGER,
    "step_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "step_type" "StepType" NOT NULL,
    "assignment_strategy" "AssignmentStrategy",
    "is_start" BOOLEAN NOT NULL DEFAULT false,
    "terminal_outcome" "TerminalOutcome",
    "position_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position_y" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "workflow_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transitions" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "process_version_id" INTEGER NOT NULL,
    "source_step_id" INTEGER NOT NULL,
    "target_step_id" INTEGER NOT NULL,
    "event" "TransitionEvent" NOT NULL,
    "conditions" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "transitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requests" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "process_version_id" INTEGER NOT NULL,
    "requester_id" INTEGER NOT NULL,
    "current_step_id" INTEGER,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "submitted_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_tasks" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "process_version_id" INTEGER NOT NULL,
    "request_id" INTEGER NOT NULL,
    "step_id" INTEGER NOT NULL,
    "decided_by_id" INTEGER,
    "status" "ApprovalTaskStatus" NOT NULL DEFAULT 'PENDING',
    "comment" TEXT,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "approval_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_task_candidates" (
    "company_id" INTEGER NOT NULL,
    "task_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,

    CONSTRAINT "approval_task_candidates_pkey" PRIMARY KEY ("company_id","task_id","user_id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "request_id" INTEGER NOT NULL,
    "actor_id" INTEGER,
    "event_type" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "request_id" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_deliveries" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "notification_id" INTEGER NOT NULL,
    "status" "EmailDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_company_id_id_key" ON "departments"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_company_id_name_key" ON "departments"("company_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "roles_company_id_id_key" ON "roles"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_company_id_name_key" ON "roles"("company_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_invite_token_hash_key" ON "users"("invite_token_hash");

-- CreateIndex
CREATE INDEX "users_company_id_role_id_department_id_is_active_idx" ON "users"("company_id", "role_id", "department_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "users_company_id_id_key" ON "users"("company_id", "id");

-- CreateIndex
CREATE INDEX "processes_company_id_is_active_idx" ON "processes"("company_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "processes_company_id_id_key" ON "processes"("company_id", "id");

-- CreateIndex
CREATE INDEX "process_versions_company_id_status_idx" ON "process_versions"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "process_versions_company_id_id_key" ON "process_versions"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "process_versions_process_id_version_number_key" ON "process_versions"("process_id", "version_number");

-- CreateIndex
CREATE INDEX "process_role_visibility_company_id_role_id_idx" ON "process_role_visibility"("company_id", "role_id");

-- CreateIndex
CREATE INDEX "process_department_visibility_company_id_department_id_idx" ON "process_department_visibility"("company_id", "department_id");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_steps_company_id_process_version_id_id_key" ON "workflow_steps"("company_id", "process_version_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_steps_process_version_id_step_key_key" ON "workflow_steps"("process_version_id", "step_key");

-- CreateIndex
CREATE INDEX "transitions_company_id_process_version_id_source_step_id_ev_idx" ON "transitions"("company_id", "process_version_id", "source_step_id", "event");

-- CreateIndex
CREATE INDEX "requests_company_id_status_idx" ON "requests"("company_id", "status");

-- CreateIndex
CREATE INDEX "requests_company_id_requester_id_created_at_idx" ON "requests"("company_id", "requester_id", "created_at");

-- CreateIndex
CREATE INDEX "requests_company_id_process_version_id_status_idx" ON "requests"("company_id", "process_version_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "requests_company_id_id_key" ON "requests"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "requests_company_id_process_version_id_id_key" ON "requests"("company_id", "process_version_id", "id");

-- CreateIndex
CREATE INDEX "approval_tasks_company_id_status_assigned_at_idx" ON "approval_tasks"("company_id", "status", "assigned_at");

-- CreateIndex
CREATE INDEX "approval_tasks_company_id_decided_by_id_decided_at_idx" ON "approval_tasks"("company_id", "decided_by_id", "decided_at");

-- CreateIndex
CREATE UNIQUE INDEX "approval_tasks_company_id_id_key" ON "approval_tasks"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_tasks_request_id_step_id_key" ON "approval_tasks"("request_id", "step_id");

-- CreateIndex
CREATE INDEX "approval_task_candidates_company_id_user_id_task_id_idx" ON "approval_task_candidates"("company_id", "user_id", "task_id");

-- CreateIndex
CREATE INDEX "audit_events_company_id_request_id_created_at_idx" ON "audit_events"("company_id", "request_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_company_id_user_id_is_read_created_at_idx" ON "notifications"("company_id", "user_id", "is_read", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_company_id_id_key" ON "notifications"("company_id", "id");

-- CreateIndex
CREATE INDEX "email_deliveries_status_next_attempt_at_idx" ON "email_deliveries"("status", "next_attempt_at");

-- CreateIndex
CREATE UNIQUE INDEX "email_deliveries_company_id_notification_id_key" ON "email_deliveries"("company_id", "notification_id");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_company_id_role_id_fkey" FOREIGN KEY ("company_id", "role_id") REFERENCES "roles"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processes" ADD CONSTRAINT "processes_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "process_versions" ADD CONSTRAINT "process_versions_company_id_process_id_fkey" FOREIGN KEY ("company_id", "process_id") REFERENCES "processes"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "process_role_visibility" ADD CONSTRAINT "process_role_visibility_company_id_process_version_id_fkey" FOREIGN KEY ("company_id", "process_version_id") REFERENCES "process_versions"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "process_role_visibility" ADD CONSTRAINT "process_role_visibility_company_id_role_id_fkey" FOREIGN KEY ("company_id", "role_id") REFERENCES "roles"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "process_department_visibility" ADD CONSTRAINT "process_department_visibility_company_id_process_version_i_fkey" FOREIGN KEY ("company_id", "process_version_id") REFERENCES "process_versions"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "process_department_visibility" ADD CONSTRAINT "process_department_visibility_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_company_id_process_version_id_fkey" FOREIGN KEY ("company_id", "process_version_id") REFERENCES "process_versions"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_company_id_assigned_role_id_fkey" FOREIGN KEY ("company_id", "assigned_role_id") REFERENCES "roles"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_company_id_assigned_user_id_fkey" FOREIGN KEY ("company_id", "assigned_user_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transitions" ADD CONSTRAINT "transitions_company_id_process_version_id_fkey" FOREIGN KEY ("company_id", "process_version_id") REFERENCES "process_versions"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transitions" ADD CONSTRAINT "transitions_company_id_process_version_id_source_step_id_fkey" FOREIGN KEY ("company_id", "process_version_id", "source_step_id") REFERENCES "workflow_steps"("company_id", "process_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transitions" ADD CONSTRAINT "transitions_company_id_process_version_id_target_step_id_fkey" FOREIGN KEY ("company_id", "process_version_id", "target_step_id") REFERENCES "workflow_steps"("company_id", "process_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_company_id_process_version_id_fkey" FOREIGN KEY ("company_id", "process_version_id") REFERENCES "process_versions"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_company_id_requester_id_fkey" FOREIGN KEY ("company_id", "requester_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_company_id_process_version_id_current_step_id_fkey" FOREIGN KEY ("company_id", "process_version_id", "current_step_id") REFERENCES "workflow_steps"("company_id", "process_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_tasks" ADD CONSTRAINT "approval_tasks_company_id_process_version_id_request_id_fkey" FOREIGN KEY ("company_id", "process_version_id", "request_id") REFERENCES "requests"("company_id", "process_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_tasks" ADD CONSTRAINT "approval_tasks_company_id_process_version_id_step_id_fkey" FOREIGN KEY ("company_id", "process_version_id", "step_id") REFERENCES "workflow_steps"("company_id", "process_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_tasks" ADD CONSTRAINT "approval_tasks_company_id_decided_by_id_fkey" FOREIGN KEY ("company_id", "decided_by_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_tasks" ADD CONSTRAINT "approval_tasks_company_id_id_decided_by_id_fkey" FOREIGN KEY ("company_id", "id", "decided_by_id") REFERENCES "approval_task_candidates"("company_id", "task_id", "user_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "approval_task_candidates" ADD CONSTRAINT "approval_task_candidates_company_id_task_id_fkey" FOREIGN KEY ("company_id", "task_id") REFERENCES "approval_tasks"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_task_candidates" ADD CONSTRAINT "approval_task_candidates_company_id_user_id_fkey" FOREIGN KEY ("company_id", "user_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_company_id_request_id_fkey" FOREIGN KEY ("company_id", "request_id") REFERENCES "requests"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_company_id_actor_id_fkey" FOREIGN KEY ("company_id", "actor_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_user_id_fkey" FOREIGN KEY ("company_id", "user_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_request_id_fkey" FOREIGN KEY ("company_id", "request_id") REFERENCES "requests"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_company_id_notification_id_fkey" FOREIGN KEY ("company_id", "notification_id") REFERENCES "notifications"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Organization integrity

ALTER TABLE users
ADD CONSTRAINT users_email_normalized_chk
CHECK (
    email = lower(btrim(email))
    AND email <> ''
);

ALTER TABLE users
ADD CONSTRAINT users_auth_version_chk
CHECK (auth_version >= 0);

ALTER TABLE users
ADD CONSTRAINT users_active_password_chk
CHECK (
    NOT is_active
    OR password_hash IS NOT NULL
);

ALTER TABLE users
ADD CONSTRAINT users_invitation_chk
CHECK (
    (invite_token_hash IS NULL)
        = (invite_expires_at IS NULL)
    AND (
        NOT is_active
        OR invite_token_hash IS NULL
    )
);

-- Process version integrity

ALTER TABLE process_versions
ADD CONSTRAINT process_versions_numbers_chk
CHECK (
    version_number >= 1
    AND revision >= 0
);

ALTER TABLE process_versions
ADD CONSTRAINT process_versions_publication_chk
CHECK (
    (status = 'DRAFT' AND published_at IS NULL)
    OR
    (
        status IN ('PUBLISHED', 'ARCHIVED')
        AND published_at IS NOT NULL
    )
);

ALTER TABLE process_versions
ADD CONSTRAINT process_versions_schema_chk
CHECK (
    jsonb_typeof(form_schema) = 'object'
    AND form_schema ? 'fields'
    AND jsonb_typeof(form_schema -> 'fields') = 'array'
);

-- Workflow step integrity

ALTER TABLE workflow_steps
ADD CONSTRAINT workflow_steps_configuration_chk
CHECK (
    CASE
        WHEN step_type = 'END' THEN
            assignment_strategy IS NULL
            AND assigned_role_id IS NULL
            AND assigned_user_id IS NULL
            AND terminal_outcome IS NOT NULL
            AND NOT is_start

        WHEN step_type = 'APPROVAL' THEN
            terminal_outcome IS NULL
            AND assignment_strategy IS NOT NULL
            AND (
                (
                    assignment_strategy = 'SPECIFIC_USER'
                    AND assigned_user_id IS NOT NULL
                    AND assigned_role_id IS NULL
                )
                OR
                (
                    assignment_strategy IN (
                        'COMPANY',
                        'REQUESTER_DEPARTMENT'
                    )
                    AND assigned_role_id IS NOT NULL
                    AND assigned_user_id IS NULL
                )
            )

        ELSE FALSE
    END
);

ALTER TABLE transitions
ADD CONSTRAINT transitions_no_self_loop_chk
CHECK (source_step_id <> target_step_id);

ALTER TABLE transitions
ADD CONSTRAINT transitions_conditions_chk
CHECK (jsonb_typeof(conditions) = 'array');

-- Request integrity

ALTER TABLE requests
ADD CONSTRAINT requests_revision_chk
CHECK (revision >= 0);

ALTER TABLE requests
ADD CONSTRAINT requests_answers_chk
CHECK (jsonb_typeof(answers) = 'object');

ALTER TABLE requests
ADD CONSTRAINT requests_lifecycle_chk
CHECK (
    CASE
        WHEN status = 'DRAFT' THEN
            current_step_id IS NULL
            AND submitted_at IS NULL
            AND completed_at IS NULL

        WHEN status = 'IN_PROGRESS' THEN
            current_step_id IS NOT NULL
            AND submitted_at IS NOT NULL
            AND completed_at IS NULL

        WHEN status IN ('APPROVED', 'REJECTED') THEN
            current_step_id IS NOT NULL
            AND submitted_at IS NOT NULL
            AND completed_at IS NOT NULL
            AND completed_at >= submitted_at

        ELSE FALSE
    END
);

-- Approval task integrity

ALTER TABLE approval_tasks
ADD CONSTRAINT approval_tasks_decision_chk
CHECK (
    CASE
        WHEN status = 'PENDING' THEN
            decided_by_id IS NULL
            AND decided_at IS NULL
            AND comment IS NULL

        WHEN status = 'APPROVED' THEN
            decided_by_id IS NOT NULL
            AND decided_at IS NOT NULL
            AND decided_at >= assigned_at

        WHEN status = 'REJECTED' THEN
            decided_by_id IS NOT NULL
            AND decided_at IS NOT NULL
            AND decided_at >= assigned_at
            AND comment IS NOT NULL
            AND btrim(comment) <> ''

        ELSE FALSE
    END
);

-- Audit and email integrity

ALTER TABLE audit_events
ADD CONSTRAINT audit_events_metadata_chk
CHECK (jsonb_typeof(metadata) = 'object');

ALTER TABLE email_deliveries
ADD CONSTRAINT email_deliveries_attempts_chk
CHECK (attempts >= 0);

ALTER TABLE email_deliveries
ADD CONSTRAINT email_deliveries_state_chk
CHECK (
    (status = 'SENT') = (sent_at IS NOT NULL)
    AND
    (status = 'PROCESSING') = (claimed_at IS NOT NULL)
);

-- Partial unique indexes

CREATE UNIQUE INDEX process_one_published_idx
ON process_versions (process_id)
WHERE status = 'PUBLISHED';

CREATE UNIQUE INDEX version_one_start_idx
ON workflow_steps (process_version_id)
WHERE is_start = TRUE;

CREATE UNIQUE INDEX request_one_pending_task_idx
ON approval_tasks (request_id)
WHERE status = 'PENDING';

COMMIT;