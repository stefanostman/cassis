const rolePermissions = {
  admin: ['read', 'case:create', 'record:create', 'case:update', 'record:update', 'case:delete', 'record:delete', 'relation:manage', 'user:create', 'value-list:manage', 'timetable:manage', 'group:manage', 'field-template:manage'],
  Koordinator: ['read', 'case:create', 'record:create', 'case:update', 'record:update', 'case:delete', 'record:delete'],
  Handläggare: ['read', 'record:create', 'case:update', 'record:update'],
  Beslutsfattare: ['read', 'case:update', 'record:update'],
  Läsbehörig: ['read'],
};
rolePermissions.API = [...new Set(Object.values(rolePermissions).flat())];

async function migrateRolePermissions(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS cassis_role_permissions (
    roleId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL,
    permission VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    PRIMARY KEY (roleId, permission),
    FOREIGN KEY (roleId) REFERENCES cassis_roles(object_id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);

  for (const [roleName, permissions] of Object.entries(rolePermissions)) {
    const [roles] = await pool.execute('SELECT object_id FROM cassis_roles WHERE BINARY object_name = BINARY ?', [roleName]);
    if (!roles.length) continue;
    if (roleName === 'API') {
      await pool.execute('INSERT IGNORE INTO cassis_role_permissions (roleId, permission) VALUES (?, ?)',
        [roles[0].object_id, 'web:read']);
    }
    for (const permission of permissions) {
      await pool.execute(
        'INSERT IGNORE INTO cassis_role_permissions (roleId, permission) VALUES (?, ?)',
        [roles[0].object_id, permission],
      );
    }
  }
}

module.exports = { migrateRolePermissions, rolePermissions };
