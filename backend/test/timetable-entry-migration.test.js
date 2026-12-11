const { test } = require('node:test');
const assert = require('node:assert/strict');
const { migrateTimetableEntryParent } = require('../src/migrate-timetable-entry-parent');

const parentColumns = [
  { COLUMN_NAME: 'timetableId', COLUMN_TYPE: 'char(36)', IS_NULLABLE: 'NO', CHARACTER_SET_NAME: 'utf8mb3', COLLATION_NAME: 'utf8mb3_general_ci' },
  { COLUMN_NAME: 'timeTableName', COLUMN_TYPE: 'varchar(128)', IS_NULLABLE: 'NO' },
];
const optionalColumns = [
  { COLUMN_NAME: 'toDate', COLUMN_TYPE: 'date', IS_NULLABLE: 'YES' },
  { COLUMN_NAME: 'direction', COLUMN_TYPE: 'varchar(128)', IS_NULLABLE: 'YES' },
  { COLUMN_NAME: 'level', COLUMN_TYPE: 'int', IS_NULLABLE: 'YES' },
];

function connectionFor(columns, existing = [], keys = [], optional = optionalColumns) {
  const statements = [];
  return {
    statements,
    async execute(sql) {
      if (sql.includes('KEY_COLUMN_USAGE')) return [keys];
      if (sql.includes('COLUMN_NAME IN (?, ?, ?)')) return [optional];
      return [columns];
    },
    async query(sql) {
      statements.push(sql);
      if (sql.startsWith('SELECT 1')) return [existing];
      return [[]];
    },
  };
}

test('refuses to infer associations for existing activities', async () => {
  const connection = connectionFor([], [{ present: 1 }]);
  await assert.rejects(migrateTimetableEntryParent(connection), /explicit timetable associations/);
  assert.equal(connection.statements.some((sql) => sql.startsWith('ALTER TABLE')), false);
});

test('adds the parent columns and foreign key for an empty table', async () => {
  const connection = connectionFor([]);
  await migrateTimetableEntryParent(connection);
  assert.ok(connection.statements.some((sql) => sql.includes('ADD COLUMN timetableId')));
  assert.ok(connection.statements.some((sql) => sql.includes('ADD COLUMN timeTableName')));
  assert.ok(connection.statements.some((sql) => sql.includes('FOREIGN KEY (timetableId) REFERENCES cassis_timetables(objectId)')));
});

test('leaves completed migrations unchanged and rejects an unexpected foreign key', async () => {
  const key = { REFERENCED_TABLE_NAME: 'cassis_timetables', REFERENCED_COLUMN_NAME: 'objectId' };
  const complete = connectionFor(parentColumns, [], [key]);
  await migrateTimetableEntryParent(complete);
  assert.deepEqual(complete.statements, []);
  const invalid = connectionFor(parentColumns, [], [{ ...key, REFERENCED_TABLE_NAME: 'other_table' }]);
  await assert.rejects(migrateTimetableEntryParent(invalid), /unexpected column/);
  assert.deepEqual(invalid.statements, []);
});