-- MySQL initialization script for Experiment Platform
-- This runs on first container startup

-- Create database if not exists (should already exist via MYSQL_DATABASE env)
-- Additional setup can go here

-- Grant privileges
GRANT ALL PRIVILEGES ON experiment_platform.* TO 'exp_platform'@'%';
FLUSH PRIVILEGES;
