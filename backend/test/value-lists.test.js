const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getAttributeDefinitions, getValueListBindings, validateValueLists, valueListConstraints, valueListElement } = require('../src/value-lists');
const { attributeDefinitions } = require('../src/seed-attribute-definitions');

test('validates configured single and multivalue fields without restricting other fields', async () => {
  const connection = {
    async execute(sql, names) {
      assert.match(sql, /SELECT l.listName, e.value FROM cassis_valuelists/);
      assert.deepEqual(names, ['classes', 'extra']);
      return [[
        { listName: 'classes', code: 'A', value: 'A' },
        { listName: 'classes', code: 'B', value: 'B' },
        { listName: 'extra', code: 'ETT', value: 'ett' },
        { listName: 'extra', code: 'TWO', value: 'två' },
      ]];
    },
  };
  const bindings = { classification: 'classes', extraclass: 'extra' };
  await validateValueLists(connection, { classification: 'A', extraclass: ['ett', 'två'], caseSentence: 'Fritt' }, bindings);
  await validateValueLists(connection, { classification: 'B', extraclass: [], caseSentence: '' }, bindings);
  await assert.rejects(
    validateValueLists(connection, { classification: 'a', extraclass: [], caseSentence: 'Fritt' }, bindings),
    (error) => error.status === 400 && error.message.includes('classes'),
  );
  await assert.rejects(
    validateValueLists(connection, { classification: 'A', extraclass: ['ett', 'gammalt'], caseSentence: 'Fritt' }, bindings),
    (error) => error.status === 400 && error.message.includes('extra'),
  );
});

test('reads value-list bindings and multivalue settings from attribute metadata', async () => {
  const rows = attributeDefinitions.map((definition) => ({
    ...definition,
    valueListName: definition.objectType === 'base_case' && definition.attributeName === 'classification' ? 'classes'
      : definition.objectType === 'base_case' && definition.attributeName === 'extraclass' ? 'extra'
        : definition.objectType === 'base_record' ? 'types'
          : definition.objectType === 'base_document' ? 'documents' : definition.valueListName,
    isMultiValue: definition.isMultiValue ? 1 : 0,
    isRequired: definition.isRequired ? 1 : 0,
  }));
  const connection = { execute: async (sql) => {
    assert.match(sql, /FROM cassis_attribute_definitions/);
    return [rows];
  } };
  const metadata = await getAttributeDefinitions(connection);
  assert.equal(metadata.find((item) => item.objectType === 'base_case' && item.attributeName === 'extraclass').isMultiValue, true);
  assert.equal(metadata.find((item) => item.objectType === 'cassis_field_templates' && item.attributeName === 'processStep').valueListName, 'processStep');
  assert.deepEqual(await getValueListBindings(connection), {
    base_case: { classification: 'classes', extraclass: 'extra' },
    base_record: { recordType: 'types' },
    base_document: { documentType: 'documents' },
    cassis_field_templates: { roleCode: 'fieldRole', processStep: 'processStep' },
    base_field: { fieldRoleCode: 'fieldRole' },
    cassis_timetableentry_templates: {
      roleCode: 'swedenRole', externalCategory: 'externalCategory', timeTableActivityKeyCode: 'timeTableActivity',
      timetableActivityTypeCode: 'timeTableActivityType',
    },
    base_timetableentry: {
      roleCode: 'swedenRole', timeTableActivityKeyCode: 'timeTableActivity',
      timetableActivityTypeCode: 'timeTableActivityType',
    },
    cassis_caseprofile_templates: {
      subtype1Code: 'subtype1', classCode: 'classification', securityClassCode: 'securityClass',
    },
    base_caseprofile: {
      subtype1Code: 'subtype1', classCode: 'classification', securityClassCode: 'securityClass',
    },
    base_activity: { fieldRole: 'fieldRole' },
  });
});

test('limits shared lists from metadata and marks unsupported roles', () => {
  const definitions = attributeDefinitions.map((definition) => ({ ...definition }));
  const classification = definitions.find((definition) => definition.objectType === 'base_case' && definition.attributeName === 'classification');
  const extraclass = definitions.find((definition) => definition.objectType === 'base_case' && definition.attributeName === 'extraclass');
  classification.valueListName = 'shared';
  extraclass.valueListName = 'shared';
  assert.deepEqual(valueListConstraints('shared', definitions), {
    boundFields: ['base_case.classification', 'base_case.extraclass'], maxValueLength: 8,
  });
  assert.equal(valueListConstraints('unused', definitions).maxValueLength, 255);
  assert.deepEqual(valueListConstraints('swedenRole', definitions), {
    boundFields: ['cassis_timetableentry_templates.roleCode', 'base_timetableentry.roleCode'], maxValueLength: 128,
  });
  assert.deepEqual(valueListConstraints('securityClass', definitions), {
    boundFields: ['cassis_caseprofile_templates.securityClassCode', 'base_caseprofile.securityClassCode'], maxValueLength: 128,
  });
  assert.deepEqual(valueListConstraints('fieldRole', definitions), {
    boundFields: ['cassis_field_templates.roleCode', 'base_field.fieldRoleCode', 'base_activity.fieldRole'],
    maxValueLength: 128,
  });
  assert.equal(valueListElement('1', 'ADMIN', 'admin', 'userRole').supported, true);
  assert.equal(valueListElement('2', 'NEW', 'Ny roll', 'userRole').supported, false);
  assert.equal(valueListElement('3', 'NEW', 'Ny roll', 'other').supported, true);
});
