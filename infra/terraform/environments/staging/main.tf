###############################################################################
# Staging Environment
#
# Cost-optimised configuration: single NAT gateway, smaller instances,
# no Multi-AZ for RDS, single Redis node.
###############################################################################

terraform {
  required_version = ">= 1.7.0"

  backend "s3" {
    bucket         = "aldlc-terraform-state"
    key            = "aldlc/staging/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "aldlc-terraform-locks"
  }
}

module "aldlc_staging" {
  source = "../../"

  # Core
  aws_region  = "us-east-1"
  project     = "aldlc"
  environment = "staging"

  # VPC
  vpc_cidr             = "10.10.0.0/16"
  availability_zones   = ["us-east-1a", "us-east-1b"]
  public_subnet_cidrs  = ["10.10.1.0/24", "10.10.2.0/24"]
  private_subnet_cidrs = ["10.10.101.0/24", "10.10.102.0/24"]
  single_nat_gateway   = true   # Cost saving for staging

  # EKS
  eks_cluster_version    = "1.31"
  eks_node_instance_type = "t3.xlarge"
  eks_node_desired_size  = 3
  eks_node_min_size      = 2
  eks_node_max_size      = 6
  eks_node_disk_size     = 100
  eks_public_access_cidrs = ["0.0.0.0/0"]

  # RDS
  rds_instance_class        = "db.t3.medium"
  rds_multi_az              = false
  rds_allocated_storage     = 50
  rds_max_allocated_storage = 200
  rds_backup_retention_days = 3
  rds_deletion_protection   = false
  rds_db_name               = "aldlc"
  rds_master_username       = "aldlcadmin"

  # ElastiCache
  redis_node_type          = "cache.t3.medium"
  redis_num_cache_nodes    = 2
  redis_engine_version     = "7.2"
  redis_automatic_failover = true

  # Secrets
  secrets_recovery_window_days = 0  # Immediate delete in staging

  # DNS
  domain_name     = "staging.aldlc.example.com"
  route53_zone_id = ""

  # Tags
  additional_tags = {
    CostCenter  = "engineering"
    Team        = "platform"
    AutoShutdown = "true"
  }
}
