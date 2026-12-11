require('dotenv').config({ quiet: true });

const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('./db');
const { seedValueLists } = require('./seed-value-lists');
const { ensureValueListElementCode } = require('./migrate-value-list-element-code');
const { migrateCaseProfileSecurityList } = require('./migrate-caseprofile-security-list');
const { migrateTimetableEntryParent } = require('./migrate-timetable-entry-parent');
const { migrateTimetableEntryExternalCategory } = require('./migrate-timetable-entry-external-category');
const { seedAttributeDefinitions } = require('./seed-attribute-definitions');
const { seedAttributePresentations } = require('./seed-attribute-presentations');
const { migrateValueListColumns } = require('./migrate-value-list-columns');
const { migrateFieldTemplateSchema } = require('./migrate-field-template-schema');
const { migrateUserPasswordChange } = require('./migrate-user-password-change');
const { migrateUserRoleObjects } = require('./migrate-user-role-objects');
const { migrateRolePermissions } = require('./migrate-role-permissions');
const { migrateGroupMemberRelations } = require('./migrate-group-member-relations');

async function setup() {
  const [existing] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_valuelists'`,
  );
  if (existing.length && !existing.some((column) => column.COLUMN_NAME === 'objectId')) {
    throw new Error('Existing value lists require npm run migrate-value-list-objects before setup');
  }
  const [relationColumns] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_relations'`,
  );
  if (relationColumns.length && !relationColumns.some((column) => column.COLUMN_NAME === 'objectTypes')) {
    throw new Error('Existing relations require npm run migrate-relation-object-types before setup');
  }
  const sql = await fs.readFile(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  for (const statement of sql.split(';').map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  await ensureValueListElementCode(pool);
  await migrateTimetableEntryParent(pool);
  await migrateTimetableEntryExternalCategory(pool);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await seedValueLists(connection);
    await seedAttributeDefinitions(connection);
    await seedAttributePresentations(connection);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  await migrateCaseProfileSecurityList(pool);
  await migrateFieldTemplateSchema(pool);
  await migrateValueListColumns(pool);
  await migrateUserPasswordChange(pool);
  await migrateUserRoleObjects(pool);
  await migrateRolePermissions(pool);
  await migrateGroupMemberRelations(pool);
  console.log('Database tables are ready.');
}

setup().catch((error) => {
  console.error('Database setup failed:', error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
