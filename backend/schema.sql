CREATE TABLE IF NOT EXISTS cassis_users (
  id CHAR(36) PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  fullName VARCHAR(45) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  mustChangePassword BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES cassis_users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_objects (
  objectId CHAR(36) PRIMARY KEY,
  objectType VARCHAR(50) NOT NULL,
  created DATETIME(3) NOT NULL,
  createdBy VARCHAR(50) NOT NULL,
  lastUpdated DATETIME(3) NOT NULL,
  lastUpdatedBy VARCHAR(50) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_groups (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  administratorId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  description MEDIUMTEXT CHARACTER SET utf8mb4 NOT NULL,
  INDEX ix_cassis_groups_name (name),
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (administratorId) REFERENCES cassis_users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_group_members (
  groupId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  userId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  PRIMARY KEY (groupId, userId),
  INDEX ix_cassis_group_members_user (userId),
  FOREIGN KEY (groupId) REFERENCES cassis_groups(objectId) ON DELETE CASCADE,
  FOREIGN KEY (userId) REFERENCES cassis_users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_roles (
  object_id CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  object_name VARCHAR(128) NOT NULL,
  description VARCHAR(512) NOT NULL DEFAULT '',
  administratorId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NULL,
  UNIQUE (object_name),
  FOREIGN KEY (object_id) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (administratorId) REFERENCES cassis_users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_role_permissions (
  roleId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  permission VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (roleId, permission),
  FOREIGN KEY (roleId) REFERENCES cassis_roles(object_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_valuelists (
  objectId CHAR(36) PRIMARY KEY,
  listName VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  listDescription VARCHAR(255) NOT NULL DEFAULT '',
  UNIQUE (listName),
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_attribute_definitions (
  objectType VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  attributeName VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  label VARCHAR(128) NOT NULL,
  dataType VARCHAR(24) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  storageTable VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  storageColumn VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  valueListName VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  isMultiValue TINYINT NOT NULL DEFAULT 0,
  isRequired TINYINT NOT NULL DEFAULT 0,
  minLength INT UNSIGNED NULL,
  maxLength INT UNSIGNED NULL,
  minimumValue DECIMAL(30, 10) NULL,
  maximumValue DECIMAL(30, 10) NULL,
  validationPattern VARCHAR(512) NULL,
  validationMessage VARCHAR(255) NULL,
  helpText VARCHAR(512) NULL,
  PRIMARY KEY (objectType, attributeName),
  CONSTRAINT chk_attribute_data_type CHECK (dataType IN ('string', 'text', 'integer', 'decimal', 'boolean', 'date', 'datetime', 'valueList', 'relation', 'objectReference', 'file')),
  CONSTRAINT chk_attribute_length_range CHECK (minLength IS NULL OR maxLength IS NULL OR minLength <= maxLength),
  CONSTRAINT chk_attribute_value_range CHECK (minimumValue IS NULL OR maximumValue IS NULL OR minimumValue <= maximumValue),
  CONSTRAINT fk_attribute_value_list FOREIGN KEY (valueListName) REFERENCES cassis_valuelists(listName)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_attribute_presentations (
  objectType VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  attributeName VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  viewKey VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  displayOrder INT UNSIGNED NOT NULL,
  isVisible TINYINT NOT NULL DEFAULT 1,
  sectionKey VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  sectionLabel VARCHAR(128) NULL,
  labelOverride VARCHAR(128) NULL,
  PRIMARY KEY (objectType, attributeName, viewKey),
  KEY ix_attribute_presentation_order (objectType, viewKey, displayOrder),
  CONSTRAINT fk_attribute_presentation_definition FOREIGN KEY (objectType, attributeName)
    REFERENCES cassis_attribute_definitions(objectType, attributeName) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_valuelistelements (
  objectId CHAR(36) PRIMARY KEY,
  listId CHAR(36) NOT NULL,
  code VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  value VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  UNIQUE (listId, value),
  CHECK (CHAR_LENGTH(value) > 0),
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (listId) REFERENCES cassis_valuelists(objectId)
) ENGINE=InnoDB;



CREATE TABLE IF NOT EXISTS cassis_field_templates (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  object_name VARCHAR(256) NOT NULL,
  description VARCHAR(256) NOT NULL,
  processStep VARCHAR(64) NOT NULL,
  isBlockingDistribution TINYINT NOT NULL,
  roleCode VARCHAR(128) NOT NULL,
  distributionGroup VARCHAR(64) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_field (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  description VARCHAR(256) NOT NULL,
  isDelayed TINYINT NOT NULL,
  performerGroup VARCHAR(64) NOT NULL,
  processStep VARCHAR(64) NOT NULL,
  state VARCHAR(64) NOT NULL,
  isBlockingDistribution TINYINT NOT NULL,
  fieldRoleCode VARCHAR(128) NOT NULL,
  fieldRoleText VARCHAR(128) NOT NULL,
  isBlockingProcessing TINYINT NOT NULL,
  distributionGroup VARCHAR(128) NOT NULL,
  templateId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  templateName VARCHAR(128) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (templateId) REFERENCES cassis_field_templates(objectId)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_performer (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  fullName VARCHAR(128) NOT NULL,
  startDate DATE NOT NULL,
  eMail VARCHAR(128) NOT NULL,
  state VARCHAR(64) NOT NULL,
  isSupervisor TINYINT NOT NULL,
  userName VARCHAR(128) NOT NULL,
  endDate DATE NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_timetables (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  object_name VARCHAR(128) NOT NULL,
  description VARCHAR(256) NOT NULL,
  owner VARCHAR(128) NOT NULL,
  fromDate DATE NOT NULL,
  toDate DATE,
  isSubtemplate TINYINT NOT NULL,
  dataSteward VARCHAR(45) NOT NULL,
  dataResponsible VARCHAR(45) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_timetableentry_templates (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  objectName VARCHAR(256) NOT NULL,
  description VARCHAR(128) NOT NULL,
  owner VARCHAR(128) NOT NULL,
  fromDate DATE NOT NULL,
  toDate DATE,
  externalId VARCHAR(36) NOT NULL,
  sortOrder INT NOT NULL,
  isExternallyControlled TINYINT NOT NULL,
  direction VARCHAR(128),
  numberOfDays INT NOT NULL,
  level INT,
  roleCode VARCHAR(128) NOT NULL,
  externalCategory VARCHAR(128) NOT NULL,
  subtemplateAnchor VARCHAR(128) NOT NULL,
  timeTableActivityKeyCode VARCHAR(128) NOT NULL,
  timetableActivityTypeCode VARCHAR(128) NOT NULL,
  timetableId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  timeTableName VARCHAR(128) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (timetableId) REFERENCES cassis_timetables(objectId)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_timetableentry (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  objectName VARCHAR(256) NOT NULL,
  description VARCHAR(256) NOT NULL,
  owner VARCHAR(256) NOT NULL,
  fromDate DATE NOT NULL,
  toDate DATE NOT NULL,
  externalId VARCHAR(36) NOT NULL,
  sortOrder INT NOT NULL,
  isExternallyControlled TINYINT NOT NULL,
  direction VARCHAR(128) NOT NULL,
  numberOfDays INT NOT NULL,
  level INT NOT NULL,
  roleCode VARCHAR(128) NOT NULL,
  roleText VARCHAR(128) NOT NULL,
  type VARCHAR(128) NOT NULL,
  subtemplateAnchor VARCHAR(128) NOT NULL,
  timeTableActivityKeyCode VARCHAR(128) NOT NULL,
  timeTableActivityKeyText VARCHAR(128) NOT NULL,
  timetableActivityTypeCode VARCHAR(128) NOT NULL,
  timeTableActivityTypeText VARCHAR(128) NOT NULL,
  timetableId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  timeTableName VARCHAR(128) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (timetableId) REFERENCES cassis_timetableentry_templates(objectId)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_caseprofile_templates (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  objectName VARCHAR(128) NOT NULL,
  owner VARCHAR(128) NOT NULL,
  subtype1Code VARCHAR(128) NOT NULL,
  classCode VARCHAR(128) NOT NULL,
  caseSentence VARCHAR(128) NOT NULL,
  startTiming TINYINT NOT NULL,
  securityClassCode VARCHAR(128) NOT NULL,
  applyWinterClockStop TINYINT NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_caseprofile (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  objectName VARCHAR(128) NOT NULL,
  owner VARCHAR(128) NOT NULL,
  subtype1Code VARCHAR(128) NOT NULL,
  subtype1Text VARCHAR(128) NOT NULL,
  classCode VARCHAR(128) NOT NULL,
  classText VARCHAR(128) NOT NULL,
  caseSentence VARCHAR(128) NOT NULL,
  startTiming TINYINT NOT NULL,
  securityClassCode VARCHAR(128) NOT NULL,
  securityClassText VARCHAR(128) NOT NULL,
  applyWinterClockStop TINYINT NOT NULL,
  caseProfileTemplateId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
  caseProfileTemplateName VARCHAR(128) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (caseProfileTemplateId) REFERENCES cassis_caseprofile_templates(objectId)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_activity (
  objectId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
  objectName VARCHAR(128) NOT NULL,
  owner VARCHAR(128) NOT NULL,
  taskSubjekt VARCHAR(128) NOT NULL,
  correlationId VARCHAR(128) NOT NULL,
  state VARCHAR(128) NOT NULL,
  sender VARCHAR(128) NOT NULL,
  performer VARCHAR(128) NOT NULL,
  type VARCHAR(128) NOT NULL,
  processSystemName VARCHAR(128) NOT NULL,
  workflowSupervisor VARCHAR(128) NOT NULL,
  sentDate DATE NOT NULL,
  plannedDate DATE NOT NULL,
  actualDate DATE NOT NULL,
  processStep VARCHAR(128) NOT NULL,
  fieldRole VARCHAR(128) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_case (
  objectId CHAR(36) PRIMARY KEY,
  diaryNumber VARCHAR(20) NOT NULL,
  classification VARCHAR(8) NOT NULL,
  caseSentence VARCHAR(100) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS case_extraclass (
  caseId CHAR(36) NOT NULL,
  position INT NOT NULL,
  value VARCHAR(50) NOT NULL,
  PRIMARY KEY (caseId, position),
  FOREIGN KEY (caseId) REFERENCES base_case(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS case_conversation_posts (
  id CHAR(36) PRIMARY KEY,
  caseId CHAR(36) NOT NULL,
  authorId CHAR(36) NULL,
  authorName VARCHAR(50) NOT NULL,
  body TEXT CHARACTER SET utf8mb4 NOT NULL,
  created DATETIME(3) NOT NULL,
  updated DATETIME(3) NOT NULL,
  INDEX (caseId, created, id),
  FOREIGN KEY (caseId) REFERENCES base_case(objectId) ON DELETE CASCADE,
  FOREIGN KEY (authorId) REFERENCES cassis_users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_record (
  objectId CHAR(36) PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  description VARCHAR(100) NOT NULL,
  recordType VARCHAR(100) NOT NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS base_document (
  objectId CHAR(36) PRIMARY KEY,
  recordId CHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  documentType VARCHAR(100) NOT NULL,
  filetype VARCHAR(4) NOT NULL,
  filesize INT UNSIGNED NOT NULL,
  filename VARCHAR(41) NOT NULL,
  originalFilename VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  FOREIGN KEY (objectId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (recordId) REFERENCES base_record(objectId) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cassis_relations (
  id CHAR(36) PRIMARY KEY,
  sourceId CHAR(36) NOT NULL,
  targetId CHAR(36) NOT NULL,
  objectTypes VARCHAR(101) NOT NULL,
  relationType VARCHAR(100) NOT NULL DEFAULT '',
  UNIQUE (sourceId, targetId, relationType),
  FOREIGN KEY (sourceId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE,
  FOREIGN KEY (targetId) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
) ENGINE=InnoDB;
