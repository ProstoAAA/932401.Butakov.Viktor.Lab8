const $ = (id) => document.getElementById(id);
const form = $('task-form');
const dialog = $('task-dialog');
const list = $('task-list');
const statusNames = { pending: 'Ожидает', in_progress: 'В работе', done: 'Выполнено' };
const priorityNames = { low: 'Низкий', medium: 'Средний', high: 'Высокий' };
let editingId = null;
let saving = false;
let mutating = false;
let loadVersion = 0;

function showMessage(element, message = '') {
    element.textContent = message;
    element.hidden = !message;
}

// Единая функция обращения к REST API, включая обработку ошибок HTTP.
async function api(url, method = 'GET', body) {
    let response;
    try {
        response = await fetch(url, {
            method,
            ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        });
    } catch {
        throw new Error('Нет связи с сервером. Проверьте, запущен ли он.');
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const messages = { 400: 'Проверьте введённые данные.', 404: 'Задача не найдена.', 500: 'Ошибка сервера.' };
        throw new Error(data?.error || messages[response.status] || `Ошибка HTTP ${response.status}`);
    }
    if (data === null) throw new Error('Сервер вернул некорректный ответ.');
    return data;
}

function getQuery() {
    const query = new URLSearchParams({ sort: $('filter-sort').value });
    if ($('filter-status').value) query.set('status', $('filter-status').value);
    if ($('filter-priority').value) query.set('priority', $('filter-priority').value);
    return query.toString();
}

function renderStats(stats) {
    const percent = stats.total ? Math.round(stats.done / stats.total * 100) : 0;
    $('percent').textContent = `${percent}%`;
    $('progress').value = percent;
    $('progress-text').textContent = `Выполнено ${stats.done} из ${stats.total} задач`;
    $('pending-count').textContent = stats.pending;
    $('active-count').textContent = stats.in_progress;
    $('done-count').textContent = stats.done;
}

function renderTasks(tasks) {
    const fragment = document.createDocumentFragment();
    for (const task of tasks) {
        const card = $('task-template').content.cloneNode(true);
        card.querySelector('li').dataset.status = task.status;
        const priority = card.querySelector('.priority-tag');
        priority.dataset.value = task.priority;
        priority.textContent = `${priorityNames[task.priority]} приоритет`;
        card.querySelector('.status-tag').textContent = statusNames[task.status];
        card.querySelector('h3').textContent = task.title;
        card.querySelector('.description').textContent = task.description || 'Без описания';
        const time = card.querySelector('time');
        const date = new Date(task.created_at.replace(' ', 'T') + 'Z');
        time.dateTime = date.toISOString();
        time.textContent = `Создано: ${date.toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })}`;
        const edit = card.querySelector('.edit');
        const complete = card.querySelector('.complete');
        const remove = card.querySelector('.delete');
        edit.setAttribute('aria-label', `Изменить задачу: ${task.title}`);
        edit.addEventListener('click', () => openDialog(task));
        const done = task.status === 'done';
        complete.textContent = done ? 'Вернуть' : 'Выполнить';
        complete.setAttribute('aria-label', `${done ? 'Вернуть в работу' : 'Выполнить'} задачу: ${task.title}`);
        complete.addEventListener('click', () => changeStatus(task));
        remove.setAttribute('aria-label', `Удалить задачу: ${task.title}`);
        remove.addEventListener('click', () => deleteTask(task));
        fragment.append(card);
    }
    list.replaceChildren(fragment);
    $('visible-count').textContent = `Показано: ${tasks.length}`;
    showMessage($('empty'), tasks.length ? '' : 'Задач пока нет или они не соответствуют фильтрам.');
}

async function loadTasks() {
    const version = ++loadVersion;
    list.setAttribute('aria-busy', 'true');
    showMessage($('error'));
    $('retry').hidden = true;
    try {
        const [tasks, stats] = await Promise.all([api(`/api/tasks?${getQuery()}`), api('/api/tasks/stats')]);
        // Не отображаем устаревший результат при быстром переключении фильтров.
        if (version !== loadVersion) return;
        renderTasks(tasks);
        renderStats(stats);
    } catch (error) {
        if (version !== loadVersion) return;
        showMessage($('error'), error.message);
        $('retry').hidden = false;
    } finally {
        if (version === loadVersion) list.setAttribute('aria-busy', 'false');
    }
}

function openDialog(task = null) {
    if (mutating || saving) return;
    editingId = task?.id ?? null;
    form.reset();
    showMessage($('form-error'));
    $('dialog-title').textContent = task ? 'Редактирование задачи' : 'Новая задача';
    if (task) {
        for (const key of ['title', 'description', 'priority', 'status']) form.elements[key].value = task[key] ?? '';
    }
    dialog.showModal();
    $('title').focus();
}

function closeDialog() { if (!saving) dialog.close(); }

function validateForm(data) {
    if (!data.title.trim() || data.title.trim().length > 120) return 'Название должно содержать от 1 до 120 символов.';
    if (data.description.length > 2000) return 'Описание не должно превышать 2000 символов.';
    if (!Object.hasOwn(priorityNames, data.priority) || !Object.hasOwn(statusNames, data.status)) return 'Выберите допустимые приоритет и статус.';
    return '';
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving || mutating) return;
    const data = Object.fromEntries(new FormData(form));
    const error = validateForm(data);
    if (error) return showMessage($('form-error'), error);
    data.title = data.title.trim();
    const id = editingId;
    saving = true;
    $('save-task').disabled = true;
    showMessage($('form-error'));
    try {
        await api(id === null ? '/api/tasks' : `/api/tasks/${id}`, id === null ? 'POST' : 'PUT', data);
        dialog.close();
        showMessage($('notice'), id === null ? 'Задача добавлена.' : 'Изменения сохранены.');
        await loadTasks();
    } catch (error) {
        showMessage($('form-error'), error.message);
    } finally {
        saving = false;
        $('save-task').disabled = false;
    }
});

// Общий механизм для быстрых действий, чтобы не дублировать обработку ошибок.
async function mutate(action, message) {
    if (mutating || saving) return;
    mutating = true;
    showMessage($('notice'));
    showMessage($('error'));
    try {
        await action();
        showMessage($('notice'), message);
        await loadTasks();
    } catch (error) { showMessage($('error'), error.message); }
    finally { mutating = false; }
}

function changeStatus(task) {
    const status = task.status === 'done' ? 'in_progress' : 'done';
    return mutate(() => api(`/api/tasks/${task.id}`, 'PUT', {
        title: task.title, description: task.description || '', priority: task.priority, status
    }), 'Статус изменён.');
}

function deleteTask(task) {
    if (mutating || saving || !window.confirm(`Удалить задачу «${task.title}»?`)) return;
    return mutate(() => api(`/api/tasks/${task.id}`, 'DELETE'), 'Задача удалена.');
}

$('add-task').addEventListener('click', () => openDialog());
$('close-dialog').addEventListener('click', closeDialog);
$('cancel-dialog').addEventListener('click', closeDialog);
dialog.addEventListener('cancel', (event) => { if (saving) event.preventDefault(); });
for (const id of ['filter-status', 'filter-priority', 'filter-sort']) $(id).addEventListener('change', loadTasks);
$('reset-filters').addEventListener('click', () => {
    $('filter-status').value = '';
    $('filter-priority').value = '';
    $('filter-sort').value = 'desc';
    loadTasks();
});
$('retry').addEventListener('click', loadTasks);

// Как в предыдущей работе, сохраняем только настройку темы в localStorage.
function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('theme-button').textContent = theme === 'dark' ? 'Светлая тема' : 'Тёмная тема';
    $('theme-button').setAttribute('aria-pressed', String(theme === 'dark'));
}
let initialTheme = 'light';
try { if (localStorage.getItem('theme') === 'dark') initialTheme = 'dark'; } catch { /* хранилище недоступно */ }
applyTheme(initialTheme);
$('theme-button').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    try { localStorage.setItem('theme', theme); } catch { /* тема всё равно переключится */ }
});
loadTasks();
