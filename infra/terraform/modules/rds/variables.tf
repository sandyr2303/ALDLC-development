variable "project" {
  description = "Project identifier"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "vpc_id" {
  description = "VPC ID"
  type        = string
}

variable "private_subnet_ids" {
  description = "Private subnet IDs for the DB subnet group"
  type        = list(string)
}

variable "eks_node_security_group_id" {
  description = "Security group ID of EKS nodes (allowed to connect to RDS)"
  type        = string
}

variable "instance_class" {
  description = "RDS instance class (e.g. db.t3.medium, db.r6g.xlarge)"
  type        = string
}

variable "multi_az" {
  description = "Enable Multi-AZ deployment"
  type        = bool
  default     = false
}

variable "allocated_storage" {
  description = "Initial allocated storage in GiB"
  type        = number
  default     = 100
}

variable "max_allocated_storage" {
  description = "Maximum autoscaled storage in GiB"
  type        = number
  default     = 1000
}

variable "backup_retention_days" {
  description = "Number of days to retain backups"
  type        = number
  default     = 7
}

variable "deletion_protection" {
  description = "Prevent accidental deletion"
  type        = bool
  default     = true
}

variable "db_name" {
  description = "Name of the PostgreSQL database"
  type        = string
  default     = "aldlc"
}

variable "master_username" {
  description = "Master database username"
  type        = string
  sensitive   = true
}

variable "secrets_manager_arn" {
  description = "ARN of Secrets Manager secret to store DB credentials"
  type        = string
  default     = ""
}
