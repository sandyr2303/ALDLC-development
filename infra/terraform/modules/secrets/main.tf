###############################################################################
# Secrets Manager Module
#
# Creates:
#   - RDS credentials secret
#   - Application secrets (JWT, encryption keys)
#   - OpenAI / LLM API keys secret
#   - Redis auth token secret
#   - Resource policy restricting access to account only
###############################################################################

locals {
  name_prefix  = "${var.project}/${var.environment}"
}

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

###############################################################################
# RDS Credentials Secret
###############################################################################

resource "aws_secretsmanager_secret" "rds" {
  name                    = "${local.name_prefix}/rds"
  description             = "RDS PostgreSQL credentials for ALDLC ${var.environment}"
  recovery_window_in_days = var.recovery_window_in_days

  tags = {
    Name        = "${local.name_prefix}/rds"
    SecretType  = "database"
  }
}

resource "aws_secretsmanager_secret_version" "rds_placeholder" {
  secret_id = aws_secretsmanager_secret.rds.id

  # Placeholder — actual password is written by the RDS module via Terraform output
  # and updated here. In production, use aws_secretsmanager_secret_rotation.
  secret_string = jsonencode({
    engine   = "postgres"
    host     = "REPLACE_WITH_RDS_ENDPOINT"
    port     = 5432
    dbname   = "aldlc"
    username = "aldlcadmin"
    password = "REPLACE_WITH_GENERATED_PASSWORD"
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

###############################################################################
# Application Secrets
###############################################################################

resource "aws_secretsmanager_secret" "app" {
  name                    = "${local.name_prefix}/app"
  description             = "Application secrets for ALDLC ${var.environment}"
  recovery_window_in_days = var.recovery_window_in_days

  tags = {
    Name       = "${local.name_prefix}/app"
    SecretType = "application"
  }
}

resource "aws_secretsmanager_secret_version" "app_placeholder" {
  secret_id = aws_secretsmanager_secret.app.id

  secret_string = jsonencode({
    JWT_SECRET             = "REPLACE_WITH_SECURE_RANDOM_SECRET"
    JWT_REFRESH_SECRET     = "REPLACE_WITH_SECURE_RANDOM_SECRET"
    ENCRYPTION_KEY         = "REPLACE_WITH_32_BYTE_HEX_KEY"
    SESSION_SECRET         = "REPLACE_WITH_SECURE_RANDOM_SECRET"
    WEBHOOK_SIGNING_SECRET = "REPLACE_WITH_SECURE_RANDOM_SECRET"
    SENTRY_DSN             = ""
    SLACK_WEBHOOK_URL      = ""
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

###############################################################################
# OpenAI / LLM API Keys Secret
###############################################################################

resource "aws_secretsmanager_secret" "openai" {
  name                    = "${local.name_prefix}/llm-keys"
  description             = "LLM provider API keys for ALDLC ${var.environment}"
  recovery_window_in_days = var.recovery_window_in_days

  tags = {
    Name       = "${local.name_prefix}/llm-keys"
    SecretType = "api-key"
  }
}

resource "aws_secretsmanager_secret_version" "openai_placeholder" {
  secret_id = aws_secretsmanager_secret.openai.id

  secret_string = jsonencode({
    OPENAI_API_KEY      = "REPLACE_WITH_OPENAI_KEY"
    ANTHROPIC_API_KEY   = "REPLACE_WITH_ANTHROPIC_KEY"
    GEMINI_API_KEY      = "REPLACE_WITH_GEMINI_KEY"
    QWEN_API_KEY        = "REPLACE_WITH_QWEN_KEY"
    E2B_API_KEY         = "REPLACE_WITH_E2B_KEY"
    LANGCHAIN_API_KEY   = "REPLACE_WITH_LANGSMITH_KEY"
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

###############################################################################
# Redis Auth Token Secret
###############################################################################

resource "aws_secretsmanager_secret" "redis" {
  name                    = "${local.name_prefix}/redis"
  description             = "Redis authentication token for ALDLC ${var.environment}"
  recovery_window_in_days = var.recovery_window_in_days

  tags = {
    Name       = "${local.name_prefix}/redis"
    SecretType = "cache"
  }
}

resource "aws_secretsmanager_secret_version" "redis_placeholder" {
  secret_id = aws_secretsmanager_secret.redis.id

  secret_string = jsonencode({
    host       = "REPLACE_WITH_REDIS_PRIMARY_ENDPOINT"
    port       = 6379
    auth_token = "REPLACE_WITH_REDIS_AUTH_TOKEN"
    tls        = true
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

###############################################################################
# SSO / OAuth Secrets
###############################################################################

resource "aws_secretsmanager_secret" "sso" {
  name                    = "${local.name_prefix}/sso"
  description             = "SSO and OAuth secrets for ALDLC ${var.environment}"
  recovery_window_in_days = var.recovery_window_in_days

  tags = {
    Name       = "${local.name_prefix}/sso"
    SecretType = "sso"
  }
}

resource "aws_secretsmanager_secret_version" "sso_placeholder" {
  secret_id = aws_secretsmanager_secret.sso.id

  secret_string = jsonencode({
    SAML_IDP_METADATA_URL   = ""
    OIDC_CLIENT_ID          = "REPLACE_WITH_CLIENT_ID"
    OIDC_CLIENT_SECRET      = "REPLACE_WITH_CLIENT_SECRET"
    OIDC_DISCOVERY_URL      = "REPLACE_WITH_DISCOVERY_URL"
    GITHUB_APP_ID           = ""
    GITHUB_APP_PRIVATE_KEY  = ""
    GITHUB_WEBHOOK_SECRET   = ""
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

###############################################################################
# Resource Policy (deny cross-account access)
###############################################################################

data "aws_iam_policy_document" "secrets_resource_policy" {
  statement {
    sid    = "DenyExternalAccess"
    effect = "Deny"
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    actions   = ["secretsmanager:*"]
    resources = ["*"]
    condition {
      test     = "StringNotEquals"
      variable = "aws:PrincipalAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_secretsmanager_secret_policy" "rds" {
  secret_arn = aws_secretsmanager_secret.rds.arn
  policy     = data.aws_iam_policy_document.secrets_resource_policy.json
}

resource "aws_secretsmanager_secret_policy" "app" {
  secret_arn = aws_secretsmanager_secret.app.arn
  policy     = data.aws_iam_policy_document.secrets_resource_policy.json
}

resource "aws_secretsmanager_secret_policy" "openai" {
  secret_arn = aws_secretsmanager_secret.openai.arn
  policy     = data.aws_iam_policy_document.secrets_resource_policy.json
}

resource "aws_secretsmanager_secret_policy" "redis" {
  secret_arn = aws_secretsmanager_secret.redis.arn
  policy     = data.aws_iam_policy_document.secrets_resource_policy.json
}
