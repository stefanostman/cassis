const { test } = require('node:test');
const assert = require('node:assert/strict');
const { migrateTimetableEntryExternalCategory } = require('../src/migrate-timetable-entry-external-category');

const oldColumn = {
  COLUMN_NAME: 'type', COLUMN_TYPE: 'varchar(128)', IS_NULLABLE: 'NO',
  CHARACTER_SET_NAME: 'utf8mb4', COLLATION_NAME: 'utf8mb4_0900_ai_ci',
};
const newColumn = { ...oldColumn, COLUMN_NAME: 'externalCategory' };

function connectionFor(columns, differences = []) {
  const statements = [];
  return {
    statements,
    async execute() {
      return [columns];
    },
    async query(sql) {
      statements.push(sql);
      return [sql.includes('WHERE NOT (`type` <=> externalCategory)') ? differences : []];
    },
  };
}

test('renames type while preserving its column definition', async () => {
  const connection = connectionFor([oldColumn]);
  await migrateTimetableEntryExternalCategory(connection);
  assert.match(connection.statements[0], /CHANGE COLUMN `type` externalCategory VARCHAR\(128\)/);
  assert.match(connection.statements[0], /CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL/);
});

test('is a no-op after the rename has completed', async () => {
  const connection = connectionFor([newColumn]);
  await migrateTimetableEntryExternalCategory(connection);
  assert.deepEqual(connection.statements, []);
});

test('drops a duplicate old column only when its values match', async () => {
  const matching = connectionFor([oldColumn, newColumn]);
  await migrateTimetableEntryExternalCategory(matching);
  assert.ok(matching.statements.some((sql) => sql.includes('NOT (`type` <=> externalCategory)')));
  assert.ok(matching.statements.some((sql) => sql.includes('DROP COLUMN `type`')));

  const conflicting = connectionFor([oldColumn, newColumn], [{ present: 1 }]);
  await assert.rejects(migrateTimetableEntryExternalCategory(conflicting), /contain different values/);
  assert.equal(conflicting.statements.some((sql) => sql.includes('DROP COLUMN')), false);
});