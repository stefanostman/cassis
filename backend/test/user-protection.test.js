const { test } = require('node:test');
const assert = require('node:assert/strict');
const { updateUser, deleteUser } = require('../src/roles');

function fakePool(admins) {
  const statements = [];
  const connection = {
    async beginTransaction() {},
    async commit() { statements.push('commit'); },
    async rollback() { statements.push('rollback'); },
    release() {},
    async execute(sql, params = []) {
      statements.push(sql);
      if (sql.includes('SELECT object_id, object_name FROM cassis_roles')) {
        return [[{ object_id: 'admin-role', object_name: 'admin' }, { object_id: 'handler-role', object_name: 'Handläggare' }]];
      }
      if (sql.startsWith('SELECT id, username')) return [[{ id: 'target', username: 'admin' }]];
      if (sql.includes('cassis_role_permissions') && sql.includes("permission = 'user:create'")) {
        if (sql.includes('r.targetId = ?')) return [[{ userId: params[0] }]];
        return [admins.map((userId) => ({ userId }))];
      }
      return [[]];
    },
  };
  return { statements, async getConnection() { return connection; } };
}

test('updating user fields does not change role membership', async () => {
  const pool = fakePool(['target']);
  await assert.doesNotReject(updateUser(pool, 'target', 'admin', undefined, ['Handläggare'], 'token', 'other'));
});

test('prevents deleting the last administrator and deleting oneself', async () => {
  const pool = fakePool(['target']);
  await assert.rejects(deleteUser(pool, 'target', 'other'), (error) => error.status === 409);
  assert.equal(pool.statements.some((sql) => sql.startsWith('DELETE FROM cassis_users')), false);
  await assert.rejects(deleteUser(pool, 'target', 'target'), (error) => error.status === 409);
});
