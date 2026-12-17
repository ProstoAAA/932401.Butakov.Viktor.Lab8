const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

function createStore(filename = process.env.TASKS_DB_PATH || path.join(__dirname, 'tasks.sqlite')) {
    const db = new DatabaseSync(filename);
    db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    const selectById = db.prepare('SELECT * FROM tasks WHERE id = ?');
    const insert = db.prepare(`INSERT INTO tasks (title, description, priority, status)
        VALUES (?, ?, ?, ?) RETURNING *`);
    const update = db.prepare(`UPDATE tasks SET title = ?, description = ?, priority = ?, status = ?
        WHERE id = ? RETURNING *`);
    const remove = db.prepare('DELETE FROM tasks WHERE id = ? RETURNING id');
    const stats = db.prepare(`SELECT COUNT(*) AS total,
        COUNT(CASE WHEN status = 'done' THEN 1 END) AS done,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending,
        COUNT(CASE WHEN status = 'in_progress' THEN 1 END) AS in_progress FROM tasks`);

    return {
        listTasks({ status, priority, sort = 'desc' } = {}) {
            const conditions = [];
            const values = [];
            if (status) { conditions.push('status = ?'); values.push(status); }
            if (priority) { conditions.push('priority = ?'); values.push(priority); }
            // WHERE формируется из фиксированных условий; пользовательские значения
            // передаются параметрами. Направление ORDER BY выбирается из двух констант.
            const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
            const direction = sort === 'asc' ? 'ASC' : 'DESC';
            return db.prepare(`SELECT * FROM tasks ${where}
                ORDER BY created_at ${direction}, id ${direction}`).all(...values);
        },
        getTask(id) { return selectById.get(id); },
        createTask({ title, description, priority, status }) { return insert.get(title, description, priority, status); },
        updateTask(id, { title, description, priority, status }) { return update.get(title, description, priority, status, id); },
        deleteTask(id) { return remove.get(id); },
        getStats() { return stats.get(); },
        close() { db.close(); }
    };
}

module.exports = { createStore };
