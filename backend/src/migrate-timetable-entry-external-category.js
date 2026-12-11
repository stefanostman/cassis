async function migrateTimetableEntryExternalCategory(connection) {
  const [columns] = await connection.execute(
    `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, CHARACTER_SET_NAME, COLLATION_NAME
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cassis_timetableentry_templates' AND COLUMN_NAME IN (?, ?)`,
    ['type', 'externalCategory'],
  );
  const oldColumn = columns.find((column) => column.COLUMN_NAME === 'type');
  const newColumn = columns.find((column) => column.COLUMN_NAME === 'externalCategory');
  if (!oldColumn && !newColumn) throw new Error('Missing cassis_timetableentry_templates.externalCategory column');

  for (const column of [oldColumn, newColumn].filter(Boolean)) {
    if (column.COLUMN_TYPE !== 'varchar(128)' || column.IS_NULLABLE !== 'NO') {
      throw new Error(`Existing cassis_timetableentry_templates.${column.COLUMN_NAME} has an incompatible definition`);
    }
    if (!/^[a-zA-Z0-9_]+$/.test(column.CHARACTER_SET_NAME) || !/^[a-zA-Z0-9_]+$/.test(column.COLLATION_NAME)) {
      throw new Error(`Existing cassis_timetableentry_templates.${column.COLUMN_NAME} has an unexpected character set`);
    }
  }

  if (oldColumn && !newColumn) {
    await connection.query(
      `ALTER TABLE cassis_timetableentry_templates CHANGE COLUMN \`type\` externalCategory VARCHAR(128)
       CHARACTER SET ${oldColumn.CHARACTER_SET_NAME} COLLATE ${oldColumn.COLLATION_NAME} NOT NULL`,
    );
  }
  if (oldColumn && newColumn) {
    if (oldColumn.CHARACTER_SET_NAME !== newColumn.CHARACTER_SET_NAME
      || oldColumn.COLLATION_NAME !== newColumn.COLLATION_NAME) {
      throw new Error('Existing timetable activity columns have incompatible character sets');
    }
    const [differences] = await connection.query(
      'SELECT 1 FROM cassis_timetableentry_templates WHERE NOT (`type` <=> externalCategory) LIMIT 1',
    );
    if (differences.length) throw new Error('type and externalCategory contain different values; refusing to remove either column');
    await connection.query('ALTER TABLE cassis_timetableentry_templates DROP COLUMN `type`');
  }

}

module.exports = { migrateTimetableEntryExternalCategory };