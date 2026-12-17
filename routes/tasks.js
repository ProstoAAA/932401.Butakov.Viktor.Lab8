const express = require('express');
const { validateTask, validateFilters } = require('../validation');

function createTasksRouter(store) {
    const router = express.Router();
    router.get('/', (req, res) => {
        const error = validateFilters(req.query);
        if (error) return res.status(400).json({ error });
        res.json(store.listTasks(req.query));
    });
    router.get('/stats', (req, res) => res.json(store.getStats()));

    // Общая проверка идентификатора для просмотра, изменения и удаления.
    router.param('id', (req, res, next, value) => {
        const id = Number(value);
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1)
            return res.status(400).json({ error: 'Некорректный идентификатор задачи.' });
        req.taskId = id;
        next();
    });
    router.get('/:id', (req, res) => {
        const task = store.getTask(req.taskId);
        if (!task) return res.status(404).json({ error: 'Задача не найдена.' });
        res.json(task);
    });
    router.post('/', (req, res) => {
        const { task, error } = validateTask(req.body);
        if (error) return res.status(400).json({ error });
        const created = store.createTask(task);
        res.location(`/api/tasks/${created.id}`).status(201).json(created);
    });
    router.put('/:id', (req, res) => {
        const { task, error } = validateTask(req.body);
        if (error) return res.status(400).json({ error });
        const updated = store.updateTask(req.taskId, task);
        if (!updated) return res.status(404).json({ error: 'Задача не найдена.' });
        res.json(updated);
    });
    router.delete('/:id', (req, res) => {
        if (!store.deleteTask(req.taskId)) return res.status(404).json({ error: 'Задача не найдена.' });
        res.status(204).end();
    });
    return router;
}
module.exports = { createTasksRouter };
