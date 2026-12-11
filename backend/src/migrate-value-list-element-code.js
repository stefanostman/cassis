require('dotenv').config({ quiet: true });

const pool = require('./db');

async function ensureValueListElementCode(connection) {
  const [columns] = await connection.execute(
    `SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_valuelistelements' AND COLUMN_NAME = 'code'`,
  );
  const column = columns[0];
  if (column && (column.DATA_TYPE !== 'varchar' || column.CHARACTER_MAXIMUM_LENGTH !== 128)) {
    throw new Error('cassis_valuelistelements.code has an incompatible definition');
  }

  const [oversized] = await connection.execute(
    `SELECT objectId FROM cassis_valuelistelements
     WHERE ${column ? 'code IS NULL AND ' : ''}CHAR_LENGTH(value) > 128 LIMIT 1`,
  );
  if (oversized.length) {
    throw new Error('Cannot backfill cassis_valuelistelements.code: an existing value exceeds 128 characters');
  }

  if (!column) {
    await connection.query(
      'ALTER TABLE cassis_valuelistelements ADD COLUMN code VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL AFTER listId',
    );
  }
  await connection.query('UPDATE cassis_valuelistelements SET code = value WHERE code IS NULL');
  if (!column || column.IS_NULLABLE === 'YES') {
    await connection.query(
      'ALTER TABLE cassis_valuelistelements MODIFY COLUMN code VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL',
    );
  }
}

if (require.main === module) {
  (async () => {
    await ensureValueListElementCode(pool);
    console.log('Value-list element codes are ready.');
  })().catch((error) => {
    console.error('Value-list element code migration failed:', error.message);
    process.exitCode = 1;
  }).finally(() => pool.end());
}

module.exports = { ensureValueListElementCode };