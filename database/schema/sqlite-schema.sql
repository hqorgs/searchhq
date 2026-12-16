-- Stacks Schema Dump (sqlite)

CREATE TABLE IF NOT EXISTS "activities" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "type" TEXT not null,
  "description" TEXT not null,
  "subject_type" TEXT,
  "subject_id" INTEGER,
  "causer" TEXT,
  "properties" TEXT,
  "ip_address" TEXT,
  "user_id" INTEGER REFERENCES "users"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
, "team_id" INTEGER, "request_id" TEXT, "changes" TEXT);

CREATE TABLE IF NOT EXISTS "analytics_events" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "category" TEXT not null default 'custom',
  "path" TEXT,
  "value" INTEGER default 0,
  "currency" TEXT not null default 'USD',
  "properties" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "automation_runs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "status" TEXT CHECK ("status" IN ('queued', 'running', 'waiting', 'completed', 'failed', 'cancelled')) not null default 'queued',
  "current_node_id" TEXT,
  "version" INTEGER not null default 1,
  "subject_type" TEXT,
  "subject_id" TEXT,
  "context" TEXT not null,
  "idempotency_key" TEXT not null,
  "started_at" TEXT,
  "finished_at" TEXT,
  "error" TEXT,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "automation_id" INTEGER REFERENCES "automations"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "automations" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "status" TEXT CHECK ("status" IN ('draft', 'active', 'paused', 'archived')) not null default 'draft',
  "version" INTEGER not null default 1,
  "trigger" TEXT not null,
  "graph" TEXT not null,
  "published_at" TEXT,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "board_columns" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "board_id" INTEGER not null REFERENCES "boards"("id"),
  "name" TEXT not null,
  "position" INTEGER,
  "card_limit" INTEGER,
  "color" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "boards" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "description" TEXT,
  "icon" TEXT,
  "color" TEXT,
  "position" INTEGER,
  "archived" INTEGER,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
, "team_id" INTEGER REFERENCES "teams"("id"));

CREATE TABLE IF NOT EXISTS "campaign_sends" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "campaign_id" INTEGER not null REFERENCES "campaigns"("id"),
  "subscriber_id" INTEGER REFERENCES "subscribers"("id"),
  "email_list_id" INTEGER REFERENCES "email_lists"("id"),
  "status" TEXT CHECK ("status" IN ('queued', 'deferred', 'sending', 'sent', 'delivered', 'failed', 'undelivered', 'bounced', 'complained', 'suppressed', 'cancelled')) not null default 'queued',
  "channel" TEXT CHECK ("channel" IN ('email', 'sms', 'push')) not null default 'email',
  "recipient" TEXT not null,
  "idempotency_key" TEXT not null,
  "provider_message_id" TEXT,
  "error" TEXT,
  "sent_at" TEXT,
  "opened_at" TEXT,
  "clicked_at" TEXT,
  "delivered_at" TEXT,
  "failed_at" TEXT,
  "segments" INTEGER,
  "cost" INTEGER,
  "metadata" TEXT,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "campaign_variant_id" INTEGER REFERENCES "campaign_variants"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "campaign_variants" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "subject" TEXT,
  "content" TEXT not null,
  "allocation" INTEGER not null default 50,
  "sent_count" INTEGER not null default 0,
  "open_count" INTEGER not null default 0,
  "click_count" INTEGER not null default 0,
  "conversion_count" INTEGER not null default 0,
  "is_winner" INTEGER not null default 0,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "campaign_id" INTEGER REFERENCES "campaigns"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "campaigns" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "description" TEXT,
  "type" TEXT CHECK ("type" IN ('email', 'sms', 'push', 'social', 'multi-channel')) not null,
  "status" TEXT CHECK ("status" IN ('draft', 'scheduled', 'sending', 'sent', 'paused', 'cancelled', 'failed', 'active', 'completed', 'archived')) not null default 'draft',
  "subject" TEXT,
  "template" TEXT,
  "text" TEXT,
  "from_name" TEXT,
  "from_address" TEXT,
  "email_list_id" INTEGER REFERENCES "email_lists"("id"),
  "scheduled_at" TEXT,
  "sent_at" TEXT,
  "audience_size" INTEGER default 0,
  "sent_count" INTEGER default 0,
  "open_rate" INTEGER,
  "click_rate" INTEGER,
  "conversion_rate" INTEGER,
  "budget" INTEGER,
  "spent" INTEGER default 0,
  "start_date" TEXT,
  "end_date" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
, "currency" TEXT not null default 'USD', "content" TEXT, "channel_settings" TEXT, "segment_definition" TEXT, "reply_to" TEXT, "timezone" TEXT not null default 'UTC', "recurrence" TEXT, "experiment_metric" TEXT CHECK ("experiment_metric" IN ('open_rate', 'click_rate', 'conversion_rate')), "team_id" INTEGER REFERENCES "teams"("id"));

CREATE TABLE IF NOT EXISTS card_assignees (
  card_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  assigned_by_user_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (card_id, user_id)
);

CREATE TABLE IF NOT EXISTS "card_attachments" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "disk" TEXT not null,
  "path" TEXT not null,
  "mime_type" TEXT not null,
  "size_bytes" INTEGER not null,
  "card_id" INTEGER REFERENCES "cards"("id") ON DELETE CASCADE,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "card_comments" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "card_id" INTEGER not null REFERENCES "cards"("id"),
  "user_id" INTEGER REFERENCES "users"("id"),
  "body" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS card_labels (
  card_id INTEGER NOT NULL,
  label_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (card_id, label_id)
);

CREATE TABLE IF NOT EXISTS "cards" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "column_id" INTEGER not null,
  "board_id" INTEGER not null REFERENCES "boards"("id"),
  "title" TEXT not null,
  "description" TEXT,
  "position" INTEGER,
  "created_by_user_id" INTEGER,
  "due_date" TEXT,
  "archived" INTEGER,
  "board_column_id" INTEGER REFERENCES "board_columns"("id"),
  "user_id" INTEGER REFERENCES "users"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "categorizable_models" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "category_id" INTEGER not null REFERENCES "categorizables"("id"),
  "categorizable_id" INTEGER not null,
  "categorizable_type" TEXT not null default 'posts',
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "categorizables" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "is_active" INTEGER NOT NULL DEFAULT 1,
  "categorizable_type" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT
, categorizable_id INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS ci_run_states (
  repo_full_name TEXT PRIMARY KEY,
  last_conclusion TEXT,
  last_run_id INTEGER,
  last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_notified_at DATETIME,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ci_runner_alert_states (
  org TEXT PRIMARY KEY,
  alerting INTEGER NOT NULL DEFAULT 0,
  last_alerted_at DATETIME,
  last_cleared_at DATETIME,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ci_runner_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org TEXT NOT NULL,
  running INTEGER NOT NULL DEFAULT 0,
  queued INTEGER NOT NULL DEFAULT 0,
  cap INTEGER NOT NULL DEFAULT 0,
  sampled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "communication_suppressions" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "recipient" TEXT not null,
  "channel" TEXT CHECK ("channel" IN ('email', 'sms', 'push')) not null,
  "reason" TEXT CHECK ("reason" IN ('unsubscribe', 'bounce', 'complaint', 'carrier', 'manual', 'legal')) not null,
  "source" TEXT not null,
  "suppressed_at" TEXT not null,
  "lifted_at" TEXT,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "consent_events" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "recipient" TEXT not null,
  "channel" TEXT CHECK ("channel" IN ('email', 'sms', 'push')) not null,
  "action" TEXT CHECK ("action" IN ('requested', 'granted', 'revoked', 'confirmed', 'suppressed')) not null,
  "purpose" TEXT not null,
  "source" TEXT not null,
  "jurisdiction" TEXT,
  "policy_version" TEXT not null,
  "proof" TEXT,
  "ip_address" TEXT,
  "occurred_at" TEXT not null,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
, "idempotency_key" TEXT);

CREATE TABLE IF NOT EXISTS "dashboard_preferences" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "user_id" INTEGER not null REFERENCES "users"("id") ON DELETE CASCADE,
  "appearance" TEXT,
  "themes" TEXT,
  "onboarding" TEXT
);

CREATE TABLE IF NOT EXISTS "dashboard_setup_tokens" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "token" TEXT not null,
  "expires_at" TEXT not null
);

CREATE TABLE IF NOT EXISTS "dead_letter_jobs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "uuid" TEXT not null,
  "connection" TEXT not null,
  "queue" TEXT not null,
  "payload" TEXT not null,
  "exception" TEXT not null,
  "reason" TEXT not null,
  "total_failures" INTEGER not null default 1,
  "first_failed_at" TEXT,
  "last_failed_at" TEXT,
  "dead_lettered_at" TEXT not null default CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "deployments" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "commit_hash" TEXT not null,
  "commit_message" TEXT,
  "branch" TEXT not null,
  "status" TEXT not null,
  "environment" TEXT not null,
  "duration" INTEGER,
  "author" TEXT not null,
  "url" TEXT,
  "error_log" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "email_idempotency" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "idempotency_key" TEXT not null,
  "message_id" TEXT,
  "recipient" TEXT,
  "subject" TEXT,
  "provider" TEXT,
  "success" INTEGER not null default 1,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "email_list_subscribers" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "email_list_id" INTEGER not null REFERENCES "email_lists"("id"),
  "subscriber_id" INTEGER not null REFERENCES "subscribers"("id"),
  "status" TEXT CHECK ("status" IN ('subscribed', 'unsubscribed', 'pending', 'bounced')) not null default 'subscribed',
  "source" TEXT default 'api',
  "subscribed_at" TEXT,
  "unsubscribed_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "email_lists" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "slug" TEXT,
  "description" TEXT,
  "subscriber_count" INTEGER default 0,
  "active_count" INTEGER default 0,
  "unsubscribed_count" INTEGER default 0,
  "bounced_count" INTEGER default 0,
  "status" TEXT CHECK ("status" IN ('active', 'inactive', 'archived')) not null default 'active',
  "is_public" INTEGER default 1,
  "double_opt_in" INTEGER default 1,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "email_suppressions" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "email" TEXT not null,
  "type" TEXT CHECK ("type" IN ('bounce', 'complaint', 'unsubscribe', 'manual')) not null,
  "reason" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "email_webhook_events" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "provider" TEXT CHECK ("provider" IN ('mailgun', 'postmark', 'ses', 'sendgrid')) not null,
  "event_id" TEXT not null,
  "processed_at" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "errors" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "type" TEXT not null,
  "message" TEXT not null,
  "stack" TEXT,
  "status" INTEGER,
  "additional_info" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
, "resolution" TEXT CHECK ("resolution" IN ('unresolved', 'resolved', 'ignored')) not null default 'unresolved');

CREATE TABLE IF NOT EXISTS "failed_jobs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "connection" TEXT not null,
  "queue" TEXT not null,
  "payload" TEXT not null,
  "exception" TEXT not null,
  "failed_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
, "attempts" INTEGER, "max_attempts" INTEGER, "duration_ms" INTEGER, "uuid" TEXT);

CREATE TABLE IF NOT EXISTS "feedback_tokens" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "token" TEXT not null,
  "label" TEXT not null,
  "revoked_at" TEXT,
  "expires_at" TEXT,
  "last_used_at" TEXT,
  "created_by_user_id" INTEGER,
  "board_id" INTEGER REFERENCES "boards"("id") ON DELETE CASCADE,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "gdpr_requests" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "type" TEXT CHECK ("type" IN ('access', 'erasure', 'retention')) not null,
  "subject_id" INTEGER,
  "actor" TEXT,
  "status" TEXT CHECK ("status" IN ('completed', 'failed')) not null default 'completed',
  "summary" TEXT,
  "occurred_at" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "job_batches" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT not null default '',
  "total_jobs" INTEGER not null default 0,
  "pending_jobs" INTEGER not null default 0,
  "failed_jobs" INTEGER not null default 0,
  "failed_job_ids" TEXT not null default '[]',
  "options" TEXT,
  "cancelled_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "finished_at" TEXT,
  "then_handler" TEXT,
  "catch_handler" TEXT,
  "finally_handler" TEXT
);

CREATE TABLE IF NOT EXISTS "job_idempotency" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "idempotency_key" TEXT not null,
  "job_name" TEXT not null,
  "queue" TEXT not null default 'default',
  "dispatched_at" TEXT not null default CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "job_quarantine" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "job_name" TEXT not null,
  "payload_hash" TEXT not null,
  "failure_count" INTEGER not null default 0,
  "window_start" TEXT not null default CURRENT_TIMESTAMP,
  "quarantined_at" TEXT
);

CREATE TABLE IF NOT EXISTS "jobs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "queue" TEXT not null,
  "payload" TEXT not null,
  "attempts" INTEGER,
  "available_at" INTEGER,
  "reserved_at" INTEGER,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "labels" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "board_id" INTEGER not null REFERENCES "boards"("id"),
  "name" TEXT not null,
  "color" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "logs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "timestamp" INTEGER not null,
  "type" TEXT CHECK ("type" IN ('warning', 'error', 'info', 'success')) not null,
  "source" TEXT CHECK ("source" IN ('file', 'cli', 'system')) not null,
  "message" TEXT not null,
  "project" TEXT not null,
  "stacktrace" TEXT not null,
  "file" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "magic_link_tokens" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "email" TEXT not null,
  "token" TEXT not null,
  "expires_at" TEXT not null,
  "consumed_at" TEXT,
  "redirect_to" TEXT,
  "site_id" INTEGER,
  "user_id" INTEGER REFERENCES "users"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "mail_preferences" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "mailbox" TEXT not null,
  "account_name" TEXT not null default 'Stacks',
  "signature" TEXT,
  "display_density" TEXT CHECK ("display_density" IN ('comfortable', 'default', 'compact')) not null default 'default',
  "theme" TEXT CHECK ("theme" IN ('light', 'dark', 'system')) not null default 'system',
  "language" TEXT CHECK ("language" IN ('en', 'fr', 'de', 'es', 'ja')) not null default 'en',
  "default_reply_behavior" TEXT CHECK ("default_reply_behavior" IN ('reply', 'replyAll')) not null default 'replyAll',
  "send_and_archive" INTEGER not null default 1,
  "auto_advance" TEXT CHECK ("auto_advance" IN ('newer', 'older', 'back')) not null default 'newer',
  "desktop_notifications" INTEGER not null default 1,
  "notification_sound" TEXT CHECK ("notification_sound" IN ('default', 'subtle', 'none')) not null default 'default',
  "notification_preview" INTEGER not null default 1,
  "filters" TEXT not null default '[]',
  "blocked_senders" TEXT not null default '[]',
  "labels" TEXT not null default '[]',
  "load_remote_images" INTEGER not null default 0,
  "show_external_content" INTEGER not null default 0,
  "vacation_enabled" INTEGER not null default 0,
  "vacation_start_date" TEXT,
  "vacation_end_date" TEXT,
  "vacation_subject" TEXT,
  "vacation_message" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        migration TEXT NOT NULL UNIQUE,
        batch INTEGER NOT NULL DEFAULT 1,
        executed_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE IF NOT EXISTS "notification_deliveries" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "user_id" INTEGER REFERENCES "users"("id") ON DELETE CASCADE,
  "channel" TEXT not null,
  "recipient" TEXT not null,
  "subject" TEXT,
  "body" TEXT not null,
  "status" TEXT not null default 'pending',
  "error" TEXT,
  "metadata" TEXT,
  "sent_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "type" TEXT not null,
  "data" TEXT not null,
  "read_at" TEXT,
  "user_id" INTEGER REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "payment_webhook_events" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "provider" TEXT not null,
  "event_id" TEXT not null,
  "processed_at" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  guard_name TEXT NOT NULL DEFAULT 'web',
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME
);

CREATE TABLE IF NOT EXISTS "quarantined_files" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "quarantine_id" TEXT not null,
  "original_disk" TEXT,
  "original_path" TEXT,
  "original_name" TEXT,
  "quarantine_disk" TEXT not null default 'quarantine',
  "storage_key" TEXT not null,
  "size" INTEGER not null default 0,
  "sha256" TEXT not null,
  "signature" TEXT,
  "verdict" TEXT not null,
  "driver" TEXT not null,
  "surface" TEXT,
  "uploader" TEXT,
  "status" TEXT not null default 'quarantined',
  "quarantined_at" TEXT not null,
  "restored_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "query_logs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "query" TEXT not null,
  "normalized_query" TEXT,
  "duration" INTEGER default 0,
  "connection" TEXT default 'unknown',
  "status" TEXT CHECK ("status" IN ('completed', 'failed', 'slow')) default 'completed',
  "error" TEXT,
  "executed_at" TEXT not null,
  "bindings" TEXT,
  "trace" TEXT,
  "model" TEXT,
  "method" TEXT,
  "file" TEXT,
  "line" INTEGER,
  "memory_usage" INTEGER,
  "rows_affected" INTEGER,
  "transaction_id" TEXT,
  "tags" TEXT,
  "affected_tables" TEXT,
  "indexes_used" TEXT,
  "missing_indexes" TEXT,
  "explain_plan" TEXT,
  "optimization_suggestions" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "queue_circuit_state" (
  "queue_name" TEXT PRIMARY KEY,
  "success_count" INTEGER not null default 0,
  "failure_count" INTEGER not null default 0,
  "window_start" TEXT not null default CURRENT_TIMESTAMP,
  "paused_at" TEXT,
  "resume_at" TEXT
);

CREATE TABLE IF NOT EXISTS "queue_workers" (
  "worker_id" TEXT PRIMARY KEY,
  "snapshot" TEXT not null,
  "heartbeat_at" INTEGER not null
);

CREATE TABLE IF NOT EXISTS "referral_codes" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "user_id" INTEGER not null REFERENCES "users"("id"),
  "code" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "referrals" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "referrer_id" INTEGER not null,
  "referred_user_id" INTEGER not null,
  "code" TEXT not null,
  "status" TEXT CHECK ("status" IN ('registered', 'qualified')) not null default 'registered',
  "qualified_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "releases" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "version" TEXT not null,
  "type" TEXT not null,
  "status" TEXT not null,
  "notes" TEXT,
  "downloads" INTEGER,
  "author" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "requests" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "method" TEXT CHECK ("method" IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD')),
  "path" TEXT,
  "status_code" INTEGER,
  "duration_ms" INTEGER,
  "ip_address" TEXT,
  "memory_usage" INTEGER,
  "user_agent" TEXT,
  "error_message" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "deleted_at" TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INTEGER NOT NULL,
  permission_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  guard_name TEXT NOT NULL DEFAULT 'web',
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME
);

CREATE TABLE IF NOT EXISTS "sender_domains" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "domain" TEXT not null,
  "status" TEXT CHECK ("status" IN ('pending', 'verified', 'failed', 'disabled')) not null default 'pending',
  "selector" TEXT not null default 'mail',
  "dns_records" TEXT,
  "verified_at" TEXT,
  "last_checked_at" TEXT,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "site_domains" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "domain" TEXT not null,
  "is_primary" INTEGER default 0,
  "verified_at" TEXT,
  "ssl_status" TEXT CHECK ("ssl_status" IN ('pending', 'issued', 'failed')) default 'pending',
  "site_id" INTEGER REFERENCES "sites"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "sites" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "subdomain" TEXT not null,
  "status" TEXT CHECK ("status" IN ('active', 'suspended', 'archived')) not null default 'active',
  "settings" TEXT,
  "timezone" TEXT default 'America/New_York',
  "team_id" INTEGER REFERENCES "teams"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "sms_opt_outs" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "phone" TEXT not null,
  "reason" TEXT default 'stop-keyword',
  "opted_out_at" TEXT not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "social_accounts" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "provider" TEXT not null,
  "provider_user_id" TEXT not null,
  "provider_email" TEXT,
  "user_id" INTEGER REFERENCES "users"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE TABLE IF NOT EXISTS "social_posts" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "content" TEXT not null,
  "platform" TEXT CHECK ("platform" IN ('twitter', 'facebook', 'instagram', 'linkedin', 'tiktok', 'youtube')) not null,
  "status" TEXT CHECK ("status" IN ('draft', 'scheduled', 'published', 'failed')) not null default 'draft',
  "scheduled_at" TEXT,
  "published_at" TEXT,
  "likes" INTEGER default 0,
  "shares" INTEGER default 0,
  "comments" INTEGER default 0,
  "reach" INTEGER default 0,
  "image_url" TEXT,
  "external_id" TEXT,
  "user_id" INTEGER REFERENCES "users"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "storage_item_tasks" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "disk" TEXT not null,
  "path" TEXT not null,
  "kind" TEXT CHECK ("kind" IN ('scan', 'optimize', 'transcode', 'tag', 'preview')),
  "state" TEXT CHECK ("state" IN ('queued', 'running', 'done', 'failed', 'skipped')) default 'queued',
  "attempts" INTEGER default 0,
  "error" TEXT,
  "started_at" TEXT,
  "finished_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "storage_items" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "disk" TEXT not null,
  "path" TEXT not null,
  "favorite" INTEGER default 0,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "subscriber_emails" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "email" TEXT not null,
  "source" TEXT default 'homepage',
  "subscriber_id" INTEGER REFERENCES "subscribers"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "subscribers" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "email" TEXT not null,
  "status" TEXT CHECK ("status" IN ('subscribed', 'unsubscribed', 'pending', 'bounced')) not null default 'subscribed',
  "source" TEXT default 'homepage',
  "unsubscribed_at" TEXT,
  "user_id" INTEGER REFERENCES "users"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "subscriptions" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "type" TEXT not null,
  "plan" TEXT,
  "provider_id" TEXT not null,
  "provider_status" TEXT not null,
  "unit_price" INTEGER not null,
  "provider_type" TEXT not null,
  "provider_price_id" TEXT,
  "quantity" INTEGER,
  "trial_ends_at" TEXT,
  "ends_at" TEXT,
  "last_used_at" TEXT,
  "user_id" INTEGER REFERENCES "users"("id"),
  "uuid" TEXT
, "owner_type" TEXT, "owner_id" TEXT);

CREATE TABLE IF NOT EXISTS taggable_models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tag_id INTEGER NOT NULL,
    taggable_id INTEGER NOT NULL,
    taggable_type VARCHAR(255) NOT NULL DEFAULT 'posts',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
  );

CREATE TABLE IF NOT EXISTS "taggables" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "is_active" INTEGER NOT NULL DEFAULT 1,
  "taggable_id" INTEGER,
  "taggable_type" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT
, "order" INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS "team_invitations" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "team_id" INTEGER not null REFERENCES "teams"("id"),
  "email" TEXT not null,
  "role" TEXT CHECK ("role" IN ('admin', 'member', 'viewer')) not null default 'member',
  "token_hash" TEXT not null,
  "invited_by_user_id" INTEGER,
  "accepted_by_user_id" INTEGER,
  "status" TEXT CHECK ("status" IN ('pending', 'accepted', 'revoked', 'expired')) not null default 'pending',
  "delivery_status" TEXT CHECK ("delivery_status" IN ('pending', 'sent', 'failed')) not null default 'pending',
  "delivery_error" TEXT,
  "expires_at" TEXT not null,
  "delivered_at" TEXT,
  "accepted_at" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
, "pending_key" TEXT);

CREATE TABLE IF NOT EXISTS "team_members" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "team_id" INTEGER not null REFERENCES "teams"("id"),
  "user_id" INTEGER not null REFERENCES "users"("id"),
  "role" TEXT CHECK ("role" IN ('owner', 'admin', 'member', 'viewer')) not null default 'member',
  "status" TEXT CHECK ("status" IN ('active', 'suspended')) not null default 'active',
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "teams" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT not null,
  "description" TEXT,
  "member_count" INTEGER,
  "status" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS "usage_events" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "meter" TEXT not null,
  "quantity" INTEGER not null default 1,
  "idempotency_key" TEXT not null,
  "metadata" TEXT,
  "occurred_at" TEXT not null,
  "team_id" INTEGER REFERENCES "teams"("id"),
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT,
  "uuid" TEXT
);

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id INTEGER NOT NULL,
  permission_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS "user_roles" (
      user_id INTEGER NOT NULL,
      role_id INTEGER NOT NULL,
      scope_key VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, role_id, scope_key)
    );

CREATE TABLE IF NOT EXISTS "users" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT,
  "email" TEXT,
  "password" TEXT,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
, "avatar" TEXT, uuid TEXT, email_verified_at TIMESTAMP, password_changed_at TIMESTAMP, last_login_at TIMESTAMP, disabled_at TIMESTAMP, two_factor_secret VARCHAR(255), two_factor_enabled BOOLEAN NOT NULL DEFAULT 0, two_factor_last_used_step BIGINT, stripe_id VARCHAR(255));

CREATE TABLE IF NOT EXISTS "websockets" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "type" TEXT CHECK ("type" IN ('disconnection', 'error', 'success')) not null,
  "socket" TEXT not null,
  "details" TEXT not null,
  "time" INTEGER not null,
  "created_at" TEXT not null default CURRENT_TIMESTAMP,
  "updated_at" TEXT
);

CREATE INDEX IF NOT EXISTS activities_team_feed_index ON activities (team_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS "activities_uuid_unique" ON "activities" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "analytics_events_uuid_unique" ON "analytics_events" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "automation_runs_idempotency_unique" ON "automation_runs" ("idempotency_key");

CREATE UNIQUE INDEX IF NOT EXISTS "automation_runs_uuid_unique" ON "automation_runs" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "automations_uuid_unique" ON "automations" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "board_columns_uuid_unique" ON "board_columns" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "boards_uuid_unique" ON "boards" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "campaign_sends_idempotency_unique" ON "campaign_sends" ("idempotency_key");

CREATE UNIQUE INDEX IF NOT EXISTS "campaign_sends_uuid_unique" ON "campaign_sends" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "campaign_variants_name_unique" ON "campaign_variants" ("campaign_id", "name");

CREATE UNIQUE INDEX IF NOT EXISTS "campaign_variants_uuid_unique" ON "campaign_variants" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "campaigns_uuid_unique" ON "campaigns" ("uuid");

CREATE INDEX IF NOT EXISTS card_assignees_user_id_index ON card_assignees(user_id);

CREATE UNIQUE INDEX IF NOT EXISTS "card_attachments_path_unique" ON "card_attachments" ("path");

CREATE UNIQUE INDEX IF NOT EXISTS "card_attachments_uuid_unique" ON "card_attachments" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "card_comments_uuid_unique" ON "card_comments" ("uuid");

CREATE INDEX IF NOT EXISTS card_labels_label_id_index ON card_labels(label_id);

CREATE UNIQUE INDEX IF NOT EXISTS "cards_uuid_unique" ON "cards" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "categorizable_models_category_id_categorizable_id_categorizable_type_unique" ON "categorizable_models" ("category_id", "categorizable_id", "categorizable_type");

CREATE UNIQUE INDEX IF NOT EXISTS "categorizable_models_owner_unique"
  ON "categorizable_models" ("category_id", "categorizable_id", "categorizable_type");

CREATE UNIQUE INDEX IF NOT EXISTS categorizables_owner_slug_unique ON categorizables (categorizable_type, categorizable_id, slug);

CREATE UNIQUE INDEX IF NOT EXISTS "categorizables_type_slug_unique"
  ON "categorizables" ("categorizable_type", "slug");

CREATE INDEX IF NOT EXISTS ci_run_states_last_notified_index ON ci_run_states(last_notified_at);

CREATE INDEX IF NOT EXISTS ci_runner_samples_org_sampled_index ON ci_runner_samples(org, sampled_at);

CREATE INDEX IF NOT EXISTS ci_runner_samples_sampled_index ON ci_runner_samples(sampled_at);

CREATE UNIQUE INDEX IF NOT EXISTS "communication_suppressions_unique" ON "communication_suppressions" ("team_id", "channel", "recipient");

CREATE UNIQUE INDEX IF NOT EXISTS "communication_suppressions_uuid_unique" ON "communication_suppressions" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "consent_events_idempotency_unique" ON "consent_events" ("team_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "consent_events_lookup" ON "consent_events" ("team_id", "channel", "recipient", "occurred_at");

CREATE UNIQUE INDEX IF NOT EXISTS "consent_events_uuid_unique" ON "consent_events" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "dashboard_preferences_user_id_unique" ON "dashboard_preferences" ("user_id");

CREATE UNIQUE INDEX IF NOT EXISTS "dashboard_setup_tokens_token_unique" ON "dashboard_setup_tokens" ("token");

CREATE INDEX IF NOT EXISTS "dead_letter_jobs_queue_index"
  ON "dead_letter_jobs" ("queue", "dead_lettered_at");

CREATE UNIQUE INDEX IF NOT EXISTS "deployments_uuid_unique" ON "deployments" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "email_idempotency_idempotency_key_unique" ON "email_idempotency" ("idempotency_key");

CREATE UNIQUE INDEX IF NOT EXISTS "email_list_subscribers_uuid_unique" ON "email_list_subscribers" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "email_lists_slug_unique" ON "email_lists" ("slug");

CREATE UNIQUE INDEX IF NOT EXISTS "email_lists_uuid_unique" ON "email_lists" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "email_suppressions_email_type_unique" ON "email_suppressions" ("email", "type");

CREATE UNIQUE INDEX IF NOT EXISTS "email_webhook_events_provider_event_unique" ON "email_webhook_events" ("provider", "event_id");

CREATE INDEX IF NOT EXISTS "errors_created_at_index" ON "errors" ("created_at");

CREATE UNIQUE INDEX IF NOT EXISTS "failed_jobs_uuid_unique" ON "failed_jobs" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "feedback_tokens_token_unique" ON "feedback_tokens" ("token");

CREATE UNIQUE INDEX IF NOT EXISTS "feedback_tokens_uuid_unique" ON "feedback_tokens" ("uuid");

CREATE INDEX IF NOT EXISTS "gdpr_requests_subject_lookup" ON "gdpr_requests" ("subject_id", "type", "occurred_at");

CREATE UNIQUE INDEX IF NOT EXISTS "gdpr_requests_uuid_unique" ON "gdpr_requests" ("uuid");

CREATE INDEX IF NOT EXISTS idx_notification_deliveries_channel ON notification_deliveries (channel);

CREATE INDEX IF NOT EXISTS idx_notification_deliveries_status ON notification_deliveries (status);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_stripe_id ON users(stripe_id);

CREATE UNIQUE INDEX IF NOT EXISTS "job_idempotency_key_unique"
  ON "job_idempotency" ("idempotency_key");

CREATE UNIQUE INDEX IF NOT EXISTS "job_quarantine_job_payload_unique"
  ON "job_quarantine" ("job_name", "payload_hash");

CREATE INDEX IF NOT EXISTS "jobs_queue_availability_index"
  ON "jobs" ("queue", "reserved_at", "available_at");

CREATE UNIQUE INDEX IF NOT EXISTS "labels_uuid_unique" ON "labels" ("uuid");

CREATE INDEX IF NOT EXISTS "logs_project_timestamp_index" ON "logs" ("project", "timestamp");

CREATE INDEX IF NOT EXISTS "logs_source_timestamp_index" ON "logs" ("source", "timestamp");

CREATE INDEX IF NOT EXISTS "logs_timestamp_index" ON "logs" ("timestamp");

CREATE INDEX IF NOT EXISTS "logs_type_timestamp_index" ON "logs" ("type", "timestamp");

CREATE UNIQUE INDEX IF NOT EXISTS "magic_link_tokens_token_unique" ON "magic_link_tokens" ("token");

CREATE UNIQUE INDEX IF NOT EXISTS "mail_preferences_mailbox_unique" ON "mail_preferences" ("mailbox");

CREATE UNIQUE INDEX IF NOT EXISTS "notifications_uuid_unique" ON "notifications" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "payment_webhook_events_provider_event_unique" ON "payment_webhook_events" ("provider", "event_id");

CREATE UNIQUE INDEX IF NOT EXISTS permissions_name_guard_unique ON permissions(name, guard_name);

CREATE UNIQUE INDEX IF NOT EXISTS "quarantined_files_quarantine_id_unique" ON "quarantined_files" ("quarantine_id");

CREATE INDEX IF NOT EXISTS "quarantined_files_quarantined_at_index" ON "quarantined_files" ("quarantined_at");

CREATE INDEX IF NOT EXISTS "quarantined_files_sha256_index" ON "quarantined_files" ("sha256");

CREATE INDEX IF NOT EXISTS "quarantined_files_surface_status_index" ON "quarantined_files" ("surface", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "quarantined_files_uuid_unique" ON "quarantined_files" ("uuid");

CREATE INDEX IF NOT EXISTS "query_logs_duration_index" ON "query_logs" ("duration");

CREATE INDEX IF NOT EXISTS "query_logs_executed_at_index" ON "query_logs" ("executed_at");

CREATE INDEX IF NOT EXISTS "query_logs_status_index" ON "query_logs" ("status");

CREATE INDEX IF NOT EXISTS "queue_workers_heartbeat_at_index" ON "queue_workers" ("heartbeat_at");

CREATE UNIQUE INDEX IF NOT EXISTS "referral_codes_code_unique" ON "referral_codes" ("code");

CREATE UNIQUE INDEX IF NOT EXISTS "referral_codes_user_id_unique" ON "referral_codes" ("user_id");

CREATE UNIQUE INDEX IF NOT EXISTS "referrals_referred_user_id_unique" ON "referrals" ("referred_user_id");

CREATE INDEX IF NOT EXISTS "referrals_referrer_status" ON "referrals" ("referrer_id", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "releases_uuid_unique" ON "releases" ("uuid");

CREATE INDEX IF NOT EXISTS "requests_created_at_index" ON "requests" ("created_at");

CREATE INDEX IF NOT EXISTS "requests_duration_ms_index" ON "requests" ("duration_ms");

CREATE INDEX IF NOT EXISTS "requests_status_code_index" ON "requests" ("status_code");

CREATE INDEX IF NOT EXISTS role_permissions_permission_id_index ON role_permissions(permission_id);

CREATE UNIQUE INDEX IF NOT EXISTS roles_name_guard_unique ON roles(name, guard_name);

CREATE UNIQUE INDEX IF NOT EXISTS "sender_domains_domain_unique" ON "sender_domains" ("domain");

CREATE UNIQUE INDEX IF NOT EXISTS "sender_domains_uuid_unique" ON "sender_domains" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "site_domains_domain_unique" ON "site_domains" ("domain");

CREATE UNIQUE INDEX IF NOT EXISTS "sites_subdomain_unique" ON "sites" ("subdomain");

CREATE UNIQUE INDEX IF NOT EXISTS "sites_uuid_unique" ON "sites" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "sms_opt_outs_phone_unique" ON "sms_opt_outs" ("phone");

CREATE UNIQUE INDEX IF NOT EXISTS "social_accounts_provider_provider_user_id_unique" ON "social_accounts" ("provider", "provider_user_id");

CREATE INDEX IF NOT EXISTS "social_accounts_user_id_index" ON "social_accounts" ("user_id");

CREATE UNIQUE INDEX IF NOT EXISTS "social_posts_uuid_unique" ON "social_posts" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "storage_item_tasks_disk_path_kind_unique" ON "storage_item_tasks" ("disk", "path", "kind");

CREATE UNIQUE INDEX IF NOT EXISTS "storage_item_tasks_uuid_unique" ON "storage_item_tasks" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "storage_items_disk_path_unique" ON "storage_items" ("disk", "path");

CREATE UNIQUE INDEX IF NOT EXISTS "storage_items_uuid_unique" ON "storage_items" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "subscriber_emails_uuid_unique" ON "subscriber_emails" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "subscribers_email_unique" ON "subscribers" ("email");

CREATE UNIQUE INDEX IF NOT EXISTS "subscribers_uuid_unique" ON "subscribers" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_provider_id_unique" ON "subscriptions" ("provider_id");

CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_uuid_unique" ON "subscriptions" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS taggable_models_owner_unique ON taggable_models (tag_id, taggable_id, taggable_type);

CREATE UNIQUE INDEX IF NOT EXISTS taggables_owner_slug_unique ON taggables (taggable_type, taggable_id, slug);

CREATE UNIQUE INDEX IF NOT EXISTS "taggables_type_slug_unique"
  ON "taggables" ("taggable_type", "slug");

CREATE UNIQUE INDEX IF NOT EXISTS "team_invitations_pending_key_unique" ON "team_invitations" ("pending_key");

CREATE INDEX IF NOT EXISTS "team_invitations_team_email_status_index" ON "team_invitations" ("team_id", "email", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "team_invitations_token_hash_unique" ON "team_invitations" ("token_hash");

CREATE UNIQUE INDEX IF NOT EXISTS "team_invitations_uuid_unique" ON "team_invitations" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "team_members_team_user_unique" ON "team_members" ("team_id", "user_id");

CREATE INDEX IF NOT EXISTS "team_members_user_status_index" ON "team_members" ("user_id", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "team_members_uuid_unique" ON "team_members" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "teams_uuid_unique" ON "teams" ("uuid");

CREATE UNIQUE INDEX IF NOT EXISTS "usage_events_idempotency_unique" ON "usage_events" ("idempotency_key");

CREATE INDEX IF NOT EXISTS "usage_events_meter_period" ON "usage_events" ("team_id", "meter", "occurred_at");

CREATE UNIQUE INDEX IF NOT EXISTS "usage_events_uuid_unique" ON "usage_events" ("uuid");

CREATE INDEX IF NOT EXISTS user_permissions_permission_id_index ON user_permissions(permission_id);

CREATE INDEX IF NOT EXISTS "users_email_name_index" ON "users" ("email", "name");

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_unique" ON "users" ("email");

-- Recorded Migrations
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000002-create-websockets-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000012-create-failed_jobs-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000014-create-subscriber_emails-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000024-create-requests-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000027-create-subscribers-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000034-create-jobs-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000035-create-logs-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000036-create-subscriptions-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000038-create-errors-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000044-create-users-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000055-alter-subscriber_emails-subscriber_id.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000072-alter-subscribers-user_id.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000078-alter-subscriptions-user_id.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000091-create-subscribers_email_unique-index-in-subscribers.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000094-create-subscriptions_provider_id_unique-index-in-subscriptions.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000095-create-users_email_name_index-index-in-users.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000096-create-users_email_unique-index-in-users.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000097-create-teams-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000098-revoke-legacy-long-lived-tokens.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000101-create-roles-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000102-create-permissions-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000103-create-user_roles-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000104-create-user_permissions-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000105-create-role_permissions-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000106-create-boards-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000107-create-board_columns-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000108-create-cards-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000109-create-labels-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000110-create-card_labels-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000111-create-card_assignees-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000112-create-card_comments-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000113-create-ci_run_states-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000114-create-ci_runner_samples-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000115-create-ci_runner_alert_states-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000116-create-categorizables-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000117-create-categorizable_models-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000118-create-taggables-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000121-alter-categorizable_models-add-categorizable_id.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000122-create-campaign_sends-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000123-create-social_posts-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000124-create-email_list_subscribers-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000125-create-campaigns-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000126-create-mail_preferences-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000127-create-activities-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000128-create-email_lists-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000129-create-deployments-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000130-create-releases-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000131-create-taggable-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000132-create-categorizable-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000133-normalize-tag-uniques.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000134-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000136-alter-campaigns-currency.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000137-create-analytics_events-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000138-create-query_logs-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000139-create-query_logs_query_logs_executed_at_index-index-in-query_logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000140-create-query_logs_query_logs_status_index-index-in-query_logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000141-create-query_logs_query_logs_duration_index-index-in-query_logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000147-create-trait-model-owner-unique-indexes.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000149-drop-taggable-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000150-drop-categorizable-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000151-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000153-create-logs_logs_timestamp_index-index-in-logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000154-create-logs_logs_type_timestamp_index-index-in-logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000155-create-logs_logs_source_timestamp_index-index-in-logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000156-create-logs_logs_project_timestamp_index-index-in-logs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000157-create-requests_requests_created_at_index-index-in-requests.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000158-create-requests_requests_duration_ms_index-index-in-requests.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000159-create-requests_requests_status_code_index-index-in-requests.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000160-create-errors_errors_created_at_index-index-in-errors.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000162-create-team_invitations-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000163-create-team_members-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000165-add-avatar-to-users.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000166-sync-team-member-counts.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000167-alter-failed_jobs-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000168-create-failed_jobs_uuid_unique-index-in-failed_jobs.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000169-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('0000000170-alter-boards-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251814-repair-seeded-image-urls.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251816-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251817-create-social_accounts-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251827-alter-team_invitations-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251828-backfill-team-invitation-pending-keys.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251829-create-team_invitations_pending_key_unique-index-in-team_invitations.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251830-create-email_idempotency-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251831-create-email_suppressions-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251832-create-email_webhook_events-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251833-create-queue-support-tables.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251836-create-automations-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251837-create-automation_runs-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251839-create-campaign_variants-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251840-create-communication_suppressions-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251841-create-consent_events-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251847-create-sender_domains-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251848-create-sites-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251849-create-site_domains-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251850-create-usage_events-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251851-alter-campaigns-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251852-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251859-create-magic_link_tokens-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251860-create-sms_opt_outs-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251862-alter-consent_events-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251863-create-consent_events_idempotency_unique-index-in-consent_events.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251866-create-referrals-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251867-create-referral_codes-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251868-create-storage_items-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251869-create-storage_items_disk_path_unique-index-in-storage_items.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1785502251870-create-storage_item_tasks-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698554-repair-categorizable-models-category-fk.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698557-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698558-create-gdpr_requests-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698559-create-payment_webhook_events-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698561-create-feedback_tokens-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698562-create-card_attachments-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698563-alter-errors-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698564-backfill-errors-resolution.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698573-create-queue_workers-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698574-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698582-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698583-create-quarantined_files-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698585-alter-subscriptions-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698586-auto-misc.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698587-alter-activities-columns.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698588-drop-teams-name-unique-index.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698589-create-dashboard_preferences-table.sql', 1);
INSERT OR IGNORE INTO migrations (migration, batch) VALUES ('1789486698590-create-dashboard_setup_tokens-table.sql', 1);
