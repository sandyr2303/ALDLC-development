###############################################################################
# Production Environment
#
# High-availability configuration: per-AZ NAT gateways, larger instances,
# RDS Multi-AZ, Redis with automatic failover, full deletion protection.
###############################################################################

terraform {
  required_version = ">= 1.7.0"

  backend "s3" {
    bucket         = "aldlc-terraform-state"
    key            = "aldlc/production/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "aldlc-terraform-locks"
  }
}

module "aldlc_production" {
  source = "../../"

  # Core
  aws_region  = "us-east-1"
  project     = "aldlc"
  environment = "production"

  # VPC — three AZs for full HA
  vpc_cidr             = "10.0.0.0/16"
  availability_zones   = ["us-east-1a", "us-east-1b", "us-east-1c"]
  public_subnet_cidrs  = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  private_subnet_cidrs = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]
  single_nat_gateway   = false  # Per-AZ NAT for resilience

  # EKS
  eks_cluster_version    = "1.31"
  eks_node_instance_type = "m5.2xlarge"
  eks_node_desired_size  = 6
  eks_node_min_size      = 3
  eks_node_max_size      = 20
  eks_node_disk_size     = 200
  # Restrict API server access to known CIDR blocks in production
  eks_public_access_cidrs = [
    "10.0.0.0/8",       # Internal VPN range — replace with your CIDR
    "0.0.0.0/0"         # Remove after VPN is configured
  ]

  # RDS — Multi-AZ r6g for production
  rds_instance_class        = "db.r6g.xlarge"
  rds_multi_az              = true
  rds_allocated_storage     = 200
  rds_max_allocated_storage = 2000
  rds_backup_retention_days = 14
  rds_deletion_protection   = true
  rds_db_name               = "aldlc"
  rds_master_username       = "aldlcadmin"

  # ElastiCache — r6g with automatic failover
  redis_node_type          = "cache.r6g.large"
  redis_num_cache_nodes    = 3
  redis_engine_version     = "7.2"
  redis_automatic_failover = true

  # Secrets
  secrets_recovery_window_days = 7

  # DNS
  domain_name     = "aldlc.example.com"
  route53_zone_id = ""   # Set via tfvars

  # Tags
  additional_tags = {
    CostCenter   = "production"
    Team         = "platform"
    Criticality  = "high"
    Compliance   = "soc2"
  }
}
