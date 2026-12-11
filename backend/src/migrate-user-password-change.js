async function migrateUserPasswordChange(pool) {
  const [columns] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cassis_users' AND COLUMN_NAME = 'mustChangePassword'`,
  );
  if (!columns.length) {
    await pool.query('ALTER TABLE cassis_users ADD COLUMN mustChangePassword BOOLEAN NOT NULL DEFAULT FALSE');
  }
}

module.exports = { migrateUserPasswordChange };
