-- 猫的治愈馆（Cat Healing House）MySQL 8.0 核心数据表结构（V3.0 微信云托管版）
-- 业务时间统一使用北京时间（Asia/Shanghai）

CREATE DATABASE IF NOT EXISTS `cat_healing_house`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `cat_healing_house`;

-- 1. 账号表（全局唯一 user_id，微信 AppID + OpenID 组合唯一）
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(32) NOT NULL COMMENT '系统全局唯一用户ID，如 U100001',
  `appid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '微信小程序AppID',
  `openid` VARCHAR(128) NOT NULL COMMENT '微信OpenID',
  `nickname` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '昵称',
  `phone` VARCHAR(32) NOT NULL DEFAULT '' COMMENT '联系电话',
  `sex` VARCHAR(16) NOT NULL DEFAULT '' COMMENT '性别',
  `is_manager` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否管理人员（两端共用）',
  `login_account` VARCHAR(64) DEFAULT NULL COMMENT '网页后台唯一登录账号',
  `password_hash` VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'scrypt加盐密码哈希',
  `session_version` INT NOT NULL DEFAULT 1 COMMENT '会话版本（重置密码/撤权自增，旧会话立即失效）',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active' COMMENT '账号状态：active/disabled',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_appid_openid` (`appid`, `openid`),
  UNIQUE KEY `uk_login_account` (`login_account`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户与管理人员账号表';

-- 2. 宠物档案表（含乐观锁 version、内部编号 pet_code 仅管理端可见）
CREATE TABLE IF NOT EXISTS `pets` (
  `id` VARCHAR(36) NOT NULL,
  `pet_code` VARCHAR(32) NOT NULL COMMENT '内部编号，用户端严格隐藏',
  `name` VARCHAR(64) NOT NULL DEFAULT '',
  `kind` ENUM('cat', 'dog') NOT NULL DEFAULT 'cat',
  `breed` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '品种',
  `sex` VARCHAR(16) NOT NULL DEFAULT '未知',
  `age` VARCHAR(32) NOT NULL DEFAULT '未知',
  `desc_text` TEXT COMMENT '性格介绍',
  `health` TEXT COMMENT '健康情况',
  `care` TEXT COMMENT '疫苗/驱虫/绝育',
  `story` TEXT COMMENT '救助经历',
  `requirements` TEXT COMMENT '领养要求',
  `adoption_status` ENUM('待领养', '领养办理中', '已领养') NOT NULL DEFAULT '待领养',
  `visibility` ENUM('草稿', '已发布', '下架') NOT NULL DEFAULT '草稿',
  `cover_url` VARCHAR(512) NOT NULL DEFAULT '',
  `photos_json` JSON DEFAULT NULL,
  `version` INT NOT NULL DEFAULT 1 COMMENT '乐观锁版本号',
  `created_by` VARCHAR(32) NOT NULL DEFAULT '',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pet_code` (`pet_code`),
  KEY `idx_status_vis` (`visibility`, `adoption_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='宠物档案表';

-- 3. 领养申请表
CREATE TABLE IF NOT EXISTS `applications` (
  `id` VARCHAR(36) NOT NULL,
  `pet_id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(32) NOT NULL,
  `real_name` VARCHAR(64) NOT NULL,
  `adopter_nickname` VARCHAR(64) NOT NULL,
  `sex` ENUM('男', '女') NOT NULL COMMENT '申请人性别（仅单选男女）',
  `phone` VARCHAR(32) NOT NULL,
  `wechat` VARCHAR(64) NOT NULL DEFAULT '',
  `city_district` VARCHAR(128) NOT NULL DEFAULT '',
  `work_info` VARCHAR(128) NOT NULL DEFAULT '',
  `has_own_house` VARCHAR(16) NOT NULL DEFAULT '',
  `housing_type` VARCHAR(64) NOT NULL DEFAULT '',
  `landlord_allows_pet` VARCHAR(32) NOT NULL DEFAULT '',
  `roommate_consent` VARCHAR(32) NOT NULL DEFAULT '',
  `pet_experience` VARCHAR(255) NOT NULL DEFAULT '',
  `current_pets` VARCHAR(255) NOT NULL DEFAULT '',
  `daily_care_plan` TEXT,
  `reason` TEXT,
  `accept_video_visit` TINYINT(1) NOT NULL DEFAULT 1,
  `extra_note` TEXT,
  `status` ENUM('待审核', '沟通中', '已通过', '未通过', '已撤回', '已完成', '已关闭') NOT NULL DEFAULT '待审核',
  `audit_reason` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pet_status` (`pet_id`, `status`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='领养意向申请表';

-- 4. 沟通与内部备注表（仅管理人员可见）
CREATE TABLE IF NOT EXISTS `application_notes` (
  `id` VARCHAR(36) NOT NULL,
  `application_id` VARCHAR(36) NOT NULL,
  `content` TEXT NOT NULL,
  `operator_name` VARCHAR(64) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_app_id` (`application_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='申请内部沟通备注表';

-- 5. 领养关系表（同一宠物同时仅一段有效关系）
CREATE TABLE IF NOT EXISTS `adoptions` (
  `id` VARCHAR(36) NOT NULL,
  `pet_id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(32) NOT NULL,
  `adopter_nickname` VARCHAR(64) NOT NULL COMMENT '固化公开昵称，不随微信昵称覆盖',
  `adoption_date` DATE NOT NULL,
  `status` ENUM('有效', '已退养') NOT NULL DEFAULT '有效',
  `terminate_reason` TEXT,
  `terminated_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pet_active` (`pet_id`, `status`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='正式领养关系表';

-- 6. 领养协议附件表（保留历史版本，私有受控访问）
CREATE TABLE IF NOT EXISTS `agreements` (
  `id` VARCHAR(36) NOT NULL,
  `application_id` VARCHAR(36) DEFAULT NULL,
  `adoption_id` VARCHAR(36) DEFAULT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_url` VARCHAR(512) NOT NULL COMMENT '云存储 file_id 或对象键',
  `source` VARCHAR(32) NOT NULL DEFAULT 'offline_upload',
  `version` INT NOT NULL DEFAULT 1,
  `uploaded_by` VARCHAR(64) NOT NULL,
  `uploaded_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_app_adp` (`application_id`, `adoption_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='领养协议表';

-- 7. 12期月度回访任务表
CREATE TABLE IF NOT EXISTS `visit_tasks` (
  `id` VARCHAR(64) NOT NULL,
  `adoption_id` VARCHAR(36) NOT NULL,
  `pet_id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(32) NOT NULL,
  `adopter_name` VARCHAR(64) NOT NULL,
  `period_num` TINYINT NOT NULL,
  `period_label` VARCHAR(16) NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `status` ENUM('未开始', '待提交', '待审核', '已通过', '已退回', '逾期未提交', '已终止', '历史未纳入线上回访') NOT NULL DEFAULT '未开始',
  `overdue_flag` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_adp_period` (`adoption_id`, `period_num`),
  KEY `idx_user_status` (`user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='月度回访任务表';

-- 8. 回访视频提交记录表（与任务分离，保留退回重拍历史）
CREATE TABLE IF NOT EXISTS `visit_submissions` (
  `id` VARCHAR(36) NOT NULL,
  `task_id` VARCHAR(64) NOT NULL,
  `session_id` VARCHAR(64) NOT NULL DEFAULT '',
  `video_url` VARCHAR(512) NOT NULL COMMENT '私有云存储 file_id',
  `status` ENUM('待审核', '已通过', '已退回') NOT NULL DEFAULT '待审核',
  `reason` TEXT,
  `historical` TINYINT(1) NOT NULL DEFAULT 0,
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_task_id` (`task_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='回访视频提交历史表';

-- 9. 宠物近况手记表
CREATE TABLE IF NOT EXISTS `pet_updates` (
  `id` VARCHAR(36) NOT NULL,
  `pet_id` VARCHAR(36) NOT NULL,
  `kind` VARCHAR(32) NOT NULL DEFAULT '近况',
  `author_name` VARCHAR(64) NOT NULL,
  `content` TEXT,
  `files_json` JSON DEFAULT NULL,
  `visibility` ENUM('仅管理人员可见', '待审核', '已公开', '已撤回') NOT NULL DEFAULT '仅管理人员可见',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pet_vis` (`pet_id`, `visibility`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='宠物近况与领养记录表';

-- 10. 异常跟进记录表
CREATE TABLE IF NOT EXISTS `abnormal_followups` (
  `id` VARCHAR(36) NOT NULL,
  `adoption_id` VARCHAR(36) NOT NULL,
  `task_id` VARCHAR(64) DEFAULT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `handler` VARCHAR(64) NOT NULL,
  `status` ENUM('待处理', '处理中', '已完成') NOT NULL DEFAULT '待处理',
  `notes` TEXT,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='回访异常跟进表';

-- 11. 导出归档任务表
CREATE TABLE IF NOT EXISTS `export_jobs` (
  `id` VARCHAR(36) NOT NULL,
  `created_by` VARCHAR(64) NOT NULL,
  `scope_json` JSON DEFAULT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'done',
  `download_url` VARCHAR(512) DEFAULT NULL,
  `expires_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='档案导出任务表';

-- 12. 系统配置与馆内小记表
CREATE TABLE IF NOT EXISTS `system_config` (
  `cfg_key` VARCHAR(64) NOT NULL,
  `cfg_val` TEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`cfg_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='系统配置表';

-- 13. 操作审计日志表
CREATE TABLE IF NOT EXISTS `operation_logs` (
  `id` VARCHAR(36) NOT NULL,
  `actor` VARCHAR(64) NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `target` VARCHAR(128) NOT NULL,
  `detail` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='系统操作审计日志表';

-- 云托管零运维快照状态表（供轻量部署模式自动同步持久化）
CREATE TABLE IF NOT EXISTS `cloud_state_store` (
  `state_key` VARCHAR(64) NOT NULL,
  `payload_json` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`state_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='云托管轻量持久化状态表';
