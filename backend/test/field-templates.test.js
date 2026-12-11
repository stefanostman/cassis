require('dotenv').config({ quiet: true });

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const pool = require('../src/db');
const app = require('../src/server');
const { createUser } = require('../src/roles');

test('administrators manage area templates using role values and group references', async () => {
  const suffix = randomBytes(6).toString('hex');
  const password = randomBytes(16).toString('hex');
  const admin = await createUser(pool, `field_admin_${suffix}`, password, ['admin'], undefined, 'Field Administrator');
  const roleElementId = randomUUID();
  const processStepElementId = randomUUID();
  let groupId;
  let templateId;
  let server;
  try {
    const [[roleList]] = await pool.execute(
      'SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ?', ['fieldRole'],
    );
    const roleValue = `Role ${suffix}`;
    await pool.execute('INSERT INTO cassis_objects VALUES (?, ?, UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)',
      [roleElementId, 'cassis_valuelistelement', admin.username, admin.username]);
    await pool.execute('INSERT INTO cassis_valuelistelements (objectId, listId, code, value) VALUES (?, ?, ?, ?)',
      [roleElementId, roleList.objectId, `R${suffix}`, roleValue]);
    const [[processStepList]] = await pool.execute(
      'SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ?', ['processStep'],
    );
    const processStepValue = `Review ${suffix}`;
    await pool.execute('INSERT INTO cassis_objects VALUES (?, ?, UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)',
      [processStepElementId, 'cassis_valuelistelement', admin.username, admin.username]);
    await pool.execute('INSERT INTO cassis_valuelistelements (objectId, listId, code, value) VALUES (?, ?, ?, ?)',
      [processStepElementId, processStepList.objectId, `P${suffix}`, processStepValue]);

    server = await new Promise((resolve) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    let token = '';
    async function request(path, method = 'GET', body) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, body: response.status === 204 ? null : await response.json() };
    }
    token = (await request('/auth/login', 'POST', { username: admin.username, password })).body.token;
    const group = await request('/groups', 'POST', {
      name: `Field group ${suffix}`, administratorId: admin.id, description: 'Template group',
    });
    assert.equal(group.status, 201);
    groupId = group.body.objectId;

    const data = {
      object_name: `Field template ${suffix}`, description: 'Area template description',
      processStep: processStepValue, isBlockingDistribution: true,
      roleCode: roleValue, distributionGroup: groupId,
    };
    assert.equal((await request('/field-templates', 'POST', { ...data, roleCode: 'not-in-fieldRole' })).status, 400);
    assert.equal((await request('/field-templates', 'POST', { ...data, processStep: 'not-in-processStep' })).status, 400);
    assert.equal((await request('/field-templates', 'POST', { ...data, distributionGroup: randomUUID() })).status, 400);
    const created = await request('/field-templates', 'POST', data);
    assert.equal(created.status, 201);
    templateId = created.body.objectId;
    assert.equal(created.body.objectType, undefined);
    assert.equal(created.body.object_name, data.object_name);
    assert.equal(created.body.processStep, processStepValue);
    assert.equal(created.body.roleCode, roleValue);
    assert.equal(created.body.distributionGroup, groupId);
    assert.equal(created.body.distributionGroupName, group.body.name);
    assert.equal(created.body.isBlockingDistribution, true);

    const [[object]] = await pool.execute('SELECT objectType FROM cassis_objects WHERE objectId = ?', [templateId]);
    assert.equal(object.objectType, 'cassis_field_templates');
    const list = await request('/field-templates');
    assert.equal(list.status, 200);
    assert.ok(list.body.some((item) => item.objectId === templateId && item.roleCode === roleValue));

    const updateData = { ...data, object_name: `Changed ${suffix}`, isBlockingDistribution: false };
    const updated = await request(`/field-templates/${templateId}`, 'PUT', updateData);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.object_name, updateData.object_name);
    assert.equal(updated.body.isBlockingDistribution, false);
    assert.equal(updated.body.distributionGroupName, group.body.name);

    const deletedTemplateId = templateId;
    assert.equal((await request(`/field-templates/${templateId}`, 'DELETE')).status, 204);
    templateId = null;
    const afterDelete = await request('/field-templates');
    assert.equal(afterDelete.body.some((item) => item.objectId === deletedTemplateId), false);
  } finally {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    if (templateId) await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [templateId]);
    if (groupId) await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [groupId]);
    await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [roleElementId]);
    await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [processStepElementId]);
    await pool.execute('DELETE FROM cassis_users WHERE id = ?', [admin.id]);
    await pool.end();
  }
});
