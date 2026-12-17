const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../server');
const { createStore } = require('../task-store');

test('HTTP: CRUD, фильтрация, ошибки 400/404/500, статическая страница', async () => {
    const store = createStore(':memory:');
    const server = createApp(store).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const root = `http://127.0.0.1:${server.address().port}`;
    const request = (path, method = 'GET', body) => fetch(root + path, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    try {
        assert.equal((await request('/')).status, 200);
        const task = { title: 'Тест', description: 'Описание', priority: 'high', status: 'pending' };
        let response = await request('/api/tasks', 'POST', task);
        assert.equal(response.status, 201);
        const created = await response.json();
        const url = `/api/tasks/${created.id}`;
        assert.equal((await (await request(url)).json()).title, task.title);
        assert.equal((await (await request('/api/tasks?priority=high&status=pending')).json()).length, 1);
        assert.equal((await (await request('/api/tasks?priority=low')).json()).length, 0);
        response = await request(url, 'PUT', { ...task, status: 'done' });
        assert.equal(response.status, 200);
        assert.equal((await response.json()).status, 'done');
        assert.equal((await (await request('/api/tasks/stats')).json()).done, 1);
        assert.equal((await request('/api/tasks', 'POST', { title: ' ' })).status, 400);
        assert.equal((await request('/api/tasks?sort=wrong')).status, 400);
        assert.equal((await request('/api/tasks/no')).status, 400);
        assert.equal((await fetch(root + '/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' })).status, 400);
        assert.equal((await request(url, 'DELETE')).status, 204);
        assert.equal((await request(url)).status, 404);
        assert.equal((await request(url, 'PUT', task)).status, 404);
        assert.equal((await request(url, 'DELETE')).status, 404);
        // Имитация отказа БД для проверки общего обработчика ошибок.
        const original = store.listTasks;
        store.listTasks = () => { throw new Error('Test database failure'); };
        try { assert.equal((await request('/api/tasks')).status, 500); }
        finally { store.listTasks = original; }
    } finally {
        await new Promise(resolve => server.close(resolve));
        store.close();
    }
});
