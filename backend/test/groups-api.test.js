require('dotenv').config({ quiet: true });

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const pool = require('../src/db');
const app = require('../src/server');
const { createUser } = require('../src/roles');

 test('administrators manage groups, administrators and members', async () => {
  const suffix = randomBytes(6).toString('hex');
  const password = randomBytes(16).toString('hex');
  const admin = await createUser(pool, `group_admin_${suffix}`, password, ['admin'], undefined, 'Group Administrator');
  const member = await createUser(pool, `group_member_${suffix}`, password, ['Handläggare'], undefined, 'Group Member');
  let groupId;
  let token;
  let server;
  try {
    server = await new Promise((resolve) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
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

    const auth = await request('/auth/login', 'POST', { username: admin.username, password });
    assert.equal(auth.status, 200);
    token = auth.body.token;
    const choices = await request('/groups/users');
    assert.equal(choices.status, 200);
    assert.ok(choices.body.some((user) => user.id === admin.id && user.fullName === 'Group Administrator'));

    assert.equal((await request('/groups', 'POST', { name: '  ', administratorId: admin.id, description: '' })).status, 400);
    assert.equal((await request('/groups', 'POST', { name: 'A'.repeat(101), administratorId: admin.id, description: '' })).status, 400);
    assert.equal((await request('/groups', 'POST', { name: 'Invalid Admin', administratorId: randomUUID(), description: '' })).status, 404);

    const created = await request('/groups', 'POST', {
      name: `Test group ${suffix}`, administratorId: admin.id, description: 'Initial description',
    });
    assert.equal(created.status, 201);
    groupId = created.body.objectId;
    assert.equal(created.body.name, `Test group ${suffix}`);
    assert.equal(created.body.administratorId, admin.id);
    assert.equal(created.body.administratorFullName, 'Group Administrator');
    const [[audit]] = await pool.execute('SELECT objectType FROM cassis_objects WHERE objectId = ?', [groupId]);
    assert.equal(audit.objectType, 'cassis_groups');
    assert.ok((await request('/groups')).body.some((group) => group.objectId === groupId));

    assert.equal((await request(`/groups/${groupId}`, 'PUT', {
      name: 'Renamed group', administratorId: member.id, description: 'Changed description',
    })).status, 400);
    const updated = await request(`/groups/${groupId}`, 'PUT', {
      administratorId: member.id, description: 'Changed description',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.name, `Test group ${suffix}`);
    assert.equal(updated.body.administratorId, member.id);
    assert.equal(updated.body.administratorFullName, 'Group Member');
    assert.equal(updated.body.description, 'Changed description');

    assert.deepEqual(await request(`/groups/${groupId}/members`).then((result) => result.body), []);
    const added = await request(`/groups/${groupId}/members`, 'POST', { userId: member.id });
    assert.equal(added.status, 201);
    assert.equal(added.body.id, member.id);
    assert.equal((await request(`/groups/${groupId}/members`)).body.length, 1);
    assert.equal((await request(`/groups/${groupId}`, 'DELETE')).status, 409);
    assert.equal((await request(`/groups/${groupId}/members`, 'POST', { userId: member.id })).status, 409);
    assert.equal((await request(`/groups/${groupId}/members`, 'POST', { userId: randomUUID() })).status, 404);
    assert.equal((await request(`/groups/${groupId}/members/${member.id}`, 'DELETE')).status, 204);
    assert.equal((await request(`/groups/${groupId}/members/${member.id}`, 'DELETE')).status, 404);
    assert.equal((await request(`/groups/${randomUUID()}/members`)).status, 404);
    assert.equal((await request(`/users/${member.id}`, 'DELETE')).status, 409);
    assert.equal((await request(`/groups/${groupId}`, 'DELETE')).status, 204);
    assert.equal((await request(`/groups/${groupId}`, 'DELETE')).status, 404);
    assert.equal((await request('/groups')).body.some((group) => group.objectId === groupId), false);
    groupId = null;

  } finally {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    if (groupId) await pool.execute('DELETE FROM cassis_objects WHERE objectId = ?', [groupId]);
    await pool.execute('DELETE FROM cassis_users WHERE id IN (?, ?)', [admin.id, member.id]);
    await pool.end();
  }
});
