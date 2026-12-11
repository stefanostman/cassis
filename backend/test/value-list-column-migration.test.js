const { test } = require('node:test');
const assert = require('node:assert/strict');
const { references, migrateValueListColumns } = require('../src/migrate-value-list-columns');

const ref = references[0];
const [table, column, constraint, objectType, attributeName, listName] = ref;
const storageTable = table;
const storageColumn = attributeName;
const check = { CONSTRAINT_TYPE: 'CHECK', ENFORCED: 'YES', CHECK_CLAUSE: `BINARY ${column} = BINARY '${listName}'` };

function connectionFor({ present = true, metadataList = listName, invalidValues = [], constraints = [check] } = {}) {
  const statements = [];
  return {
    statements,
    async execute(sql, params = []) {
      if (sql.includes('information_schema.COLUMNS')) {
        return [present && params[0] === table && params[1] === column
          ? [{ DATA_TYPE: 'varchar', CHARACTER_MAXIMUM_LENGTH: 100, IS_NULLABLE: 'NO', COLLATION_NAME: 'utf8mb4_bin' }]
          : []];
      }
      if (sql.includes('FROM cassis_attribute_definitions')) {
        return [[{ dataType: 'valueList', storageTable, storageColumn, valueListName: metadataList }]];
      }
      if (sql.includes('information_schema.TABLE_CONSTRAINTS')) {
        return [params[0] === table && params[1] === constraint ? constraints : []];
      }
      if (sql.startsWith('SELECT 1 FROM')) return [invalidValues];
      throw new Error(`Unexpected query: ${sql}`);
    },
    async query(sql) {
      statements.push(sql);
      return [[]];
    },
  };
}

test('preflights metadata and fixed values before dropping a reference column', async () => {
  const connection = connectionFor();
  await migrateValueListColumns(connection);
  assert.ok(connection.statements.some((sql) => sql.includes(`DROP CHECK \`${constraint}\``)));
  assert.ok(connection.statements.some((sql) => sql.includes(`DROP COLUMN \`${column}\``)));
});

test('refuses to drop columns when metadata or stored constants conflict', async () => {
  const badMetadata = connectionFor({ metadataList: 'unexpected' });
  await assert.rejects(migrateValueListColumns(badMetadata), /No matching attribute metadata/);
  assert.deepEqual(badMetadata.statements, []);

  const badValues = connectionFor({ invalidValues: [{ present: 1 }] });
  await assert.rejects(migrateValueListColumns(badValues), /contains values that conflict/);
  assert.deepEqual(badValues.statements, []);
});

test('does nothing when reference columns have already been removed', async () => {
  const connection = connectionFor({ present: false, constraints: [] });
  await migrateValueListColumns(connection);
  assert.deepEqual(connection.statements, []);
});