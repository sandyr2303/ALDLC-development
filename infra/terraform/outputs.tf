###############################################################################
# Root outputs — expose the most-consumed values to CI/CD and operators
###############################################################################

# ── VPC ───────────────────────────────────────────────────────────────────────

output "vpc_id" {
  description = "ID of the created VPC"
  value       = module.vpc.vpc_id
}

output "public_subnet_ids" {
  description = "IDs of public subnets (ALB)"
  value       = module.vpc.public_subnet_ids
}

output "private_subnet_ids" {
  description = "IDs of private subnets (EKS, RDS, Redis)"
  value       = module.vpc.private_subnet_ids
}

# ── EKS ──────────────────────────────────────────────────────────────────────

output "eks_cluster_name" {
  description = "EKS cluster name"
  value       = module.eks.cluster_name
}

output "eks_cluster_endpoint" {
  description = "Kubernetes API server endpoint"
  value       = module.eks.cluster_endpoint
  sensitive   = true
}

output "eks_cluster_certificate_authority_data" {
  description = "Base64-encoded cluster CA certificate"
  value       = module.eks.cluster_certificate_authority_data
  sensitive   = true
}

output "eks_node_group_arn" {
  description = "ARN of the managed node group"
  value       = module.eks.node_group_arn
}

output "eks_oidc_provider_arn" {
  description = "ARN of the OIDC provider (used for IRSA)"
  value       = module.eks.oidc_provider_arn
}

output "eks_oidc_provider_url" {
  description = "URL of the OIDC provider (stripped of https://)"
  value       = module.eks.oidc_provider_url
}

output "eks_kubeconfig_command" {
  description = "aws-cli command to update local kubeconfig"
  value       = "aws eks update-kubeconfig --region ${var.aws_region} --name ${module.eks.cluster_name}"
}

# ── RDS ──────────────────────────────────────────────────────────────────────

output "rds_endpoint" {
  description = "RDS PostgreSQL writer endpoint"
  value       = module.rds.db_endpoint
  sensitive   = true
}

output "rds_port" {
  description = "RDS PostgreSQL port"
  value       = module.rds.db_port
}

output "rds_database_name" {
  description = "Name of the PostgreSQL database"
  value       = module.rds.db_name
}

output "rds_secret_arn" {
  description = "ARN of the Secrets Manager secret containing RDS credentials"
  value       = module.secrets.rds_secret_arn
}

# ── ElastiCache ───────────────────────────────────────────────────────────────

output "redis_primary_endpoint" {
  description = "Primary endpoint for the Redis replication group"
  value       = module.elasticache.primary_endpoint
  sensitive   = true
}

output "redis_reader_endpoint" {
  description = "Reader endpoint for the Redis replication group"
  value       = module.elasticache.reader_endpoint
  sensitive   = true
}

output "redis_port" {
  description = "Redis port"
  value       = module.elasticache.port
}

# ── Secrets ──────────────────────────────────────────────────────────────────

output "app_secret_arn" {
  description = "ARN of the application secrets in Secrets Manager"
  value       = module.secrets.app_secret_arn
}

output "openai_secret_arn" {
  description = "ARN of the OpenAI API key secret"
  value       = module.secrets.openai_secret_arn
}

# ── IRSA Role ARNs ────────────────────────────────────────────────────────────

output "api_service_role_arn" {
  description = "IAM role ARN for the API service account (IRSA)"
  value       = module.eks.api_service_role_arn
}

output "agent_service_role_arn" {
  description = "IAM role ARN for the Agent service account (IRSA)"
  value       = module.eks.agent_service_role_arn
}
