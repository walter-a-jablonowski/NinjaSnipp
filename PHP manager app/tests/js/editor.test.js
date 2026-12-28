const { test, beforeEach } = require('node:test');
const assert   = require('node:assert/strict');
const { load } = require('./load.js');

const { EditorController, FileTreeController, AiController } = load('lib/functions.js', 'controllers/editor.js', 'controllers/file-tree.js', 'controllers/ai.js');

// The open snippet and the recent list have to follow what happens to the files: a wrong
// path makes the next autosave write to the wrong place. No DOM: elements are missing, which
// the controllers accept, and the server's answers come from `answers`.

let answers, calls;

globalThis.CSS       = { escape: value => value };
globalThis.document  = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
globalThis.showError = message => { throw new Error(`Unexpected error: ${message}`); };
globalThis.apiCall   = async ( dataPath, action, data = {} ) => {
  calls.push({ dataPath, action, ...data });
  const answer = answers[action];
  return typeof answer === 'function' ? answer(data) : answer ?? { success: true };
};

beforeEach(() => {
  answers = {};
  calls   = [];
});

function newApp( state = {} )
{
  const app = {
    currentDataPath: 'T', currentPath: 'sub', currentBasePath: '/a', currentTreePath: 'sub/old.yml',
    currentSnippet: { _type: 'yml', _name: 'old' }, recentSnippets: [], expandedFolders: new Set(), baseFolderLabels: { '/a': 'A', '/b': 'B' },
    render: { composeAndRenderInline: async () => {}, applyLineWrap: () => {} },
    search: { loadRecentSnippets: () => {} },
    loadFiles: async () => {},
    ...state
  };
  app.editor = new EditorController(app);
  app.tree   = new FileTreeController(app);
  app.ai     = Object.assign( new AiController(app), { renderConversation: () => {}, saveSession: async () => {} });
  app.editor.renderEditForm = () => {};
  app.editor.clearEditForm  = () => { app.cleared = true; };
  return app;
}

const recent = ( path, basePath = '/a' ) => ({ path, basePath, name: path.split('/').pop().replace(/\.\w+$/, ''), timestamp: 1 });


// loadSnippet

test('a snippet that fails to load leaves the open one where it is', async () => {
  const app = newApp();
  answers.loadSnippet  = { success: false, message: 'Snippet missing' };
  const original = globalThis.showError;
  globalThis.showError = () => {};

  await app.editor.loadSnippet('other/broken.yml', '/b');
  globalThis.showError = original;

  assert.equal( app.editor.currentSnippetPath(), 'sub/old.yml');
  assert.equal( app.currentBasePath, '/a');
  assert.equal( app.currentTreePath, 'sub/old.yml');
});

test('the snippet clicked last stays open, whatever answer comes first', async () => {
  const app  = newApp();
  const slow = {};
  answers.loadSnippet = ({ path }) => new Promise(resolve => {
    slow[path] = () => resolve({ success: true, snippet: { _type: 'yml', _name: path.slice(0, -4) } });
  });

  const first  = app.editor.loadSnippet('first.yml');
  const second = app.editor.loadSnippet('second.yml');
  await new Promise(resolve => setImmediate(resolve));
  slow['second.yml']();
  slow['first.yml']();
  await Promise.all([first, second]);

  assert.equal( app.editor.currentSnippetPath(), 'second.yml');
});


// Renames

test('recent snippets follow a renamed file, in its own source only', () => {
  const app = newApp({ recentSnippets: [recent('sub/old.yml'), recent('sub/old.yml', '/b'), recent('x.yml')] });

  app.editor.renameRecent([{ oldPath: 'sub/old.yml', newPath: 'sub/new.yml', bases: ['/a'] }]);

  assert.deepEqual( app.recentSnippets.map(r => `${r.basePath} ${r.path} ${r.name}`), ['/a sub/new.yml new', '/b sub/old.yml old', '/a x.yml x']);
  assert.deepEqual( calls.map(c => c.action), ['saveRecentSnippets']);
});

test('recent snippets follow a renamed folder', () => {
  const app = newApp({ recentSnippets: [recent('sub/old.yml'), recent('sub 2/x.yml')] });

  app.editor.renameRecent([{ oldPath: 'sub', newPath: 'new', bases: [null] }]);

  assert.deepEqual( app.recentSnippets.map(r => r.path), ['new/old.yml', 'sub 2/x.yml']);
});

test('nothing is stored when no recent snippet was renamed', () => {
  const app = newApp({ recentSnippets: [recent('x.yml')] });

  app.editor.renameRecent([{ oldPath: 'y.yml', newPath: 'z.yml', bases: [] }]);

  assert.deepEqual( calls, []);
});

test('a reorder moves the open and the recent snippets once, also between names that swap', async () => {
  const file = name => ({ type: 'file', name, extension: 'yml', path: `sub/${name}.yml`, basePath: '/a' });
  const app  = newApp({
    currentSnippet: { _type: 'yml', _name: '02 A' },
    recentSnippets: [recent('sub/02 A.yml'), recent('sub/01 A.yml')]
  });
  app.fileTree = [{ type: 'folder', name: 'sub', path: 'sub', children: [file('01 A'), file('02 A')] }];

  await app.tree._applyReorder('sub', 'sub/02 A.yml', 'sub/01 A.yml', 'before');

  assert.equal( app.editor.currentSnippetPath(), 'sub/01 A.yml');
  assert.deepEqual( app.recentSnippets.map(r => r.path), ['sub/01 A.yml', 'sub/02 A.yml']);
});


// Changes of the AI

const renamed = extra => ({ id: 'p1', tool: 'item_rename', args: {}, state: 'accepted', source: 'A', sources: ['A'], ...extra });

test('undoing the rename of the open snippet closes it', async () => {
  const app = newApp({ currentSnippet: { _type: 'yml', _name: 'new' } });
  answers.aiUndo = { success: true, skipped: [] };

  await app.ai.undo({ checkpoint: 'cp', proposals: [renamed({ path: 'sub/old.yml', paths: ['sub/old.yml', 'sub/new.yml'] })] });

  assert.equal( app.currentSnippet, null);
  assert.equal( app.cleared, true);
});

test('undoing a folder rename closes the open snippet in it', async () => {
  const app = newApp({ currentPath: 'new' });
  answers.aiUndo = { success: true, skipped: [] };

  await app.ai.undo({ checkpoint: 'cp', proposals: [renamed({ path: 'sub', paths: ['sub', 'new'] })] });

  assert.equal( app.currentSnippet, null);
});

test('recent snippets go back with an undone rename, but not with a skipped one', async () => {
  const app = newApp({ currentSnippet: null, recentSnippets: [recent('new/x.yml'), recent('new/x.yml', '/b')] });
  const undo = () => app.ai.undo({ checkpoint: 'cp', proposals: [renamed({ path: 'sub', paths: ['sub', 'new'], sources: ['A', 'B'] })] });
  const original = globalThis.showError;
  globalThis.showError = () => {};

  answers.aiUndo = { success: true, skipped: ['A: new', 'B: new'] };
  await undo();
  assert.deepEqual( app.recentSnippets.map(r => r.path), ['new/x.yml', 'new/x.yml']);

  answers.aiUndo = { success: true, skipped: ['B: new'] };
  await undo();
  globalThis.showError = original;
  assert.deepEqual( app.recentSnippets.map(r => `${r.basePath} ${r.path}`), ['/a sub/x.yml', '/b new/x.yml']);
});

test('the open snippet follows a merged folder the AI renamed, from any of its sources', async () => {
  const app = newApp({ currentBasePath: '/b', recentSnippets: [recent('sub/old.yml', '/b')] });
  answers.loadSnippet = { success: true, snippet: { _type: 'yml', _name: 'old' } };

  await app.ai.afterChange( renamed({ path: 'sub', sources: ['A', 'B'] }), ['sub', 'new']);

  assert.equal( app.editor.currentSnippetPath(), 'new/old.yml');
  assert.deepEqual( app.recentSnippets.map(r => r.path), ['new/old.yml']);
});


// Keyboard

test('keys are only for the tree when nothing else has the focus', () => {
  const app  = newApp();
  const item = { dataset: { path: 'x.yml', type: 'file' }, classList: { contains: c => c === 'tree-item' }, click: () => { item.clicks++; }, clicks: 0 };
  const button = { tagName: 'BUTTON', classList: { contains: () => false } };
  const body   = { tagName: 'BODY', classList: { contains: () => false } };
  const press  = activeElement => {
    const event = { key: 'Enter', prevented: false, preventDefault: () => { event.prevented = true; } };
    globalThis.document = { ...globalThis.document, body, activeElement, querySelectorAll: () => [item] };
    app.tree.fileListKeyDown(event);
    return event.prevented;
  };
  app._focusedTreeItem = item;

  assert.equal( press(button), false);     // the button gets its Enter
  assert.equal( item.clicks, 0);
  assert.equal( press(body), true);        // the tree was rendered again, its row lost the focus
  assert.equal( press(item), true);
  assert.equal( item.clicks, 2);
});
