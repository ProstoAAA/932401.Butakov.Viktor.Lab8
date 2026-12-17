const express = require('express');
const path = require('node:path');
const { createStore } = require('./task-store');
const { createTasksRouter } = require('./routes/tasks');

function createApp(store) {
    const app = express();
    app.disable('x-powered-by');
    app.use('/api', express.json({ limit: '32kb' }));
    app.use('/api', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    app.get('/api/status', (req, res) => res.json({ status: 'ok' }));
    app.use('/api/tasks', createTasksRouter(store));
    app.use('/api', (req, res) => res.status(404).json({ error: 'API-эндпоинт не найден.' }));
    app.use(express.static(path.join(__dirname, 'public')));
    app.use((req, res) => res.status(404).json({ error: 'Страница не найдена.' }));
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некорректный JSON.' });
        if (error.type === 'entity.too.large') return res.status(400).json({ error: 'Слишком большой запрос.' });
        console.error(error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера. Попробуйте позже.' });
    });
    return app;
}

if (require.main === module) {
    const store = createStore();
    const port = Number(process.env.PORT || 3000);
    const server = createApp(store).listen(port, () => console.log(`http://localhost:${port}`));
    function stop() { server.close(() => store.close()); }
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
}
module.exports = { createApp };
