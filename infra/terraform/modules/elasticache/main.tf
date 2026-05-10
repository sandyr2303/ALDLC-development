###############################################################################
# ElastiCache Redis 7 Module
#
# Creates:
#   - ElastiCache subnet group (private subnets only)
#   - Security group (access from EKS nodes only)
#   - KMS key for encryption at rest
#   - Redis replication group (cluster-mode disabled, multi-AZ)
#   - CloudWatch alarms: CPU, memory, connections
###############################################################################

locals {
  name_prefix = "${var.project}-${var.environment}"
  redis_id    = "${local.name_prefix}-redis"
}

###############################################################################
# KMS Key for ElastiCache
###############################################################################

resource "aws_kms_key" "redis" {
  description             = "KMS key for ElastiCache Redis - ${local.redis_id}"
  deletion_window_in_days = 7
  enable_key_rotation     = true

  tags = {
    Name = "${local.redis_id}-kms"
  }
}

resource "aws_kms_alias" "redis" {
  name          = "alias/${local.redis_id}"
  target_key_id = aws_kms_key.redis.key_id
}

###############################################################################
# Security Group
###############################################################################

resource "aws_security_group" "redis" {
  name        = "${local.redis_id}-sg"
  description = "Allow Redis access from EKS nodes"
  vpc_id      = var.vpc_id

  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [var.eks_node_security_group_id]
    description     = "Redis from EKS nodes"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
    description = "Allow all outbound"
  }

  tags = {
    Name = "${local.redis_id}-sg"
  }
}

###############################################################################
# ElastiCache Subnet Group
###############################################################################

resource "aws_elasticache_subnet_group" "this" {
  name        = "${local.redis_id}-subnet-group"
  description = "Private subnets for ${local.redis_id}"
  subnet_ids  = var.private_subnet_ids

  tags = {
    Name = "${local.redis_id}-subnet-group"
  }
}

###############################################################################
# Redis Parameter Group
###############################################################################

resource "aws_elasticache_parameter_group" "this" {
  name        = "${local.redis_id}-params"
  family      = "redis7"
  description = "Custom parameters for ${local.redis_id}"

  parameter {
    name  = "maxmemory-policy"
    value = "allkeys-lru"
  }

  parameter {
    name  = "lazyfree-lazy-eviction"
    value = "yes"
  }

  parameter {
    name  = "lazyfree-lazy-expire"
    value = "yes"
  }

  parameter {
    name  = "activerehashing"
    value = "yes"
  }

  parameter {
    name  = "tcp-keepalive"
    value = "300"
  }

  tags = {
    Name = "${local.redis_id}-params"
  }
}

###############################################################################
# Random auth token
###############################################################################

resource "random_password" "redis_auth" {
  length  = 64
  special = false
}

###############################################################################
# ElastiCache Replication Group (Redis 7)
###############################################################################

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = local.redis_id
  description          = "ALDLC ${var.environment} Redis cache"

  # Engine
  engine               = "redis"
  engine_version       = var.engine_version
  node_type            = var.node_type
  parameter_group_name = aws_elasticache_parameter_group.this.name
  port                 = 6379

  # Topology
  num_cache_clusters         = var.num_cache_nodes
  automatic_failover_enabled = var.automatic_failover_enabled
  multi_az_enabled           = var.automatic_failover_enabled

  # Network
  subnet_group_name  = aws_elasticache_subnet_group.this.name
  security_group_ids = [aws_security_group.redis.id]

  # Security
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  auth_token                 = random_password.redis_auth.result
  kms_key_id                 = aws_kms_key.redis.arn

  # Maintenance
  maintenance_window       = "sun:05:00-sun:06:00"
  snapshot_window          = "04:00-05:00"
  snapshot_retention_limit = 5
  auto_minor_version_upgrade = true

  # Logging
  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis_slow.name
    destination_type = "cloudwatch-logs"
    log_format       = "json"
    log_type         = "slow-log"
  }

  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis_engine.name
    destination_type = "cloudwatch-logs"
    log_format       = "json"
    log_type         = "engine-log"
  }

  tags = {
    Name = local.redis_id
  }

  lifecycle {
    ignore_changes = [auth_token]
  }
}

###############################################################################
# CloudWatch Log Groups
###############################################################################

resource "aws_cloudwatch_log_group" "redis_slow" {
  name              = "/aws/elasticache/redis/${local.redis_id}/slow-log"
  retention_in_days = 30

  tags = {
    Name = "${local.redis_id}-slow-log"
  }
}

resource "aws_cloudwatch_log_group" "redis_engine" {
  name              = "/aws/elasticache/redis/${local.redis_id}/engine-log"
  retention_in_days = 30

  tags = {
    Name = "${local.redis_id}-engine-log"
  }
}

###############################################################################
# CloudWatch Alarms
###############################################################################

resource "aws_cloudwatch_metric_alarm" "redis_cpu_high" {
  alarm_name          = "${local.redis_id}-cpu-high"
  alarm_description   = "Redis CPU utilization above 75%"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "CPUUtilization"
  namespace           = "AWS/ElastiCache"
  period              = 300
  statistic           = "Average"
  threshold           = 75

  dimensions = {
    ReplicationGroupId = aws_elasticache_replication_group.this.id
  }

  tags = {
    Name = "${local.redis_id}-cpu-alarm"
  }
}

resource "aws_cloudwatch_metric_alarm" "redis_memory_high" {
  alarm_name          = "${local.redis_id}-memory-high"
  alarm_description   = "Redis database memory usage above 80%"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "DatabaseMemoryUsagePercentage"
  namespace           = "AWS/ElastiCache"
  period              = 300
  statistic           = "Average"
  threshold           = 80

  dimensions = {
    ReplicationGroupId = aws_elasticache_replication_group.this.id
  }

  tags = {
    Name = "${local.redis_id}-memory-alarm"
  }
}
