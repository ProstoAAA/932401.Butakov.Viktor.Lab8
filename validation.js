const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES = ['pending', 'in_progress', 'done'];

function validateTask(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Ожидается объект задачи.' };
    const { title, description = '', priority = 'medium', status = 'pending' } = body;
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 120)
        return { error: 'Название должно содержать от 1 до 120 символов.' };
    if (typeof description !== 'string' || description.length > 2000)
        return { error: 'Описание должно быть строкой не длиннее 2000 символов.' };
    if (!PRIORITIES.includes(priority)) return { error: 'Недопустимый приоритет.' };
    if (!STATUSES.includes(status)) return { error: 'Недопустимый статус.' };
    return { task: { title: title.trim(), description: description.trim(), priority, status } };
}

function validateFilters({ status, priority, sort = 'desc' }) {
    if (status !== undefined && !STATUSES.includes(status)) return 'Недопустимый фильтр статуса.';
    if (priority !== undefined && !PRIORITIES.includes(priority)) return 'Недопустимый фильтр приоритета.';
    if (!['asc', 'desc'].includes(sort)) return 'Сортировка должна быть asc или desc.';
    return null;
}

module.exports = { validateTask, validateFilters };
