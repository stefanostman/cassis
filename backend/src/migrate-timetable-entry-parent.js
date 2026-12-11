async function migrateTimetableEntryParent(connection) {
  const [columns] = await connection.execute(
    `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, CHARACTER_SET_NAME, COLLATION_NAME
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cassis_timetableentry_templates' AND COLUMN_NAME IN (?, ?)`,
    ['timetableId', 'timeTableName'],
  );
  const parentId = columns.find((column) => column.COLUMN_NAME === 'timetableId');
  const parentName = columns.find((column) => column.COLUMN_NAME === 'timeTableName');
  if (parentId && (parentId.COLUMN_TYPE !== 'char(36)' || parentId.IS_NULLABLE !== 'NO'
    || parentId.CHARACTER_SET_NAME !== 'utf8mb3' || parentId.COLLATION_NAME !== 'utf8mb3_general_ci')) {
    throw new Error('Existing cassis_timetableentry_templates.timetableId has an incompatible definition');
  }
  if (parentName && (parentName.COLUMN_TYPE !== 'varchar(128)' || parentName.IS_NULLABLE !== 'NO')) {
    throw new Error('Existing cassis_timetableentry_templates.timeTableName has an incompatible definition');
  }
  if (!parentId || !parentName) {
    const [existing] = await connection.query('SELECT 1 FROM cassis_timetableentry_templates LIMIT 1');
    if (existing.length) throw new Error('Existing timetable activities need explicit timetable associations before migration');
    if (!parentId) {
      await connection.query('ALTER TABLE cassis_timetableentry_templates ADD COLUMN timetableId CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL');
    }
    if (!parentName) {
      await connection.query('ALTER TABLE cassis_timetableentry_templates ADD COLUMN timeTableName VARCHAR(128) NOT NULL');
    }
  }
  const [foreignKeys] = await connection.execute(
    `SELECT REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_timetableentry_templates'
       AND COLUMN_NAME = 'timetableId' AND REFERENCED_TABLE_NAME IS NOT NULL`,
  );
  if (foreignKeys.some((key) => key.REFERENCED_TABLE_NAME !== 'cassis_timetables' || key.REFERENCED_COLUMN_NAME !== 'objectId')) {
    throw new Error('Existing timetableId foreign key points to an unexpected column');
  }
  if (!foreignKeys.length) {
    await connection.query('ALTER TABLE cassis_timetableentry_templates ADD CONSTRAINT fk_timetable_entry_template_parent FOREIGN KEY (timetableId) REFERENCES cassis_timetables(objectId)');
  }
  const [optionalColumns] = await connection.execute(
    `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, CHARACTER_SET_NAME, COLLATION_NAME
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cassis_timetableentry_templates' AND COLUMN_NAME IN (?, ?, ?)`,
    ['toDate', 'direction', 'level'],
  );
  for (const [name, type] of [['toDate', 'date'], ['direction', 'varchar(128)'], ['level', 'int']]) {
    const column = optionalColumns.find((item) => item.COLUMN_NAME === name);
    if (!column || column.COLUMN_TYPE !== type) throw new Error(`Unexpected definition for timetable activity ${name}`);
    if (column.IS_NULLABLE === 'NO') {
      let characterSet = '';
      if (name === 'direction') {
        if (!/^[a-zA-Z0-9_]+$/.test(column.CHARACTER_SET_NAME) || !/^[a-zA-Z0-9_]+$/.test(column.COLLATION_NAME)) {
          throw new Error('Unexpected character set for timetable activity direction');
        }
        characterSet = ` CHARACTER SET ${column.CHARACTER_SET_NAME} COLLATE ${column.COLLATION_NAME}`;
      }
      await connection.query(`ALTER TABLE cassis_timetableentry_templates MODIFY COLUMN \`${name}\` ${type}${characterSet} NULL`);
    }
  }
}

module.exports = { migrateTimetableEntryParent };