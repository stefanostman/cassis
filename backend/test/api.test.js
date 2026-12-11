require('dotenv').config({ quiet: true });

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const pool = require('../src/db');
const { hashPassword } = require('../src/password');
const { ensureParentRelation } = require('../src/parent-relations');
const { validateValueLists } = require('../src/value-lists');
const { createUser: createUserWithRoles, rolePermissions } = require('../src/roles');
const app = require('../src/server');

test('authenticated CRUD, search, relations and cascading deletion', async () => {
  const username = `test_${randomBytes(6).toString('hex')}`;
  const password = randomBytes(16).toString('hex');
  let userId;
  const extraUserIds = [];
  const objectIds = [];
  const valueListIds = [];
  const valueElementIds = [];
  const originalGetConnection = pool.getConnection;
  // Keep the CRUD fixture independent of value lists configured in the shared database.
  pool.getConnection = async function () {
    const connection = await originalGetConnection.call(pool);
    const execute = connection.execute;
    const release = connection.release;
    connection.execute = function (sql, params) {
      if (sql.startsWith('SELECT l.listName, e.value FROM cassis_valuelists l')) return Promise.resolve([[]]);
      return execute.call(connection, sql, params);
    };
    connection.release = function () {
      connection.execute = execute;
      connection.release = release;
      return release.call(connection);
    };
    return connection;
  };
  let server;
  try {
    const field = `test_${randomUUID().replaceAll('-', '')}`;
    const connection = await originalGetConnection.call(pool);
    try {
      await connection.beginTransaction();
      const { insertAudit } = require('../src/seed-value-lists');
      const listId = randomUUID();
      const elementId = randomUUID();
      await insertAudit(connection, listId, 'cassis_valuelist');
      await insertAudit(connection, elementId, 'cassis_valuelistelement');
      await connection.execute('INSERT INTO cassis_valuelists (objectId, listName) VALUES (?, ?)', [listId, `${field}_ValueList`]);
      await connection.execute('INSERT INTO cassis_valuelistelements (objectId, listId, code, value) VALUES (?, ?, ?, ?)', [elementId, listId, 'A', 'A']);
      await validateValueLists(connection, { [field]: 'A' }, { [field]: `${field}_ValueList` });
      await assert.rejects(validateValueLists(connection, { [field]: 'B' }, { [field]: `${field}_ValueList` }), (error) => error.status === 400);
    } finally {
      await connection.rollback();
      connection.release();
    }
    const [columns] = await pool.query('SHOW COLUMNS FROM base_record');
    assert.equal(columns.some((column) => column.Field === 'caseId'), false);
    const adminUser = await createUserWithRoles(pool, username, password, ['admin']);
    userId = adminUser.id;
    server = await new Promise((resolve) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    let token = '';
    async function request(path, method = 'GET', body) {
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body) headers['Content-Type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
      return { status: response.status, body: response.status === 204 ? null : await response.json() };
    }

    assert.equal((await request('/cases')).status, 401);
    assert.equal((await request('/value-lists')).status, 401);
    assert.equal((await request('/auth/login', 'POST', { username, password: 'wrong' })).status, 401);
    const login = await request('/auth/login', 'POST', { username, password });
    assert.equal(login.status, 200);
    token = login.body.token;
    await pool.execute('UPDATE cassis_users SET fullName = ? WHERE id = ?', [username, userId]);
    const presentations = await request('/attribute-presentations?objectType=cassis_timetableentry_templates&viewKey=timetableActivities');
    assert.equal(presentations.status, 200);
    assert.equal(presentations.body.length, 18);
    assert.ok(presentations.body.every((item) => item.objectType === 'cassis_timetableentry_templates'
      && item.viewKey === 'timetableActivities' && typeof item.isVisible === 'boolean'));
    assert.deepEqual(presentations.body.map((item) => item.displayOrder),
      [...presentations.body].map((item) => item.displayOrder).sort((left, right) => left - right));
    const timetableData = { object_name: 'Tidtabell', description: 'Test', owner: username, fromDate: '2026-01-01', toDate: '2026-12-31', isSubtemplate: true, dataSteward: username, dataResponsible: 'Ansvarig' };
    assert.ok((await request('/timetable-stewards')).body.includes(username));
    assert.equal((await request('/timetables', 'POST', { ...timetableData, isSubtemplate: 1 })).status, 400);
    assert.equal((await request('/timetables', 'POST', { ...timetableData, dataSteward: 'Inte administratör' })).status, 400);
    assert.equal((await request('/timetables', 'POST', { ...timetableData, dataResponsible: 'a'.repeat(46) })).status, 400);
    assert.equal((await request('/timetables', 'POST', { ...timetableData, fromDate: '2026-02-30' })).status, 400);
    assert.equal((await request('/timetables', 'POST', { ...timetableData, toDate: '2026-02-30' })).status, 400);
    assert.equal((await request('/timetables', 'POST', { ...timetableData, toDate: '2025-12-31' })).status, 400);
    const timetable = await request('/timetables', 'POST', timetableData);
    assert.equal(timetable.status, 201);
    objectIds.push(timetable.body.objectId);
    assert.deepEqual(timetable.body, { objectId: timetable.body.objectId, ...timetableData });
    assert.ok((await request('/timetables')).body.some((item) => item.objectId === timetable.body.objectId));
    assert.equal((await request('/timetables')).body.find((item) => item.objectId === timetable.body.objectId).isSubtemplate, true);
    const regularTimetable = await request('/timetables', 'POST', { ...timetableData, isSubtemplate: false });
    assert.equal(regularTimetable.status, 201);
    objectIds.push(regularTimetable.body.objectId);
    assert.equal((await request('/timetables')).body.find((item) => item.objectId === regularTimetable.body.objectId).isSubtemplate, false);
    for (const toDate of [null, '', undefined]) {
      const openEnded = await request('/timetables', 'POST', { ...timetableData, toDate });
      assert.equal(openEnded.status, 201);
      objectIds.push(openEnded.body.objectId);
      assert.equal(openEnded.body.toDate, null);
      const [[saved]] = await pool.execute('SELECT toDate FROM cassis_timetables WHERE objectId = ?', [openEnded.body.objectId]);
      assert.equal(saved.toDate, null);
      assert.equal((await request('/timetables')).body.find((item) => item.objectId === openEnded.body.objectId).toDate, null);
    }
    const [[timetableObject]] = await pool.execute('SELECT objectType, createdBy FROM cassis_objects WHERE objectId = ?', [timetable.body.objectId]);
    assert.equal(timetableObject.objectType, 'cassis_timetables');
    assert.equal(timetableObject.createdBy, username);
    const updatedTimetable = await request(`/timetables/${timetable.body.objectId}`, 'PUT', { ...timetableData, object_name: 'Ändrad tidtabell', isSubtemplate: false, toDate: null });
    assert.equal(updatedTimetable.status, 200);
    assert.equal(updatedTimetable.body.object_name, 'Ändrad tidtabell');
    assert.equal(updatedTimetable.body.isSubtemplate, false);
    assert.equal(updatedTimetable.body.toDate, null);
    assert.equal((await request('/timetables')).body.find((item) => item.objectId === timetable.body.objectId).object_name, 'Ändrad tidtabell');
    const subtemplate = await request('/timetables', 'POST', { ...timetableData, object_name: 'Delmall' });
    assert.equal(subtemplate.status, 201);
    objectIds.push(subtemplate.body.objectId);
    const activityCodes = {};
    for (const [field, listName] of [['roleCode', 'swedenRole'], ['timeTableActivityKeyCode', 'timeTableActivity'], ['timetableActivityTypeCode', 'timeTableActivityType']]) {
      const [[list]] = await pool.execute('SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ?', [listName]);
      const elementId = randomUUID();
      const code = `test_${randomBytes(8).toString('hex')}`;
      await pool.execute('INSERT INTO cassis_objects VALUES (?, ?, UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)', [elementId, 'cassis_valuelistelement', username, username]);
      valueElementIds.push(elementId);
      await pool.execute('INSERT INTO cassis_valuelistelements (objectId, listId, code, value) VALUES (?, ?, ?, ?)', [elementId, list.objectId, code, code]);
      activityCodes[field] = code;
    }
    const [[externalCategoryList]] = await pool.execute('SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ?', ['externalCategory']);
    const externalCategoryId = randomUUID();
    valueElementIds.push(externalCategoryId);
    await pool.execute('INSERT INTO cassis_objects VALUES (?, ?, UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)', [externalCategoryId, 'cassis_valuelistelement', username, username]);
    await pool.execute('INSERT INTO cassis_valuelistelements (objectId, listId, code, value) VALUES (?, ?, ?, ?)', [externalCategoryId, externalCategoryList.objectId, `test_${randomBytes(8).toString('hex')}`, 'Extern kategori test']);
    const activityData = {
      objectName: 'Aktivitet', description: 'Beskrivning', owner: username, fromDate: '2026-01-01', toDate: null,
      externalId: '', sortOrder: 1, isExternallyControlled: true, direction: null, numberOfDays: 3, level: null,
      ...activityCodes, roleCode: '', externalCategory: 'Extern kategori test', subtemplateAnchor: subtemplate.body.objectId,
    };
    const entriesPath = `/timetables/${timetable.body.objectId}/entries`;
    assert.equal((await request(entriesPath, 'POST', { ...activityData, roleCode: 'saknas' })).status, 400);
    assert.equal((await request(entriesPath, 'POST', { ...activityData, externalCategory: 'saknas' })).status, 400);
    assert.equal((await request(entriesPath, 'POST', { ...activityData, subtemplateAnchor: regularTimetable.body.objectId })).status, 400);
    assert.equal((await request(entriesPath, 'POST', { ...activityData, isExternallyControlled: 1 })).status, 400);
    const activity = await request(entriesPath, 'POST', activityData);
    assert.equal(activity.status, 201);
    objectIds.push(activity.body.objectId);
    assert.equal(activity.body.timetableId, timetable.body.objectId);
    assert.equal(activity.body.timeTableName, 'Ändrad tidtabell');
    assert.equal(activity.body.isExternallyControlled, true);
    assert.equal(activity.body.roleCode, '');
    assert.equal(activity.body.externalCategory, 'Extern kategori test');
    assert.equal((await request(`/timetables/${subtemplate.body.objectId}/entries/${activity.body.objectId}`, 'PUT', activityData)).status, 404);
    assert.equal((await request(`${entriesPath}/${activity.body.objectId}`, 'PUT', { ...activityData, externalCategory: 'saknas' })).status, 400);
    const updatedActivity = await request(`${entriesPath}/${activity.body.objectId}`, 'PUT', { ...activityData, objectName: 'Ändrad aktivitet', sortOrder: 2 });
    assert.equal(updatedActivity.status, 200);
    assert.equal(updatedActivity.body.objectName, 'Ändrad aktivitet');
    assert.equal(updatedActivity.body.timetableId, timetable.body.objectId);
    assert.equal((await request(entriesPath)).body.length, 1);
    assert.equal((await request(`/timetables/${subtemplate.body.objectId}/entries`)).body.length, 0);
    assert.equal((await request(`/timetables/${timetable.body.objectId}`, 'PUT', { ...timetableData, object_name: 'Nytt namn' })).status, 200);
    const listedActivity = (await request(entriesPath)).body[0];
    assert.equal(listedActivity.timetableId, timetable.body.objectId);
    assert.equal(listedActivity.timeTableName, 'Nytt namn');
    assert.equal(listedActivity.toDate, null);
    assert.equal(listedActivity.level, null);
    assert.equal((await request(`/timetables/${timetable.body.objectId}`, 'DELETE')).status, 409);
    const deletedTimetableId = regularTimetable.body.objectId;
    assert.equal((await request(`/timetables/${deletedTimetableId}`, 'DELETE')).status, 204);
    assert.equal((await request('/timetables')).body.some((item) => item.objectId === deletedTimetableId), false);
    const listResponse = await request('/value-lists');
    const [listRows] = await pool.query(
      'SELECT l.listName, e.code, e.value FROM cassis_valuelists l JOIN cassis_valuelistelements e ON e.listId = l.objectId',
    );
    const sortLists = (rows) => rows.sort((a, b) => a.listName.localeCompare(b.listName) || a.value.localeCompare(b.value, 'sv'));
    assert.deepEqual(listResponse.body, sortLists(listRows));
    assert.deepEqual((await request('/value-list-bindings')).body, {
      base_case: { classification: 'classification', extraclass: 'extraClass' },
      base_record: { recordType: 'recordType' },
      base_document: { documentType: 'documentType' },
      cassis_field_templates: { roleCode: 'fieldRole', processStep: 'processStep' },
      base_field: { fieldRoleCode: 'fieldRole' },
      cassis_timetableentry_templates: {
        roleCode: 'swedenRole', externalCategory: 'externalCategory', timeTableActivityKeyCode: 'timeTableActivity',
        timetableActivityTypeCode: 'timeTableActivityType',
      },
      base_timetableentry: {
        roleCode: 'swedenRole', timeTableActivityKeyCode: 'timeTableActivity',
        timetableActivityTypeCode: 'timeTableActivityType',
      },
      cassis_caseprofile_templates: {
        subtype1Code: 'subtype1', classCode: 'classification', securityClassCode: 'securityClass',
      },
      base_caseprofile: {
        subtype1Code: 'subtype1', classCode: 'classification', securityClassCode: 'securityClass',
      },
      base_activity: { fieldRole: 'fieldRole' },
    });
    const [invalidAudits] = await pool.query(
      `SELECT l.objectId FROM cassis_valuelists l LEFT JOIN cassis_objects o ON o.objectId = l.objectId
       WHERE o.objectId IS NULL OR o.objectType <> 'cassis_valuelist'
       UNION ALL
       SELECT e.objectId FROM cassis_valuelistelements e LEFT JOIN cassis_objects o ON o.objectId = e.objectId
       WHERE o.objectId IS NULL OR o.objectType <> 'cassis_valuelistelement'`,
    );
    assert.deepEqual(invalidAudits, []);
    assert.equal((await request('/search?q=cassis_valuelist')).body.every((row) =>
      ['base_case', 'base_record', 'base_document'].includes(row.objectType)), true);

    const listName = `${username}_list`;
    const createdList = await request('/value-list-definitions', 'POST', { listName, listDescription: 'Beskrivning' });
    assert.equal(createdList.status, 201);
    valueListIds.push(createdList.body.objectId);
    assert.deepEqual(createdList.body.values, []);
    assert.equal(createdList.body.maxValueLength, 255);
    assert.equal((await request('/value-list-definitions')).body.some((item) =>
      item.objectId === createdList.body.objectId && item.values.length === 0), true);
    assert.equal((await request('/value-list-definitions', 'POST', { listName, listDescription: '' })).status, 409);
    const element = await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { code: 'OVR', value: 'Övrigt' });
    assert.equal(element.status, 201);
    assert.equal(element.body.code, 'OVR');
    assert.equal(element.body.value, 'Övrigt');
    valueElementIds.push(element.body.objectId);
    assert.equal(element.body.supported, true);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { code: 'DIFF', value: 'Övrigt' })).status, 409);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { code: 'CODE', value: '  ' })).status, 400);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { value: 'No code' })).status, 400);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { code: '  ', value: 'No code' })).status, 400);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { code: 'x'.repeat(129), value: 'Too long code' })).status, 400);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}`, 'PUT',
      { listName: 'changed', listDescription: 'Nytt' })).status, 400);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}`, 'PUT',
      { listDescription: 'Nytt' })).status, 200);
    const listAfterUpdate = (await request('/value-list-definitions')).body.find((item) => item.objectId === createdList.body.objectId);
    assert.equal(listAfterUpdate.listName, listName);
    assert.equal(listAfterUpdate.listDescription, 'Nytt');
    assert.deepEqual(listAfterUpdate.values, [element.body]);
    const [audits] = await pool.execute('SELECT objectId, objectType, createdBy, lastUpdatedBy FROM cassis_objects WHERE objectId IN (?, ?)',
      [createdList.body.objectId, element.body.objectId]);
    assert.equal(audits.length, 2);
    assert.ok(audits.every((item) => item.createdBy === username && item.lastUpdatedBy === username));
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}`, 'DELETE')).status, 204);
    assert.equal((await request('/value-list-definitions')).body.some((item) => item.objectId === createdList.body.objectId), false);
    const definitions = (await request('/value-list-definitions')).body;
    const classification = definitions.find((item) => item.listName === 'classification');
    assert.equal(classification.maxValueLength, 8);
    assert.equal((await request(`/value-list-definitions/${classification.objectId}`, 'DELETE')).status, 409);
    assert.equal((await request(`/value-list-definitions/${classification.objectId}/values`, 'POST', { value: 'x'.repeat(9) })).status, 400);
    const unsupportedRole = `role_${randomBytes(8).toString('hex')}`;
    const roleValue = await request('/roles', 'POST', { objectName: unsupportedRole, description: '', administratorId: userId });
    assert.equal(roleValue.status, 201);
    assert.equal(roleValue.body.supported, false);
    assert.equal((await request('/users', 'POST', { username: `${username}_unsupported`, password, roles: [unsupportedRole] })).status, 400);

    for (const invalidRoles of [[], ['not-a-role'], ['admin', 'admin']]) {
      assert.equal((await request('/users', 'POST', { username: `${username}_invalid`, password, roles: invalidRoles })).status, 400);
    }
    assert.equal((await request('/users', 'POST', {
      username: `${username}_missing_name`, password, roles: ['Handläggare'],
    })).status, 400);
    assert.equal((await request('/users', 'POST', {
      username: `${username}_blank_name`, fullName: '   ', password, roles: ['Handläggare'],
    })).status, 400);
    assert.equal((await request('/users', 'POST', {
      username: `${username}_long_name`, fullName: 'x'.repeat(46), password, roles: ['Handläggare'],
    })).status, 400);
    const adminToken = token;
    let handlerToken;
    const checks = [
      ['case:create', '/cases', 'POST', {}],
      ['record:create', '/records', 'POST', {}],
      ['case:update', `/cases/${randomUUID()}`, 'PUT', {}],
      ['record:update', `/records/${randomUUID()}`, 'PUT', {}],
      ['case:delete', `/cases/${randomUUID()}`, 'DELETE'],
      ['record:delete', `/records/${randomUUID()}`, 'DELETE'],
      ['relation:manage', '/relations', 'POST', {}],
      ['user:create', '/users', 'POST', {}],
      ['value-list:manage', '/value-list-definitions', 'POST', {}],
      ['group:manage', '/groups', 'POST', {}],
      ['field-template:manage', '/field-templates', 'POST', {}],
      ['timetable:manage', '/timetables', 'POST', {}],
      ['timetable:manage', `/timetables/${randomUUID()}`, 'PUT', {}],
    ];
    for (const [index, assigned] of [['Koordinator'], ['Handläggare'], ['Beslutsfattare'], ['Läsbehörig'], ['Handläggare', 'Koordinator'], ['API']].entries()) {
      const newUsername = `${username}_${index}`;
      const newUser = await request('/users', 'POST', { username: newUsername, fullName: newUsername, password, roles: assigned });
      assert.equal(newUser.status, 201);
      extraUserIds.push(newUser.body.id);
      const roleObjects = (await request('/roles')).body;
      for (const roleName of assigned) {
        const roleObject = roleObjects.find((role) => role.objectName === roleName);
        assert.ok(roleObject);
        assert.equal((await request(`/roles/${roleObject.objectId}/members`, 'POST', { userId: newUser.body.id })).status, 201);
      }
      token = '';
      const roleLogin = await request('/auth/login', 'POST', { username: newUsername, password });
      assert.equal(roleLogin.status, 200);
      token = roleLogin.body.token;
      if (assigned.length === 1 && assigned[0] === 'Handläggare') handlerToken = token;
      const expected = [...new Set(assigned.flatMap((role) => rolePermissions[role]))];
      const currentUser = (await request('/me')).body;
      assert.deepEqual(new Set(currentUser.permissions), new Set(expected));
      if (assigned.includes('API')) assert.deepEqual(currentUser.webPermissions, ['read']);
      assert.equal((await request('/cases')).status, 200);
      const timetableStatus = expected.includes('timetable:manage') ? 200 : 403;
      assert.equal((await request('/timetables')).status, timetableStatus);
      assert.equal((await request('/timetable-stewards')).status, timetableStatus);
      assert.equal((await request(entriesPath)).status, timetableStatus);
      for (const [permission, path, method, body] of checks) {
        const result = await request(path, method, body);
        assert.equal(result.status, expected.includes(permission) ? (method === 'DELETE' ? 404 : 400) : 403,
          `${assigned.join(', ')} ${permission}`);
      }
      token = adminToken;
    }
    const managedName = `${username}_managed`;
    const managed = await request('/users', 'POST', { username: managedName, fullName: 'Managed Person', password, roles: ['Handläggare'] });
    assert.equal(managed.status, 201);
    assert.equal(managed.body.fullName, 'Managed Person');
    extraUserIds.push(managed.body.id);
    const roleObjectsForManaged = (await request('/roles')).body;
    const handlerRole = roleObjectsForManaged.find((role) => role.objectName === 'Handläggare');
    assert.ok(handlerRole);
    assert.equal((await request(`/roles/${handlerRole.objectId}/members`, 'POST', { userId: managed.body.id })).status, 201);
    const users = await request('/users');
    assert.equal(users.status, 200);
    assert.deepEqual(users.body.find((item) => item.id === managed.body.id), managed.body);
    assert.equal(users.body.some((item) => 'password_hash' in item || 'password' in item), false);
    assert.equal((await request(`/users/${userId}`, 'DELETE')).status, 409);
    assert.equal((await request(`/users/${randomUUID()}`, 'DELETE')).status, 404);
    assert.equal((await request(`/users/${managed.body.id}`, 'PUT', {
      username: managedName, roles: [],
    })).status, 400);
    assert.equal((await request(`/users/${managed.body.id}`, 'PUT', {
      username: managedName, fullName: ' ', roles: ['Handläggare'],
    })).status, 400);
    assert.equal((await request(`/users/${managed.body.id}`, 'PUT', {
      username, fullName: 'Managed Person', roles: ['Handläggare'],
    })).status, 409);
    token = handlerToken;
    assert.equal((await request('/value-list-definitions')).status, 403);
    assert.equal((await request('/value-list-definitions', 'POST', { listName: 'denied', listDescription: '' })).status, 403);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}`, 'PUT', { listDescription: 'denied' })).status, 403);
    assert.equal((await request(`/value-list-definitions/${createdList.body.objectId}/values`, 'POST', { value: 'denied' })).status, 403);
    assert.equal((await request('/users')).status, 403);
    assert.equal((await request(`/users/${managed.body.id}`, 'PUT', {
      username: managedName, roles: ['admin'],
    })).status, 403);
    assert.equal((await request(`/users/${managed.body.id}`, 'DELETE')).status, 403);
    token = '';
    const managedLogin = await request('/auth/login', 'POST', { username: managedName, password });
    assert.equal(managedLogin.status, 200);
    token = adminToken;
    assert.equal((await request(`/users/${managed.body.id}`, 'PUT', { username: managedName, fullName: 'Managed Person' })).status, 200);
    const roleObjectsForUpdate = (await request('/roles')).body;
    const handlerForUpdate = roleObjectsForUpdate.find((role) => role.objectName === 'Handläggare');
    const coordinatorForUpdate = roleObjectsForUpdate.find((role) => role.objectName === 'Koordinator');
    await request(`/roles/${handlerForUpdate.objectId}/members/${managed.body.id}`, 'DELETE');
    await request(`/roles/${coordinatorForUpdate.objectId}/members`, 'POST', { userId: managed.body.id });
    const roleUpdate = await request(`/users/${managed.body.id}`, 'PUT', {
      username: managedName, fullName: 'Managed Person',
    });
    assert.equal(roleUpdate.status, 200);
    assert.equal(roleUpdate.body.fullName, 'Managed Person');
    token = managedLogin.body.token;
    assert.ok((await request('/me')).body.permissions.includes('case:create'));
    token = adminToken;
    const replacementPassword = randomBytes(16).toString('hex');
    const renamed = `${managedName}_new`;
    const updatedUser = await request(`/users/${managed.body.id}`, 'PUT', {
      username: renamed, fullName: 'Renamed Person', password: replacementPassword, roles: ['Koordinator', 'Handläggare'],
    });
    assert.deepEqual(updatedUser.body, { id: managed.body.id, username: renamed, fullName: 'Renamed Person', roles: ['Koordinator', 'Handläggare'] });
    token = managedLogin.body.token;
    assert.equal((await request('/me')).status, 401);
    token = '';
    assert.equal((await request('/auth/login', 'POST', { username: renamed, password })).status, 401);
    const newLogin = await request('/auth/login', 'POST', { username: renamed, password: replacementPassword });
    assert.equal(newLogin.status, 200);
    token = adminToken;
    assert.equal((await request(`/users/${managed.body.id}`, 'DELETE')).status, 204);
    assert.equal((await request('/users')).body.some((item) => item.id === managed.body.id), false);
    token = newLogin.body.token;
    assert.equal((await request('/me')).status, 401);
    token = adminToken;
    const noRoleId = randomUUID();
    extraUserIds.push(noRoleId);
    await pool.execute('INSERT INTO cassis_users (id, username, fullName, password_hash) VALUES (?, ?, ?, ?)',
      [noRoleId, `${username}_no_role`, '', await hashPassword(password)]);
    token = '';
    assert.equal((await request('/auth/login', 'POST', { username: `${username}_no_role`, password })).status, 403);
    token = adminToken;

    const caseData = { diaryNumber: username, classification: 'ABC', caseSentence: 'A case', extraclass: ['first', 'second'] };
    const created = await request('/cases', 'POST', caseData);
    assert.equal(created.status, 201);
    const caseId = created.body.objectId;
    objectIds.push(caseId);
    assert.deepEqual(created.body.extraclass, ['first', 'second']);
    const attributeMetadata = await request('/attribute-definitions');
    assert.equal(attributeMetadata.status, 200);
    assert.equal(attributeMetadata.body.find((item) => item.objectType === 'base_case'
      && item.attributeName === 'classification').valueListName, 'classification');
    assert.deepEqual(attributeMetadata.body.find((item) => item.objectType === 'base_case'
      && item.attributeName === 'extraclass'), {
      objectType: 'base_case', attributeName: 'extraclass', label: 'Extraklass', dataType: 'valueList',
      storageTable: 'case_extraclass', storageColumn: 'value', valueListName: 'extraClass',
      isMultiValue: true, isRequired: false, minLength: null, maxLength: 50, minimumValue: null,
      maximumValue: null, validationPattern: null, validationMessage: null, helpText: null,
    });
    assert.equal(created.body.createdBy, username);
    assert.equal(created.body.lastUpdatedBy, username);
    assert.equal((await request(`/cases/${caseId}`)).body.objectType, 'base_case');
    assert.equal((await request('/cases', 'POST', { ...caseData, diaryNumber: 'x'.repeat(21) })).status, 400);

    const updated = await request(`/cases/${caseId}`, 'PUT', { ...caseData, extraclass: ['unique-extraclass'] });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.body.extraclass, ['unique-extraclass']);
    assert.equal(updated.body.created, created.body.created);
    assert.equal(updated.body.lastUpdatedBy, username);
    const caseSearchResult = (await request('/search?q=unique-extraclass')).body.find((row) => row.objectId === caseId);
    assert.equal(caseSearchResult.objectType, 'base_case');
    assert.equal(caseSearchResult.created, created.body.created);
    assert.equal(caseSearchResult.createdBy, username);
    assert.equal(caseSearchResult.diaryNumber, caseData.diaryNumber);
    assert.equal(caseSearchResult.caseSentence, caseData.caseSentence);
    assert.equal(caseSearchResult.name, null);
    assert.equal(caseSearchResult.recordType, null);

    token = handlerToken;
    assert.equal((await request('/cases', 'POST', caseData)).status, 403);
    const handlerRecord = await request('/records', 'POST', {
      caseId, name: 'Handler test', description: '', recordType: '',
    });
    assert.equal(handlerRecord.status, 201);
    objectIds.push(handlerRecord.body.objectId);
    assert.equal((await request(`/records/${handlerRecord.body.objectId}`, 'DELETE')).status, 403);
    token = adminToken;
    assert.equal((await request(`/records/${handlerRecord.body.objectId}`, 'DELETE')).status, 204);

    const secondCase = await request('/cases', 'POST', { ...caseData, diaryNumber: 'second-case' });
    assert.equal(secondCase.status, 201);
    const secondCaseId = secondCase.body.objectId;
    objectIds.push(secondCaseId);

    const recordData = { caseId, name: username, description: 'A record', recordType: 'document' };
    assert.equal((await request('/records', 'POST', { ...recordData, caseId: randomUUID() })).status, 404);
    const record = await request('/records', 'POST', recordData);
    assert.equal(record.status, 201);
    const recordId = record.body.objectId;
    objectIds.push(recordId);
    assert.equal((await request(`/records/${recordId}`)).body.caseId, caseId);
    let parentRelation = (await request('/relations')).body.find((row) => row.id === recordId);
    assert.deepEqual(parentRelation, {
      id: recordId, sourceId: caseId, targetId: recordId, objectTypes: 'base_case-base_record', relationType: 'parent-child', automatic: true,
    });
    assert.equal((await request(`/relations/${recordId}`, 'DELETE')).status, 409);
    assert.equal((await request(`/relations/${recordId}`, 'PUT', {
      sourceId: caseId, targetId: recordId, relationType: 'related',
    })).status, 409);
    assert.equal((await request('/relations', 'POST', {
      sourceId: caseId, targetId: recordId, relationType: 'PARENT-CHILD ',
    })).status, 400);

    await pool.execute('DELETE FROM cassis_relations WHERE id = ?', [recordId]);
    const conflictingId = randomUUID();
    await pool.execute('INSERT INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType) VALUES (?, ?, ?, ?, ?)',
      [conflictingId, caseId, recordId, 'base_case-base_record', 'parent-child']);
    await assert.rejects(ensureParentRelation(pool, caseId, recordId), /Conflicting relation/);
    assert.equal((await request('/relations')).body.some((row) => row.id === conflictingId), true);
    await pool.execute('DELETE FROM cassis_relations WHERE id = ?', [conflictingId]);
    assert.equal(await ensureParentRelation(pool, caseId, recordId), true);
    assert.equal(await ensureParentRelation(pool, caseId, recordId), false);

    await pool.execute('UPDATE cassis_relations SET sourceId = ? WHERE id = ?', [secondCaseId, recordId]);
    assert.equal((await request(`/records/${recordId}`)).body.caseId, secondCaseId);
    assert.equal((await request(`/search?q=${secondCaseId}`)).body.some((row) => row.objectId === recordId), true);
    await pool.execute('UPDATE cassis_relations SET sourceId = ? WHERE id = ?', [caseId, recordId]);

    const changed = await request(`/records/${recordId}`, 'PUT', { ...recordData, description: 'Updated record' });
    assert.equal(changed.body.description, 'Updated record');
    assert.equal((await request(`/records/${recordId}`, 'PUT', { ...recordData, description: 'Updated record', caseId: secondCaseId })).status, 200);
    parentRelation = (await request('/relations')).body.find((row) => row.id === recordId);
    assert.equal(parentRelation.sourceId, secondCaseId);
    assert.equal(parentRelation.targetId, recordId);
    assert.equal(parentRelation.objectTypes, 'base_case-base_record');
    assert.equal((await request(`/records/${recordId}`, 'PUT', { ...recordData, description: 'Updated record' })).status, 200);
    assert.equal((await request('/relations')).body.find((row) => row.id === recordId).sourceId, caseId);
    assert.equal((await request(`/cases/${secondCaseId}`, 'DELETE')).status, 204);
    assert.equal((await request(`/records/${recordId}`)).body.caseId, caseId);
    const recordSearchResult = (await request('/search?q=Updated%20record')).body.find((row) => row.objectId === recordId);
    assert.equal(recordSearchResult.objectType, 'base_record');
    assert.equal(recordSearchResult.created, record.body.created);
    assert.equal(recordSearchResult.createdBy, username);
    assert.equal(recordSearchResult.diaryNumber, null);
    assert.equal(recordSearchResult.caseSentence, null);
    assert.equal(recordSearchResult.name, recordData.name);
    assert.equal(recordSearchResult.recordType, recordData.recordType);
    assert.equal((await request(`/search?q=${encodeURIComponent(username)}`)).body.some((row) =>
      row.objectId === caseId), true);

    const relation = await request('/relations', 'POST', { sourceId: caseId, targetId: recordId, relationType: 'related' });
    assert.equal(relation.status, 201);
    assert.equal(relation.body.objectTypes, 'base_case-base_record');
    assert.equal((await request('/relations', 'POST', { sourceId: caseId, targetId: recordId, relationType: 'related' })).status, 409);
    assert.equal((await request('/relations')).body.some((row) => row.id === relation.body.id), true);
    const duplicateTarget = await request('/relations', 'POST', { sourceId: caseId, targetId: recordId, relationType: 'other' });
    assert.equal(duplicateTarget.status, 201);
    assert.equal((await request(`/relations/${duplicateTarget.body.id}`, 'PUT',
      { sourceId: caseId, targetId: recordId, relationType: 'related' })).status, 409);
    assert.equal((await request('/relations')).body.find((row) => row.id === duplicateTarget.body.id).relationType, 'other');
    assert.equal((await request(`/relations/${duplicateTarget.body.id}`, 'DELETE')).status, 204);
    const changedRelation = await request(`/relations/${relation.body.id}`, 'PUT',
      { sourceId: recordId, targetId: caseId, relationType: 'changed', objectTypes: 'incorrect' });
    assert.equal(changedRelation.status, 200);
    assert.equal(changedRelation.body.objectTypes, 'base_record-base_case');
    const [persistedRelation] = await pool.execute('SELECT objectTypes FROM cassis_relations WHERE id = ?', [relation.body.id]);
    assert.equal(persistedRelation[0].objectTypes, 'base_record-base_case');
    assert.equal((await request(`/relations/${relation.body.id}`, 'PUT',
      { sourceId: randomUUID(), targetId: caseId, relationType: 'changed' })).status, 404);
    assert.equal((await request(`/relations/${relation.body.id}`, 'PUT',
      { sourceId: recordId, targetId: caseId, relationType: 'parent-child' })).status, 400);
    token = handlerToken;
    assert.equal((await request(`/relations/${relation.body.id}`, 'PUT',
      { sourceId: caseId, targetId: recordId, relationType: 'changed' })).status, 403);
    token = adminToken;
    assert.equal((await request(`/relations/${relation.body.id}`, 'DELETE')).status, 204);
    const cascadeRelation = await request('/relations', 'POST', { sourceId: recordId, targetId: caseId });
    assert.equal(cascadeRelation.status, 201);
    const extraRecord = await request('/records', 'POST', recordData);
    assert.equal(extraRecord.status, 201);
    objectIds.push(extraRecord.body.objectId);
    assert.equal((await request(`/records/${extraRecord.body.objectId}`, 'DELETE')).status, 204);
    assert.equal((await request(`/records/${extraRecord.body.objectId}`)).status, 404);
    assert.equal((await request('/relations')).body.some((row) => row.id === extraRecord.body.objectId), false);
    assert.equal((await request(`/cases/${caseId}`, 'DELETE')).status, 204);
    assert.equal((await request(`/records/${recordId}`)).status, 404);
    assert.equal((await request('/relations')).body.some((row) => row.id === cascadeRelation.body.id), false);
    assert.equal((await request('/relations')).body.some((row) => row.id === recordId), false);
    assert.equal((await request('/auth/logout', 'POST')).status, 204);
    assert.equal((await request('/cases')).status, 401);
  } finally {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    for (const id of valueElementIds) await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [id]);
    for (const id of valueListIds) await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [id]);
    for (const objectId of objectIds.reverse()) {
      await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [objectId]);
    }
    for (const id of extraUserIds) await pool.execute('DELETE FROM cassis_users WHERE id = ?', [id]);
    if (userId) await pool.execute('DELETE FROM cassis_users WHERE id = ?', [userId]);
    pool.getConnection = originalGetConnection;
    await pool.end();
  }
});
