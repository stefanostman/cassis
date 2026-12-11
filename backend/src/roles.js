const { randomUUID } = require('node:crypto');
const { hashPassword } = require('./password');

const rolePermissions = {
  admin: ['read', 'case:create', 'record:create', 'case:update', 'record:update', 'case:delete', 'record:delete', 'relation:manage', 'user:create', 'value-list:manage', 'timetable:manage', 'group:manage', 'field-template:manage'],
  Koordinator: ['read', 'case:create', 'record:create', 'case:update', 'record:update', 'case:delete', 'record:delete'],
  Handläggare: ['read', 'record:create', 'case:update', 'record:update'],
  Beslutsfattare: ['read', 'case:update', 'record:update'],
  Läsbehörig: ['read'],
};
rolePermissions.API = [...new Set(Object.values(rolePermissions).flat())];

function invalid(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

function validateUsername(username) {
  if (typeof username !== 'string' || !username.trim() || [...username.trim()].length > 50) {
    invalid('Username must be between 1 and 50 characters');
  }
  return username.trim();
}

function validateFullName(fullName) {
  if (typeof fullName !== 'string' || [...fullName].length > 45) {
    invalid('Full name must be a string of at most 45 characters');
  }
  return fullName.trim();
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
    invalid('Password must be between 8 and 1024 characters');
  }
}

function validateRoles(roles) {
  if (!Array.isArray(roles) || roles.length === 0 || roles.some((role) => typeof role !== 'string')
    || new Set(roles).size !== roles.length) {
    invalid('Select at least one role, without duplicates');
  }
  if (roles.some((role) => !Object.hasOwn(rolePermissions, role))) invalid('Unknown or unsupported role');
}

async function lockRoleIds(connection) {
  const [available] = await connection.execute(
    'SELECT object_id, object_name FROM cassis_roles ORDER BY object_name FOR UPDATE',
  );
  return new Map(available.map((row) => [row.object_name, row.object_id]));
}

function requireAvailableRoles(roles, roleIds) {
  if (roles.some((role) => !roleIds.has(role))) invalid('Selected role is not present in cassis_roles');
}

function conflict(message) {
  const error = new Error(message);
  error.status = 409;
  throw error;
}

async function withTransaction(pool, callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function requireUser(connection, userId) {
  const [users] = await connection.execute('SELECT id, username, fullName, mustChangePassword FROM cassis_users WHERE id = ? FOR UPDATE', [userId]);
  if (!users.length) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }
  return users[0];
}

async function protectLastAdmin(connection, userId) {
  const [admins] = await connection.execute(
    `SELECT r.targetId AS userId FROM cassis_relations r
     JOIN cassis_roles cr ON cr.object_id = r.sourceId
     JOIN cassis_role_permissions rp ON rp.roleId = cr.object_id AND rp.permission = 'user:create'
     WHERE r.relationType = 'hasMember' FOR UPDATE`,
  );
  if (admins.length === 1 && admins[0].userId === userId) conflict('The last administrator must retain the admin role');
}

async function requireCurrentAdmin(connection, actorId) {
  const [rows] = await connection.execute(
    `SELECT r.targetId AS userId FROM cassis_relations r
     JOIN cassis_roles cr ON cr.object_id = r.sourceId
     JOIN cassis_role_permissions rp ON rp.roleId = cr.object_id AND rp.permission = 'user:create'
     WHERE r.targetId = ? AND r.relationType = 'hasMember' FOR UPDATE`,
    [actorId],
  );
  if (!rows.length) {
    const error = new Error('Permission denied');
    error.status = 403;
    throw error;
  }
}

async function writeUsername(connection, sql, params) {
  try {
    await connection.execute(sql, params);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      error.status = 409;
      error.message = 'Username already exists';
    }
    throw error;
  }
}

async function permissionsFor(connection, roleObjects) {
  if (!roleObjects.length) return [];
  const roleIds = roleObjects.map((role) => role.objectId);
  const placeholders = roleIds.map(() => '?').join(',');
  const [rows] = await connection.execute(
    `SELECT DISTINCT permission FROM cassis_role_permissions
     WHERE roleId IN (${placeholders}) AND permission NOT LIKE 'web:%'`,
    roleIds,
  );
  return rows.map((row) => row.permission);
}

async function webPermissionsFor(connection, roleObjects) {
  if (!roleObjects.length) return [];
  const roleIds = roleObjects.map((role) => role.objectId);
  const placeholders = roleIds.map(() => '?').join(',');
  const [rows] = await connection.execute(
    `SELECT permission FROM cassis_role_permissions
     WHERE roleId IN (${placeholders}) AND permission = 'web:read' LIMIT 1`,
    roleIds,
  );
  if (rows.length) return ['read'];
  return permissionsFor(connection, roleObjects);
}

async function roleSupported(connection, roleId) {
  const [rows] = await connection.execute(
    'SELECT permission FROM cassis_role_permissions WHERE roleId = ? LIMIT 1',
    [roleId],
  );
  return rows.length > 0;
}

async function userRoles(connection, userId) {
  const [rows] = await connection.execute(
    `SELECT cr.object_id AS objectId, cr.object_name AS objectName FROM cassis_relations r
     JOIN cassis_roles cr ON cr.object_id = r.sourceId
     WHERE r.targetId = ? AND r.relationType = 'hasMember' ORDER BY cr.object_name`,
    [userId],
  );
  return rows;
}

async function insertObjectUser(connection, userId) {
  await connection.execute(
    `INSERT IGNORE INTO cassis_objects (objectId, objectType, created, createdBy, lastUpdated, lastUpdatedBy)
     VALUES (?, 'cassis_users', UTC_TIMESTAMP(3), 'system', UTC_TIMESTAMP(3), 'system')`,
    [userId],
  );
}

async function insertUserRoleMembers(connection, userId, roles, roleIds) {
  for (const role of roles || []) {
    await connection.execute(
      `INSERT INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType)
       VALUES (?, ?, ?, 'cassis_roles-cassis_users', 'hasMember')`,
      [randomUUID(), roleIds.get(role), userId],
    );
  }
}

async function createUser(pool, username, password, roles, actorId, fullName = '', mustChangePassword = false) {
  username = validateUsername(username);
  fullName = validateFullName(fullName);
  validatePassword(password);
  const passwordHash = await hashPassword(password);
  return withTransaction(pool, async (connection) => {
    const roleIds = await lockRoleIds(connection);
    if (actorId) await requireCurrentAdmin(connection, actorId);
    const userId = randomUUID();
    await writeUsername(connection, 'INSERT INTO cassis_users (id, username, fullName, password_hash, mustChangePassword) VALUES (?, ?, ?, ?, ?)',
      [userId, username, fullName, passwordHash, mustChangePassword ? 1 : 0]);
    await insertObjectUser(connection, userId);
    await insertUserRoleMembers(connection, userId, roles, roleIds);
    return { id: userId, username, fullName, roles };
  });
}

async function createUsersBulk(pool, entries, defaultPassword, actorId) {
  validatePassword(defaultPassword);
  if (!Array.isArray(entries) || entries.length === 0) invalid('Add at least one user');
  return withTransaction(pool, async (connection) => {
    const roleIds = await lockRoleIds(connection);
    if (actorId) await requireCurrentAdmin(connection, actorId);
    const created = [];
    for (const entry of entries) {
      const username = validateUsername(entry?.username);
      const fullName = validateFullName(entry?.fullName);
      const passwordHash = await hashPassword(defaultPassword);
      const userId = randomUUID();
      await writeUsername(connection,
        'INSERT INTO cassis_users (id, username, fullName, password_hash, mustChangePassword) VALUES (?, ?, ?, ?, 1)',
        [userId, username, fullName, passwordHash]);
      await insertObjectUser(connection, userId);
      created.push({ id: userId, username, fullName, roles: entry.roles, mustChangePassword: true });
    }
    return created;
  });
}

async function listUsers(connection) {
  const [rows] = await connection.execute(
    `SELECT u.id, u.username, u.fullName, u.mustChangePassword
     FROM cassis_users u ORDER BY u.username`,
  );
  const users = new Map();
  for (const row of rows) {
    const user = { id: row.id, username: row.username, fullName: row.fullName || '', roles: [] };
    if (row.mustChangePassword) user.mustChangePassword = true;
    users.set(row.id, user);
  }
  return [...users.values()];
}

async function updateUser(pool, userId, username, password, roles, currentTokenHash, actorId, fullName, mustChangePassword) {
  username = validateUsername(username);
  const updatedFullName = fullName === undefined ? undefined : validateFullName(fullName);
  if (password !== undefined) validatePassword(password);
  const passwordHash = password === undefined ? null : await hashPassword(password);
  return withTransaction(pool, async (connection) => {
    await requireCurrentAdmin(connection, actorId);
    const existing = await requireUser(connection, userId);
    if (passwordHash) {
      await writeUsername(connection, 'UPDATE cassis_users SET username = ?, fullName = COALESCE(?, fullName), password_hash = ?, mustChangePassword = ? WHERE id = ?',
        [username, updatedFullName ?? null, passwordHash, mustChangePassword === undefined ? 0 : (mustChangePassword ? 1 : 0), userId]);
      await connection.execute('DELETE FROM cassis_sessions WHERE user_id = ? AND token_hash <> ?', [userId, currentTokenHash]);
    } else {
      await writeUsername(connection, 'UPDATE cassis_users SET username = ?, fullName = COALESCE(?, fullName) WHERE id = ?',
        [username, updatedFullName ?? null, userId]);
      if (mustChangePassword !== undefined) {
        await connection.execute('UPDATE cassis_users SET mustChangePassword = ? WHERE id = ?', [mustChangePassword ? 1 : 0, userId]);
      }
    }
    return { id: userId, username, fullName: updatedFullName ?? existing.fullName ?? '', roles };
  });
}

async function deleteUser(pool, userId, actorId) {
  if (userId.toLowerCase() === actorId.toLowerCase()) conflict('You cannot delete your own account');
  await withTransaction(pool, async (connection) => {
    await requireCurrentAdmin(connection, actorId);
    await requireUser(connection, userId);
    const [administeredGroups] = await connection.execute('SELECT objectId FROM cassis_groups WHERE administratorId = ? LIMIT 1 FOR UPDATE', [userId]);
    if (administeredGroups.length) conflict('User administers one or more groups');
    await protectLastAdmin(connection, userId);
    await connection.execute('DELETE FROM cassis_users WHERE id = ?', [userId]);
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [userId]);
  });
}

module.exports = { rolePermissions, permissionsFor, webPermissionsFor, roleSupported, userRoles, createUser, createUsersBulk, listUsers, updateUser, deleteUser };
