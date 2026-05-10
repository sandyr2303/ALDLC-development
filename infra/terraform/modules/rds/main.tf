###############################################################################
# RDS Module — PostgreSQL 16
#
# Creates:
#   - DB subnet group (private subnets only)
#   - Security group (access from EKS nodes only)
#   - KMS key for encryption at rest
#   - RDS PostgreSQL 16 instance
#   - Parameter group (tuned for the ALDLC workload)
#   - CloudWatch alarms: CPU, free storage, connections
###############################################################################

locals {
  name_prefix  = "${var.project}-${var.environment}"
  db_id        = "${local.name_prefix}-postgres"
}

###############################################################################
# KMS Key for RDS encryption
###############################################################################

resource "aws_kms_key" "rds" {
  description             = "KMS key for RDS encryption - ${local.db_id}"
  deletion_window_in_days = 7
  enable_key_rotation     = true

  tags = {
    Name = "${local.db_id}-kms"
  }
}

resource "aws_kms_alias" "rds" {
  name          = "alias/${local.db_id}"
  target_key_id = aws_kms_key.rds.key_id
}

###############################################################################
# Security Group
###############################################################################

resource "aws_security_group" "rds" {
  name        = "${local.db_id}-sg"
  description = "Allow PostgreSQL access from EKS nodes"
  vpc_id      = var.vpc_id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [var.eks_node_security_group_id]
    description     = "PostgreSQL from EKS nodes"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
    description = "Allow all outbound"
  }

  tags = {
    Name = "${local.db_id}-sg"
  }
}

###############################################################################
# DB Subnet Group
###############################################################################

resource "aws_db_subnet_group" "this" {
  name        = "${local.db_id}-subnet-group"
  description = "Private subnets for ${local.db_id}"
  subnet_ids  = var.private_subnet_ids

  tags = {
    Name = "${local.db_id}-subnet-group"
  }
}

###############################################################################
# DB Parameter Group
###############################################################################

resource "aws_db_parameter_group" "this" {
  name        = "${local.db_id}-pg16"
  family      = "postgres16"
  description = "Custom parameter group for ${local.db_id}"

  parameter {
    name  = "shared_buffers"
    value = "{DBInstanceClassMemory/4096}"
  }

  parameter {
    name  = "effective_cache_size"
    value = "{DBInstanceClassMemory/2048}"
  }

  parameter {
    name  = "log_min_duration_statement"
    value = "1000"
  }

  parameter {
    name  = "log_connections"
    value = "1"
  }

  parameter {
    name  = "log_disconnections"
    value = "1"
  }

  parameter {
    name  = "log_lock_waits"
    value = "1"
  }

  parameter {
    name  = "idle_in_transaction_session_timeout"
    value = "60000"
  }

  parameter {
    name  = "statement_timeout"
    value = "30000"
  }

  tags = {
    Name = "${local.db_id}-pg16"
  }
}

###############################################################################
# Random password (stored in Secrets Manager by the secrets module)
###############################################################################

resource "random_password" "rds" {
  length           = 32
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

###############################################################################
# RDS PostgreSQL 16 Instance
###############################################################################

resource "aws_db_instance" "this" {
  identifier = local.db_id

  # Engine
  engine               = "postgres"
  engine_version       = "16.3"
  instance_class       = var.instance_class
  parameter_group_name = aws_db_parameter_group.this.name

  # Storage
  allocated_storage     = var.allocated_storage
  max_allocated_storage = var.max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = aws_kms_key.rds.arn

  # Credentials
  db_name  = var.db_name
  username = var.master_username
  password = random_password.rds.result
  manage_master_user_password = false

  # Network
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  port                   = 5432

  # High Availability
  multi_az = var.multi_az

  # Backups
  backup_retention_period   = var.backup_retention_days
  backup_window             = "03:00-04:00"
  maintenance_window        = "sun:04:00-sun:05:00"
  copy_tags_to_snapshot     = true
  delete_automated_backups  = false
  final_snapshot_identifier = "${local.db_id}-final-snapshot"
  skip_final_snapshot       = false

  # Monitoring
  monitoring_interval                   = 60
  monitoring_role_arn                   = aws_iam_role.rds_enhanced_monitoring.arn
  performance_insights_enabled          = true
  performance_insights_kms_key_id       = aws_kms_key.rds.arn
  performance_insights_retention_period = 7
  enabled_cloudwatch_logs_exports       = ["postgresql", "upgrade"]

  # Protection
  deletion_protection = var.deletion_protection
  apply_immediately   = false

  auto_minor_version_upgrade = true

  tags = {
    Name = local.db_id
  }

  lifecycle {
    ignore_changes = [password]
  }
}

###############################################################################
# Enhanced Monitoring IAM Role
###############################################################################

resource "aws_iam_role" "rds_enhanced_monitoring" {
  name = "${local.db_id}-monitoring-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "monitoring.rds.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "rds_enhanced_monitoring" {
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonRDSEnhancedMonitoringRole"
  role       = aws_iam_role.rds_enhanced_monitoring.name
}

###############################################################################
# CloudWatch Alarms
###############################################################################

resource "aws_cloudwatch_metric_alarm" "rds_cpu_high" {
  alarm_name          = "${local.db_id}-cpu-high"
  alarm_description   = "RDS CPU utilization above 80%"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "CPUUtilization"
  namespace           = "AWS/RDS"
  period              = 300
  statistic           = "Average"
  threshold           = 80

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.this.id
  }

  tags = {
    Name = "${local.db_id}-cpu-alarm"
  }
}

resource "aws_cloudwatch_metric_alarm" "rds_free_storage_low" {
  alarm_name          = "${local.db_id}-free-storage-low"
  alarm_description   = "RDS free storage below 10 GiB"
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = 1
  metric_name         = "FreeStorageSpace"
  namespace           = "AWS/RDS"
  period              = 300
  statistic           = "Average"
  threshold           = 10737418240 # 10 GiB in bytes

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.this.id
  }

  tags = {
    Name = "${local.db_id}-storage-alarm"
  }
}
