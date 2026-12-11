const { test } = require('node:test');
const assert = require('node:assert/strict');
const { migrateFieldTemplateSchema } = require('../src/migrate-field-template-schema');

const currentColumns = [
  ['objectId', 'char', 36], ['object_name', 'varchar', 256], ['description', 'varchar', 256],
  ['processStep', 'varchar', 64], ['isBlockingDistribution', 'tinyint', null],
  ['roleCode', 'varchar', 128], ['distributionGroup', 'varchar', 64],
].map(([COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH]) => ({ COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH }));

function connectionFor(columns, rows = []) {
  const statements = [];
  return {
    statements,
    async execute() { return [columns]; },
    async query(sql) { statements.push(sql); return [rows]; },
  };
}

test('drops the explicitly removed state field without deleting template rows', async () => {
  const legacy = [...currentColumns,
    { COLUMN_NAME: 'isDelayed', DATA_TYPE: 'tinyint' },
    { COLUMN_NAME: 'performerGroup', DATA_TYPE: 'varchar', CHARACTER_MAXIMUM_LENGTH: 64 },
    { COLUMN_NAME: 'isBlockingProcessing', DATA_TYPE: 'tinyint' },
    { COLUMN_NAME: 'state', DATA_TYPE: 'varchar', CHARACTER_MAXIMUM_LENGTH: 64 },
  ];
    const connection = connectionFor([...currentColumns, { COLUMN_NAME: 'state', DATA_TYPE: 'varchar', CHARACTER_MAXIMUM_LENGTH: 64 }], [{ present: 1 }]);
  await migrateFieldTemplateSchema(connection);
    assert.deepEqual(connection.statements, ['ALTER TABLE cassis_field_templates DROP COLUMN `state`']);
});

  test('refuses to discard unrelated legacy field values when rows exist', async () => {
    const legacy = [...currentColumns, { COLUMN_NAME: 'isDelayed', DATA_TYPE: 'tinyint' },
      { COLUMN_NAME: 'state', DATA_TYPE: 'varchar', CHARACTER_MAXIMUM_LENGTH: 64 }];
  const connection = connectionFor(legacy, [{ present: 1 }]);
  await assert.rejects(migrateFieldTemplateSchema(connection), /contains data in the legacy schema/);
  assert.deepEqual(connection.statements, ['SELECT 1 FROM cassis_field_templates LIMIT 1']);
});

test('accepts the target schema and rejects unexpected columns', async () => {
  const target = connectionFor(currentColumns);
  await migrateFieldTemplateSchema(target);
  assert.deepEqual(target.statements, []);
  const unexpected = connectionFor([...currentColumns, { COLUMN_NAME: 'otherField', DATA_TYPE: 'varchar', CHARACTER_MAXIMUM_LENGTH: 10 }]);
  await assert.rejects(migrateFieldTemplateSchema(unexpected), /Unexpected cassis_field_templates columns/);
  assert.deepEqual(unexpected.statements, []);
});