const targetColumns = {
  objectId: ['char', 36],
  object_name: ['varchar', 256],
  description: ['varchar', 256],
  processStep: ['varchar', 64],
  isBlockingDistribution: ['tinyint', null],
  roleCode: ['varchar', 128],
  distributionGroup: ['varchar', 64],
};
const removableLegacyColumns = ['isDelayed', 'performerGroup', 'isBlockingProcessing', 'state'];

async function migrateFieldTemplateSchema(connection) {
  const [columns] = await connection.execute(
    `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, CHARACTER_SET_NAME, COLLATION_NAME
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_field_templates'`,
  );
  if (!columns.length) return;

  const actualNames = new Set(columns.map((column) => column.COLUMN_NAME));
  const unexpected = [...actualNames].filter((name) => !Object.hasOwn(targetColumns, name) && !removableLegacyColumns.includes(name));
  if (unexpected.length) throw new Error(`Unexpected cassis_field_templates columns: ${unexpected.join(', ')}`);
  for (const [name, [dataType, length]] of Object.entries(targetColumns)) {
    const column = columns.find((item) => item.COLUMN_NAME === name);
    if (!column || column.DATA_TYPE !== dataType || (length !== null && column.CHARACTER_MAXIMUM_LENGTH !== length)) {
      throw new Error(`cassis_field_templates.${name} is missing or has an incompatible definition`);
    }
  }

  const legacyPresent = removableLegacyColumns.filter((name) => actualNames.has(name));
  if (!legacyPresent.length) return;
    const otherLegacyColumns = legacyPresent.filter((name) => name !== 'state');
    if (otherLegacyColumns.length) {
      const [rows] = await connection.query('SELECT 1 FROM cassis_field_templates LIMIT 1');
      if (rows.length) {
        throw new Error(`cassis_field_templates contains data in the legacy schema; archive or map ${otherLegacyColumns.join(', ')} before migration`);
      }
  }
  for (const column of legacyPresent) {
    await connection.query(`ALTER TABLE cassis_field_templates DROP COLUMN \`${column}\``);
  }
}

module.exports = { migrateFieldTemplateSchema };