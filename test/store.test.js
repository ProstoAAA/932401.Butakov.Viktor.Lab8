const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../task-store');
const { validateTask, validateFilters } = require('../validation');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const task = { title: 'Проверить проект', description: 'Тест', priority: 'high', status: 'pending' };

test('CRUD, фильтры, сортировка, статистика', () => {
    const store = createStore(':memory:');
    try {
        const a = store.createTask(task);
        const b = store.createTask({ ...task, title: 'Вторая', status: 'done', priority: 'low' });
        assert.equal(store.getTask(a.id).title, task.title);
        assert.deepEqual(store.listTasks().map(t => t.id), [b.id, a.id]);
        assert.deepEqual(store.listTasks({ sort: 'asc' }).map(t => t.id), [a.id, b.id]);
        assert.deepEqual(store.listTasks({ priority: 'low', status: 'done' }).map(t => t.id), [b.id]);
        assert.equal(store.listTasks({ priority: 'high', status: 'done' }).length, 0);
        assert.equal(store.updateTask(a.id, { ...task, status: 'in_progress' }).status, 'in_progress');
        assert.equal(store.getStats().total, 2);
        assert.equal(store.getStats().done, 1);
        assert.equal(store.getStats().in_progress, 1);
        assert.equal(store.deleteTask(b.id).id, b.id);
        assert.equal(store.getTask(b.id), undefined);
        assert.equal(store.deleteTask(b.id), undefined);
        assert.equal(store.updateTask(999, task), undefined);
        assert.throws(() => store.createTask({ ...task, status: 'invalid' }));
        const literal = "'); DROP TABLE tasks; --";
        assert.equal(store.createTask({ ...task, title: literal }).title, literal);
        assert.equal(store.getStats().total, 2);
    } finally { store.close(); }
});

test('Сохранение в SQLite после повторного открытия', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab8-'));
    const file = path.join(dir, 'tasks.sqlite');
    try {
        let store = createStore(file);
        const created = store.createTask(task);
        store.close();
        store = createStore(file);
        try { assert.equal(store.getTask(created.id).title, task.title); } finally { store.close(); }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Валидация задачи и параметров фильтра', () => {
    for (const bad of [null, [], {}, { title: '   ' }, { title: 'a'.repeat(121) }, { ...task, description: 123 }, { ...task, priority: 'urgent' }, { ...task, status: 'bad' }]) assert.ok(validateTask(bad).error);
    assert.equal(validateTask({ title: '  Пример  ' }).task.title, 'Пример');
    assert.equal(validateTask({ title: 'a'.repeat(120) }).task.title.length, 120);
    assert.equal(validateFilters({ status: 'done', sort: 'asc' }), null);
    assert.ok(validateFilters({ status: ['done', 'pending'] }));
    assert.ok(validateFilters({ sort: 'DROP TABLE' }));
});
