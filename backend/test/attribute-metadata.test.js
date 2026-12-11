const { test } = require('node:test');
const assert = require('node:assert/strict');
const { attributeDefinitions, seedAttributeDefinitions } = require('../src/seed-attribute-definitions');
const { attributePresentations, seedAttributePresentations, listAttributePresentations } = require('../src/seed-attribute-presentations');

test('seeds readable value-list and multivalue definitions without overwriting existing metadata', async () => {
  const existing = [{ objectType: 'cassis_timetableentry_templates', attributeName: 'externalCategory' }];
  const inserted = [];
  const connection = {
    async execute(sql, params = []) {
      if (sql.startsWith('SELECT objectType')) return [existing];
      assert.match(sql, /INSERT INTO cassis_attribute_definitions/);
      inserted.push(params);
      existing.push({ objectType: params[0], attributeName: params[1] });
      return [{ affectedRows: 1 }];
    },
  };

  await seedAttributeDefinitions(connection);
  const insertedOnce = inserted.length;
  await seedAttributeDefinitions(connection);

  assert.equal(insertedOnce, attributeDefinitions.length - 1);
  assert.equal(inserted.length, insertedOnce);
  const extraClass = inserted.find((row) => row[0] === 'base_case' && row[1] === 'extraclass');
  assert.deepEqual(extraClass, [
    'base_case', 'extraclass', 'Extraklass', 'valueList', 'case_extraclass', 'value', 'extraClass', 1, 0, null, 50,
  ]);
  const category = attributeDefinitions.find((item) => item.objectType === 'cassis_timetableentry_templates'
    && item.attributeName === 'externalCategory');
  assert.equal(category.valueListName, 'externalCategory');
  assert.equal(inserted.some((row) => row[1] === 'externalCategory'), false);
});

test('seeds ordered timetable activity presentations without overwriting existing rows', async () => {
  const existing = [];
  const inserted = [];
  const connection = {
    async execute(sql, params = []) {
      if (sql.startsWith('SELECT objectType')) return [existing];
      assert.match(sql, /INSERT INTO cassis_attribute_presentations/);
      inserted.push(params);
      existing.push({ objectType: params[0], attributeName: params[1], viewKey: params[2] });
      return [{ affectedRows: 1 }];
    },
  };

  await seedAttributePresentations(connection);
  const insertedOnce = inserted.length;
  await seedAttributePresentations(connection);

  assert.equal(insertedOnce, attributePresentations.length);
  assert.equal(inserted.length, insertedOnce);
  assert.deepEqual(inserted.map((row) => row[1]), attributePresentations.map((item) => item.attributeName));
  assert.deepEqual([...new Set(inserted.map((row) => row[2]))].sort(), [
    'documents', 'extraClass', 'fieldTemplates', 'groupMembers', 'groups', 'records', 'relations', 'roles',
    'searchResults', 'timetableActivities', 'timetables', 'users', 'valueListValues', 'valueLists',
  ]);
  const activityRows = inserted.filter((row) => row[2] === 'timetableActivities');
  assert.equal(activityRows.length, 18);
  assert.deepEqual(activityRows.filter((row) => row[4] === 0).map((row) => row[1]), [
    'owner', 'fromDate', 'toDate', 'sortOrder', 'direction',
  ]);
  assert.ok(!inserted.some((row) => row[2] === 'timetableActivityForm'));
  assert.ok(attributePresentations.every((item) => attributeDefinitions.some((definition) =>
    definition.objectType === item.objectType && definition.attributeName === item.attributeName)));
});

test('reads ordered attribute presentations with labels and boolean visibility', async () => {
  const rows = [
    { objectType: 'cassis_timetableentry_templates', attributeName: 'description', viewKey: 'timetableActivities', displayOrder: 1, isVisible: 1, label: 'Beskrivning' },
    { objectType: 'cassis_timetableentry_templates', attributeName: 'objectName', viewKey: 'timetableActivities', displayOrder: 9, isVisible: 0, label: 'Namn' },
  ];
  let query;
  let parameters;
  const connection = {
    async execute(sql, params) {
      query = sql;
      parameters = params;
      return [rows];
    },
  };

  const presentations = await listAttributePresentations(connection, 'cassis_timetableentry_templates', 'timetableActivities');
  assert.match(query, /ORDER BY p\.displayOrder, p\.attributeName/);
  assert.deepEqual(parameters, ['cassis_timetableentry_templates', 'timetableActivities']);
  assert.deepEqual(presentations.map(({ attributeName, displayOrder, isVisible, label }) => ({ attributeName, displayOrder, isVisible, label })), [
    { attributeName: 'description', displayOrder: 1, isVisible: true, label: 'Beskrivning' },
    { attributeName: 'objectName', displayOrder: 9, isVisible: false, label: 'Namn' },
  ]);
});