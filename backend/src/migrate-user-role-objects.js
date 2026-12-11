const { randomUUID } = require('node:crypto');

const STANDARD_ROLES = ['admin', 'Koordinator', 'Handläggare', 'Beslutsfattare', 'Läsbehörig'];
const ROLE_RELATION_TYPE = 'has-role';

async function migrateUserRoleObjects(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS cassis_roles (
    object_id CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci PRIMARY KEY,
    object_name VARCHAR(128) NOT NULL,
    description VARCHAR(512) NOT NULL DEFAULT '',
    UNIQUE (object_name),
    FOREIGN KEY (object_id) REFERENCES cassis_objects(objectId) ON DELETE CASCADE
  ) ENGINE=InnoDB`);

  const [boolColumns] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_roles' AND COLUMN_NAME = 'isAdministrator'`,
  );
  if (boolColumns.length) {
    await pool.query('ALTER TABLE cassis_roles DROP COLUMN isAdministrator');
  }
  const [administratorColumns] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_roles' AND COLUMN_NAME = 'administratorId'`,
  );
  if (!administratorColumns.length) {
    await pool.query(`ALTER TABLE cassis_roles
      ADD COLUMN administratorId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NULL AFTER description,
      ADD CONSTRAINT fk_cassis_roles_administrator FOREIGN KEY (administratorId) REFERENCES cassis_users(id) ON DELETE SET NULL`);
  } else {
    const [constraints] = await pool.query(
      `SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_roles'
         AND REFERENCED_TABLE_NAME = 'cassis_users' AND DELETE_RULE <> 'SET NULL'`,
    );
    for (const constraint of constraints) {
      await pool.query(`ALTER TABLE cassis_roles DROP FOREIGN KEY \`${constraint.CONSTRAINT_NAME}\``);
      await pool.query('ALTER TABLE cassis_roles ADD CONSTRAINT fk_cassis_roles_administrator FOREIGN KEY (administratorId) REFERENCES cassis_users(id) ON DELETE SET NULL');
    }
  }

  const [users] = await pool.query('SELECT id FROM cassis_users');
  for (const user of users) {
    await pool.execute(
      `INSERT IGNORE INTO cassis_objects (objectId, objectType, created, createdBy, lastUpdated, lastUpdatedBy)
       VALUES (?, 'cassis_users', UTC_TIMESTAMP(3), 'system', UTC_TIMESTAMP(3), 'system')`,
      [user.id],
    );
  }

  const [tables] = await pool.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('cassis_valuelists', 'cassis_valuelistelements', 'cassis_user_roles')`,
  );
  const tableNames = new Set(tables.map((row) => row.TABLE_NAME));

  const roleNames = new Set(STANDARD_ROLES);
  if (tableNames.has('cassis_valuelists') && tableNames.has('cassis_valuelistelements')) {
    const [oldRoles] = await pool.query(
      `SELECT e.value FROM cassis_valuelistelements e
       JOIN cassis_valuelists l ON l.objectId = e.listId
       WHERE BINARY l.listName = BINARY 'userRole'`,
    );
    for (const role of oldRoles) roleNames.add(role.value);
  }

  for (const roleName of roleNames) {
    const [existing] = await pool.execute('SELECT object_id FROM cassis_roles WHERE BINARY object_name = BINARY ?', [roleName]);
    if (!existing.length) {
      const roleId = randomUUID();
      await pool.execute(
        `INSERT INTO cassis_objects (objectId, objectType, created, createdBy, lastUpdated, lastUpdatedBy)
         VALUES (?, 'cassis_roles', UTC_TIMESTAMP(3), 'system', UTC_TIMESTAMP(3), 'system')`,
        [roleId],
      );
      await pool.execute('INSERT INTO cassis_roles (object_id, object_name, description, administratorId) VALUES (?, ?, ?, NULL)',
        [roleId, roleName, '']);
    }
  }

  await pool.query(
    `DELETE r FROM cassis_relations r
     LEFT JOIN cassis_roles cr ON cr.object_id = r.sourceId
     LEFT JOIN cassis_users u ON u.id = r.targetId
     WHERE r.relationType = 'hasMember'
       AND r.objectTypes = 'cassis_roles-cassis_users'
       AND (cr.object_id IS NULL OR u.id IS NULL)`,
  );

  const [existingRoleRelations] = await pool.query(
    `SELECT r.id, r.sourceId AS userId, r.targetId AS roleId
     FROM cassis_relations r WHERE r.relationType = 'has-role'
       AND r.objectTypes = 'cassis_users-cassis_roles'`,
  );
  for (const relation of existingRoleRelations) {
    await pool.execute("DELETE FROM cassis_relations WHERE id = ? AND relationType = 'has-role'", [relation.id]);
    await pool.execute(
      `INSERT IGNORE INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType)
       VALUES (?, ?, ?, 'cassis_roles-cassis_users', 'hasMember')`,
      [randomUUID(), relation.roleId, relation.userId],
    );
  }

  if (tableNames.has('cassis_user_roles')) {
    const [assignments] = await pool.query(
      `SELECT ur.userId, e.value FROM cassis_user_roles ur
       JOIN cassis_valuelistelements e ON e.objectId = ur.roleId`,
    );
    for (const assignment of assignments) {
      const [roles] = await pool.execute('SELECT object_id FROM cassis_roles WHERE BINARY object_name = BINARY ?', [assignment.value]);
      if (!roles.length) continue;
      await pool.execute(
        `INSERT IGNORE INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType)
         VALUES (?, ?, ?, 'cassis_roles-cassis_users', 'hasMember')`,
        [randomUUID(), roles[0].object_id, assignment.userId],
      );
    }
    await pool.query('DROP TABLE cassis_user_roles');
  }

  const [oldLists] = await pool.query(
    `SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY 'userRole'`,
  );
  for (const list of oldLists) {
    await pool.query('DELETE FROM cassis_valuelistelements WHERE listId = ?', [list.objectId]);
    await pool.query('DELETE FROM cassis_valuelists WHERE objectId = ?', [list.objectId]);
    await pool.query('DELETE FROM cassis_objects WHERE objectId = ?', [list.objectId]);
  }

  return { roleRelationType: ROLE_RELATION_TYPE };
}

module.exports = { migrateUserRoleObjects, ROLE_RELATION_TYPE, STANDARD_ROLES };
