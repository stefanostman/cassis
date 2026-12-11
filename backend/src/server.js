require('dotenv').config({ quiet: true });

const express = require('express');
const multer = require('multer');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const pool = require('./db');
const { hashPassword, verifyPassword } = require('./password');
const { listAttributePresentations } = require('./seed-attribute-presentations');
const { PARENT_RELATION_TYPE, createParentRelation } = require('./parent-relations');
const { getAttributeDefinitions, getValueListBindings, validateValueLists, valueListConstraints, valueListElement, listValueListDefinitions } = require('./value-lists');
const { rolePermissions, permissionsFor, webPermissionsFor, roleSupported, userRoles, createUser, createUsersBulk, listUsers, updateUser, deleteUser } = require('./roles');

const app = express();
const port = Number(process.env.PORT || 3000);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const documentDirectory = path.resolve(__dirname, '..', '..', 'importerade dokument');
const maxDocumentSize = 25 * 1024 * 1024;
const uploadDocument = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: { fileSize: maxDocumentSize + 1, files: 1, fields: 2, fieldSize: 1024, parts: 3 },
  fileFilter(_request, file, callback) {
    if (!['.pdf', '.docx', '.xlsx', '.png', '.jpg'].includes(path.extname(file.originalname).toLowerCase())) {
      return callback(Object.assign(new Error('Filtypen stöds inte'), { status: 400 }));
    }
    callback(null, true);
  },
}).single('file');

app.use(express.json({ limit: '100kb' }));

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function text(value, name, maxLength) {
  if (typeof value !== 'string' || [...value].length > maxLength) {
    fail(400, `${name} must be a string of at most ${maxLength} characters`);
  }
  return value;
}

function fullNameInput(value) {
  const fullName = text(value, 'fullName', 45).trim();
  if (!fullName) fail(400, 'fullName must not be empty');
  return fullName;
}

function id(value, name = 'objectId') {
  if (typeof value !== 'string' || !uuidPattern.test(value)) fail(400, `Invalid ${name}`);
  return value;
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function transaction(callback) {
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

async function requireObject(connection, objectId, objectType, lock = false) {
  const [rows] = await connection.execute(
    `SELECT objectId FROM cassis_objects WHERE objectId = ? AND objectType = ?${lock ? ' FOR UPDATE' : ''}`,
    [objectId, objectType],
  );
  if (!rows.length) fail(404, `${objectType} not found`);
}

async function requireNoDocuments(connection, recordId) {
  const [documents] = await connection.execute('SELECT objectId FROM base_document WHERE recordId = ? LIMIT 1', [recordId]);
  if (documents.length) fail(409, 'Handlingen innehåller dokument och kan inte tas bort');
}

function caseInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Expected a JSON object');
  if (!Array.isArray(body.extraclass)) {
    fail(400, 'extraclass must be an array of strings');
  }
  return {
    diaryNumber: text(body.diaryNumber, 'diaryNumber', 20),
    classification: text(body.classification, 'classification', 8),
    caseSentence: text(body.caseSentence, 'caseSentence', 100),
    extraclass: body.extraclass.map((value) => text(value, 'extraclass value', 50)),
  };
}

function recordInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Expected a JSON object');
  return {
    caseId: id(body.caseId, 'caseId'),
    name: text(body.name, 'name', 50),
    description: text(body.description, 'description', 100),
    recordType: text(body.recordType, 'recordType', 100),
  };
}

async function insertObject(connection, objectId, objectType, username) {
  await connection.execute(
    'INSERT INTO cassis_objects VALUES (?, ?, UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)',
    [objectId, objectType, username, username],
  );
}

async function updateAudit(connection, objectId, username) {
  await connection.execute('UPDATE cassis_objects SET lastUpdated = UTC_TIMESTAMP(3), lastUpdatedBy = ? WHERE objectId = ?',
    [username, objectId]);
}

async function saveExtraClass(connection, objectId, values) {
  await connection.execute('DELETE FROM case_extraclass WHERE caseId = ?', [objectId]);
  for (const [position, value] of values.entries()) {
    await connection.execute('INSERT INTO case_extraclass (caseId, position, value) VALUES (?, ?, ?)',
      [objectId, position, value]);
  }
}

async function cases(objectId) {
  const [rows] = await pool.execute(
    `SELECT o.*, c.diaryNumber, c.classification, c.caseSentence
     FROM base_case c JOIN cassis_objects o ON o.objectId = c.objectId
     ${objectId ? 'WHERE c.objectId = ?' : ''} ORDER BY o.created DESC, o.objectId`,
    objectId ? [objectId] : [],
  );
  if (!rows.length) return rows;
  const [values] = await pool.execute(
    `SELECT caseId, value FROM case_extraclass ${objectId ? 'WHERE caseId = ?' : ''} ORDER BY caseId, position`,
    objectId ? [objectId] : [],
  );
  const byId = new Map(rows.map((row) => [row.objectId, { ...row, extraclass: [] }]));
  for (const value of values) byId.get(value.caseId)?.extraclass.push(value.value);
  return [...byId.values()];
}

async function records(objectId) {
  const [rows] = await pool.execute(
    `SELECT o.*, p.sourceId AS caseId, r.name, r.description, r.recordType
     FROM base_record r JOIN cassis_objects o ON o.objectId = r.objectId
     LEFT JOIN cassis_relations p ON p.id = r.objectId AND p.targetId = r.objectId AND p.relationType = ?
     ${objectId ? 'WHERE r.objectId = ?' : ''} ORDER BY o.created DESC, o.objectId`,
    objectId ? [PARENT_RELATION_TYPE, objectId] : [PARENT_RELATION_TYPE],
  );
  if (rows.some((row) => !row.caseId)) throw new Error('A record is missing its parent-child relation');
  return rows;
}

app.get('/api/health', async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    response.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Database health check failed:', error);
    response.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

app.get('/api/test-messages', async (_request, response) => {
  try {
    const [rows] = await pool.query('SELECT id, message FROM test_messages ORDER BY id');
    response.json(rows);
  } catch (error) {
    console.error('Could not read test messages:', error);
    response.status(500).json({ error: 'Could not read test messages' });
  }
});

app.post('/api/auth/login', async (request, response) => {
  const { username, password } = request.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 50 || password.length > 1024) {
    fail(400, 'Invalid username or password');
  }
  const [users] = await pool.execute('SELECT id, username, password_hash, mustChangePassword FROM cassis_users WHERE username = ?', [username]);
  if (!users.length || !await verifyPassword(password, users[0].password_hash)) {
    fail(401, 'Invalid username or password');
  }
  const roleObjects = await userRoles(pool, users[0].id);
  const permissions = await permissionsFor(pool, roleObjects);
  if (!roleObjects.length || !permissions.includes('read')) fail(403, 'User has no supported role');
  const token = randomBytes(32).toString('hex');
  await pool.execute('INSERT INTO cassis_sessions (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR))',
    [tokenHash(token), users[0].id]);
  response.json({ token, username: users[0].username, expiresIn: 28800, mustChangePassword: Boolean(users[0].mustChangePassword) });
});

app.post('/api/auth/change-password', async (request, response) => {
  const match = /^Bearer ([0-9a-f]{64})$/i.exec(request.get('authorization') || '');
  await authenticate(request, match?.[1]);
  if (!request.mustChangePassword) fail(400, 'Password change is not required');
  const password = request.body?.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 1024) fail(400, 'Password must be between 8 and 1024 characters');
  const passwordHash = await hashPassword(password);
  await pool.execute('UPDATE cassis_users SET password_hash = ?, mustChangePassword = FALSE WHERE id = ?', [passwordHash, request.userId]);
  await pool.execute('DELETE FROM cassis_sessions WHERE user_id = ? AND token_hash <> ?', [request.userId, tokenHash(request.token)]);
  response.json({ mustChangePassword: false });
});

async function authenticate(request, token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/i.test(token)) fail(401, 'Authentication required');
  const [users] = await pool.execute(
    `SELECT u.id, u.username, u.mustChangePassword FROM cassis_sessions s JOIN cassis_users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`, [tokenHash(token)],
  );
  if (!users.length) fail(401, 'Session expired or invalid');
  const roleObjects = await userRoles(pool, users[0].id);
  const permissions = await permissionsFor(pool, roleObjects);
  const roles = roleObjects.map((role) => role.objectName);
  if (!roles.length || !permissions.includes('read')) fail(403, 'User has no supported role');
  request.username = users[0].username;
  request.userId = users[0].id;
  request.roles = roles;
  request.roleObjects = roleObjects;
  request.permissions = permissions;
  request.token = token;
  request.mustChangePassword = Boolean(users[0].mustChangePassword);
}

app.post('/api/documents/:id/open', express.urlencoded({ extended: false, limit: '1kb' }), async (request, response, next) => {
  await authenticate(request, request.body?.token);
  await sendDocument(request, response, next, 'inline');
});

app.use('/api', async (request, _response, next) => {
  const match = /^Bearer ([0-9a-f]{64})$/i.exec(request.get('authorization') || '');
  await authenticate(request, match?.[1]);
  if (request.mustChangePassword && !['/me', '/auth/change-password', '/auth/logout'].includes(request.path)) {
    fail(403, 'Password change required');
  }
  next();
});

function authorize(permission) {
  return (request, _response, next) => {
    if (!request.permissions.includes(permission)) fail(403, 'Permission denied');
    next();
  };
}

app.get('/api/me', async (request, response) => {
  response.json({ username: request.username, roles: request.roles, permissions: request.permissions,
    webPermissions: await webPermissionsFor(pool, request.roleObjects), supportedUserRoles: Object.keys(rolePermissions),
    mustChangePassword: request.mustChangePassword });
});

app.post('/api/auth/logout', async (request, response) => {
  await pool.execute('DELETE FROM cassis_sessions WHERE token_hash = ?', [tokenHash(request.token)]);
  response.sendStatus(204);
});

app.get('/api/timetables', authorize('timetable:manage'), async (_request, response) => {
  const [rows] = await pool.query(
    'SELECT objectId, object_name, description, owner, fromDate, toDate, isSubtemplate, dataSteward, dataResponsible FROM cassis_timetables',
  );
  response.json(rows.map((row) => ({ ...row, isSubtemplate: row.isSubtemplate === null ? null : Boolean(row.isSubtemplate) })));
});

app.get('/api/timetable-stewards', authorize('timetable:manage'), async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT DISTINCT u.fullName FROM cassis_users u
     JOIN cassis_relations r ON r.targetId = u.id AND r.relationType = 'hasMember'
     JOIN cassis_roles cr ON cr.object_id = r.sourceId
     JOIN cassis_role_permissions rp ON rp.roleId = cr.object_id AND rp.permission = 'user:create'
     WHERE u.fullName IS NOT NULL AND CHAR_LENGTH(TRIM(u.fullName)) > 0`,
  );
  response.json(rows.map((row) => row.fullName).sort((left, right) => left.localeCompare(right, 'sv')));
});

function groupCreateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Expected a JSON object');
  const name = text(body.name, 'name', 100).trim();
  if (!name) fail(400, 'name must not be empty');
  return {
    name,
    administratorId: id(body.administratorId, 'administratorId'),
    description: text(body.description ?? '', 'description', 100000),
  };
}

function groupUpdateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['administratorId', 'description'].includes(key))) {
    fail(400, 'Only administratorId and description can be changed');
  }
  return {
    administratorId: id(body.administratorId, 'administratorId'),
    description: text(body.description, 'description', 100000),
  };
}

async function groupRows(connection, groupId) {
  const [rows] = await connection.execute(
    `SELECT g.objectId, g.name, g.administratorId, g.description,
       u.username AS administratorUsername, u.fullName AS administratorFullName
     FROM cassis_groups g JOIN cassis_users u ON u.id = g.administratorId
     ${groupId ? 'WHERE g.objectId = ?' : ''} ORDER BY g.name, g.objectId`,
    groupId ? [groupId] : [],
  );
  return rows;
}

async function requireGroup(connection, groupId, lock = false) {
  const [groups] = await connection.execute(
    `SELECT objectId FROM cassis_groups WHERE objectId = ?${lock ? ' FOR UPDATE' : ''}`,
    [groupId],
  );
  if (!groups.length) fail(404, 'Gruppen finns inte');
}

async function requireGroupUser(connection, userId, lock = false) {
  const [users] = await connection.execute(
    `SELECT id FROM cassis_users WHERE id = ?${lock ? ' FOR UPDATE' : ''}`,
    [userId],
  );
  if (!users.length) fail(404, 'Användaren finns inte');
}

app.get('/api/groups/users', authorize('group:manage'), async (_request, response) => {
  const [rows] = await pool.execute('SELECT id, username, fullName FROM cassis_users ORDER BY fullName, username');
  response.json(rows);
});

app.get('/api/groups', authorize('group:manage'), async (_request, response) => {
  response.json(await groupRows(pool));
});

app.post('/api/groups', authorize('group:manage'), async (request, response) => {
  const data = groupCreateInput(request.body);
  const objectId = randomUUID();
  const group = await transaction(async (connection) => {
    await requireGroupUser(connection, data.administratorId, true);
    await insertObject(connection, objectId, 'cassis_groups', request.username);
    await connection.execute(
      'INSERT INTO cassis_groups (objectId, name, administratorId, description) VALUES (?, ?, ?, ?)',
      [objectId, data.name, data.administratorId, data.description],
    );
    return (await groupRows(connection, objectId))[0];
  });
  response.status(201).json(group);
});

app.put('/api/groups/:id', authorize('group:manage'), async (request, response) => {
  const groupId = id(request.params.id, 'group id');
  const data = groupUpdateInput(request.body);
  const group = await transaction(async (connection) => {
    await requireGroup(connection, groupId, true);
    await requireGroupUser(connection, data.administratorId, true);
    await connection.execute(
      'UPDATE cassis_groups SET administratorId = ?, description = ? WHERE objectId = ?',
      [data.administratorId, data.description, groupId],
    );
    await updateAudit(connection, groupId, request.username);
    return (await groupRows(connection, groupId))[0];
  });
  response.json(group);
});

app.delete('/api/groups/:id', authorize('group:manage'), async (request, response) => {
  const groupId = id(request.params.id, 'group id');
  await transaction(async (connection) => {
    await requireGroup(connection, groupId, true);
    const [members] = await connection.execute('SELECT userId FROM cassis_group_members WHERE groupId = ? LIMIT 1', [groupId]);
    const [templates] = await connection.execute('SELECT objectId FROM cassis_field_templates WHERE distributionGroup = ? LIMIT 1', [groupId]);
    const [fields] = await connection.execute(
      'SELECT objectId FROM base_field WHERE performerGroup = ? OR distributionGroup = ? LIMIT 1', [groupId, groupId],
    );
    if (members.length || templates.length || fields.length) {
      fail(409, 'Gruppen har medlemmar eller används av befintliga fält och kan inte tas bort');
    }
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [groupId]);
  });
  response.sendStatus(204);
});

app.get('/api/groups/:id/members', authorize('group:manage'), async (request, response) => {
  const groupId = id(request.params.id, 'group id');
  await requireGroup(pool, groupId);
  const [members] = await pool.execute(
    `SELECT u.id, u.username, u.fullName FROM cassis_group_members gm
     JOIN cassis_users u ON u.id = gm.userId WHERE gm.groupId = ? ORDER BY u.fullName, u.username`, [groupId],
  );
  response.json(members);
});

app.post('/api/groups/:id/members', authorize('group:manage'), async (request, response) => {
  const groupId = id(request.params.id, 'group id');
  if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) fail(400, 'Expected a JSON object');
  const userId = id(request.body.userId, 'userId');
  try {
    await transaction(async (connection) => {
      await requireGroup(connection, groupId, true);
      await requireGroupUser(connection, userId, true);
      await connection.execute('INSERT INTO cassis_group_members (groupId, userId) VALUES (?, ?)', [groupId, userId]);
      await connection.execute(
        `INSERT INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType)
         VALUES (?, ?, ?, 'cassis_groups-cassis_users', 'hasMember')`,
        [randomUUID(), groupId, userId],
      );
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Användaren är redan medlem i gruppen');
    throw error;
  }
  const [members] = await pool.execute(
    'SELECT id, username, fullName FROM cassis_users WHERE id = ?', [userId],
  );
  response.status(201).json(members[0]);
});

app.delete('/api/groups/:id/members/:userId', authorize('group:manage'), async (request, response) => {
  const groupId = id(request.params.id, 'group id');
  const userId = id(request.params.userId, 'user id');
  const result = await transaction(async (connection) => {
    await requireGroup(connection, groupId, true);
    await connection.execute(
      "DELETE FROM cassis_relations WHERE sourceId = ? AND targetId = ? AND relationType = 'hasMember' AND objectTypes = 'cassis_groups-cassis_users'",
      [groupId, userId],
    );
    const [deleted] = await connection.execute(
      'DELETE FROM cassis_group_members WHERE groupId = ? AND userId = ?', [groupId, userId],
    );
    if (!deleted.affectedRows) fail(404, 'Medlemskapet finns inte');
    return deleted;
  });
  response.sendStatus(result.affectedRows ? 204 : 404);
});

function fieldTemplateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Expected a JSON object');
  const objectName = text(body.object_name, 'object_name', 256).trim();
  const roleCode = text(body.roleCode, 'roleCode', 128).trim();
  if (!objectName || !roleCode) fail(400, 'Namn och områdesroll måste anges');
  if (typeof body.isBlockingDistribution !== 'boolean') fail(400, 'isBlockingDistribution must be a boolean');
  return {
    object_name: objectName,
    description: text(body.description, 'description', 256),
    processStep: text(body.processStep, 'processStep', 64),
    isBlockingDistribution: body.isBlockingDistribution,
    roleCode,
    distributionGroup: id(body.distributionGroup, 'distributionGroup'),
  };
}

async function validateFieldTemplateReferences(connection, data) {
  const bindings = (await getValueListBindings(connection)).cassis_field_templates;
  for (const field of ['roleCode', 'processStep']) {
    const [values] = await connection.execute(
      `SELECT e.objectId FROM cassis_valuelistelements e JOIN cassis_valuelists l ON l.objectId = e.listId
       WHERE BINARY l.listName = BINARY ? AND BINARY e.value = BINARY ? LIMIT 1`,
      [bindings[field], data[field]],
    );
    if (!values.length) fail(400, `${field} måste vara ett värde från ${bindings[field]}`);
  }
  const [groups] = await connection.execute('SELECT objectId FROM cassis_groups WHERE objectId = ? FOR UPDATE', [data.distributionGroup]);
  if (!groups.length) fail(400, 'Den valda distributionsgruppen finns inte');
}

app.get('/api/field-templates', authorize('field-template:manage'), async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT f.objectId, f.object_name, f.description, f.processStep, f.isBlockingDistribution,
       f.roleCode, f.distributionGroup, g.name AS distributionGroupName
     FROM cassis_field_templates f LEFT JOIN cassis_groups g ON g.objectId = f.distributionGroup
     ORDER BY f.object_name, f.objectId`,
  );
  response.json(rows.map((row) => ({ ...row, isBlockingDistribution: Boolean(row.isBlockingDistribution) })));
});

app.post('/api/field-templates', authorize('field-template:manage'), async (request, response) => {
  const data = fieldTemplateInput(request.body);
  const objectId = randomUUID();
  await transaction(async (connection) => {
    await validateFieldTemplateReferences(connection, data);
    await insertObject(connection, objectId, 'cassis_field_templates', request.username);
    await connection.execute(
      `INSERT INTO cassis_field_templates
        (objectId, object_name, description, processStep, isBlockingDistribution, roleCode, distributionGroup)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [objectId, data.object_name, data.description, data.processStep,
        data.isBlockingDistribution ? 1 : 0, data.roleCode, data.distributionGroup],
    );
  });
  const [rows] = await pool.execute(
    `SELECT f.objectId, f.object_name, f.description, f.processStep, f.isBlockingDistribution,
       f.roleCode, f.distributionGroup, g.name AS distributionGroupName
     FROM cassis_field_templates f LEFT JOIN cassis_groups g ON g.objectId = f.distributionGroup
     WHERE f.objectId = ?`, [objectId],
  );
  response.status(201).json({ ...rows[0], isBlockingDistribution: Boolean(rows[0].isBlockingDistribution) });
});

app.put('/api/field-templates/:id', authorize('field-template:manage'), async (request, response) => {
  const objectId = id(request.params.id, 'field template id');
  const data = fieldTemplateInput(request.body);
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'cassis_field_templates', true);
    await validateFieldTemplateReferences(connection, data);
    await connection.execute(
      `UPDATE cassis_field_templates SET object_name = ?, description = ?, processStep = ?,
       isBlockingDistribution = ?, roleCode = ?, distributionGroup = ? WHERE objectId = ?`,
      [data.object_name, data.description, data.processStep,
        data.isBlockingDistribution ? 1 : 0, data.roleCode, data.distributionGroup, objectId],
    );
    await updateAudit(connection, objectId, request.username);
  });
  const [rows] = await pool.execute(
    `SELECT f.objectId, f.object_name, f.description, f.processStep, f.isBlockingDistribution,
       f.roleCode, f.distributionGroup, g.name AS distributionGroupName
     FROM cassis_field_templates f LEFT JOIN cassis_groups g ON g.objectId = f.distributionGroup
     WHERE f.objectId = ?`, [objectId],
  );
  response.json({ ...rows[0], isBlockingDistribution: Boolean(rows[0].isBlockingDistribution) });
});

app.delete('/api/field-templates/:id', authorize('field-template:manage'), async (request, response) => {
  const objectId = id(request.params.id, 'field template id');
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'cassis_field_templates', true);
    const [references] = await connection.execute(
      'SELECT objectId FROM base_field WHERE templateId = ? LIMIT 1', [objectId],
    );
    if (references.length) fail(409, 'Områdesmallen används av befintliga fält och kan inte tas bort');
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [objectId]);
  });
  response.sendStatus(204);
});

function dateInput(value, name) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(400, `${name} must be a date`);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value || value < '1000-01-01') {
    fail(400, `${name} must be a valid date`);
  }
  return value;
}

function timetableInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Expected a JSON object');
  const objectName = text(body.object_name, 'object_name', 128).trim();
  const description = text(body.description, 'description', 256);
  const owner = text(body.owner, 'owner', 128).trim();
  if (typeof body.isSubtemplate !== 'boolean') fail(400, 'isSubtemplate must be a boolean');
  const isSubtemplate = body.isSubtemplate;
  const dataSteward = text(body.dataSteward, 'dataSteward', 45);
  const dataResponsible = text(body.dataResponsible, 'dataResponsible', 45);
  if (!dataSteward.trim()) fail(400, 'dataSteward must not be empty');
  if (!objectName || !owner) fail(400, 'Namn och ägare måste anges');
  const fromDate = dateInput(body.fromDate, 'fromDate');
  const toDate = body.toDate === undefined || body.toDate === null || body.toDate === ''
    ? null : dateInput(body.toDate, 'toDate');
  if (toDate !== null && fromDate > toDate) fail(400, 'Slutdatum måste vara samma som eller senare än startdatum');
  return { object_name: objectName, description, owner, fromDate, toDate, isSubtemplate, dataSteward, dataResponsible };
}

async function requireTimetableSteward(connection, dataSteward) {
  const [stewards] = await connection.execute(
    `SELECT u.id FROM cassis_users u
     JOIN cassis_relations r ON r.targetId = u.id AND r.relationType = 'hasMember'
     JOIN cassis_roles cr ON cr.object_id = r.sourceId
     JOIN cassis_role_permissions rp ON rp.roleId = cr.object_id AND rp.permission = 'user:create'
     WHERE BINARY u.fullName = BINARY ?
     LIMIT 1 FOR UPDATE`,
    [dataSteward],
  );
  if (!stewards.length) fail(400, 'dataSteward måste vara namnet på en administratör');
}

app.post('/api/timetables', authorize('timetable:manage'), async (request, response) => {
  const data = timetableInput(request.body);
  const objectId = randomUUID();
  await transaction(async (connection) => {
    await requireTimetableSteward(connection, data.dataSteward);
    await insertObject(connection, objectId, 'cassis_timetables', request.username);
    await connection.execute(
      'INSERT INTO cassis_timetables (objectId, object_name, description, owner, fromDate, toDate, isSubtemplate, dataSteward, dataResponsible) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [objectId, data.object_name, data.description, data.owner, data.fromDate, data.toDate, data.isSubtemplate ? 1 : 0, data.dataSteward, data.dataResponsible],
    );
  });
  response.status(201).json({ objectId, ...data });
});

app.put('/api/timetables/:id', authorize('timetable:manage'), async (request, response) => {
  const objectId = id(request.params.id, 'timetable id');
  const data = timetableInput(request.body);
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'cassis_timetables', true);
    await requireTimetableSteward(connection, data.dataSteward);
    await connection.execute(
      `UPDATE cassis_timetables SET object_name = ?, description = ?, owner = ?, fromDate = ?, toDate = ?,
       isSubtemplate = ?, dataSteward = ?, dataResponsible = ? WHERE objectId = ?`,
      [data.object_name, data.description, data.owner, data.fromDate, data.toDate, data.isSubtemplate ? 1 : 0, data.dataSteward, data.dataResponsible, objectId],
    );
    await connection.execute('UPDATE cassis_timetableentry_templates SET timeTableName = ? WHERE timetableId = ?', [data.object_name, objectId]);
    await updateAudit(connection, objectId, request.username);
  });
  response.json({ objectId, ...data });
});

app.delete('/api/timetables/:id', authorize('timetable:manage'), async (request, response) => {
  const objectId = id(request.params.id, 'timetable id');
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'cassis_timetables', true);
    const [entries] = await connection.execute(
      'SELECT objectId FROM cassis_timetableentry_templates WHERE timetableId = ? LIMIT 1', [objectId],
    );
    if (entries.length) fail(409, 'Tidtabellen innehåller aktiviteter och kan inte tas bort');
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [objectId]);
  });
  response.sendStatus(204);
});

app.get('/api/timetables/:id/entries', authorize('timetable:manage'), async (request, response) => {
  const timetableId = id(request.params.id, 'timetable id');
  await requireObject(pool, timetableId, 'cassis_timetables');
  const [rows] = await pool.execute(
    `SELECT objectId, objectName, description, owner, fromDate, toDate, externalId, sortOrder,
      isExternallyControlled, direction, numberOfDays, level, roleCode, externalCategory, subtemplateAnchor,
       timeTableActivityKeyCode, timetableActivityTypeCode, timetableId, timeTableName
     FROM cassis_timetableentry_templates WHERE timetableId = ? ORDER BY sortOrder, objectId`, [timetableId],
  );
  response.json(rows.map((row) => ({ ...row, isExternallyControlled: Boolean(row.isExternallyControlled) })));
});

function timetableActivityInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Expected a JSON object');
  function integer(value, name, optional = false) {
    if (optional && (value === null || value === undefined || value === '')) return null;
    if (!Number.isInteger(value) || value < -2147483648 || value > 2147483647) fail(400, `${name} must be an integer`);
    return value;
  }
  if (typeof body.isExternallyControlled !== 'boolean') fail(400, 'isExternallyControlled must be a boolean');
  const entry = {
    objectName: text(body.objectName, 'objectName', 256).trim(),
    description: text(body.description, 'description', 128),
    owner: text(body.owner, 'owner', 128).trim(),
    fromDate: dateInput(body.fromDate, 'fromDate'),
    toDate: body.toDate === undefined || body.toDate === null || body.toDate === '' ? null : dateInput(body.toDate, 'toDate'),
    externalId: text(body.externalId, 'externalId', 36),
    sortOrder: integer(body.sortOrder, 'sortOrder'),
    isExternallyControlled: body.isExternallyControlled,
    direction: body.direction === null || body.direction === '' ? null : text(body.direction, 'direction', 128),
    numberOfDays: integer(body.numberOfDays, 'numberOfDays'),
    level: integer(body.level, 'level', true),
    roleCode: text(body.roleCode, 'roleCode', 128),
    externalCategory: text(body.externalCategory, 'externalCategory', 128),
    subtemplateAnchor: text(body.subtemplateAnchor, 'subtemplateAnchor', 128),
    timeTableActivityKeyCode: text(body.timeTableActivityKeyCode, 'timeTableActivityKeyCode', 128),
    timetableActivityTypeCode: text(body.timetableActivityTypeCode, 'timetableActivityTypeCode', 128),
  };
  if (!entry.objectName || !entry.owner) fail(400, 'Namn och ägare måste anges');
  if (entry.toDate && entry.fromDate > entry.toDate) fail(400, 'Slutdatum måste vara samma som eller senare än startdatum');
  return entry;
}

async function validateTimetableActivity(connection, entry, bindings) {
  for (const field of ['roleCode', 'timeTableActivityKeyCode', 'timetableActivityTypeCode']) {
    if (field === 'roleCode' && !entry[field]) continue;
    const [values] = await connection.execute(
      `SELECT e.objectId FROM cassis_valuelistelements e JOIN cassis_valuelists l ON l.objectId = e.listId
       WHERE BINARY l.listName = BINARY ? AND BINARY e.code = BINARY ? LIMIT 1`, [bindings[field], entry[field]],
    );
    if (!values.length) fail(400, `${field} måste vara en kod från ${bindings[field]}`);
  }
  if (entry.externalCategory) {
    const [values] = await connection.execute(
      `SELECT e.objectId FROM cassis_valuelistelements e JOIN cassis_valuelists l ON l.objectId = e.listId
       WHERE BINARY l.listName = BINARY ? AND BINARY e.value = BINARY ? LIMIT 1`,
      [bindings.externalCategory, entry.externalCategory],
    );
    if (!values.length) fail(400, `externalCategory måste vara ett värde från ${bindings.externalCategory}`);
  }
  if (entry.subtemplateAnchor) {
    const anchorId = id(entry.subtemplateAnchor, 'subtemplateAnchor');
    const [anchors] = await connection.execute('SELECT objectId FROM cassis_timetables WHERE objectId = ? AND isSubtemplate = 1 FOR UPDATE', [anchorId]);
    if (!anchors.length) fail(400, 'Den valda delmallen finns inte');
  }
}

app.post('/api/timetables/:id/entries', authorize('timetable:manage'), async (request, response) => {
  const timetableId = id(request.params.id, 'timetable id');
  const entry = timetableActivityInput(request.body);
  const objectId = randomUUID();
  let timeTableName;
  await transaction(async (connection) => {
    const [parents] = await connection.execute('SELECT object_name FROM cassis_timetables WHERE objectId = ? FOR UPDATE', [timetableId]);
    if (!parents.length) fail(404, 'Tidtabellen finns inte');
    timeTableName = parents[0].object_name;
    const bindings = (await getValueListBindings(connection)).cassis_timetableentry_templates;
    await validateTimetableActivity(connection, entry, bindings);
    await insertObject(connection, objectId, 'cassis_timetableentry_templates', request.username);
    await connection.execute(
      `INSERT INTO cassis_timetableentry_templates
       (objectId, objectName, description, owner, fromDate, toDate, externalId, sortOrder, isExternallyControlled,
        direction, numberOfDays, level, roleCode, externalCategory, subtemplateAnchor, timeTableActivityKeyCode,
        timetableActivityTypeCode, timetableId, timeTableName) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [objectId, entry.objectName, entry.description, entry.owner, entry.fromDate, entry.toDate, entry.externalId,
        entry.sortOrder, entry.isExternallyControlled ? 1 : 0, entry.direction, entry.numberOfDays, entry.level,
        entry.roleCode, entry.externalCategory, entry.subtemplateAnchor, entry.timeTableActivityKeyCode,
        entry.timetableActivityTypeCode, timetableId, timeTableName],
    );
  });
  response.status(201).json({ objectId, ...entry, timetableId, timeTableName });
});

app.put('/api/timetables/:id/entries/:entryId', authorize('timetable:manage'), async (request, response) => {
  const timetableId = id(request.params.id, 'timetable id');
  const objectId = id(request.params.entryId, 'activity id');
  const entry = timetableActivityInput(request.body);
  let timeTableName;
  await transaction(async (connection) => {
    const [parents] = await connection.execute('SELECT object_name FROM cassis_timetables WHERE objectId = ? FOR UPDATE', [timetableId]);
    if (!parents.length) fail(404, 'Tidtabellen finns inte');
    const [activities] = await connection.execute(
      'SELECT objectId FROM cassis_timetableentry_templates WHERE objectId = ? AND timetableId = ? FOR UPDATE',
      [objectId, timetableId],
    );
    if (!activities.length) fail(404, 'Tidtabellsaktiviteten finns inte');
    timeTableName = parents[0].object_name;
    const bindings = (await getValueListBindings(connection)).cassis_timetableentry_templates;
    await validateTimetableActivity(connection, entry, bindings);
    await connection.execute(
      `UPDATE cassis_timetableentry_templates SET objectName = ?, description = ?, owner = ?, fromDate = ?, toDate = ?,
       externalId = ?, sortOrder = ?, isExternallyControlled = ?, direction = ?, numberOfDays = ?, level = ?,
       roleCode = ?, externalCategory = ?, subtemplateAnchor = ?, timeTableActivityKeyCode = ?,
       timetableActivityTypeCode = ?, timeTableName = ? WHERE objectId = ? AND timetableId = ?`,
      [entry.objectName, entry.description, entry.owner, entry.fromDate, entry.toDate, entry.externalId,
        entry.sortOrder, entry.isExternallyControlled ? 1 : 0, entry.direction, entry.numberOfDays, entry.level,
        entry.roleCode, entry.externalCategory, entry.subtemplateAnchor, entry.timeTableActivityKeyCode,
        entry.timetableActivityTypeCode, timeTableName, objectId, timetableId],
    );
    await updateAudit(connection, objectId, request.username);
  });
  response.json({ objectId, ...entry, timetableId, timeTableName });
});

app.get('/api/roles', authorize('user:create'), async (_request, response) => {
  const [roles] = await pool.execute(
    `SELECT r.object_id AS objectId, r.object_name AS objectName, r.description,
            r.administratorId, u.username AS administratorUsername, u.fullName AS administratorFullName
     FROM cassis_roles r LEFT JOIN cassis_users u ON u.id = r.administratorId
     ORDER BY r.object_name`,
  );
  const supported = await Promise.all(roles.map((role) => roleSupported(pool, role.objectId)));
  response.json(roles.map((role, index) => ({ ...role, supported: supported[index] })));
});

app.post('/api/roles', authorize('user:create'), async (request, response) => {
  const objectName = text(request.body?.objectName, 'objectName', 128).trim();
  const description = text(request.body?.description, 'description', 512);
  const administratorId = id(request.body?.administratorId, 'administratorId');
  if (!objectName) fail(400, 'objectName is required');
  await requireGroupUser(pool, administratorId);
  const roleId = randomUUID();
  await pool.execute(
    `INSERT INTO cassis_objects (objectId, objectType, created, createdBy, lastUpdated, lastUpdatedBy)
     VALUES (?, 'cassis_roles', UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)`,
    [roleId, request.username, request.username],
  );
  await pool.execute('INSERT INTO cassis_roles (object_id, object_name, description, administratorId) VALUES (?, ?, ?, ?)',
    [roleId, objectName, description, administratorId]);
  const [users] = await pool.execute('SELECT username, fullName FROM cassis_users WHERE id = ?', [administratorId]);
  response.status(201).json({ objectId: roleId, objectName, description, administratorId,
    administratorUsername: users[0].username, administratorFullName: users[0].fullName,
    supported: await roleSupported(pool, roleId) });
});

app.put('/api/roles/:id', authorize('user:create'), async (request, response) => {
  const roleId = id(request.params.id, 'role id');
  const [existing] = await pool.execute('SELECT object_name, description, administratorId FROM cassis_roles WHERE object_id = ?', [roleId]);
  if (!existing.length) fail(404, 'Rollen finns inte');
  const objectName = request.body?.objectName === undefined
    ? existing[0].object_name : text(request.body.objectName, 'objectName', 128).trim();
  const description = request.body?.description === undefined
    ? existing[0].description : text(request.body.description, 'description', 512);
  const administratorId = request.body?.administratorId === undefined
    ? existing[0].administratorId : id(request.body.administratorId, 'administratorId');
  if (!objectName) fail(400, 'objectName is required');
  await requireGroupUser(pool, administratorId);
  await pool.execute('UPDATE cassis_roles SET object_name = ?, description = ?, administratorId = ? WHERE object_id = ?',
    [objectName, description, administratorId, roleId]);
  const [users] = await pool.execute('SELECT username, fullName FROM cassis_users WHERE id = ?', [administratorId]);
  response.json({ objectId: roleId, objectName, description, administratorId,
    administratorUsername: users[0].username, administratorFullName: users[0].fullName,
    supported: await roleSupported(pool, roleId) });
});

app.get('/api/roles/users', authorize('user:create'), async (_request, response) => {
  const [rows] = await pool.execute('SELECT id, username, fullName FROM cassis_users ORDER BY fullName, username');
  response.json(rows);
});

app.get('/api/roles/:id/members', authorize('user:create'), async (request, response) => {
  const roleId = id(request.params.id, 'role id');
  const [roles] = await pool.execute('SELECT object_id FROM cassis_roles WHERE object_id = ?', [roleId]);
  if (!roles.length) fail(404, 'Rollen finns inte');
  const [members] = await pool.execute(
    `SELECT u.id, u.username, u.fullName FROM cassis_relations r
     JOIN cassis_users u ON u.id = r.targetId
     WHERE r.sourceId = ? AND r.relationType = 'hasMember'
     ORDER BY u.fullName, u.username`, [roleId],
  );
  response.json(members);
});

app.post('/api/roles/:id/members', authorize('user:create'), async (request, response) => {
  const roleId = id(request.params.id, 'role id');
  const userId = id(request.body?.userId, 'userId');
  try {
    await transaction(async (connection) => {
      const [roles] = await connection.execute('SELECT object_id FROM cassis_roles WHERE object_id = ? FOR UPDATE', [roleId]);
      if (!roles.length) fail(404, 'Rollen finns inte');
      await requireGroupUser(connection, userId, true);
      await connection.execute(
        `INSERT INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType)
         VALUES (?, ?, ?, 'cassis_roles-cassis_users', 'hasMember')`,
        [randomUUID(), roleId, userId],
      );
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Användaren är redan medlem i rollen');
    throw error;
  }
  const [members] = await pool.execute('SELECT id, username, fullName FROM cassis_users WHERE id = ?', [userId]);
  response.status(201).json(members[0]);
});

app.delete('/api/roles/:id/members/:userId', authorize('user:create'), async (request, response) => {
  const roleId = id(request.params.id, 'role id');
  const userId = id(request.params.userId, 'user id');
  const [deleted] = await pool.execute(
    "DELETE FROM cassis_relations WHERE sourceId = ? AND targetId = ? AND relationType = 'hasMember'",
    [roleId, userId],
  );
  if (!deleted.affectedRows) fail(404, 'Medlemskapet finns inte');
  response.sendStatus(204);
});

app.delete('/api/roles/:id', authorize('user:create'), async (request, response) => {
  const roleId = id(request.params.id, 'role id');
  await transaction(async (connection) => {
    const [roles] = await connection.execute('SELECT object_id FROM cassis_roles WHERE object_id = ? FOR UPDATE', [roleId]);
    if (!roles.length) fail(404, 'Rollen finns inte');
    const [members] = await connection.execute("SELECT id FROM cassis_relations WHERE sourceId = ? AND relationType = 'hasMember' LIMIT 1 FOR UPDATE", [roleId]);
    if (members.length) fail(409, 'Rollen har medlemmar och kan inte tas bort');
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [roleId]);
  });
  response.sendStatus(204);
});

app.post('/api/users/bulk', authorize('user:create'), async (request, response) => {
  const users = await createUsersBulk(pool, request.body?.users, request.body?.defaultPassword, request.userId);
  response.status(201).json(users);
});

app.post('/api/users', authorize('user:create'), async (request, response) => {
  const user = await createUser(pool, request.body?.username, request.body?.password, [], request.userId,
    fullNameInput(request.body?.fullName), Boolean(request.body?.mustChangePassword));
  response.status(201).json(user);
});

app.get('/api/users', authorize('user:create'), async (_request, response) => {
  response.json(await listUsers(pool));
});

app.put('/api/users/:id', authorize('user:create'), async (request, response) => {
  const user = await updateUser(pool, id(request.params.id, 'user id'), request.body?.username,
    request.body?.password, request.body?.roles, tokenHash(request.token), request.userId,
    fullNameInput(request.body?.fullName), request.body?.mustChangePassword);
  response.json(user);
});

app.delete('/api/users/:id', authorize('user:create'), async (request, response) => {
  await deleteUser(pool, id(request.params.id, 'user id'), request.userId);
  response.sendStatus(204);
});

app.get('/api/value-lists', async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT l.listName, e.code, e.value FROM cassis_valuelists l
     JOIN cassis_valuelistelements e ON e.listId = l.objectId`,
  );
  rows.sort((a, b) => a.listName.localeCompare(b.listName) || a.value.localeCompare(b.value, 'sv'));
  response.json(rows);
});

app.get('/api/value-list-definitions', authorize('value-list:manage'), async (_request, response) => {
  response.json(await listValueListDefinitions(pool));
});

app.post('/api/value-list-definitions', authorize('value-list:manage'), async (request, response) => {
  const listName = text(request.body?.listName, 'listName', 100).trim();
  if (!listName) fail(400, 'listName must not be empty');
  const listDescription = text(request.body?.listDescription, 'listDescription', 255);
  const objectId = randomUUID();
  let constraints;
  try {
    constraints = await transaction(async (connection) => {
      const definitions = await getAttributeDefinitions(connection);
      await insertObject(connection, objectId, 'cassis_valuelist', request.username);
      await connection.execute(
        'INSERT INTO cassis_valuelists (objectId, listName, listDescription) VALUES (?, ?, ?)',
        [objectId, listName, listDescription],
      );
      return valueListConstraints(listName, definitions);
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Value list name already exists');
    throw error;
  }
  response.status(201).json({ objectId, listName, listDescription, ...constraints, values: [] });
});

app.put('/api/value-list-definitions/:id', authorize('value-list:manage'), async (request, response) => {
  const objectId = id(request.params.id, 'value list id');
  if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)
      || Object.keys(request.body).some((key) => key !== 'listDescription')) {
    fail(400, 'Only listDescription can be changed');
  }
  const listDescription = text(request.body.listDescription, 'listDescription', 255);
  await transaction(async (connection) => {
    const [lists] = await connection.execute('SELECT objectId FROM cassis_valuelists WHERE objectId = ? FOR UPDATE', [objectId]);
    if (!lists.length) fail(404, 'Value list not found');
    await connection.execute('UPDATE cassis_valuelists SET listDescription = ? WHERE objectId = ?', [listDescription, objectId]);
    await updateAudit(connection, objectId, request.username);
  });
  response.json({ objectId, listDescription });
});

app.delete('/api/value-list-definitions/:id', authorize('value-list:manage'), async (request, response) => {
  const listId = id(request.params.id, 'value list id');
  await transaction(async (connection) => {
    const [lists] = await connection.execute(
      'SELECT listName FROM cassis_valuelists WHERE objectId = ? FOR UPDATE', [listId],
    );
    if (!lists.length) fail(404, 'Value list not found');
    const listName = lists[0].listName;
    const [bindings] = await connection.execute(
      'SELECT objectType FROM cassis_attribute_definitions WHERE valueListName = ? LIMIT 1', [listName],
    );
    if (bindings.length) {
      fail(409, 'Värdelistan används av fält eller tilldelade användarroller och kan inte tas bort');
    }
    const [elements] = await connection.execute('SELECT objectId FROM cassis_valuelistelements WHERE listId = ?', [listId]);
    for (const element of elements) {
      await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [element.objectId]);
    }
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [listId]);
  });
  response.sendStatus(204);
});

app.post('/api/value-list-definitions/:id/values', authorize('value-list:manage'), async (request, response) => {
  const listId = id(request.params.id, 'value list id');
  const code = text(request.body?.code, 'code', 128);
  if (!code.trim()) fail(400, 'code must not be empty');
  const value = text(request.body?.value, 'value', 255);
  if (!value.trim()) fail(400, 'value must not be empty');
  const objectId = randomUUID();
  let listName;
  try {
    listName = await transaction(async (connection) => {
      const [lists] = await connection.execute('SELECT listName FROM cassis_valuelists WHERE objectId = ? FOR UPDATE', [listId]);
      if (!lists.length) fail(404, 'Value list not found');
      const definitions = await getAttributeDefinitions(connection);
      const { maxValueLength } = valueListConstraints(lists[0].listName, definitions);
      if ([...value].length > maxValueLength) fail(400, `value must be at most ${maxValueLength} characters for this list`);
      await insertObject(connection, objectId, 'cassis_valuelistelement', request.username);
      await connection.execute('INSERT INTO cassis_valuelistelements (objectId, listId, code, value) VALUES (?, ?, ?, ?)',
        [objectId, listId, code, value]);
      return lists[0].listName;
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Value already exists in this list');
    throw error;
  }
  response.status(201).json(valueListElement(objectId, code, value, listName));
});

app.get('/api/value-list-bindings', async (_request, response) => {
  response.json(await getValueListBindings(pool));
});

app.get('/api/attribute-definitions', authorize('read'), async (_request, response) => {
  response.json(await getAttributeDefinitions(pool));
});

app.get('/api/attribute-presentations', authorize('read'), async (request, response) => {
  const objectType = text(request.query.objectType, 'objectType', 100);
  const viewKey = text(request.query.viewKey, 'viewKey', 100);
  response.json(await listAttributePresentations(pool, objectType, viewKey));
});

app.get('/api/cases', async (_request, response) => response.json(await cases()));
app.get('/api/cases/:id', async (request, response) => {
  const [row] = await cases(id(request.params.id));
  if (!row) fail(404, 'base_case not found');
  response.json(row);
});

function conversationBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).some((key) => key !== 'body')) fail(400, 'Only body is allowed');
  const value = text(body.body, 'body', 4000);
  if (!value.trim()) fail(400, 'body must not be empty');
  return value;
}

async function conversationPosts(connection, caseId, userId, postId) {
  const [rows] = await connection.execute(
    `SELECT p.id, p.caseId, COALESCE(u.username, p.authorName) AS authorName,
       p.body, p.created, p.updated, COALESCE(p.authorId = ?, 0) AS isOwn
     FROM case_conversation_posts p LEFT JOIN cassis_users u ON u.id = p.authorId
     WHERE p.caseId = ?${postId ? ' AND p.id = ?' : ''}
     ORDER BY p.created, p.id`,
    postId ? [userId, caseId, postId] : [userId, caseId],
  );
  return rows.map((row) => ({ ...row, isOwn: Number(row.isOwn) === 1 }));
}

app.get('/api/cases/:id/conversation', async (request, response) => {
  const caseId = id(request.params.id, 'case id');
  await requireObject(pool, caseId, 'base_case');
  response.json(await conversationPosts(pool, caseId, request.userId));
});

app.post('/api/cases/:id/conversation', authorize('record:create'), async (request, response) => {
  const caseId = id(request.params.id, 'case id');
  const body = conversationBody(request.body);
  const postId = randomUUID();
  const post = await transaction(async (connection) => {
    await requireObject(connection, caseId, 'base_case', true);
    await connection.execute(
      `INSERT INTO case_conversation_posts (id, caseId, authorId, authorName, body, created, updated)
       VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [postId, caseId, request.userId, request.username, body],
    );
    return (await conversationPosts(connection, caseId, request.userId, postId))[0];
  });
  response.status(201).json(post);
});

app.put('/api/cases/:id/conversation/:postId', authorize('case:update'), async (request, response) => {
  const caseId = id(request.params.id, 'case id');
  const postId = id(request.params.postId, 'post id');
  const body = conversationBody(request.body);
  const post = await transaction(async (connection) => {
    await requireObject(connection, caseId, 'base_case', true);
    const [rows] = await connection.execute(
      'SELECT authorId FROM case_conversation_posts WHERE id = ? AND caseId = ? FOR UPDATE', [postId, caseId],
    );
    if (!rows.length) fail(404, 'Conversation post not found');
    if (!rows[0].authorId || rows[0].authorId.toLowerCase() !== request.userId.toLowerCase()) {
      fail(403, 'Only the author can edit a conversation post');
    }
    await connection.execute(
      'UPDATE case_conversation_posts SET body = ?, updated = UTC_TIMESTAMP(3) WHERE id = ?', [body, postId],
    );
    return (await conversationPosts(connection, caseId, request.userId, postId))[0];
  });
  response.json(post);
});

app.post('/api/cases', authorize('case:create'), async (request, response) => {
  const data = caseInput(request.body);
  const objectId = randomUUID();
  await transaction(async (connection) => {
    await validateValueLists(connection, data, (await getValueListBindings(connection)).base_case);
    await insertObject(connection, objectId, 'base_case', request.username);
    await connection.execute('INSERT INTO base_case (objectId, diaryNumber, classification, caseSentence) VALUES (?, ?, ?, ?)',
      [objectId, data.diaryNumber, data.classification, data.caseSentence]);
    await saveExtraClass(connection, objectId, data.extraclass);
  });
  response.status(201).json((await cases(objectId))[0]);
});

app.put('/api/cases/:id', authorize('case:update'), async (request, response) => {
  const objectId = id(request.params.id);
  const data = caseInput(request.body);
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'base_case', true);
    await validateValueLists(connection, data, (await getValueListBindings(connection)).base_case);
    await connection.execute('UPDATE base_case SET diaryNumber = ?, classification = ?, caseSentence = ? WHERE objectId = ?',
      [data.diaryNumber, data.classification, data.caseSentence, objectId]);
    await saveExtraClass(connection, objectId, data.extraclass);
    await updateAudit(connection, objectId, request.username);
  });
  response.json((await cases(objectId))[0]);
});

app.delete('/api/cases/:id', authorize('case:delete'), async (request, response) => {
  const objectId = id(request.params.id);
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'base_case', true);
    const [children] = await connection.execute(
      `SELECT b.objectId FROM base_record b
       JOIN cassis_relations p ON p.id = b.objectId AND p.targetId = b.objectId
       WHERE p.sourceId = ? AND p.relationType = ? FOR UPDATE`,
      [objectId, PARENT_RELATION_TYPE],
    );
    for (const child of children) {
      await requireNoDocuments(connection, child.objectId);
    }
    for (const child of children) {
      await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [child.objectId]);
    }
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [objectId]);
  });
  response.sendStatus(204);
});

app.get('/api/records', async (_request, response) => response.json(await records()));
app.get('/api/records/:id', async (request, response) => {
  const [row] = await records(id(request.params.id));
  if (!row) fail(404, 'base_record not found');
  response.json(row);
});

app.post('/api/records', authorize('record:create'), async (request, response) => {
  const data = recordInput(request.body);
  const objectId = randomUUID();
  await transaction(async (connection) => {
    await requireObject(connection, data.caseId, 'base_case', true);
    await validateValueLists(connection, data, (await getValueListBindings(connection)).base_record);
    await insertObject(connection, objectId, 'base_record', request.username);
    await connection.execute('INSERT INTO base_record (objectId, name, description, recordType) VALUES (?, ?, ?, ?)',
      [objectId, data.name, data.description, data.recordType]);
    await createParentRelation(connection, data.caseId, objectId);
  });
  response.status(201).json((await records(objectId))[0]);
});

app.put('/api/records/:id', authorize('record:update'), async (request, response) => {
  const objectId = id(request.params.id);
  const data = recordInput(request.body);
  await transaction(async (connection) => {
    await requireObject(connection, data.caseId, 'base_case', true);
    await requireObject(connection, objectId, 'base_record', true);
    await validateValueLists(connection, data, (await getValueListBindings(connection)).base_record);
    const [existing] = await connection.execute(
      'SELECT sourceId FROM cassis_relations WHERE id = ? AND targetId = ? AND relationType = ? FOR UPDATE',
      [objectId, objectId, PARENT_RELATION_TYPE],
    );
    if (!existing.length) throw new Error(`Missing parent-child relation for record ${objectId}`);
    if (existing[0].sourceId.toLowerCase() !== data.caseId.toLowerCase()) {
      const [relation] = await connection.execute(
        'UPDATE cassis_relations SET sourceId = ? WHERE id = ? AND sourceId = ? AND targetId = ? AND relationType = ?',
        [data.caseId, objectId, existing[0].sourceId, objectId, PARENT_RELATION_TYPE],
      );
      if (!relation.affectedRows) throw new Error(`Missing parent-child relation for record ${objectId}`);
    }
    await connection.execute('UPDATE base_record SET name = ?, description = ?, recordType = ? WHERE objectId = ?',
      [data.name, data.description, data.recordType, objectId]);
    await updateAudit(connection, objectId, request.username);
  });
  response.json((await records(objectId))[0]);
});

app.delete('/api/records/:id', authorize('record:delete'), async (request, response) => {
  const objectId = id(request.params.id);
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'base_record', true);
    await requireNoDocuments(connection, objectId);
    await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [objectId]);
  });
  response.sendStatus(204);
});

app.get('/api/documents', async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT o.*, d.recordId, d.name, d.documentType, d.filetype, d.filesize, d.filename, d.originalFilename
     FROM base_document d JOIN cassis_objects o ON o.objectId = d.objectId ORDER BY o.created DESC, o.objectId`,
  );
  response.json(rows);
});

function documentPath(document) {
  if (!['pdf', 'docx', 'xlsx', 'png', 'jpg'].includes(document.filetype.toLowerCase())
      || document.filename !== `${document.objectId}.${document.filetype}`) {
    throw new Error(`Invalid stored filename for document ${document.objectId}`);
  }
  return path.join(documentDirectory, document.filename);
}

function documentDownloadName(document) {
  if (document.originalFilename) return document.originalFilename;
  const name = document.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'dokument';
  return name.toLowerCase().endsWith(`.${document.filetype.toLowerCase()}`) ? name : `${name}.${document.filetype}`;
}

async function sendDocument(request, response, next, disposition) {
  const objectId = id(request.params.id, 'document id');
  const [rows] = await pool.execute('SELECT objectId, name, filename, filetype, originalFilename FROM base_document WHERE objectId = ?', [objectId]);
  if (!rows.length) fail(404, 'Dokumentet finns inte');
  const document = rows[0];
  const filePath = documentPath(document);
  await fs.access(filePath);
  response.attachment(documentDownloadName(document));
  if (disposition === 'inline') {
    response.set('Content-Disposition', response.get('Content-Disposition').replace(/^attachment/, 'inline'));
  }
  response.type(document.filetype);
  response.set('X-Content-Type-Options', 'nosniff');
  response.set('Cache-Control', 'no-store');
  response.sendFile(filePath, (error) => {
    if (error) next(error);
  });
}

app.get('/api/documents/:id/content', async (request, response, next) => {
  await sendDocument(request, response, next, 'attachment');
});

app.put('/api/documents/:id', authorize('record:update'), async (request, response) => {
  const objectId = id(request.params.id, 'document id');
  if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)
      || Object.keys(request.body).some((key) => key !== 'name')) fail(400, 'Only name can be changed');
  const name = text(request.body.name, 'name', 100);
  if (!name.trim()) fail(400, 'Ange dokumentnamn');
  await transaction(async (connection) => {
    await requireObject(connection, objectId, 'base_document', true);
    await connection.execute('UPDATE base_document SET name = ? WHERE objectId = ?', [name, objectId]);
    await updateAudit(connection, objectId, request.username);
  });
  response.json({ objectId, name });
});

app.delete('/api/documents/:id', authorize('record:update'), async (request, response) => {
  const objectId = id(request.params.id, 'document id');
  let originalPath;
  let stagedPath;
  let staged = false;
  try {
    await transaction(async (connection) => {
      const [rows] = await connection.execute('SELECT objectId, filename, filetype FROM base_document WHERE objectId = ? FOR UPDATE', [objectId]);
      if (!rows.length) fail(404, 'Dokumentet finns inte');
      originalPath = documentPath(rows[0]);
      stagedPath = `${originalPath}.${randomUUID()}.deleting`;
      await fs.rename(originalPath, stagedPath);
      staged = true;
      await connection.execute('DELETE FROM cassis_objects WHERE objectId = ?', [objectId]);
    });
  } catch (error) {
    if (staged) {
      try {
        const [rows] = await pool.execute('SELECT objectId FROM base_document WHERE objectId = ?', [objectId]);
        if (rows.length) await fs.rename(stagedPath, originalPath);
        else await fs.unlink(stagedPath);
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], `Kunde inte återställa eller ta bort dokumentfilen ${objectId}`);
      }
    }
    throw error;
  }
  await fs.unlink(stagedPath);
  response.sendStatus(204);
});

app.post('/api/records/:id/documents', authorize('record:update'), uploadDocument, async (request, response) => {
  const recordId = id(request.params.id, 'record id');
  if (!request.file) fail(400, 'Välj en fil att importera');
  if (request.file.size > maxDocumentSize) fail(413, 'Filen får vara högst 25 MiB');
  const name = text(request.body?.name, 'name', 100);
  const documentType = text(request.body?.documentType, 'documentType', 100);
  const originalFilename = text(request.file.originalname, 'originalFilename', 255);
  if (!name.trim() || !documentType.trim()) fail(400, 'Ange dokumentnamn och dokumenttyp');
  const objectId = randomUUID();
  const extension = path.extname(request.file.originalname);
  const filetype = extension.slice(1);
  const filename = `${objectId}${extension}`;
  const filePath = path.join(documentDirectory, filename);
  let written = false;
  try {
    await transaction(async (connection) => {
      await requireObject(connection, recordId, 'base_record', true);
      const bindings = await getValueListBindings(connection);
      const [values] = await connection.execute(
        `SELECT e.objectId FROM cassis_valuelistelements e JOIN cassis_valuelists l ON l.objectId = e.listId
         WHERE BINARY l.listName = BINARY ? AND BINARY e.value = BINARY ?`,
        [bindings.base_document.documentType, documentType],
      );
      if (!values.length) fail(400, 'Dokumenttypen måste finnas i värdelistan documentType');
      await insertObject(connection, objectId, 'base_document', request.username);
      await connection.execute(
        'INSERT INTO base_document (objectId, recordId, name, documentType, filetype, filesize, filename, originalFilename) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [objectId, recordId, name, documentType, filetype, request.file.size, filename, originalFilename],
      );
      await fs.mkdir(documentDirectory, { recursive: true });
      const file = await fs.open(filePath, 'wx');
      written = true;
      try {
        await file.writeFile(request.file.buffer);
      } finally {
        await file.close();
      }
    });
  } catch (error) {
    if (written) {
      try {
        const [rows] = await pool.execute('SELECT objectId FROM base_document WHERE objectId = ?', [objectId]);
        if (!rows.length) await fs.unlink(filePath);
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], `Kunde inte kontrollera eller städa filen ${filename}`);
      }
    }
    throw error;
  }
  const [rows] = await pool.execute(
    `SELECT o.*, d.recordId, d.name, d.documentType, d.filetype, d.filesize, d.filename, d.originalFilename
     FROM base_document d JOIN cassis_objects o ON o.objectId = d.objectId WHERE d.objectId = ?`, [objectId],
  );
  response.status(201).json(rows[0]);
});

app.get('/api/relations', async (_request, response) => {
  const [rows] = await pool.execute(
    `SELECT r.id, r.sourceId, r.targetId, r.objectTypes, r.relationType,
            (r.id = r.targetId AND r.relationType = ?) AS automatic
     FROM cassis_relations r
     LEFT JOIN cassis_roles cr ON cr.object_id = r.sourceId
     LEFT JOIN cassis_groups g ON g.objectId = r.sourceId
     LEFT JOIN cassis_users u ON u.id = r.targetId
     WHERE r.relationType <> 'hasMember'
        OR (r.objectTypes = 'cassis_roles-cassis_users' AND cr.object_id IS NOT NULL AND u.id IS NOT NULL)
        OR (r.objectTypes = 'cassis_groups-cassis_users' AND g.objectId IS NOT NULL AND u.id IS NOT NULL)
     ORDER BY r.id`,
    [PARENT_RELATION_TYPE],
  );
  response.json(rows.map((row) => ({ ...row, automatic: Boolean(row.automatic) })));
});

function relationInput(body) {
  const sourceId = id(body?.sourceId, 'sourceId');
  const targetId = id(body?.targetId, 'targetId');
  const relationType = text(body?.relationType ?? '', 'relationType', 100);
  if (relationType.trim().toLowerCase() === PARENT_RELATION_TYPE) {
    fail(400, 'parent-child is reserved for automatic case-record relations');
  }
  return { sourceId, targetId, relationType };
}

async function relationObjectTypes(connection, sourceId, targetId) {
  const [objects] = await connection.execute(
    'SELECT objectId, objectType FROM cassis_objects WHERE objectId IN (?, ?) ORDER BY objectId FOR UPDATE',
    [sourceId, targetId],
  );
  const byId = new Map(objects.map((object) => [object.objectId.toLowerCase(), object.objectType]));
  const source = byId.get(sourceId.toLowerCase());
  const target = byId.get(targetId.toLowerCase());
  if (!source || !target) fail(404, 'Source or target object not found');
  return `${source}-${target}`;
}

app.post('/api/relations', authorize('relation:manage'), async (request, response) => {
  const { sourceId, targetId, relationType } = relationInput(request.body);
  const relationId = randomUUID();
  let objectTypes;
  try {
    objectTypes = await transaction(async (connection) => {
      const types = await relationObjectTypes(connection, sourceId, targetId);
      await connection.execute('INSERT INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType) VALUES (?, ?, ?, ?, ?)',
        [relationId, sourceId, targetId, types, relationType]);
      return types;
    });
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') fail(404, 'Source or target object not found');
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Relation already exists');
    throw error;
  }
  response.status(201).json({ id: relationId, sourceId, targetId, objectTypes, relationType, automatic: false });
});

app.put('/api/relations/:id', authorize('relation:manage'), async (request, response) => {
  const relationId = id(request.params.id, 'relation id');
  const { sourceId, targetId, relationType } = relationInput(request.body);
  let objectTypes;
  try {
    objectTypes = await transaction(async (connection) => {
      const types = await relationObjectTypes(connection, sourceId, targetId);
      const [rows] = await connection.execute(
        'SELECT (id = targetId AND relationType = ?) AS automatic FROM cassis_relations WHERE id = ? FOR UPDATE',
        [PARENT_RELATION_TYPE, relationId],
      );
      if (!rows.length) fail(404, 'Relation not found');
      if (rows[0].automatic) {
        fail(409, 'Automatic parent-child relations are managed through the record');
      }
      await connection.execute(
        'UPDATE cassis_relations SET sourceId = ?, targetId = ?, objectTypes = ?, relationType = ? WHERE id = ?',
        [sourceId, targetId, types, relationType, relationId],
      );
      return types;
    });
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') fail(404, 'Source or target object not found');
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Relation already exists');
    throw error;
  }
  response.json({ id: relationId, sourceId, targetId, objectTypes, relationType, automatic: false });
});

app.delete('/api/relations/:id', authorize('relation:manage'), async (request, response) => {
  const relationId = id(request.params.id, 'relation id');
  const [result] = await pool.execute(
    'DELETE FROM cassis_relations WHERE id = ? AND NOT (id = targetId AND relationType = ?)',
    [relationId, PARENT_RELATION_TYPE],
  );
  if (!result.affectedRows) {
    const [rows] = await pool.execute('SELECT id FROM cassis_relations WHERE id = ?', [relationId]);
    if (rows.length) fail(409, 'Automatic parent-child relations are managed through the record');
    fail(404, 'Relation not found');
  }
  response.sendStatus(204);
});

app.get('/api/search', async (request, response) => {
  const query = request.query.q;
  if (typeof query !== 'string' || !query.trim() || query.length > 255) fail(400, 'q must be between 1 and 255 characters');
  const [rows] = await pool.execute(
    `SELECT o.objectId, o.objectType, o.created, o.createdBy, COALESCE(c.diaryNumber, r.name, d.name) AS label,
       c.diaryNumber, c.caseSentence, COALESCE(r.name, d.name) AS name, r.recordType,
       d.recordId, d.documentType, d.filetype, d.filesize, d.filename, d.originalFilename
     FROM cassis_objects o
     LEFT JOIN base_case c ON c.objectId = o.objectId
     LEFT JOIN base_record r ON r.objectId = o.objectId
     LEFT JOIN base_document d ON d.objectId = o.objectId
     LEFT JOIN cassis_relations p ON p.id = r.objectId AND p.targetId = r.objectId AND p.relationType = ?
     WHERE o.objectType IN ('base_case', 'base_record', 'base_document') AND (LOCATE(?, CONVERT(CONCAT_WS(' ', o.objectId, o.objectType, o.created, o.createdBy, o.lastUpdated,
       o.lastUpdatedBy, c.diaryNumber, c.classification, c.caseSentence,
       p.sourceId, r.name, r.description, r.recordType, d.recordId, d.name, d.documentType, d.filetype, d.filesize, d.filename) USING utf8mb4) COLLATE utf8mb4_general_ci) > 0
       OR LOCATE(?, d.originalFilename COLLATE utf8mb4_general_ci) > 0
       OR EXISTS (SELECT 1 FROM case_extraclass e WHERE e.caseId = o.objectId AND LOCATE(?, CONVERT(e.value USING utf8mb4) COLLATE utf8mb4_general_ci) > 0))
     ORDER BY o.created DESC, o.objectId`, [PARENT_RELATION_TYPE, query.trim(), query.trim(), query.trim()],
  );
  response.json(rows);
});

app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error instanceof multer.MulterError) {
    error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  }
  if (!error.status || error.status >= 500) console.error('API error:', error);
  response.status(error.status || 500).json({ error: error.status && error.status < 500 ? error.message : 'Internal server error' });
});

async function start() {
  try {
    await pool.query('SELECT 1');
    app.listen(port, () => console.log(`Backend listening on http://localhost:${port}`));
  } catch (error) {
    console.error('Could not connect to the MySQL database:', error);
    process.exitCode = 1;
  }
}

if (require.main === module) start();
module.exports = app;
