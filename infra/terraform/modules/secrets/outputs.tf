output "rds_secret_arn" {
  description = "ARN of the RDS credentials secret"
  value       = aws_secretsmanager_secret.rds.arn
}

output "app_secret_arn" {
  description = "ARN of the application secrets"
  value       = aws_secretsmanager_secret.app.arn
}

output "openai_secret_arn" {
  description = "ARN of the LLM API keys secret"
  value       = aws_secretsmanager_secret.openai.arn
}

output "redis_secret_arn" {
  description = "ARN of the Redis auth token secret"
  value       = aws_secretsmanager_secret.redis.arn
}

output "sso_secret_arn" {
  description = "ARN of the SSO/OAuth secrets"
  value       = aws_secretsmanager_secret.sso.arn
}

output "rds_secret_name" {
  description = "Name of the RDS secret (for ExternalSecrets reference)"
  value       = aws_secretsmanager_secret.rds.name
}

output "app_secret_name" {
  description = "Name of the app secret (for ExternalSecrets reference)"
  value       = aws_secretsmanager_secret.app.name
}

output "openai_secret_name" {
  description = "Name of the LLM keys secret (for ExternalSecrets reference)"
  value       = aws_secretsmanager_secret.openai.name
}

output "redis_secret_name" {
  description = "Name of the Redis secret (for ExternalSecrets reference)"
  value       = aws_secretsmanager_secret.redis.name
}
