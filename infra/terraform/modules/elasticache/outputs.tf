output "replication_group_id" {
  description = "ElastiCache replication group ID"
  value       = aws_elasticache_replication_group.this.id
}

output "primary_endpoint" {
  description = "Primary endpoint for write operations"
  value       = aws_elasticache_replication_group.this.primary_endpoint_address
  sensitive   = true
}

output "reader_endpoint" {
  description = "Reader endpoint for read operations"
  value       = aws_elasticache_replication_group.this.reader_endpoint_address
  sensitive   = true
}

output "port" {
  description = "Redis port"
  value       = aws_elasticache_replication_group.this.port
}

output "auth_token" {
  description = "Redis AUTH token (stored in Secrets Manager)"
  value       = random_password.redis_auth.result
  sensitive   = true
}

output "security_group_id" {
  description = "Security group ID for ElastiCache"
  value       = aws_security_group.redis.id
}

output "kms_key_arn" {
  description = "KMS key ARN for ElastiCache encryption"
  value       = aws_kms_key.redis.arn
}
