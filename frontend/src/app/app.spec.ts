import { TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { App } from './app';

const audit = {
  created: '2026-01-02 12:00:00',
  createdBy: 'anna',
  lastUpdated: '2026-01-03 12:00:00',
  lastUpdatedBy: 'anna',
};
const testCase = {
  ...audit, objectId: 'case-1', objectType: 'base_case',
  diaryNumber: 'D-1', caseSentence: 'Ärenderubrik', classification: 'ABC', extraclass: ['ett'],
};
const records = [
  { ...audit, objectId: 'record-1', objectType: 'base_record', caseId: 'case-1', name: 'Handling ett', description: 'Beskrivning', recordType: 'Brev' },
  { ...audit, objectId: 'record-2', objectType: 'base_record', caseId: 'case-1', name: 'Handling två', description: 'Andra', recordType: 'Bilaga' },
];
const allPermissions = ['read', 'case:create', 'record:create', 'case:update', 'record:update',
  'case:delete', 'record:delete', 'relation:manage', 'user:create', 'value-list:manage', 'timetable:manage', 'group:manage', 'field-template:manage'];
const supportedRoles = ['admin', 'API', 'Koordinator', 'Handläggare', 'Beslutsfattare', 'Läsbehörig'];

describe('App', () => {
  afterEach(() => {
    sessionStorage.clear();
    document.title = 'Cassis';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('shows the login form', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent).toContain('Logga in');
    const heading = (fixture.nativeElement as HTMLElement).querySelector('h1')!;
    expect(heading.getAttribute('aria-label')).toBe('Cassis');
    expect(heading.querySelector('img')?.getAttribute('src')).toBe('cassis.svg');
    const layout = (fixture.nativeElement as HTMLElement).querySelector('.page-layout')!;
    expect([...layout.children].map((element) => element.tagName)).toEqual(['MAIN']);
  });

  it('shows an error when login fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 401, json: async () => ({ error: 'Invalid username or password' }),
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector('form')?.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Invalid username or password');
    });
  });

  async function workspace(blankNames = false, singleRecord = false, initialRecords = records,
    valueListEntries: { listName: string; code: string; value: string }[] = [],
    bindings = {
      base_case: { classification: 'classification', extraclass: 'extraClass' },
      base_record: { recordType: 'recordType' },
      base_document: { documentType: 'documentType' },
    }, permissions = allPermissions, extraCases: typeof testCase[] = [],
    initialRelations = [
      { id: 'record-1', sourceId: 'case-1', targetId: 'record-1', objectTypes: 'base_case-base_record', relationType: 'parent-child', automatic: true },
      { id: 'relation-1', sourceId: 'case-1', targetId: 'record-2', objectTypes: 'base_case-base_record', relationType: 'related', automatic: false },
    ], conversationCaseId = '', initialConversationPosts: { id: string; caseId: string; authorName: string; body: string; created: string; updated: string; isOwn: boolean }[] = [],
    currentRoles = ['admin'], webPermissions: string[] = permissions) {
    const originalUrl = window.location.href;
    if (conversationCaseId) {
      const launchUrl = new URL(originalUrl);
      launchUrl.searchParams.set('conversation', '1');
      launchUrl.searchParams.set('caseId', conversationCaseId);
      window.history.replaceState({}, '', launchUrl.toString());
    }
    sessionStorage.setItem('cassisToken', 'test-token');
    sessionStorage.setItem('cassisUsername', 'test');
    let currentRecords = initialRecords.slice(0, singleRecord ? 1 : undefined).map((record) => ({ ...record }));
    let currentCase = { ...testCase };
    const timetables = [{ objectId: 'timetable-1', object_name: 'Befintlig', description: 'Beskrivning', owner: 'test', fromDate: '2026-01-01', toDate: '2026-12-31', isSubtemplate: false, dataSteward: 'Anna Admin', dataResponsible: 'Ansvarig' }];
    const timetableEntries: Record<string, unknown>[] = [];
    const documents: { objectId: string; recordId: string; name: string; documentType: string; filetype: string; filesize: number; filename: string; originalFilename: string | null }[] = [];
    const conversationPosts = initialConversationPosts.map((post) => ({ ...post }));
    let users = [
      { id: 'user-1', username: 'test', fullName: 'Test Admin', roles: ['admin'] },
      { id: 'user-2', username: 'anna', fullName: 'Anna Andersson', roles: ['Handläggare'] },
    ];
    const groups: { objectId: string; name: string; administratorId: string; administratorUsername: string; administratorFullName: string; description: string }[] = [];
    const groupMembers: Record<string, typeof users> = {};
    const roleObjects = supportedRoles.map((objectName, index) => ({
      objectId: `role-${index}`, objectName, description: '', administratorId: null, administratorUsername: '', administratorFullName: '', supported: true,
    }));
    roleObjects.push({ objectId: 'role-new', objectName: 'Ny roll', description: '', administratorId: null, administratorUsername: '', administratorFullName: '', supported: false });
    let definitions = [
      { objectId: 'list-classification', listName: 'classification', listDescription: '', boundFields: ['base_case.classification'], maxValueLength: 8, values: [] as { objectId: string; code: string; value: string; supported: boolean }[] },
      { objectId: 'list-role', listName: 'userRole', listDescription: 'Användarroller', boundFields: [] as string[], maxValueLength: 255,
        values: supportedRoles.map((value, index) => ({ objectId: `role-${index}`, code: value, value, supported: true })) },
    ];
    const attributeMetadata = [
      { objectType: 'base_case', attributeName: 'classification', label: 'Klassificering', dataType: 'valueList', storageTable: 'base_case', storageColumn: 'classification', valueListName: 'classification', isMultiValue: false, isRequired: true, minLength: 1, maxLength: 8, minimumValue: null, maximumValue: null, validationPattern: null, validationMessage: null, helpText: null },
      { objectType: 'base_case', attributeName: 'extraclass', label: 'Extraklass', dataType: 'valueList', storageTable: 'case_extraclass', storageColumn: 'value', valueListName: 'extraClass', isMultiValue: true, isRequired: false, minLength: null, maxLength: 50, minimumValue: null, maximumValue: null, validationPattern: null, validationMessage: null, helpText: null },
      { objectType: 'cassis_field_templates', attributeName: 'roleCode', label: 'Områdesroll', dataType: 'valueList', storageTable: 'cassis_field_templates', storageColumn: 'roleCode', valueListName: 'fieldRole', isMultiValue: false, isRequired: true, minLength: 1, maxLength: 128, minimumValue: null, maximumValue: null, validationPattern: null, validationMessage: null, helpText: null },
      { objectType: 'cassis_field_templates', attributeName: 'processStep', label: 'Processteg', dataType: 'valueList', storageTable: 'cassis_field_templates', storageColumn: 'processStep', valueListName: 'processStep', isMultiValue: false, isRequired: true, minLength: 1, maxLength: 64, minimumValue: null, maximumValue: null, validationPattern: null, validationMessage: null, helpText: null },
      { objectType: 'cassis_field_templates', attributeName: 'roleCode', label: 'Områdesroll', dataType: 'valueList', storageTable: 'cassis_field_templates', storageColumn: 'roleCode', valueListName: 'fieldRole', isMultiValue: false, isRequired: true, minLength: 1, maxLength: 128, minimumValue: null, maximumValue: null, validationPattern: null, validationMessage: null, helpText: null },
    ];
    let relations = initialRelations.map((relation) => ({ ...relation }));
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === '/api/timetable-stewards') return { ok: true, status: 200, json: async () => ['Anna Admin'] };
      if (url === '/api/groups/users') return { ok: true, status: 200, json: async () => structuredClone(users) };
      if (url === '/api/groups') {
        if (options?.method === 'POST') {
          const body = JSON.parse(String(options.body));
          const admin = users.find((user) => user.id === body.administratorId)!;
          const group = { objectId: `group-${groups.length + 1}`, ...body, administratorUsername: admin.username, administratorFullName: admin.fullName };
          groups.push(group);
          groupMembers[group.objectId] = [];
          return { ok: true, status: 201, json: async () => structuredClone(group) };
        }
        return { ok: true, status: 200, json: async () => structuredClone(groups) };
      }
      const groupRoute = /^\/api\/groups\/([^/]+)(?:\/members(?:\/([^/]+))?)?$/.exec(url);
      if (groupRoute) {
        const group = groups.find((item) => item.objectId === groupRoute[1])!;
        if (url.endsWith('/members')) {
          if (options?.method === 'POST') {
            const userId = JSON.parse(String(options.body)).userId;
            const member = users.find((user) => user.id === userId)!;
            groupMembers[group.objectId].push(member);
            return { ok: true, status: 201, json: async () => structuredClone(member) };
          }
          return { ok: true, status: 200, json: async () => structuredClone(groupMembers[group.objectId]) };
        }
        if (groupRoute[2] && options?.method === 'DELETE') {
          groupMembers[group.objectId] = groupMembers[group.objectId].filter((member) => member.id !== groupRoute[2]);
          return { ok: true, status: 204 };
        }
        if (!groupRoute[2] && options?.method === 'DELETE') {
          groups.splice(groups.findIndex((item) => item.objectId === group.objectId), 1);
          delete groupMembers[group.objectId];
          return { ok: true, status: 204 };
        }
        if (options?.method === 'PUT') {
          const body = JSON.parse(String(options.body));
          const admin = users.find((user) => user.id === body.administratorId)!;
          Object.assign(group, body, { administratorUsername: admin.username, administratorFullName: admin.fullName });
          return { ok: true, status: 200, json: async () => structuredClone(group) };
        }
      }
      if (url === '/api/timetables') {
        if (options?.method === 'POST') {
          const body = JSON.parse(String(options.body));
          const timetable = { objectId: 'timetable-2', ...body, toDate: body.toDate || null };
          timetables.push(timetable);
          return { ok: true, status: 201, json: async () => ({ ...timetable }) };
        }
        return { ok: true, status: 200, json: async () => structuredClone(timetables) };
      }
      const timetableRoute = /^\/api\/timetables\/([^/]+)(\/entries(?:\/([^/]+))?)?$/.exec(url);
      if (timetableRoute) {
        const timetable = timetables.find((item) => item.objectId === timetableRoute[1])!;
        if (!timetableRoute[2] && options?.method === 'DELETE') {
          timetables.splice(timetables.findIndex((item) => item.objectId === timetable.objectId), 1);
          return { ok: true, status: 204 };
        }
        if (timetableRoute[2]) {
          if (timetableRoute[3] && options?.method === 'PUT') {
            const entry = timetableEntries.find((item) => item['objectId'] === timetableRoute[3] && item['timetableId'] === timetable.objectId)!;
            Object.assign(entry, JSON.parse(String(options.body)));
            return { ok: true, status: 200, json: async () => structuredClone(entry) };
          }
          if (options?.method === 'POST') {
            const entry = { objectId: `activity-${timetableEntries.length + 1}`, ...JSON.parse(String(options.body)), timetableId: timetable.objectId, timeTableName: timetable.object_name };
            timetableEntries.push(entry);
            return { ok: true, status: 201, json: async () => structuredClone(entry) };
          }
          return { ok: true, status: 200, json: async () => structuredClone(timetableEntries.filter((entry) => entry['timetableId'] === timetable.objectId)) };
        }
        if (options?.method === 'PUT') {
          const body = JSON.parse(String(options.body));
          Object.assign(timetable, body, { toDate: body.toDate || null });
          timetableEntries.filter((entry) => entry['timetableId'] === timetable.objectId).forEach((entry) => { entry['timeTableName'] = timetable.object_name; });
          return { ok: true, status: 200, json: async () => structuredClone(timetable) };
        }
      }
      const conversation = /^\/api\/cases\/([^/]+)\/conversation(?:\/([^/]+))?$/.exec(url);
      if (conversation) {
        const caseId = conversation[1];
        if (options?.method === 'POST') {
          const body = JSON.parse(String(options.body)).body;
          const post = { id: `post-${conversationPosts.length + 1}`, caseId, authorName: 'test',
            body, created: audit.created, updated: audit.created, isOwn: true };
          conversationPosts.push(post);
          return { ok: true, status: 201, json: async () => ({ ...post }) };
        }
        if (options?.method === 'PUT') {
          const post = conversationPosts.find((item) => item.caseId === caseId && item.id === conversation[2])!;
          post.body = JSON.parse(String(options.body)).body;
          return { ok: true, status: 200, json: async () => ({ ...post }) };
        }
        return { ok: true, status: 200, json: async () => conversationPosts.filter((post) => post.caseId === caseId).map((post) => ({ ...post })) };
      }
      if (url === '/api/documents') return { ok: true, status: 200, json: async () => [...documents] };
      if (url === '/api/records/record-1/documents' && options?.method === 'POST') {
        const body = options.body as FormData;
        const file = body.get('file') as File;
        const document = { objectId: 'document-1', recordId: 'record-1', name: String(body.get('name')),
          documentType: String(body.get('documentType')), filetype: 'pdf', filesize: file.size, filename: 'document-1.pdf', originalFilename: file.name };
        documents.push(document);
        return { ok: true, status: 201, json: async () => document };
      }
      if (url === '/api/documents/document-1' && options?.method === 'PUT') {
        const changes = JSON.parse(String(options.body));
        Object.assign(documents[0], changes);
        return { ok: true, status: 200, json: async () => ({ objectId: 'document-1', name: changes.name }) };
      }
      if (url === '/api/documents/document-1' && options?.method === 'DELETE') {
        documents.splice(0, 1);
        return { ok: true, status: 204 };
      }
      if (url === '/api/documents/document-1/content') {
        return { ok: true, status: 200, blob: async () => new Blob(['innehåll'], { type: 'application/pdf' }) };
      }
      if (url === '/api/value-list-definitions' && options?.method === 'POST') {
        const body = JSON.parse(String(options.body));
        const list = { objectId: 'new-list', listName: body.listName.trim(), listDescription: body.listDescription,
          boundFields: [], maxValueLength: 255, values: [] };
        definitions.push(list);
        return { ok: true, status: 201, json: async () => structuredClone(list) };
      }
      if (url === '/api/value-list-definitions') {
        return { ok: true, status: 200, json: async () => structuredClone(definitions) };
      }
      if (url.startsWith('/api/value-list-definitions/') && options?.method === 'DELETE') {
        const objectId = url.split('/').pop()!;
        definitions = definitions.filter((list) => list.objectId !== objectId);
        return { ok: true, status: 204 };
      }
      if (url.startsWith('/api/value-list-definitions/') && options?.method === 'PUT') {
        const objectId = url.split('/').pop()!;
        const body = JSON.parse(String(options.body));
        definitions = definitions.map((list) => list.objectId === objectId ? { ...list, listDescription: body.listDescription } : list);
        return { ok: true, status: 200, json: async () => ({ objectId, listDescription: body.listDescription }) };
      }
      if (url.startsWith('/api/value-list-definitions/') && url.endsWith('/values') && options?.method === 'POST') {
        const list = definitions.find((item) => url === `/api/value-list-definitions/${item.objectId}/values`)!;
        const body = JSON.parse(String(options.body));
        const value = { objectId: `value-${list.values.length}`, code: body.code, value: body.value,
          supported: list.listName !== 'userRole' || supportedRoles.includes(body.value) };
        list.values.push(value);
        return { ok: true, status: 201, json: async () => value };
      }
      if (url === '/api/relations' && (!options?.method || options.method === 'GET')) {
        return { ok: true, status: 200, json: async () => relations };
      }
      if (url === '/api/relations' && options?.method === 'POST') {
        const body = JSON.parse(String(options.body));
        const relation = { ...body, id: 'relation-2', objectTypes: 'base_record-base_case', automatic: false };
        relations.push(relation);
        return { ok: true, status: 201, json: async () => relation };
      }
      if (url.startsWith('/api/relations/') && options?.method === 'PUT') {
        const body = JSON.parse(String(options.body));
        const relation = { ...body, id: url.split('/').pop()!, objectTypes: 'base_record-base_case', automatic: false };
        relations = relations.map((entry) => entry.id === relation.id ? relation : entry);
        return { ok: true, status: 200, json: async () => relation };
      }
      if (url.startsWith('/api/relations/') && options?.method === 'DELETE') {
        relations = relations.filter((entry) => `/api/relations/${entry.id}` !== url);
        return { ok: true, status: 204 };
      }
      if (url === '/api/roles') {
        return { ok: true, status: 200, json: async () => roleObjects };
      }
      if (url === '/api/users' && options?.method === 'POST') {
        const body = JSON.parse(String(options.body));
        const user = { id: 'user-3', username: body.username, fullName: body.fullName, roles: body.roles };
        users.push(user);
        return { ok: true, status: 201, json: async () => user };
      }
      if (url === '/api/users') {
        return { ok: true, status: 200, json: async () => users };
      }
      if (url.startsWith('/api/users/') && options?.method === 'PUT') {
        const body = JSON.parse(String(options.body));
        const user = { id: url.split('/').pop()!, username: body.username, fullName: body.fullName, roles: body.roles };
        users = users.map((entry) => entry.id === user.id ? user : entry);
        return { ok: true, status: 200, json: async () => user };
      }
      if (url.startsWith('/api/users/') && options?.method === 'DELETE') {
        users = users.filter((entry) => `/api/users/${entry.id}` !== url);
        return { ok: true, status: 204 };
      }
      if (url === '/api/cases/case-1' && options?.method === 'PUT') {
        currentCase = { ...currentCase, ...JSON.parse(String(options.body)) };
        return { ok: true, status: 200, json: async () => currentCase };
      }
      if (url.startsWith('/api/records/') && options?.method === 'DELETE') {
        currentRecords = currentRecords.filter((record) => `/api/records/${record.objectId}` !== url);
        return { ok: true, status: 204 };
      }
      if (url === '/api/records/record-1' && options?.method === 'PUT') {
        const changes: { name: string; caseId: string; description: string; recordType: string } = JSON.parse(String(options.body));
        currentRecords = currentRecords.map((record) => record.objectId === 'record-1' ? { ...record, ...changes } : record);
        return { ok: true, status: 200, json: async () => currentRecords.find((record) => record.objectId === 'record-1') };
      }
      return {
        ok: true,
        status: 200,
        json: async () => url.startsWith('/api/search?')
          ? url === '/api/search?q=avtal.pdf'
            ? documents.filter((document) => document.originalFilename === 'avtal.pdf').map((document) => ({
                ...document, ...audit, objectType: 'base_document', diaryNumber: null, caseSentence: null, recordType: null,
              }))
            : [
              { objectId: 'case-1', objectType: 'base_case', label: 'D-1', diaryNumber: blankNames ? '' : 'D-1', caseSentence: 'Ärenderubrik', name: null, recordType: null, ...audit },
              { objectId: 'record-2', objectType: 'base_record', label: 'Handling två', diaryNumber: null, caseSentence: null, name: blankNames ? '' : 'Handling två', recordType: 'Bilaga', ...audit },
            ]
          : url.endsWith('/value-lists') ? [...valueListEntries,
            ...definitions.flatMap((list) => list.values.map((entry) => ({ listName: list.listName, code: entry.code, value: entry.value })))]
            : url.endsWith('/value-list-bindings') ? { ...bindings, cassis_timetableentry_templates: { roleCode: 'swedenRole', externalCategory: 'externalCategory', timeTableActivityKeyCode: 'timeTableActivity', timetableActivityTypeCode: 'timeTableActivityType' } }
            : url.endsWith('/attribute-definitions') ? attributeMetadata
            : url.endsWith('/me') ? { username: 'test', roles: currentRoles, permissions, webPermissions, supportedUserRoles: supportedRoles }
            : url.endsWith('/cases') ? [currentCase, ...extraCases]
            : url.endsWith('/records') ? currentRecords
              : [],
      };
    }));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('#search-title')).not.toBeNull();
    });
    const input = element.querySelector<HTMLInputElement>('#search-query')!;
    input.value = 'test';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector('.search-form')?.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('.search-panel tbody tr')).toHaveLength(2);
    });
    if (conversationCaseId) {
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(element.querySelector<HTMLElement>('.conversation')?.hidden).toBe(false);
        expect(element.querySelector('.conversation')?.textContent).not.toContain('Välj ett ärende');
      });
      window.history.replaceState({}, '', originalUrl);
    }
    return { fixture, element, conversationPosts };
  }

  async function conversationWorkspace(options: {
    permissions?: string[];
    extraCases?: typeof testCase[];
    initialRecords?: typeof records;
    posts?: { id: string; caseId: string; authorName: string; body: string; created: string; updated: string; isOwn: boolean }[];
  } = {}) {
    return workspace(false, false, options.initialRecords || records, [], undefined, options.permissions || allPermissions,
      options.extraCases || [], undefined, 'case-1', options.posts || []);
  }

  it('creates and edits its own conversation posts and refreshes other posts', async () => {
    const { fixture, element, conversationPosts } = await conversationWorkspace();
    const conversation = element.querySelector<HTMLElement>('.conversation')!;
    expect(document.title).toBe('Konversation D-1');
    expect(conversation.hidden).toBe(false);
    expect(element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')?.hidden).toBe(true);
    expect(element.querySelector<HTMLElement>('section[aria-labelledby="record-title"]')?.hidden).toBe(true);
    expect(conversation.textContent).toContain('Skapa konversation');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(conversation.textContent).toContain('Skapa konversation');
    });
    [...conversation.querySelectorAll('button')].find((button) => button.textContent?.includes('Skapa konversation'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const textarea = conversation.querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = 'Första inlägget';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    conversation.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(conversation.querySelector('.conversation-text')?.textContent).toContain('Första inlägget');
      expect(conversation.textContent).toContain('Nytt inlägg');
    });
    expect(conversation.querySelector('.conversation-post-header')?.textContent).toContain('test');
    expect(conversation.querySelector('time')?.textContent).toMatch(/2026-01-02 \d\d:\d\d/);
    conversation.querySelector<HTMLButtonElement>('.conversation-post button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const edit = conversation.querySelector<HTMLTextAreaElement>('textarea')!;
    edit.value = 'Ändrat inlägg';
    edit.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    conversation.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(conversation.querySelector('.conversation-text')?.textContent).toContain('Ändrat inlägg');
    });
    conversationPosts.push({ id: 'other-post', caseId: 'case-1', authorName: 'anna', body: 'Svar från annan',
      created: audit.created, updated: audit.created, isOwn: false });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(conversation.textContent).toContain('Svar från annan');
    }, { timeout: 12000 });
    const otherPost = [...conversation.querySelectorAll('.conversation-post')].find((post) => post.textContent?.includes('Svar från annan'))!;
    expect(otherPost.querySelector('button')).toBeNull();
  }, 15000);

  it('opens the selected case conversation in a new browser tab', async () => {
    const { fixture, element } = await workspace();
    element.querySelector<HTMLTableRowElement>('.result-link')!.click();
    fixture.detectChanges();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    [...element.querySelectorAll<HTMLButtonElement>('.main-menu > button')]
      .find((button) => button.textContent?.trim() === 'Ärendekonversation')!.click();
    expect(open).toHaveBeenCalledTimes(1);
    const url = new URL(open.mock.calls[0][0] as string);
    expect(url.searchParams.get('conversation')).toBe('1');
    expect(url.searchParams.get('caseId')).toBe('case-1');
    expect(element.querySelector<HTMLElement>('.conversation')?.hidden).toBe(true);
  });

  it('allows read-only users to see posts but not write', async () => {
    const { fixture, element } = await conversationWorkspace({ permissions: ['read'], posts: [
      { id: 'other-post', caseId: 'case-1', authorName: 'anna', body: 'Meddelande', created: audit.created, updated: audit.created, isOwn: false },
    ] });
    const sidebar = element.querySelector<HTMLElement>('.conversation')!;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(sidebar.textContent).toContain('Meddelande');
    });
    expect(sidebar.querySelector('button')).toBeNull();
    expect(sidebar.querySelector('textarea')).toBeNull();
  });

  it('keeps unsent drafts separate when switching cases', async () => {
    const otherCase = { ...testCase, objectId: 'case-2', diaryNumber: 'D-2', caseSentence: 'Annat ärende' };
    const otherRecords = [records[0], { ...records[1], caseId: 'case-2' }];
    const { fixture, element } = await conversationWorkspace({ extraCases: [otherCase], initialRecords: otherRecords, posts: [
      { id: 'case-1-post', caseId: 'case-1', authorName: 'anna', body: 'Endast första ärendet', created: audit.created, updated: audit.created, isOwn: false },
    ] });
    const sidebar = element.querySelector<HTMLElement>('.conversation')!;
    const links = [...element.querySelectorAll<HTMLButtonElement>('.result-link')];
    links[0].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(sidebar.textContent).toContain('Endast första ärendet');
    });
    [...sidebar.querySelectorAll('button')].find((button) => button.textContent?.includes('Nytt inlägg'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const textarea = sidebar.querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = 'Utkast för första ärendet';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    links[1].click();
    fixture.detectChanges();
    expect(sidebar.textContent).not.toContain('Endast första ärendet');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(sidebar.textContent).toContain('Skapa konversation');
    });
    expect(sidebar.querySelector('textarea')).toBeNull();
    links[0].click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(sidebar.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe('Utkast för första ärendet');
      expect(sidebar.textContent).toContain('Endast första ärendet');
    });
  });

  it('imports a document for the open record and shows its metadata', async () => {
    const { fixture, element } = await workspace(false, true, records, [{ listName: 'documentType', code: 'AVTAL', value: 'Avtal' }]);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const section = element.querySelector<HTMLElement>('.record-content')!;
    expect(section.textContent).toContain('Dokument i handlingen');
    expect(section.textContent).toContain('Inga dokument har importerats');
    expect(section.querySelector('.empty-cell')?.getAttribute('colspan')).toBe('5');
    expect(section.querySelector('thead')?.textContent).not.toContain('Filnamn');
    const searchInput = element.querySelector<HTMLInputElement>('#search-query')!;
    searchInput.value = 'avtal.pdf';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector<HTMLFormElement>('.search-form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.search-panel tbody')?.textContent).toContain('Inga träffar');
      expect(element.querySelector<HTMLButtonElement>('.search-form button')?.disabled).toBe(false);
    });
    [...section.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Importera dokument')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const file = new File(['innehåll'], 'avtal.pdf', { type: 'application/pdf' });
    const input = section.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    const name = section.querySelector<HTMLInputElement>('input[name="documentName"]')!;
    name.value = 'Mitt avtal';
    name.dispatchEvent(new Event('input'));
    const type = section.querySelector<HTMLSelectElement>('select[name="documentType"]')!;
    type.value = 'Avtal';
    type.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    section.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(section.textContent).toContain('Mitt avtal');
      expect(section.textContent).not.toContain('document-1.pdf');
      expect(section.querySelector('form')).toBeNull();
      expect(element.querySelector('.search-panel tbody')?.textContent).toContain('base_document');
      expect(element.querySelector('.search-panel tbody')?.textContent).toContain('avtal.pdf');
    });
    const call = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/records/record-1/documents')!;
    expect(call[1]?.headers).toEqual({ Authorization: 'Bearer test-token' });
    expect((call[1]?.body as FormData).get('documentType')).toBe('Avtal');

    element.querySelector<HTMLButtonElement>('.record-toggle')!.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('.record-toggle')?.getAttribute('aria-expanded')).toBe('false');
    element.querySelector<HTMLButtonElement>('.search-panel .result-link')!.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('.record-toggle')?.getAttribute('aria-expanded')).toBe('true');

    const row = section.querySelector<HTMLTableRowElement>('.document-section table tbody tr')!;
    const openMenu = () => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 100 });
      row.dispatchEvent(event);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(true);
    };
    openMenu();
    expect([...section.querySelectorAll('[role="menuitem"]')].map((button) => button.textContent?.trim()))
      .toEqual(['Redigera metadata', 'Öppna dokument', 'Ladda ned dokument', 'Ta bort']);
    let submittedAction = '';
    let submittedToken = '';
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      submittedAction = this.action;
      submittedToken = this.querySelector<HTMLInputElement>('input[name="token"]')!.value;
    });
    [...section.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((button) => button.textContent?.trim() === 'Öppna dokument')!.click();
    expect(submittedAction).toContain('/api/documents/document-1/open');
    expect(submittedToken).toBe('test-token');

    openMenu();
    vi.stubGlobal('URL', { createObjectURL: vi.fn().mockReturnValue('blob:test'), revokeObjectURL: vi.fn() });
    let downloadName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });
    [...section.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((button) => button.textContent?.trim() === 'Ladda ned dokument')!.click();
    await vi.waitFor(() => expect(downloadName).toBe('avtal.pdf'));

    openMenu();
    [...section.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((button) => button.textContent?.trim() === 'Redigera metadata')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const displayName = section.querySelector<HTMLInputElement>('input[name="editingDocumentName"]')!;
    displayName.value = 'Nytt namn';
    displayName.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    section.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(row.textContent).toContain('Nytt namn');
      expect(section.querySelector<HTMLButtonElement>('.document-menu-trigger')?.disabled).toBe(false);
      expect(element.querySelector('.search-panel tbody')?.textContent).toContain('Nytt namn');
    });
    const edit = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/documents/document-1' && options?.method === 'PUT')!;
    expect(JSON.parse(String(edit[1]?.body))).toEqual({ name: 'Nytt namn' });

    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    openMenu();
    [...section.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((button) => button.textContent?.trim() === 'Ta bort')!.click();
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/documents/document-1' && options?.method === 'DELETE')).toBe(false);
    openMenu();
    [...section.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((button) => button.textContent?.trim() === 'Ta bort')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(section.textContent).toContain('Inga dokument har importerats');
      expect(element.querySelector('.search-panel tbody')?.textContent).toContain('Inga träffar');
    });
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('imports a file dropped on the document form', async () => {
    const { fixture, element } = await workspace(false, true, records, [{ listName: 'documentType', code: 'AVTAL', value: 'Avtal' }]);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const section = element.querySelector<HTMLElement>('.record-content')!;
    [...section.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Importera dokument')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const zone = section.querySelector<HTMLElement>('.document-dropzone')!;
    const file = new File(['dokument'], 'avtal.PDF');
    const drag = new Event('dragover', { bubbles: true, cancelable: true });
    zone.dispatchEvent(drag);
    fixture.detectChanges();
    expect(drag.defaultPrevented).toBe(true);
    expect(zone.classList.contains('document-dragging')).toBe(true);
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } });
    zone.dispatchEvent(drop);
    fixture.detectChanges();
    expect(drop.defaultPrevented).toBe(true);
    expect(zone.classList.contains('document-dragging')).toBe(false);
    expect(zone.textContent).toContain('avtal.PDF');
    const name = section.querySelector<HTMLInputElement>('input[name="documentName"]')!;
    name.value = 'Avtal';
    name.dispatchEvent(new Event('input'));
    const type = section.querySelector<HTMLSelectElement>('select[name="documentType"]')!;
    type.value = 'Avtal';
    type.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    section.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(section.querySelector('tbody')?.textContent).toContain('Avtal');
      expect(section.querySelector('form')).toBeNull();
    });
    const call = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/records/record-1/documents')!;
    expect(((call[1]?.body as FormData).get('file') as File).name).toBe('avtal.PDF');
  });

  it('rejects invalid dropped files without keeping the previous selection', async () => {
    const { fixture, element } = await workspace(false, true, records, [{ listName: 'documentType', code: 'AVTAL', value: 'Avtal' }]);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const section = element.querySelector<HTMLElement>('.record-content')!;
    [...section.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Importera dokument')!.click();
    fixture.detectChanges();
    const zone = section.querySelector<HTMLElement>('.document-dropzone')!;
    const dropFiles = (files: File[]) => {
      const event = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { files } });
      zone.dispatchEvent(event);
      fixture.detectChanges();
    };
    const valid = new File(['a'], 'avtal.pdf');
    dropFiles([valid]);
    expect(zone.textContent).toContain('avtal.pdf');
    dropFiles([valid, valid]);
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain('en fil');
    expect(zone.querySelector('[role="status"]')).toBeNull();
    dropFiles([new File(['a'], 'skadlig.exe')]);
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain('Filtypen stöds inte');
    const tooLarge = new File(['a'], 'stor.pdf');
    Object.defineProperty(tooLarge, 'size', { value: 25 * 1024 * 1024 + 1 });
    dropFiles([tooLarge]);
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain('högst 25 MiB');
    dropFiles([]);
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain('Välj eller släpp');
    expect(section.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  });

  it('does not offer document import without record update permission', async () => {
    const { fixture, element } = await workspace(false, true, records, [], undefined, ['read']);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.record-content')?.textContent).toContain('Dokument i handlingen');
    expect(element.querySelector('.record-content')?.textContent).not.toContain('Importera dokument');
  });

  function chooseMenu(element: HTMLElement, menu: string, option: string): void {
    const details = [...element.querySelectorAll<HTMLDetailsElement>('.main-menu details')]
      .find((item) => item.querySelector('summary')?.textContent?.trim() === menu)!;
    details.querySelector('summary')!.click();
    const currentLabels: Record<string, string> = {
      'Hantera Användare': 'Användare',
      'Hantera relationer': 'Relationer',
      'Hantera värdelistor': 'Värdelistor',
      'Hantera tidtabeller': 'Tidtabellsmallar',
    };
    const expectedLabel = currentLabels[option] || option;
    const button = [...details.querySelectorAll('button')].find((item) => item.textContent?.trim() === expectedLabel)!;
    button.click();
  }

  it('shows search metadata and opens a record with its case', async () => {
    const { fixture, element } = await workspace();
    expect(element.querySelector('.search-panel thead')?.textContent).toContain('object_typ');
    expect(element.querySelector('.search-panel thead')?.textContent).toContain('createdBy');
    expect(element.querySelector('.search-panel tbody')?.textContent).toContain(audit.created);
    expect(element.querySelector('.search-panel tbody')?.textContent).toContain(audit.createdBy);
    const headings = [...element.querySelectorAll<HTMLElement>('.search-panel thead th')]
      .map((cell) => cell.querySelector('.table-sort')?.textContent?.trim().replace(/\s+[↕↑↓]$/, '') ?? cell.textContent?.trim());
    expect(headings).toEqual(['object_typ', 'created', 'createdBy', 'diary_number', 'CaseSentence', 'name', 'recordType',
      'documentType', 'filetype', 'filesize', 'filename', 'originalFilename']);
    const rows = [...element.querySelectorAll('.search-panel tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim()));
    expect(rows[0].slice(3)).toEqual(['D-1', 'Ärenderubrik', '—', '—', '—', '—', '—', '—', '—']);
    expect(rows[1].slice(3)).toEqual(['—', '—', 'Handling två', 'Bilaga', '—', '—', '—', '—', '—']);
    const nameSort = [...element.querySelectorAll<HTMLButtonElement>('.search-panel .table-sort')]
      .find((button) => button.textContent?.includes('name'))!;
    nameSort.click();
    fixture.detectChanges();
    expect(nameSort.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    nameSort.click();
    fixture.detectChanges();
    expect(nameSort.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    const result = [...element.querySelectorAll<HTMLButtonElement>('.result-link')].find((button) => button.textContent?.includes('Handling två'));
    result?.click();
    fixture.detectChanges();
    expect(element.querySelector('section[aria-labelledby="case-title"] .object-title')?.textContent).toContain('Ärenderubrik');
    const recordButtons = [...element.querySelectorAll<HTMLButtonElement>('.record-toggle')];
    expect(recordButtons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect(recordButtons[1].textContent).toContain('Handling två');
    expect(element.querySelector('section[aria-labelledby="record-title"] .field-list')?.textContent).toContain('recordType');
    expect(element.querySelector('section[aria-labelledby="record-title"] .field-list dd')?.textContent?.trim()).toBe('D-1');
    expect(element.querySelector('section[aria-labelledby="record-title"] input')).toBeNull();
    expect(element.textContent).not.toContain('objectId');
    expect(element.textContent).not.toContain('case-1');
    expect(element.textContent).not.toContain('record-2');
  });

  it('lets the user select objects without a diary number or name', async () => {
    const { fixture, element } = await workspace(true);
    const links = [...element.querySelectorAll<HTMLTableRowElement>('.search-result-row')];
    expect(links.map((row) => row.cells[3].textContent?.trim() === '—'
      ? row.cells[5].textContent?.trim() : row.cells[3].textContent?.trim())).toEqual(['(utan diarienummer)', '(utan namn)']);
    links[0].click();
    fixture.detectChanges();
    expect(element.querySelector('section[aria-labelledby="case-title"] .object-title')?.textContent).toContain('Ärenderubrik');
    links[1].click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.record-toggle')[1].getAttribute('aria-expanded')).toBe('true');
  });

  it('starts records collapsed and allows multiple rows to open and close independently', async () => {
    const { fixture, element } = await workspace();
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    const recordSection = element.querySelector<HTMLElement>('section[aria-labelledby="record-title"]')!;
    const buttons = [...recordSection.querySelectorAll<HTMLButtonElement>('.record-toggle')];
    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'false']);
    buttons[0].click();
    fixture.detectChanges();
    buttons[1].click();
    fixture.detectChanges();
    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['true', 'true']);
    expect(recordSection.querySelectorAll('.record-content:not([hidden]) .field-list')).toHaveLength(2);
    buttons[1].click();
    fixture.detectChanges();
    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['true', 'false']);
    const firstContent = recordSection.querySelector<HTMLElement>('.record-content:not([hidden])')!;
    const edit = [...firstContent.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Ändra');
    edit?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(recordSection.querySelector<HTMLInputElement>('input[name="name"]')?.value).toBe('Handling ett');
    expect(element.querySelector<HTMLTableRowElement>('.search-result-row')?.getAttribute('aria-disabled')).toBe('true');
    const cancel = [...recordSection.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Avbryt');
    cancel?.click();
    fixture.detectChanges();
    expect(recordSection.querySelector('input')).toBeNull();
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(firstContent.textContent).toContain('Beskrivning');
  });

  it('opens a single record when its case is selected but allows it to be closed', async () => {
    const { fixture, element } = await workspace(false, true);
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    const button = element.querySelector<HTMLButtonElement>('.record-toggle')!;
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('.record-content:not([hidden])')).not.toBeNull();
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    element.querySelector('.search-form')?.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLTableRowElement>('.search-result-row')?.getAttribute('aria-disabled')).toBe('false');
    });
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the remaining record after deleting one of two', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));
    const { fixture, element } = await workspace();
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.record-toggle')?.click();
    fixture.detectChanges();
    const remove = element.querySelector<HTMLButtonElement>('.record-content:not([hidden]) .button-danger')!;
    remove.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      const buttons = element.querySelectorAll<HTMLButtonElement>('.record-toggle');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].textContent).toContain('Handling två');
      expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    });
  });

  it('sorts the selected case records by creation time ascending', async () => {
    const unsorted = [
      { ...records[0], name: 'Senare', created: '2026-01-03 08:00:00', createdBy: 'anna' },
      { ...records[1], name: 'Tidig', created: '2025-12-31 23:59:59', createdBy: 'zara' },
      { ...records[0], objectId: 'record-3', name: 'Mellan', created: '2026-01-03 07:59:59' },
      { ...records[0], objectId: 'record-4', name: 'Samma tid', created: '2026-01-03 07:59:59' },
      { ...records[0], objectId: 'record-5', caseId: 'other-case', name: 'Annat ärende', created: '2024-01-01 00:00:00' },
    ];
    const { fixture, element } = await workspace(false, false, unsorted);
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    const names = [...element.querySelectorAll('.record-toggle-name')]
      .map((name) => name.textContent?.trim());
    expect(names).toEqual(['Tidig', 'Mellan', 'Samma tid', 'Senare']);
  });

  it('shows manually linked records once, identifies their owning case and unlinks individual relations', async () => {
    const otherCase = { ...testCase, objectId: 'case-2', diaryNumber: 'D-2', caseSentence: 'Annat ärende' };
    const linked = { ...records[1], objectId: 'linked-1', caseId: 'case-2', name: 'Kopplad handling', created: '2025-01-01' };
    const reversed = { ...records[1], objectId: 'reverse-1', caseId: 'case-2', name: 'Omvänd koppling' };
    const links = [
      { id: 'link-a', sourceId: 'case-1', targetId: 'linked-1', objectTypes: 'base_case-base_record', relationType: 'relaterad', automatic: false },
      { id: 'link-b', sourceId: 'case-1', targetId: 'linked-1', objectTypes: 'base_case-base_record', relationType: 'bilaga', automatic: false },
      { id: 'link-reverse', sourceId: 'reverse-1', targetId: 'case-1', objectTypes: 'base_record-base_case', relationType: 'relaterad', automatic: false },
    ];
    const { fixture, element } = await workspace(false, false, [records[0], linked, reversed], [], undefined,
      allPermissions, [otherCase], links);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const toggles = [...element.querySelectorAll<HTMLButtonElement>('.record-toggle')];
    expect(toggles.map((button) => button.querySelector('.record-toggle-name')?.textContent?.trim()))
      .toEqual(['Kopplad handling', 'Handling ett']);
    toggles[0].click();
    fixture.detectChanges();
    const content = element.querySelector<HTMLElement>('.record-content:not([hidden])')!;
    expect(content.querySelector('.field-list dd')?.textContent?.trim()).toBe('D-2');
    expect([...content.querySelectorAll('button:not(.table-sort)')].map((button) => button.textContent?.trim()))
      .toEqual(['Importera dokument', 'Ändra', 'Ta bort koppling (relaterad)', 'Ta bort koppling (bilaga)']);
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));
    [...content.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.includes('relaterad'))!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('.record-toggle')).toHaveLength(2);
      expect(content.textContent).not.toContain('Ta bort koppling (relaterad)');
    });
    [...content.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.includes('bilaga'))!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      const remaining = element.querySelectorAll<HTMLButtonElement>('.record-toggle');
      expect(remaining).toHaveLength(1);
      expect(remaining[0].textContent).toContain('Handling ett');
      expect(remaining[0].getAttribute('aria-expanded')).toBe('true');
    });
    expect(vi.mocked(fetch).mock.calls.filter(([url, options]) =>
      typeof url === 'string' && url.startsWith('/api/relations/') && options?.method === 'DELETE').map(([url]) => url))
      .toEqual(['/api/relations/link-a', '/api/relations/link-b']);
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => typeof url === 'string' && url.startsWith('/api/records/') && options?.method === 'DELETE')).toBe(false);
  });

  it('shows a single linked record to read-only users without offering unlink or delete', async () => {
    const otherCase = { ...testCase, objectId: 'case-2', diaryNumber: 'D-2' };
    const linked = { ...records[1], caseId: 'case-2' };
    const relations = [
      { id: 'link', sourceId: 'case-1', targetId: linked.objectId, objectTypes: 'base_case-base_record', relationType: '', automatic: false },
    ];
    const { fixture, element } = await workspace(false, false, [linked], [], undefined, ['read'], [otherCase], relations);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('.record-toggle')?.getAttribute('aria-expanded')).toBe('true');
    const content = element.querySelector<HTMLElement>('.record-content:not([hidden])')!;
    expect(content.querySelector('.field-list dd')?.textContent?.trim()).toBe('D-2');
    expect(content.querySelectorAll('button:not(.table-sort)')).toHaveLength(0);
  });

  it('updates the displayed case immediately when an administrator creates a manual link', async () => {
    const otherCase = { ...testCase, objectId: 'case-2', diaryNumber: 'D-2' };
    const linked = { ...records[1], caseId: 'case-2' };
    const { fixture, element } = await workspace(false, false, [records[0], linked], [], undefined,
      allPermissions, [otherCase], []);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.record-toggle')).toHaveLength(1);
    chooseMenu(element, 'Administrera', 'Hantera relationer');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('.admin-split-editor button')?.textContent?.trim()).not.toBe('Ny relation');
    });
    const source = element.querySelector<HTMLSelectElement>('select[name="sourceId"]')!;
    const target = element.querySelector<HTMLSelectElement>('select[name="targetId"]')!;
    source.value = 'case-1';
    source.dispatchEvent(new Event('change'));
    target.value = linked.objectId;
    target.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    element.querySelector<HTMLFormElement>('.relation-form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('.record-toggle')).toHaveLength(2);
      expect(element.querySelector('section[aria-labelledby="record-title"]')?.textContent).toContain('Handling två');
    });
  });

  it('keeps the viewed case when saving an externally linked record', async () => {
    const otherCase = { ...testCase, objectId: 'case-2', diaryNumber: 'D-2' };
    const linked = { ...records[0], caseId: 'case-2' };
    const relations = [
      { id: 'link', sourceId: 'case-1', targetId: linked.objectId, objectTypes: 'base_case-base_record', relationType: 'related', automatic: false },
    ];
    const { fixture, element } = await workspace(false, false, [linked], [], undefined, allPermissions, [otherCase], relations);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const content = element.querySelector<HTMLElement>('.record-content:not([hidden])')!;
    [...content.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Ändra')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const name = content.querySelector<HTMLInputElement>('input[name="name"]')!;
    name.value = 'Uppdaterad';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    content.querySelector('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.record-toggle')?.textContent).toContain('Uppdaterad');
      expect(element.querySelector('.object-title')?.textContent).toContain('Ärenderubrik');
      expect(element.querySelector('.record-content:not([hidden]) .field-list dd')?.textContent?.trim()).toBe('D-2');
    });
  });

  it('shows automatic relations without permitting changes or deletion', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera relationer');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Relationer"] tbody button')).toHaveLength(2);
      expect(element.querySelector<HTMLButtonElement>('[aria-label="Relationer"] tbody button')?.disabled).toBe(false);
    });
    element.querySelector<HTMLButtonElement>('[aria-label="Relationer"] tbody button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.admin-panel')?.textContent).toContain('Automatisk ärende–handling-relation');
    expect(element.querySelector<HTMLSelectElement>('select[name="sourceId"]')?.disabled).toBe(true);
    expect(element.querySelector<HTMLInputElement>('input[name="relationType"]')?.disabled).toBe(true);
    const buttons = [...element.querySelector<HTMLFormElement>('.relation-form')!.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons.every((button) => button.disabled)).toBe(true);
  });

  it('edits and deletes a selected manual relation while protecting drafts', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera relationer');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('[aria-label="Relationer"] tbody button')?.disabled).toBe(false);
    });
    const buttons = [...element.querySelectorAll<HTMLButtonElement>('[aria-label="Relationer"] tbody button')];
    buttons[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const source = element.querySelector<HTMLSelectElement>('select[name="sourceId"]')!;
    const target = element.querySelector<HTMLSelectElement>('select[name="targetId"]')!;
    const type = element.querySelector<HTMLInputElement>('input[name="relationType"]')!;
    expect(type.value).toBe('related');
    source.value = 'record-1';
    source.dispatchEvent(new Event('change'));
    target.value = 'case-1';
    target.dispatchEvent(new Event('change'));
    type.value = 'ändrad';
    type.dispatchEvent(new Event('input'));
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(false));
    buttons[0].click();
    fixture.detectChanges();
    expect(type.value).toBe('ändrad');
    element.querySelector<HTMLFormElement>('.relation-form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      const call = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/relations/relation-1' && options?.method === 'PUT');
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ sourceId: 'record-1', targetId: 'case-1', relationType: 'ändrad' });
      expect(element.querySelector('[aria-label="Relationer"]')?.textContent).toContain('base_record-base_case');
    });
    vi.mocked(confirm).mockReturnValue(true);
    [...element.querySelectorAll<HTMLButtonElement>('.relation-form button')]
      .find((button) => button.textContent?.trim() === 'Ta bort relation')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/relations/relation-1' && options?.method === 'DELETE')).toBe(true);
      expect(element.querySelectorAll('[aria-label="Relationer"] tbody button')).toHaveLength(1);
      expect(element.querySelector('.relation-form [role="status"]')?.textContent).toContain('tagits bort');
    });
  });

  it('creates a relation from the detail form', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera relationer');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('[aria-label="Relationer"] tbody button')?.disabled).toBe(false);
    });
    const relationSearch = element.querySelector<HTMLInputElement>('input[name="relationSearch"]')!;
    relationSearch.value = 'related';
    relationSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-label="Relationer"] tbody tr')).toHaveLength(1);
    expect(element.querySelector('[aria-label="Relationer"] tbody')?.textContent).toContain('related');
    relationSearch.value = '';
    relationSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const source = element.querySelector<HTMLSelectElement>('select[name="sourceId"]')!;
    const target = element.querySelector<HTMLSelectElement>('select[name="targetId"]')!;
    source.value = 'record-1';
    source.dispatchEvent(new Event('change'));
    target.value = 'case-1';
    target.dispatchEvent(new Event('change'));
    const type = element.querySelector<HTMLInputElement>('input[name="relationType"]')!;
    type.value = 'related';
    type.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector<HTMLFormElement>('.relation-form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      const call = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/relations' && options?.method === 'POST');
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ sourceId: 'record-1', targetId: 'case-1', relationType: 'related' });
      expect(element.querySelectorAll('[aria-label="Relationer"] tbody button')).toHaveLength(3);
      expect(type.value).toBe('');
    });
  });

  it('uses database presentations for every administration table view', async () => {
    const { fixture, element } = await workspace();
    const views = [
      { viewKey: 'timetables', objectType: 'cassis_timetables', columns: ['object_name', 'description', 'owner', 'fromDate', 'toDate', 'isSubtemplate', 'dataSteward', 'dataResponsible'], visible: [['description', 'Beskrivning anpassad'], ['object_name', 'Tidtabell anpassad']] },
      { viewKey: 'relations', objectType: 'cassis_relations', columns: ['sourceId', 'targetId', 'objectTypes', 'relationType'], visible: [['relationType', 'Typ anpassad'], ['sourceId', 'Från anpassad']] },
      { viewKey: 'fieldTemplates', objectType: 'cassis_field_templates', columns: ['object_name', 'description', 'processStep', 'isBlockingDistribution', 'roleCode', 'distributionGroupName'], visible: [['roleCode', 'Roll anpassad'], ['object_name', 'Mall anpassad']] },
      { viewKey: 'groups', objectType: 'cassis_groups', columns: ['name', 'administratorFullName', 'description'], visible: [['description', 'Grupptext'], ['name', 'Gruppnamn']] },
      { viewKey: 'groupMembers', objectType: 'cassis_group_members', columns: ['fullName', 'username'], visible: [['username', 'Konto'], ['fullName', 'Medlem']] },
      { viewKey: 'users', objectType: 'cassis_users', columns: ['username', 'fullName'], visible: [['username', 'Konto'], ['fullName', 'Fullständigt namn']] },
      { viewKey: 'valueLists', objectType: 'cassis_valuelists', columns: ['listName', 'listDescription'], visible: [['listDescription', 'Listtext'], ['listName', 'Listnamn']] },
      { viewKey: 'valueListValues', objectType: 'cassis_valuelistelements', columns: ['code', 'value'], visible: [['value', 'Värde först'], ['code', 'Kod']] },
    ];
    const presentations = views.flatMap((view) => view.columns.map((attributeName, index) => {
      const configured = view.visible.find(([key]) => key === attributeName);
      return {
        objectType: view.objectType, attributeName, viewKey: view.viewKey,
        displayOrder: configured ? view.visible.indexOf(configured) + 1 : index + 10,
        isVisible: Boolean(configured), label: attributeName,
        labelOverride: configured?.[1] ?? null,
      };
    }));
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/attribute-presentations?')) {
        const viewKey = new URL(url, 'http://localhost').searchParams.get('viewKey');
        return { ok: true, status: 200, json: async () => presentations.filter((item) => item.viewKey === viewKey) } as Response;
      }
      return originalFetch(input, options);
    });
    const expectHeaders = async (menuOption: string, region: string, expected: string[]) => {
      chooseMenu(element, 'Administrera', menuOption);
      await vi.waitFor(() => {
        fixture.detectChanges();
        const headers = [...element.querySelectorAll<HTMLElement>(`[aria-label="${region}"] thead th`)]
          .map((cell) => (cell.querySelector('button')?.textContent ?? cell.textContent ?? '').replace(/[↕↑↓]/g, '').trim());
        expect(headers).toEqual(expected);
      });
    };

    await expectHeaders('Hantera tidtabeller', 'Tidtabeller', ['Beskrivning anpassad', 'Tidtabell anpassad']);
    await expectHeaders('Hantera relationer', 'Relationer', ['Typ anpassad', 'Från anpassad']);
    await expectHeaders('Områdesmallar', 'Områdesmallar', ['Roll anpassad', 'Mall anpassad']);
    await expectHeaders('Grupper', 'Grupper', ['Grupptext', 'Gruppnamn']);

    const groupName = element.querySelector<HTMLInputElement>('input[name="groupName"]')!;
    const groupAdmin = element.querySelector<HTMLSelectElement>('select[name="groupAdministrator"]')!;
    groupName.value = 'Presentationstest';
    groupName.dispatchEvent(new Event('input'));
    groupAdmin.value = 'user-1';
    groupAdmin.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    groupName.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Grupper"] tbody')?.textContent).toContain('Presentationstest');
    });
    element.querySelector<HTMLTableRowElement>('[aria-label="Öppna grupp Presentationstest"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent?.trim() === 'Medlemmar')!.click();
    fixture.detectChanges();
    await expectHeaders('Grupper', 'Gruppmedlemmar', ['Konto', 'Medlem', 'Åtgärd']);

    await expectHeaders('Hantera Användare', 'Användare', ['Konto', 'Fullständigt namn', 'Åtgärd']);
    await expectHeaders('Hantera värdelistor', 'Värdelistor', ['Listtext', 'Listnamn']);
    const listButton = element.querySelector<HTMLButtonElement>('[aria-label="Värdelistor"] tbody button')!;
    listButton.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect([...element.querySelectorAll<HTMLElement>('.value-list-table thead th')]
      .map((cell) => cell.textContent?.replace(/[↕↑↓]/g, '').trim())).toEqual(['Värde först', 'Kod']);
  });

  it('lists, creates and sorts timetables', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera tidtabeller');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabeller"] tbody')?.textContent).toContain('Befintlig');
    });
    const timetableSearch = element.querySelector<HTMLInputElement>('input[name="timetableSearch"]')!;
    timetableSearch.value = 'Befintlig';
    timetableSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-label="Tidtabeller"] tbody tr')).toHaveLength(1);
    expect(element.querySelector('[aria-label="Tidtabeller"] tbody')?.textContent).toContain('Befintlig');
    timetableSearch.value = '';
    timetableSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    const values: Record<string, string> = {
      timetableName: 'Annan', timetableDescription: 'Ny', timetableOwner: 'test',
      timetableFromDate: '2026-03-01',
    };
    for (const [name, value] of Object.entries(values)) {
      const input = element.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const steward = element.querySelector<HTMLSelectElement>('select[name="timetableDataSteward"]')!;
    steward.value = 'Anna Admin';
    steward.dispatchEvent(new Event('change'));
    const subtemplate = element.querySelector<HTMLInputElement>('input[name="timetableIsSubtemplate"]')!;
    subtemplate.checked = true;
    subtemplate.dispatchEvent(new Event('change'));
    const responsible = element.querySelector<HTMLInputElement>('input[name="timetableDataResponsible"]')!;
    responsible.value = 'David';
    responsible.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const form = element.querySelector<HTMLInputElement>('input[name="timetableName"]')!.form!;
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
    const endDate = form.querySelector<HTMLInputElement>('input[name="timetableToDate"]')!;
    expect(endDate.required).toBe(false);
    endDate.value = '2026-02-01';
    endDate.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    endDate.value = '';
    endDate.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabeller"] tbody')?.textContent).toContain('Annan');
    });
    const request = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/timetables' && options?.method === 'POST');
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({ object_name: 'Annan', description: 'Ny', owner: 'test', fromDate: '2026-03-01', toDate: '', isSubtemplate: true, dataSteward: 'Anna Admin', dataResponsible: 'David' });
    const createdRow = [...element.querySelectorAll<HTMLTableRowElement>('[aria-label="Tidtabeller"] tbody tr')]
      .find((row) => row.cells[0].textContent?.trim() === 'Annan')!;
    expect(createdRow.cells[4].textContent?.trim()).toBe('—');
    element.querySelector<HTMLButtonElement>('[aria-label="Tidtabeller"] th button')!.click();
    fixture.detectChanges();
    expect([...element.querySelectorAll('[aria-label="Tidtabeller"] tbody tr')].map((row) => row.querySelector('td')?.textContent?.trim())).toEqual(['Annan', 'Befintlig']);
    expect(element.querySelector('[aria-label="Tidtabeller"] th')?.getAttribute('aria-sort')).toBe('ascending');
    element.querySelector<HTMLTableRowElement>('[aria-label="Öppna tidtabell Annan"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const deleteTimetableButton = [...element.querySelectorAll<HTMLButtonElement>('.admin-split-editor button')]
      .find((button) => button.textContent?.trim() === 'Ta bort tidtabell')!;
    const confirmTimetableDelete = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    deleteTimetableButton.click();
    expect(confirmTimetableDelete).toHaveBeenCalledWith('Ta bort tidtabellen Annan?');
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/timetables/timetable-2' && options?.method === 'DELETE')).toBe(false);
    deleteTimetableButton.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabeller"] tbody')?.textContent).not.toContain('Annan');
    });
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/timetables/timetable-2' && options?.method === 'DELETE')).toBe(true);
    confirmTimetableDelete.mockRestore();
  });

  it('creates groups, keeps their names fixed and manages properties and members', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Grupper');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect([...element.querySelectorAll<HTMLOptionElement>('select[name="groupAdministrator"] option')]
        .some((option) => option.value === 'user-1')).toBe(true);
    });
    const name = element.querySelector<HTMLInputElement>('input[name="groupName"]')!;
    const description = element.querySelector<HTMLTextAreaElement>('textarea[name="groupDescription"]')!;
    const administrator = element.querySelector<HTMLSelectElement>('select[name="groupAdministrator"]')!;
    name.value = 'Utredningsgrupp';
    name.dispatchEvent(new Event('input'));
    description.value = 'Gruppbeskrivning';
    description.dispatchEvent(new Event('input'));
    administrator.value = 'user-1';
    administrator.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    name.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Grupper"] tbody')?.textContent).toContain('Utredningsgrupp');
    });
    const groupSearch = element.querySelector<HTMLInputElement>('input[name="groupSearch"]')!;
    groupSearch.value = 'Gruppbeskrivning';
    groupSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-label="Grupper"] tbody tr')).toHaveLength(1);
    expect(element.querySelector('[aria-label="Grupper"] tbody')?.textContent).toContain('Utredningsgrupp');
    groupSearch.value = '';
    groupSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector<HTMLTableRowElement>('[aria-label="Öppna grupp Utredningsgrupp"]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[role="tablist"][aria-label="Grupp"]')).not.toBeNull();
      expect(element.querySelector('[aria-label="Grupper"] tbody')).not.toBeNull();
    });
    await fixture.whenStable();
    expect(element.querySelector('[aria-label="Egenskaper"] input[name="groupName"]')).toBeNull();
    const editDescription = element.querySelector<HTMLTextAreaElement>('textarea[name="editGroupDescription"]')!;
    const editAdministrator = element.querySelector<HTMLSelectElement>('select[name="editGroupAdministrator"]')!;
    editDescription.value = 'Uppdaterad beskrivning';
    editDescription.dispatchEvent(new Event('input'));
    editAdministrator.value = 'user-2';
    editAdministrator.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    editDescription.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.timetable-heading h3')?.textContent).toContain('Utredningsgrupp');
      expect(element.querySelector<HTMLSelectElement>('select[name="editGroupAdministrator"]')?.value).toBe('user-2');
      expect(element.querySelector('[role="status"]')?.textContent).toContain('har sparats');
    });
    await fixture.whenStable();
    const updateCall = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/groups/group-1' && options?.method === 'PUT');
    expect(JSON.parse(String(updateCall?.[1]?.body))).toEqual({ administratorId: 'user-2', description: 'Uppdaterad beskrivning' });
    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent === 'Medlemmar')!.click();
    fixture.detectChanges();
    const memberSelect = element.querySelector<HTMLSelectElement>('select[name="groupMember"]')!;
    expect([...memberSelect.options].map((option) => option.value)).toContain('user-1');
    memberSelect.value = 'user-1';
    memberSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.componentInstance as unknown as { groupMemberToAdd: string }).groupMemberToAdd).toBe('user-1');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(memberSelect.value).toBe('user-1');
      expect(memberSelect.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    });
    memberSelect.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/groups/group-1/members' && options?.method === 'POST')).toBe(true);
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Gruppmedlemmar"] tbody')?.textContent).toContain('Test Admin');
    });
    const addCall = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/groups/group-1/members' && options?.method === 'POST');
    expect(JSON.parse(String(addCall?.[1]?.body))).toEqual({ userId: 'user-1' });
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));
    element.querySelector<HTMLButtonElement>('[aria-label="Gruppmedlemmar"] button')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Gruppmedlemmar"] tbody')?.textContent).toContain('Gruppen har inga medlemmar');
    });
    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent === 'Egenskaper')!.click();
    fixture.detectChanges();
    const deleteGroupButton = [...element.querySelectorAll<HTMLButtonElement>('.admin-split-editor button')]
      .find((button) => button.textContent?.trim() === 'Ta bort grupp')!;
    const confirmGroupDelete = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    deleteGroupButton.click();
    expect(confirmGroupDelete).toHaveBeenCalledWith('Ta bort gruppen Utredningsgrupp?');
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/groups/group-1' && options?.method === 'DELETE')).toBe(false);
    deleteGroupButton.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Grupper"] tbody')?.textContent).not.toContain('Utredningsgrupp');
    });
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/groups/group-1' && options?.method === 'DELETE')).toBe(true);
    confirmGroupDelete.mockRestore();
  });

  it('creates and edits area templates using role values and group objects', async () => {
    const { fixture, element } = await workspace(false, false, records, [
      { listName: 'fieldRole', code: '1', value: 'Utredare' },
      { listName: 'processStep', code: '2', value: 'Granskning' },
    ]);
    const group = {
      objectId: 'group-template-1', name: 'Bedömningsgrupp', administratorId: 'user-1',
      administratorUsername: 'test', administratorFullName: 'Test Admin', description: '',
    };
    let templates: Record<string, unknown>[] = [];
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = String(input);
      const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
        status, headers: { 'Content-Type': 'application/json' },
      });
      if (url === '/api/groups') return jsonResponse([group]);
      if (url === '/api/field-templates' && options?.method === 'POST') {
        const template = { objectId: 'field-template-1', ...JSON.parse(String(options.body)), distributionGroupName: group.name };
        templates = [template];
        return jsonResponse(structuredClone(template), 201);
      }
      if (url === '/api/field-templates/field-template-1' && options?.method === 'PUT') {
        templates[0] = { ...templates[0], ...JSON.parse(String(options.body)), distributionGroupName: group.name };
        return jsonResponse(structuredClone(templates[0]));
      }
      if (url === '/api/field-templates/field-template-1' && options?.method === 'DELETE') {
        templates = [];
        return new Response(null, { status: 204 });
      }
      if (url === '/api/field-templates') return jsonResponse(structuredClone(templates));
      return originalFetch(input, options);
    });

    chooseMenu(element, 'Administrera', 'Områdesmallar');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('select[name="fieldTemplateRole"] option[value="Utredare"]')).not.toBeNull();
      expect(element.querySelector('select[name="fieldTemplateGroup"] option[value="group-template-1"]')?.textContent).toContain('Bedömningsgrupp');
    });
    const setInput = (name: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    setInput('fieldTemplateName', 'Bedömning');
    const description = element.querySelector<HTMLTextAreaElement>('textarea[name="fieldTemplateDescription"]')!;
    description.value = 'Mallbeskrivning';
    description.dispatchEvent(new Event('input'));
    const role = element.querySelector<HTMLSelectElement>('select[name="fieldTemplateRole"]')!;
    role.value = 'Utredare';
    role.dispatchEvent(new Event('change'));
    const processStep = element.querySelector<HTMLSelectElement>('select[name="fieldTemplateProcessStep"]')!;
    processStep.value = 'Granskning';
    processStep.dispatchEvent(new Event('change'));
    const distributionGroup = element.querySelector<HTMLSelectElement>('select[name="fieldTemplateGroup"]')!;
    distributionGroup.value = 'group-template-1';
    distributionGroup.dispatchEvent(new Event('change'));
    const blocking = element.querySelector<HTMLInputElement>('input[name="fieldTemplateIsBlockingDistribution"]')!;
    blocking.checked = true;
    blocking.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    description.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Områdesmallar"] tbody')?.textContent).toContain('Utredare');
      expect(element.querySelector('[aria-label="Områdesmallar"] tbody')?.textContent).not.toContain('1');
      expect(element.querySelector('[aria-label="Områdesmallar"] tbody img[alt="Ja"]')?.getAttribute('src')).toBe('/distribution-later.png');
    });
    const fieldTemplateSearch = element.querySelector<HTMLInputElement>('input[name="fieldTemplateSearch"]')!;
    fieldTemplateSearch.value = 'Granskning';
    fieldTemplateSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-label="Områdesmallar"] tbody tr')).toHaveLength(1);
    fieldTemplateSearch.value = 'saknas';
    fieldTemplateSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Områdesmallar"] tbody')?.textContent).toContain('matchar sökningen');
    fieldTemplateSearch.value = '';
    fieldTemplateSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const create = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/field-templates' && options?.method === 'POST');
    expect(JSON.parse(String(create?.[1]?.body))).toEqual({ object_name: 'Bedömning', description: 'Mallbeskrivning',
      processStep: 'Granskning', isBlockingDistribution: true, roleCode: 'Utredare', distributionGroup: 'group-template-1' });

    element.querySelector<HTMLTableRowElement>('[aria-label="Redigera områdesmall Bedömning"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Områdesmallar"] tbody')).not.toBeNull();
    setInput('fieldTemplateName', 'Bedömning uppdaterad');
    fixture.detectChanges();
    element.querySelector<HTMLInputElement>('input[name="fieldTemplateName"]')!.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLInputElement>('input[name="fieldTemplateName"]')?.value).toBe('Bedömning uppdaterad');
    });
    const update = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/field-templates/field-template-1' && options?.method === 'PUT');
    expect(JSON.parse(String(update?.[1]?.body))).toMatchObject({ object_name: 'Bedömning uppdaterad', roleCode: 'Utredare' });

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const deleteButton = element.querySelector<HTMLButtonElement>('.field-template-editor .button-danger')!;
    await vi.waitFor(() => expect(deleteButton.disabled).toBe(false));
    deleteButton.click();
    expect(confirm).toHaveBeenCalledWith('Ta bort områdesmallen Bedömning uppdaterad?');
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/field-templates/field-template-1' && options?.method === 'DELETE')).toBe(false);
    deleteButton.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Redigera områdesmall Bedömning uppdaterad"]')).toBeNull();
      expect(element.querySelector('.field-template-editor .user-form-title')?.textContent).toContain('Ny områdesmall');
    });
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/field-templates/field-template-1' && options?.method === 'DELETE')).toBe(true);
    confirm.mockRestore();
  });

  it('edits a timetable and creates an activity linked by timetable ID', async () => {
    const values = [
      { listName: 'swedenRole', code: 'R', value: 'Roll' },
      { listName: 'timeTableActivity', code: 'A', value: 'Aktivitet' },
      { listName: 'timeTableActivityType', code: 'T', value: 'Typ' },
      { listName: 'externalCategory', code: 'EXT', value: 'Extern kategori' },
    ];
    const { fixture, element } = await workspace(false, false, records, values);
    const originalFetch = vi.mocked(fetch).getMockImplementation()!;
    const activityPresentations = [
      ['description', 1, true, 'Beskrivning'],
      ['objectName', 2, true, 'Namn'],
      ['externalCategory', 3, true, 'Extern kategori'],
      ['isExternallyControlled', 4, true, 'Externt styrd'],
      ['timeTableActivityKeyCode', 5, true, 'Aktivitet'],
      ['timetableActivityTypeCode', 6, true, 'Aktivitetstyp'],
      ['timetableId', 7, true, 'Tidtabells-ID'],
      ['timeTableName', 8, true, 'Tidtabellsnamn'],
      ['externalId', 9, false, 'Externt ID'],
      ['numberOfDays', 10, false, 'Antal dagar'],
      ['level', 11, false, 'Nivå'],
      ['roleCode', 12, false, 'Roll'],
      ['subtemplateAnchor', 13, false, 'Delmall'],
      ['owner', 14, false, 'Ägare'],
    ].map(([attributeName, displayOrder, isVisible, label]) => ({
      objectType: 'cassis_timetableentry_templates', attributeName, viewKey: 'timetableActivities',
      displayOrder, isVisible, label, labelOverride: null,
    }));
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
      if (String(input).startsWith('/api/attribute-presentations?')) {
        return { ok: true, status: 200, json: async () => activityPresentations } as Response;
      }
      return originalFetch(input, options);
    });
    chooseMenu(element, 'Administrera', 'Hantera tidtabeller');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabeller"] tbody')?.textContent).toContain('Befintlig');
    });
    await fixture.whenStable();
    const setInput = (name: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const setSelect = (name: string, value: string) => {
      const select = element.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    setInput('timetableName', 'Delmall');
    setInput('timetableOwner', 'test');
    setInput('timetableFromDate', '2026-01-01');
    setSelect('timetableDataSteward', 'Anna Admin');
    const subtemplate = element.querySelector<HTMLInputElement>('input[name="timetableIsSubtemplate"]')!;
    subtemplate.checked = true;
    subtemplate.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    subtemplate.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabeller"] tbody')?.textContent).toContain('Delmall');
    });
    element.querySelector<HTMLTableRowElement>('[aria-label="Öppna tidtabell Befintlig"]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('Inga tidtabellsaktiviteter');
      expect(element.querySelector('[aria-label="Tidtabeller"] tbody')).toBeNull();
      expect(element.querySelector('.admin-split-editor .user-form-title')?.textContent).toContain('Egenskaper för tidtabellen');
    });
    expect([...element.querySelectorAll<HTMLTableCellElement>('[aria-label="Tidtabellsaktiviteter"] thead th')]
      .map((cell) => cell.textContent?.replace(/[↕↑↓]/g, '').trim())).toEqual([
      'Beskrivning', 'Namn', 'Extern kategori', 'Externt styrd', 'Aktivitet', 'Aktivitetstyp', 'Tidtabells-ID', 'Tidtabellsnamn',
    ]);
    const activityHeaders = element.querySelector('[aria-label="Tidtabellsaktiviteter"] thead')?.textContent ?? '';
    expect(activityHeaders).not.toContain('Ägare');
    const activitySearch = element.querySelector<HTMLInputElement>('input[name="timetableActivitySearch"]')!;
    activitySearch.value = 'saknas';
    activitySearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('matchar sökningen');
    activitySearch.value = '';
    activitySearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('input[name="editTimetableName"]')).not.toBeNull();
    await fixture.whenStable();
    setInput('editTimetableName', 'Ändrad');
    setInput('editTimetableToDate', '');
    fixture.detectChanges();
    element.querySelector<HTMLInputElement>('input[name="editTimetableName"]')!.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.timetable-heading h3')?.textContent).toContain('Ändrad');
    });
    const update = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/timetables/timetable-1' && options?.method === 'PUT');
    expect(JSON.parse(String(update?.[1]?.body))).toMatchObject({ object_name: 'Ändrad', toDate: '', isSubtemplate: false });
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('.timetable-activity-add')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector('input[name="activityName"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('Inga tidtabellsaktiviteter');
    expect([...element.querySelectorAll<HTMLOptionElement>('select[name="activitySubtemplateAnchor"] option')].map((option) => option.value)).toEqual(['', 'timetable-2']);
    setInput('activityName', 'Granskning');
    setInput('activityOwner', 'test');
    setInput('activityFromDate', '2026-03-01');
    setSelect('activityExternalCategory', 'Extern kategori');
    setSelect('activityKeyCode', 'A');
    setSelect('activityTypeCode', 'T');
    setSelect('activitySubtemplateAnchor', 'timetable-2');
    const externallyControlled = element.querySelector<HTMLInputElement>('input[name="activityIsExternallyControlled"]')!;
    externallyControlled.checked = true;
    externallyControlled.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(externallyControlled.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    externallyControlled.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('Granskning');
    });
    const create = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/timetables/timetable-1/entries' && options?.method === 'POST');
    expect(JSON.parse(String(create?.[1]?.body))).toMatchObject({ objectName: 'Granskning', isExternallyControlled: true, roleCode: '', externalCategory: 'Extern kategori', timeTableActivityKeyCode: 'A', timetableActivityTypeCode: 'T', subtemplateAnchor: 'timetable-2' });
    expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('timetable-1');
    expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('Ändrad');
    expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('Extern kategori');
    activitySearch.value = 'Extern kategori';
    activitySearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-label="Tidtabellsaktiviteter"] tbody tr')).toHaveLength(1);
    activitySearch.value = '';
    activitySearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    const activityRow = element.querySelector<HTMLTableRowElement>('[aria-label="Redigera tidtabellsaktivitet Granskning"]')!;
    activityRow.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect([...element.querySelectorAll('.admin-split-editor .timetable-heading h3')]
      .some((heading) => heading.textContent?.includes('Redigera tidtabellsaktivitet'))).toBe(true);
    expect(element.querySelector<HTMLInputElement>('input[name="activityName"]')?.value).toBe('Granskning');
    setInput('activityName', 'Ändrad aktivitet');
    fixture.detectChanges();
    element.querySelector<HTMLInputElement>('input[name="activityName"]')!.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Tidtabellsaktiviteter"] tbody')?.textContent).toContain('Ändrad aktivitet');
    });
    const updateActivity = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/timetables/timetable-1/entries/activity-1' && options?.method === 'PUT');
    expect(JSON.parse(String(updateActivity?.[1]?.body))).toMatchObject({ objectName: 'Ändrad aktivitet', externalCategory: 'Extern kategori' });
    setInput('activityName', 'Osparad');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.includes('Tillbaka till egenskaper'))!.click();
    expect(confirm).toHaveBeenCalled();
    fixture.detectChanges();
    expect(element.querySelector<HTMLInputElement>('input[name="activityName"]')?.value).toBe('Osparad');
  });

  it('creates a user with multiple selected roles', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Användare"] .user-list-item')).toHaveLength(2);
    });
    const form = [...element.querySelectorAll<HTMLFormElement>('form')].find((item) => item.querySelector('input[name="newUsername"]'))!;
    const username = form.querySelector<HTMLInputElement>('input[name="newUsername"]')!;
    const fullName = form.querySelector<HTMLInputElement>('input[name="newFullName"]')!;
    const password = form.querySelector<HTMLInputElement>('input[name="newPassword"]')!;
    username.value = 'alice';
    username.dispatchEvent(new Event('input'));
    fullName.value = 'Alice Andersson';
    fullName.dispatchEvent(new Event('input'));
    password.value = 'a-long-password';
    password.dispatchEvent(new Event('input'));
    const choices = [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    for (const choice of choices.filter((item) => ['Handläggare', 'Beslutsfattare'].some((role) => item.parentElement?.textContent?.includes(role)))) {
      choice.checked = true;
      choice.dispatchEvent(new Event('change'));
    }
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      const call = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/users' && options?.method === 'POST');
      expect(call).toBeDefined();
      expect(JSON.parse(String(call![1]?.body))).toEqual({
        username: 'alice', fullName: 'Alice Andersson', password: 'a-long-password',
      });
      expect(form.querySelector('[role="status"]')?.textContent).toContain('alice');
      expect(password.value).toBe('');
    });
  });

  it('filters users by username and role', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Användare"] .user-list-item')).toHaveLength(2);
    });
    const search = element.querySelector<HTMLInputElement>('input[name="userSearch"]')!;
    search.value = 'anna';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect([...element.querySelectorAll('[aria-label="Användare"] tbody .user-list-item')]
      .map((button) => button.textContent?.trim())).toEqual(['anna']);
    search.value = 'Anna Andersson';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect([...element.querySelectorAll('[aria-label="Användare"] tbody .user-list-item')]
      .map((button) => button.textContent?.trim())).toEqual(['anna']);
    search.value = 'Handläggare';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect([...element.querySelectorAll('[aria-label="Användare"] tbody .user-list-item')]
      .map((button) => button.textContent?.trim())).toEqual(['anna']);
    search.value = 'saknas';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Användare"] tbody')?.textContent).toContain('Inga användare matchar sökningen.');
  });

  it('selects, updates and removes a user without exposing a password', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Användare"] .user-list-item')).toHaveLength(2);
    });
    const userButtons = [...element.querySelectorAll<HTMLButtonElement>('[aria-label="Användare"] .user-list-item')];
    expect(userButtons.map((button) => button.querySelector('strong')?.textContent)).toEqual(['anna', 'test']);
    userButtons[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const form = element.querySelector<HTMLInputElement>('input[name="newUsername"]')!.form!;
    const username = form.querySelector<HTMLInputElement>('input[name="newUsername"]')!;
    const fullName = form.querySelector<HTMLInputElement>('input[name="newFullName"]')!;
    const password = form.querySelector<HTMLInputElement>('input[name="newPassword"]')!;
    expect(username.value).toBe('anna');
    expect(fullName.value).toBe('Anna Andersson');
    expect(password.value).toBe('');
    username.value = 'anna2';
    username.dispatchEvent(new Event('input'));
    fullName.value = 'Anna Andersson Ny';
    fullName.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      const call = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/users/user-2' && options?.method === 'PUT');
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ username: 'anna2', fullName: 'Anna Andersson Ny' });
      expect(element.querySelector('[aria-label="Användare"] .user-list-item strong')?.textContent).toBe('anna2');
      expect(element.querySelector('[aria-label="Användare"] tbody tr.list-row-selected td:nth-child(2)')?.textContent).toContain('Anna Andersson Ny');
    });
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));
    element.querySelector<HTMLButtonElement>('[aria-label="Användare"] button[aria-label="Ta bort användare"]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/users/user-2' && options?.method === 'DELETE')).toBe(true);
      expect(element.querySelectorAll('[aria-label="Användare"] .user-list-item')).toHaveLength(1);
      expect(element.querySelector('[role="status"]')?.textContent).toContain('tagits bort');
    });
  });

  it('protects unsaved changes and disables deletion of the signed-in user', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Användare"] .user-list-item')).toHaveLength(2);
    });
    const buttons = [...element.querySelectorAll<HTMLButtonElement>('[aria-label="Användare"] .user-list-item')];
    buttons[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = element.querySelector<HTMLInputElement>('input[name="newUsername"]')!;
    input.value = 'ändrat utkast';
    input.dispatchEvent(new Event('input'));
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(false));
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Logga ut')!.click();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === '/api/auth/logout')).toBe(false);
    buttons[1].click();
    fixture.detectChanges();
    expect(input.value).toBe('ändrat utkast');
    vi.mocked(confirm).mockReturnValue(true);
    buttons[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input.value).toBe('test');
    const testRow = [...element.querySelectorAll<HTMLTableRowElement>('[aria-label="Användare"] tbody tr')]
      .find((row) => row.textContent?.includes('test'))!;
    const remove = testRow.querySelector<HTMLButtonElement>('button[aria-label="Ta bort användare"]')!;
    expect(remove.disabled).toBe(true);
  });

  it('only shows actions permitted to a Handläggare', async () => {
    const { fixture, element } = await workspace(false, false, records, [], undefined,
      ['read', 'record:create', 'case:update', 'record:update']);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const buttons = [...element.querySelectorAll('button')].map((button) => button.textContent?.trim());
    expect(buttons).toContain('Ny handling');
    expect(buttons).toContain('Ändra');
    expect(buttons).not.toContain('Nytt ärende');
    expect(buttons).not.toContain('Ta bort');
    expect(element.querySelector('input[name="newUsername"]')).toBeNull();
    expect(element.querySelector('.relation-form')).toBeNull();
    const menuOptions = [...element.querySelectorAll<HTMLButtonElement>('.menu-options button')];
    expect(menuOptions.find((button) => button.textContent?.trim() === 'Ärende')?.disabled).toBe(true);
    expect(menuOptions.find((button) => button.textContent?.trim() === 'Användare')?.disabled).toBe(true);
    expect(menuOptions.find((button) => button.textContent?.trim() === 'Relationer')?.disabled).toBe(true);
    expect(menuOptions.find((button) => button.textContent?.trim() === 'Värdelistor')?.disabled).toBe(true);
    expect(menuOptions.find((button) => button.textContent?.trim() === 'Fritext')?.disabled).toBe(false);
  });

  it('shows API users a read-only web interface', async () => {
    const { fixture, element } = await workspace(false, false, records, [], undefined, allPermissions,
      [], undefined, '', [], ['API'], ['read']);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const buttons = [...element.querySelectorAll<HTMLButtonElement>('button')].map((button) => button.textContent?.trim());
    expect(buttons).not.toContain('Nytt ärende');
    expect(buttons).not.toContain('Ny handling');
    expect(buttons).not.toContain('Ändra');
    expect(buttons).not.toContain('Ta bort');
    expect(element.querySelector<HTMLInputElement>('input[name="caseSentence"]')).toBeNull();
    expect(element.querySelector('section[aria-labelledby="case-title"] .object-title')?.textContent).toContain('Ärenderubrik');
  });

  it('creates a value list, changes its description and adds sorted values', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera värdelistor');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Värdelistor"] tbody button')).toHaveLength(2);
    });
    const definitionSearch = element.querySelector<HTMLInputElement>('input[name="valueListDefinitionSearch"]')!;
    definitionSearch.value = 'classification';
    definitionSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-label="Värdelistor"] tbody tr')).toHaveLength(1);
    expect(element.querySelector('[aria-label="Värdelistor"] tbody')?.textContent).toContain('classification');
    definitionSearch.value = '';
    definitionSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Värdelistor"]')?.closest('[hidden]')).toBeNull();
    expect(element.querySelector('[aria-label="Värdelistor"]')?.closest('form')).toBeNull();
    const name = element.querySelector<HTMLInputElement>('input[name="listName"]')!;
    const description = element.querySelector<HTMLInputElement>('input[name="listDescription"]')!;
    name.value = 'ämne';
    name.dispatchEvent(new Event('input'));
    description.value = 'Ämnen';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    name.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.value-list-title')?.textContent).toContain('Värdelista: ämne');
      expect(element.querySelector('[aria-label="Värdelistor"] tbody')).not.toBeNull();
    });
    expect(element.querySelector('.value-list-title')?.textContent).toContain('Värdelista: ämne');
    expect([...element.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim())).toEqual(['Värden', 'Egenskaper']);
    element.querySelector<HTMLButtonElement>('[role="tab"]:nth-child(2)')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const propertiesName = element.querySelector<HTMLInputElement>('input[name="listName"]')!;
    expect(propertiesName.readOnly).toBe(true);
    const savedDescription = element.querySelector<HTMLInputElement>('input[name="listDescription"]')!;
    savedDescription.value = 'Uppdaterad beskrivning';
    savedDescription.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    propertiesName.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(vi.mocked(fetch).mock.calls.some(([url, options]) =>
        url === '/api/value-list-definitions/new-list' && options?.method === 'PUT'
        && JSON.stringify(JSON.parse(String(options.body))) === JSON.stringify({ listDescription: 'Uppdaterad beskrivning' }))).toBe(true);
    });
      element.querySelector<HTMLButtonElement>('[role="tab"]:nth-child(1)')!.click();
      fixture.detectChanges();
    await fixture.whenStable();
    const code = element.querySelector<HTMLInputElement>('input[name="listCode"]')!;
    const value = element.querySelector<HTMLInputElement>('input[name="listValue"]')!;
    for (const entry of ['Ö', 'A']) {
      code.value = entry === 'Ö' ? 'O' : entry;
      code.dispatchEvent(new Event('input'));
      value.value = entry;
      value.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
      value.form!.dispatchEvent(new Event('submit'));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(value.value).toBe('');
        expect(element.querySelector('[aria-label="Värdelistor"] tbody')).not.toBeNull();
      });
    }
    const addCalls = vi.mocked(fetch).mock.calls.filter(([url, options]) =>
      url === '/api/value-list-definitions/new-list/values' && options?.method === 'POST');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect([...element.querySelectorAll('.value-list-table tbody tr')].map((row) =>
        [...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim())),
      JSON.stringify(addCalls.map(([, options]) => JSON.parse(String(options?.body))))).toEqual([['A', 'A'], ['O', 'Ö']]);
    });
    element.querySelector<HTMLButtonElement>('.value-list-sort')!.click();
    fixture.detectChanges();
    expect(element.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('Nyckel');
    const search = element.querySelector<HTMLInputElement>('input[name="valueListSearch"]')!;
    search.value = 'O';
    search.dispatchEvent(new Event('input'));
    search.form!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect([...element.querySelectorAll('.value-list-table tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim()))).toEqual([['O', 'Ö']]);
    search.value = 'Ö';
    search.dispatchEvent(new Event('input'));
    search.form!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect([...element.querySelectorAll('.value-list-table tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent?.trim()))).toEqual([['O', 'Ö']]);
    expect(addCalls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
      { code: 'O', value: 'Ö' }, { code: 'A', value: 'A' },
    ]);
    const valuePanel = element.querySelector<HTMLElement>('.value-list-detail')!;
    expect([...valuePanel.querySelectorAll('button')].some((button) => button.textContent?.includes('Ta bort'))).toBe(false);
    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent?.trim() === 'Egenskaper')!.click();
    fixture.detectChanges();
    const deleteListButton = element.querySelector<HTMLButtonElement>('.admin-split-editor .button-danger')!;
    const confirmListDelete = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    deleteListButton.click();
    expect(confirmListDelete).toHaveBeenCalledWith('Ta bort värdelistan ämne?');
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/value-list-definitions/new-list' && options?.method === 'DELETE')).toBe(false);
    deleteListButton.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.value-list-title')).toBeNull();
      expect(element.querySelector<HTMLInputElement>('input[name="listName"]')?.readOnly).toBe(false);
      expect([...element.querySelectorAll('[aria-label="Värdelistor"] tbody button')]
        .some((button) => button.textContent?.includes('ämne'))).toBe(false);
    });
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) => url === '/api/value-list-definitions/new-list' && options?.method === 'DELETE')).toBe(true);
    confirmListDelete.mockRestore();
  });

  it('warns before activating a bound list and refreshes the open case editor', async () => {
    const { fixture, element } = await workspace();
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const caseSection = element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')!;
    [...caseSection.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Ändra')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    chooseMenu(element, 'Administrera', 'Hantera värdelistor');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Värdelistor"] tbody button')).toHaveLength(2);
    });
    [...element.querySelectorAll<HTMLButtonElement>('[aria-label="Värdelistor"] button')]
      .find((button) => button.textContent?.includes('classification'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const value = element.querySelector<HTMLInputElement>('input[name="listValue"]')!;
    const code = element.querySelector<HTMLInputElement>('input[name="listCode"]')!;
    expect(value.maxLength).toBe(8);
    code.value = 'CASE-1';
    code.dispatchEvent(new Event('input'));
    value.value = '1.2.3';
    value.dispatchEvent(new Event('input'));
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(false));
    value.form!.dispatchEvent(new Event('submit'));
    expect(vi.mocked(fetch).mock.calls.some(([url, options]) =>
      url === '/api/value-list-definitions/list-classification/values' && options?.method === 'POST')).toBe(false);
    vi.mocked(confirm).mockReturnValue(true);
    value.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(caseSection.querySelector('select[name="classification"]')).not.toBeNull();
    });
    expect([...caseSection.querySelector<HTMLSelectElement>('select[name="classification"]')!.options].map((option) => option.value))
      .toEqual(['', 'ABC', '1.2.3']);
    expect(caseSection.querySelector<HTMLInputElement>('input[name="caseSentence"]')?.value).toBe('Ärenderubrik');
  });

  it('preserves an unsaved value-list draft when changing selection or logging out is cancelled', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera värdelistor');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Värdelistor"] tbody button')).toHaveLength(2);
    });
    const lists = [...element.querySelectorAll<HTMLButtonElement>('[aria-label="Värdelistor"] tbody button')];
    lists[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[role="tab"]:nth-child(2)')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const description = element.querySelector<HTMLInputElement>('input[name="listDescription"]')!;
    description.value = 'Osparad beskrivning';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(false));
    const otherList = element.querySelectorAll<HTMLButtonElement>('[aria-label="Värdelistor"] tbody button')[1];
    otherList.click();
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Logga ut')!.click();
    fixture.detectChanges();
    expect(description.value).toBe('Osparad beskrivning');
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Värdelistor"] tbody button[aria-pressed="true"]')?.textContent)
      .toContain(lists[0].textContent?.trim().split(/\s+/)[0]);
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === '/api/auth/logout')).toBe(false);
  });

  it('marks newly added unsupported roles and prevents assigning them', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Administrera', 'Hantera värdelistor');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Värdelistor"] tbody button')).toHaveLength(2);
    });
    [...element.querySelectorAll<HTMLButtonElement>('[aria-label="Värdelistor"] tbody button')]
      .find((button) => button.textContent?.includes('userRole'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const value = element.querySelector<HTMLInputElement>('input[name="listValue"]')!;
    const code = element.querySelector<HTMLInputElement>('input[name="listCode"]')!;
    code.value = 'NEW_ROLE';
    code.dispatchEvent(new Event('input'));
    value.value = 'Ny roll';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    value.form!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[aria-label="Värden"]')?.textContent).toContain('saknar definierade rättigheter');
      expect(element.querySelector('[aria-label="Värdelistor"] tbody')).not.toBeNull();
    });
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.user-roles')).toBeNull();
    });
  });

  it('navigates between menus without losing drafts, search results or selection', async () => {
    const { fixture, element } = await workspace();
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('[aria-label="Användare"] .user-list-item')).toHaveLength(2);
    });
    const admin = element.querySelector<HTMLElement>('.admin-panel')!;
    expect(admin.hidden).toBe(false);
    expect(element.querySelector<HTMLElement>('.search-panel')?.hidden).toBe(true);
    expect(element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')?.hidden).toBe(true);
    expect(element.querySelector<HTMLElement>('section[aria-labelledby="record-title"]')?.hidden).toBe(true);
    const username = admin.querySelector<HTMLInputElement>('input[name="newUsername"]')!;
    username.value = 'utkast';
    username.dispatchEvent(new Event('input'));
    chooseMenu(element, 'Administrera', 'Hantera relationer');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('[aria-label="Relationer"] tbody button')?.disabled).toBe(false);
    });
    expect(admin.textContent).toContain('base_case-base_record');
    const relationType = admin.querySelector<HTMLInputElement>('input[name="relationType"]')!;
    relationType.value = 'utkast till relation';
    relationType.dispatchEvent(new Event('input'));
    chooseMenu(element, 'Sök', 'Fritext');
    fixture.detectChanges();
    expect(admin.hidden).toBe(true);
    expect(element.querySelector<HTMLElement>('.search-panel')?.hidden).toBe(false);
    expect(element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')?.hidden).toBe(false);
    expect(element.querySelector<HTMLElement>('section[aria-labelledby="record-title"]')?.hidden).toBe(false);
    await vi.waitFor(() => expect(document.activeElement).toBe(element.querySelector('#search-query')));
    expect(document.activeElement).toBe(element.querySelector('#search-query'));
    expect(element.querySelectorAll('.search-panel tbody tr')).toHaveLength(2);
    expect(element.querySelector('.object-title')?.textContent).toContain('Ärenderubrik');
    chooseMenu(element, 'Administrera', 'Hantera Användare');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('[aria-label="Användare"] .user-list-item')?.disabled).toBe(false);
    });
    expect(username.value).toBe('utkast');
    chooseMenu(element, 'Administrera', 'Hantera relationer');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('[aria-label="Relationer"] tbody button')?.disabled).toBe(false);
    });
    expect(relationType.value).toBe('utkast till relation');
    chooseMenu(element, 'Skapa', 'Ärende');
    fixture.detectChanges();
    expect(admin.hidden).toBe(true);
    expect(element.querySelector<HTMLElement>('.search-panel')?.hidden).toBe(true);
    const caseSection = element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')!;
    expect(caseSection.querySelector('h3')?.textContent).toContain('Nytt ärende');
    expect(element.querySelectorAll('.search-panel tbody tr')).toHaveLength(2);
    const sentence = caseSection.querySelector<HTMLInputElement>('input[name="caseSentence"]')!;
    sentence.value = 'Påbörjat ärende';
    sentence.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const createOption = [...element.querySelectorAll<HTMLButtonElement>('.menu-options button')]
      .find((button) => button.textContent?.trim() === 'Ärende')!;
    expect(createOption.disabled).toBe(false);
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
    chooseMenu(element, 'Skapa', 'Ärende');
    fixture.detectChanges();
    expect(sentence.value).toBe('Påbörjat ärende');
    chooseMenu(element, 'Skapa', 'Ärende');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(caseSection.querySelector('h3')?.textContent).toContain('Nytt ärende');
    expect(caseSection.querySelector<HTMLInputElement>('input[name="caseSentence"]')?.value).toBe('');
  });

  it('allows creating a case without granting administration access', async () => {
    const { fixture, element } = await workspace(false, false, records, [], undefined,
      ['read', 'case:create']);
    chooseMenu(element, 'Skapa', 'Ärende');
    fixture.detectChanges();
    expect(element.querySelector('section[aria-labelledby="case-title"] form')).not.toBeNull();
    const options = [...element.querySelectorAll<HTMLButtonElement>('.main-menu button')];
    expect(options.find((button) => button.textContent?.trim() === 'Relationer')?.disabled).toBe(true);
    expect(options.find((button) => button.textContent?.trim() === 'Användare')?.disabled).toBe(true);
  });

  it('allows Search from a blank new-case form and confirms before discarding a changed case draft', async () => {
    const { fixture, element } = await workspace();
    chooseMenu(element, 'Skapa', 'Ärende');
    fixture.detectChanges();
    const searchPanel = element.querySelector<HTMLElement>('.search-panel')!;
    const firstResult = searchPanel.querySelector<HTMLTableRowElement>('.search-result-row')!;
    expect(searchPanel.hidden).toBe(true);
    expect(firstResult.getAttribute('aria-disabled')).toBe('false');

    chooseMenu(element, 'Sök', 'Fritext');
    fixture.detectChanges();
    expect(searchPanel.hidden).toBe(false);
    firstResult.click();
    fixture.detectChanges();
    expect(element.querySelector('input[name="caseSentence"]')).toBeNull();
    expect(element.querySelector('.object-title')?.textContent).toContain('Ärenderubrik');

    chooseMenu(element, 'Skapa', 'Ärende');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const sentence = element.querySelector<HTMLInputElement>('input[name="caseSentence"]')!;
    sentence.value = 'Osparat utkast';
    sentence.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();

    const confirmDiscard = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirmDiscard);
    chooseMenu(element, 'Sök', 'Fritext');
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(searchPanel.hidden).toBe(true);
    expect(sentence.value).toBe('Osparat utkast');

    [...element.querySelectorAll<HTMLButtonElement>('.menu-options button')]
      .find((button) => button.textContent?.trim() === 'Fritext')!.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(searchPanel.hidden).toBe(false));
    expect(confirmDiscard).toHaveBeenCalledTimes(2);
    expect(element.querySelector('input[name="caseSentence"]')).toBeNull();
  });

  it('closes dropdowns on Escape and outside clicks', async () => {
    const { fixture, element } = await workspace();
    const menu = element.querySelector<HTMLDetailsElement>('.main-menu details')!;
    const summary = menu.querySelector<HTMLElement>('summary')!;
    summary.click();
    fixture.detectChanges();
    expect(menu.open).toBe(true);
    summary.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(summary);
    summary.click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(menu.open).toBe(false);
  });

  it('uses sorted value lists for case fields and preserves invalid multivalues until removed', async () => {
    const lists = [
      { listName: 'explicit-class-list', code: 'O', value: 'Ö' },
      { listName: 'explicit-class-list', code: 'A', value: 'A' },
      { listName: 'extraClass', code: 'TWO', value: 'två' },
      { listName: 'extraClass', code: 'THREE', value: 'tre' },
      { listName: 'diaryNumber_ValueList', code: 'D-1', value: 'D-1' },
      { listName: 'caseSentence_ValueList', code: 'AR', value: 'Ärenderubrik' },
    ];
    const { fixture, element } = await workspace(false, false, records, lists, {
      base_case: { classification: 'explicit-class-list', extraclass: 'extraClass' },
      base_record: { recordType: 'recordType' },
      base_document: { documentType: 'documentType' },
    });
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    const caseSection = element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')!;
    [...caseSection.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Ändra')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const classification = caseSection.querySelector<HTMLSelectElement>('select[name="classification"]')!;
    expect([...classification.options].map((option) => option.textContent?.trim()))
      .toEqual(['Välj värde', 'ABC (välj ett nytt värde)', 'A', 'Ö']);
    expect(classification.value).toBe('ABC');
    expect(caseSection.querySelector('input[name="diaryNumber"]')).not.toBeNull();
    expect(caseSection.querySelector('input[name="caseSentence"]')).not.toBeNull();
    expect(caseSection.textContent?.replace(/\s+/g, ' ')).toContain('ett (finns inte i listan)');
    classification.value = 'A';
    classification.dispatchEvent(new Event('change'));
    caseSection.querySelector<HTMLButtonElement>('button[aria-label="Ta bort ett"]')!.click();
    const extra = caseSection.querySelector<HTMLSelectElement>('select:not([name])')!;
    expect([...extra.options].map((option) => option.value)).toEqual(['', 'tre', 'två']);
    extra.value = 'två';
    extra.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    caseSection.querySelector('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      const call = vi.mocked(fetch).mock.calls.find(([url, options]) => url === '/api/cases/case-1' && options?.method === 'PUT');
      expect(call).toBeDefined();
      expect(JSON.parse(String(call![1]?.body))).toMatchObject({ classification: 'A', extraclass: ['två'] });
    });
  });

  it('uses value lists in record editors and retains ordinary inputs for fields without lists', async () => {
    const lists = [
      { listName: 'name_ValueList', code: 'H1', value: 'Handling ett' },
      { listName: 'description_ValueList', code: 'BES', value: 'Beskrivning' },
      { listName: 'recordType', code: 'OVR', value: 'Övrigt' },
      { listName: 'recordType', code: 'BREV', value: 'Brev' },
    ];
    const { fixture, element } = await workspace(false, false, records, lists);
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.record-toggle')!.click();
    fixture.detectChanges();
    [...element.querySelectorAll<HTMLButtonElement>('.record-content:not([hidden]) .button-secondary')]
      .find((button) => button.textContent?.trim() === 'Ändra')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('input[name="name"]')).not.toBeNull();
    expect(element.querySelector('input[name="description"]')).not.toBeNull();
    const recordType = element.querySelector<HTMLSelectElement>('select[name="recordType"]')!;
    expect([...recordType.options].map((option) => option.value)).toEqual(['', 'Brev', 'Övrigt']);
    expect(recordType.value).toBe('Brev');
  });

  it('shows dropdowns for each explicitly bound value list', async () => {
    const lists = [
      { listName: 'classification', code: '234', value: '2.3.4' },
      { listName: 'classification', code: '123', value: '1.2.3' },
      { listName: 'extraClass', code: 'EX2', value: 'extraklass2' },
      { listName: 'extraClass', code: 'EX1', value: 'extraklass 1' },
      { listName: 'recordType', code: 'FS', value: 'FrågaSvar' },
      { listName: 'recordType', code: 'BEST', value: 'BESTÄLLNING' },
    ];
    const { fixture, element } = await workspace(false, false, records, lists);
    element.querySelector<HTMLButtonElement>('.result-link')!.click();
    fixture.detectChanges();
    const caseSection = element.querySelector<HTMLElement>('section[aria-labelledby="case-title"]')!;
    [...caseSection.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Ändra')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const classification = caseSection.querySelector<HTMLSelectElement>('select[name="classification"]')!;
    expect([...classification.options].map((option) => option.value)).toEqual(['', 'ABC', '1.2.3', '2.3.4']);
    const extraClass = caseSection.querySelector<HTMLSelectElement>('select:not([name])')!;
    expect([...extraClass.options].map((option) => option.value)).toEqual(['', 'extraklass 1', 'extraklass2']);
    [...caseSection.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Avbryt')!.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('section[aria-labelledby="record-title"] .button-primary')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const recordType = element.querySelector<HTMLSelectElement>('select[name="recordType"]')!;
    expect([...recordType.options].map((option) => option.value)).toEqual(['', 'BESTÄLLNING', 'FrågaSvar']);
  });

  it('saves an edited record and returns to read-only view', async () => {
    const { fixture, element } = await workspace();
    element.querySelector<HTMLButtonElement>('.result-link')?.click();
    fixture.detectChanges();
    const recordSection = element.querySelector<HTMLElement>('section[aria-labelledby="record-title"]')!;
    const toggles = [...recordSection.querySelectorAll<HTMLButtonElement>('.record-toggle')];
    toggles[0].click();
    fixture.detectChanges();
    toggles[1].click();
    fixture.detectChanges();
    const firstContent = recordSection.querySelector<HTMLElement>('.record-content:not([hidden])')!;
    const edit = [...firstContent.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Ändra');
    edit?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const name = recordSection.querySelector<HTMLInputElement>('input[name="name"]')!;
    name.value = 'Ändrad handling';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    recordSection.querySelector('form')?.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(toggles[0].textContent).toContain('Ändrad handling');
      expect(toggles.map((button) => button.getAttribute('aria-expanded'))).toEqual(['true', 'true']);
      expect(recordSection.querySelector('input')).toBeNull();
    });
  });
});
