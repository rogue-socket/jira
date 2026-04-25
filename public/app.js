const STATUS_ORDER = ['To Do', 'In Progress', 'In Review', 'Testing', 'Done'];
const TYPE_ICONS = {
  Task: '📋',
  Bug: '🐞',
  Feature: '✨',
  Epic: '🚀'
};
const PROJECT_COLORS = [
  '#4c8dff', '#45b57a', '#f59e0b', '#ef4444', '#a855f7',
  '#06b6d4', '#84cc16', '#f43f5e', '#8b5cf6', '#14b8a6',
  '#eab308', '#10b981', '#3b82f6', '#f97316', '#64748b',
  '#22c55e', '#ec4899', '#0ea5e9', '#6366f1', '#d946ef'
];
const DEFAULT_ACCENT = '#5aa4ff';
const DEFAULT_ASSIGNEES = ['Yash', 'Claude'];
const API_BASE_URL = (window.__API_BASE_URL__ || '').replace(/\/+$/, '');
const API_PREFIX =
  typeof window.__API_PREFIX__ === 'string'
    ? window.__API_PREFIX__.replace(/\/+$/, '')
    : (window.location.pathname.startsWith('/jira/') ? '/jira' : '');

const state = {
  data: { projects: [], tasks: [] },
  selectedProjectId: null,
  currentView: 'overview',
  filters: {
    search: '',
    type: '',
    assignee: '',
    status: '',
    tag: ''
  }
};

const els = {
  projectList: document.getElementById('projectList'),
  overviewBtn: document.getElementById('overviewBtn'),
  newProjectBtn: document.getElementById('newProjectBtn'),
  newTaskGlobalBtn: document.getElementById('newTaskGlobalBtn'),
  viewTitle: document.getElementById('viewTitle'),
  taskCounter: document.getElementById('taskCounter'),
  board: document.getElementById('board'),
  mainContent: document.querySelector('.main-content'),
  overview: document.getElementById('overview'),
  themeToggle: document.getElementById('themeToggle'),
  searchInput: document.getElementById('searchInput'),
  filterType: document.getElementById('filterType'),
  filterAssignee: document.getElementById('filterAssignee'),
  filterStatus: document.getElementById('filterStatus'),
  filterTag: document.getElementById('filterTag'),
  taskModal: document.getElementById('taskModal'),
  taskForm: document.getElementById('taskForm'),
  taskModalTitle: document.getElementById('taskModalTitle'),
  deleteTaskBtn: document.getElementById('deleteTaskBtn'),
  taskId: document.getElementById('taskId'),
  taskProjectId: document.getElementById('taskProjectId'),
  taskTitle: document.getElementById('taskTitle'),
  taskDescription: document.getElementById('taskDescription'),
  taskStatus: document.getElementById('taskStatus'),
  taskType: document.getElementById('taskType'),
  taskAssignees: document.getElementById('taskAssignees'),
  taskTagsCheckboxes: document.getElementById('taskTagsCheckboxes'),
  taskTags: document.getElementById('taskTags'),
  taskTimestamps: document.getElementById('taskTimestamps'),
  projectModal: document.getElementById('projectModal'),
  projectForm: document.getElementById('projectForm'),
  projectModalTitle: document.getElementById('projectModalTitle'),
  deleteProjectBtn: document.getElementById('deleteProjectBtn'),
  projectId: document.getElementById('projectId'),
  projectName: document.getElementById('projectName'),
  projectDescription: document.getElementById('projectDescription'),
  projectColor: document.getElementById('projectColor'),
  projectAssignees: document.getElementById('projectAssignees'),
  projectRepoUrl: document.getElementById('projectRepoUrl'),
  projectDemoUrl: document.getElementById('projectDemoUrl'),
  projectColorPalette: document.getElementById('projectColorPalette'),
  archiveTaskBtn: document.getElementById('archiveTaskBtn')
};

function nowIso() {
  return new Date().toISOString();
}

function apiUrl(path) {
  if (API_BASE_URL) {
    return `${API_BASE_URL}${path}`;
  }
  return `${API_PREFIX}${path}`;
}

function shortDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString();
}

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
}

function getSelectedProject() {
  return state.data.projects.find((p) => p.id === state.selectedProjectId) || null;
}

function getTaskCountByProject(projectId) {
  return state.data.tasks.filter((t) => t.projectId === projectId && !t.archived).length;
}

function getProjectById(projectId) {
  return state.data.projects.find((p) => p.id === projectId) || null;
}

function ensureDefaultAssignees(list) {
  const normalized = Array.isArray(list)
    ? list.map((name) => (name || '').trim()).filter(Boolean)
    : [];
  return [...new Set([...DEFAULT_ASSIGNEES, ...normalized])];
}

function normalizeData(payload) {
  const projects = (Array.isArray(payload.projects) ? payload.projects : []).map((project) => ({
    ...project,
    assignees: ensureDefaultAssignees(project.assignees),
    repoUrl: project.repoUrl || '',
    demoUrl: project.demoUrl || ''
  }));

  const tasks = (Array.isArray(payload.tasks) ? payload.tasks : []).map((task) => {
    const copy = { ...task };
    delete copy.priority;
    // Migrate legacy single assignee to assignees array
    if (!Array.isArray(copy.assignees)) {
      copy.assignees = copy.assignee ? [copy.assignee] : [...DEFAULT_ASSIGNEES];
    }
    delete copy.assignee;
    return {
      ...copy,
      tags: Array.isArray(copy.tags) ? copy.tags : [],
      archived: copy.archived || false
    };
  });

  return { projects, tasks };
}

async function loadData() {
  const res = await fetch(apiUrl('/api/data'));
  if (!res.ok) throw new Error('Failed to load data');
  const payload = await res.json();
  state.data = normalizeData(payload);
}

async function persistData() {
  const res = await fetch(apiUrl('/api/data'), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state.data)
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: 'Save failed' }));
    throw new Error(error.error || 'Save failed');
  }
}

async function saveAndRender() {
  await persistData();
  render();
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getScopedAssignees() {
  const selected = getSelectedProject();
  return [...new Set(selected?.assignees || [])].sort();
}

function normalizeUrl(raw) {
  const value = (raw || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function refreshThemeIcon() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  els.themeToggle.textContent = isDark ? '☾' : '☀';
}

function applyProjectVisualIdentity(selectedProject) {
  const isProjectBoard = state.currentView === 'board' && selectedProject;
  const accent = isProjectBoard ? (selectedProject.color || DEFAULT_ACCENT) : DEFAULT_ACCENT;
  els.mainContent.style.setProperty('--project-accent', accent);
  els.mainContent.classList.toggle('project-themed', Boolean(isProjectBoard));
}

function renderProjectColorPalette(selectedColor = '#4c8dff') {
  els.projectColorPalette.innerHTML = PROJECT_COLORS.map((color) => `
    <button
      type="button"
      class="color-swatch ${color.toLowerCase() === (selectedColor || '').toLowerCase() ? 'active-swatch' : ''}"
      data-color="${color}"
      style="background:${color};"
      aria-label="Choose ${color}"
      title="${color}">
    </button>
  `).join('');

  els.projectColorPalette.querySelectorAll('[data-color]').forEach((swatch) => {
    swatch.addEventListener('click', () => {
      els.projectColor.value = swatch.dataset.color;
      renderProjectColorPalette(swatch.dataset.color);
    });
  });
}

function getBoardTasks() {
  let base = [];

  if (state.selectedProjectId) {
    base = state.data.tasks.filter((t) => t.projectId === state.selectedProjectId);
  } else {
    base = [...state.data.tasks];
  }

  const search = state.filters.search.toLowerCase().trim();

  return base
    .filter((t) => !t.archived)
    .filter((t) => {
      if (!search) return true;
      const hay = `${t.title || ''} ${t.description || ''}`.toLowerCase();
      return hay.includes(search);
    })
    .filter((t) => !state.filters.type || t.type === state.filters.type)
    .filter((t) => !state.filters.assignee || (t.assignees || []).some((a) => a.toLowerCase() === state.filters.assignee.toLowerCase()))
    .filter((t) => !state.filters.status || t.status === state.filters.status)
    .filter((t) => !state.filters.tag || (t.tags || []).includes(state.filters.tag));
}

function fillAssigneeFilter() {
  const current = state.filters.assignee;
  const assignees = getScopedAssignees();

  els.filterAssignee.innerHTML = '<option value="">All Assignees</option>';
  assignees.forEach((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    els.filterAssignee.appendChild(option);
  });

  if (assignees.includes(current)) {
    els.filterAssignee.value = current;
  } else {
    state.filters.assignee = '';
    els.filterAssignee.value = '';
  }
}

function fillTagFilter() {
  const currentTag = state.filters.tag;
  let tasks;
  if (state.selectedProjectId) {
    tasks = state.data.tasks.filter((t) => t.projectId === state.selectedProjectId && !t.archived);
  } else {
    tasks = state.data.tasks.filter((t) => !t.archived);
  }

  const tagSet = new Set();
  tasks.forEach((t) => {
    if (Array.isArray(t.tags)) t.tags.forEach((tag) => { if (tag) tagSet.add(tag); });
  });
  const tags = [...tagSet].sort((a, b) => a.localeCompare(b));

  els.filterTag.innerHTML = '<option value="">All Tags</option>';
  tags.forEach((tag) => {
    const count = tasks.filter((t) => (t.tags || []).includes(tag)).length;
    const option = document.createElement('option');
    option.value = tag;
    option.textContent = `${tag} (${count})`;
    els.filterTag.appendChild(option);
  });

  if (tags.includes(currentTag)) {
    els.filterTag.value = currentTag;
  } else {
    state.filters.tag = '';
    els.filterTag.value = '';
  }
}

function fillProjectSelect(selectEl, selectedId) {
  const projects = state.data.projects;
  selectEl.innerHTML = '';

  projects.forEach((p) => {
    const option = document.createElement('option');
    option.value = p.id;
    option.textContent = p.name;
    selectEl.appendChild(option);
  });

  if (projects.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No projects available';
    selectEl.appendChild(option);
    selectEl.value = '';
    return;
  }

  const fallback = state.selectedProjectId || projects[0].id;
  selectEl.value = selectedId || fallback;
}

function fillTaskAssigneeCheckboxes(projectId, selectedAssignees = [...DEFAULT_ASSIGNEES]) {
  const project = getProjectById(projectId);
  const names = [...new Set(project?.assignees || [])].sort();
  const selected = Array.isArray(selectedAssignees) ? selectedAssignees : [selectedAssignees].filter(Boolean);

  els.taskAssignees.innerHTML = '';

  names.forEach((name) => {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = name;
    cb.checked = selected.includes(name);
    label.appendChild(cb);
    label.appendChild(document.createTextNode(name));
    els.taskAssignees.appendChild(label);
  });
}

function getSelectedTaskAssignees() {
  return [...els.taskAssignees.querySelectorAll('input[type=checkbox]:checked')].map((cb) => cb.value);
}

function renderProjectSidebar() {
  els.projectList.innerHTML = '';

  state.data.projects.forEach((project) => {
    const button = document.createElement('div');
    button.className = `project-item ${state.selectedProjectId === project.id && state.currentView === 'board' ? 'active-link' : ''}`;
    button.dataset.projectId = project.id;
    button.setAttribute('role', 'button');
    button.setAttribute('tabindex', '0');

    button.innerHTML = `
      <div class="project-item-header">
        <span><span class="project-dot" style="background:${escapeHtml(project.color || '#4c8dff')};display:inline-block;"></span> ${escapeHtml(project.name)}</span>
        <span>
          <small>${getTaskCountByProject(project.id)}</small>
          <button class="btn icon-only" data-edit-project="${escapeHtml(project.id)}" type="button" title="Edit Project" aria-label="Edit Project">✎</button>
        </span>
      </div>
      <small>${escapeHtml(project.description || '')}</small>
      <small class="project-links">
        ${project.repoUrl ? `<a href="${escapeHtml(project.repoUrl)}" target="_blank" rel="noopener noreferrer" data-project-link="1" title="Repository"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M2 2.5A2.5 2.5 0 014.5 0h8.75a.75.75 0 01.75.75v12.5a.75.75 0 01-.75.75h-2.5a.75.75 0 010-1.5h1.75v-2h-8a1 1 0 00-.714 1.7.75.75 0 01-1.072 1.05A2.495 2.495 0 012 11.5v-9zm10.5-1h-8a1 1 0 00-1 1v6.708A2.486 2.486 0 014.5 9h8V1.5zM5 12.25v3.25a.25.25 0 00.4.2l1.45-1.087a.25.25 0 01.3 0L8.6 15.7a.25.25 0 00.4-.2v-3.25a.25.25 0 00-.25-.25h-3.5a.25.25 0 00-.25.25z"/></svg></a>` : ''}
        ${project.demoUrl ? `<a href="${escapeHtml(project.demoUrl)}" target="_blank" rel="noopener noreferrer" data-project-link="1" title="Live Demo"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M3.75 2A1.75 1.75 0 002 3.75v8.5c0 .966.784 1.75 1.75 1.75h8.5A1.75 1.75 0 0014 12.25v-3.5a.75.75 0 00-1.5 0v3.5a.25.25 0 01-.25.25h-8.5a.25.25 0 01-.25-.25v-8.5a.25.25 0 01.25-.25h3.5a.75.75 0 000-1.5h-3.5z"/><path d="M10 1a.75.75 0 000 1.5h2.44L7.22 7.72a.75.75 0 001.06 1.06l5.22-5.22V6a.75.75 0 001.5 0V1.75a.75.75 0 00-.75-.75H10z"/></svg></a>` : ''}
      </small>
    `;

    const activate = () => {
      state.selectedProjectId = project.id;
      state.currentView = 'board';
      render();
    };

    button.addEventListener('click', activate);
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    });

    button.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      openProjectModal(project.id);
    });

    const editBtn = button.querySelector('[data-edit-project]');
    editBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      openProjectModal(project.id);
    });
    button.querySelectorAll('[data-project-link]').forEach((link) => {
      link.addEventListener('click', (event) => event.stopPropagation());
    });

    els.projectList.appendChild(button);
  });

  els.overviewBtn.classList.toggle('active-link', state.currentView === 'overview');
}

function renderOverview() {
  const activeTasks = state.data.tasks.filter((t) => !t.archived);
  const totals = STATUS_ORDER.reduce((acc, status) => {
    acc[status] = activeTasks.filter((t) => t.status === status).length;
    return acc;
  }, {});

  const recent = [...activeTasks]
    .sort((a, b) => new Date(b.updatedDate || b.createdDate) - new Date(a.updatedDate || a.createdDate))
    .slice(0, 8);

  const rows = state.data.projects.map((project) => {
    const projectTasks = activeTasks.filter((t) => t.projectId === project.id);
    const byStatus = STATUS_ORDER.map((s) => projectTasks.filter((t) => t.status === s).length);
    return `
      <tr>
        <td><span class="project-inline"><span class="color-dot" style="background:${escapeHtml(project.color || DEFAULT_ACCENT)};"></span>${escapeHtml(project.name)}</span></td>
        ${byStatus.map((count) => `<td>${count}</td>`).join('')}
        <td>${projectTasks.length}</td>
      </tr>
    `;
  }).join('');

  els.overview.innerHTML = `
    <div class="summary-grid">
      ${STATUS_ORDER.map((status) => `<div class="summary-card"><strong>${status}</strong><div>${totals[status] || 0}</div></div>`).join('')}
    </div>

    <div class="panel">
      <h4>Project Summary</h4>
      <table class="table-like">
        <thead>
          <tr>
            <th>Project</th>
            ${STATUS_ORDER.map((s) => `<th>${s}</th>`).join('')}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="7">No projects found</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="panel">
      <h4>Recently Updated</h4>
      <table class="table-like">
        <thead><tr><th>Task</th><th>Project</th><th>Status</th><th>Updated</th></tr></thead>
        <tbody>
          ${recent.map((task) => {
            const project = getProjectById(task.projectId);
            const projectColor = project?.color || DEFAULT_ACCENT;
            return `<tr>
              <td><span class="project-inline"><span class="color-dot" style="background:${escapeHtml(projectColor)};"></span>${escapeHtml(task.title)}</span></td>
              <td><span class="project-chip" style="--chip-color:${escapeHtml(projectColor)};">${escapeHtml(project ? project.name : '-')}</span></td>
              <td>${escapeHtml(task.status)}</td>
              <td>${shortDate(task.updatedDate || task.createdDate)}</td>
            </tr>`;
          }).join('') || '<tr><td colspan="4">No tasks found</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

function taskCardMarkup(task) {
  const icon = TYPE_ICONS[task.type] || '•';
  const project = getProjectById(task.projectId);
  const projectColor = project?.color || DEFAULT_ACCENT;
  return `
    <article class="card" draggable="true" data-task-id="${escapeHtml(task.id)}" data-type="${escapeHtml(task.type || 'Task')}" style="border-left: 4px solid ${escapeHtml(projectColor)};">
      <button class="card-archive-btn" data-archive-task="${escapeHtml(task.id)}" title="Archive">&#x1F4E5;</button>
      <div class="card-title">${escapeHtml(task.title)}</div>
      ${task.completedDate ? '<div class="card-completed">' + shortDate(task.completedDate) + '</div>' : ''}
      <div class="card-meta">
        <span class="badge type-badge">${escapeHtml(icon)} ${escapeHtml(task.type || 'Task')}</span>
        <span>${(task.assignees || []).length > 0 ? task.assignees.map((a) => '<span class="assignee-chip">@' + escapeHtml(a) + '</span>').join(' ') : '<span class="assignee-chip">Unassigned</span>'}</span>
        
      </div>
      ${(task.tags || []).length > 0 ? `<div class="card-tags">${task.tags.map((tag) => `<span class="tag-chip${state.filters.tag === tag ? ' active-filter' : ''}">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
    </article>
  `;
}

function renderBoard() {
  const tasks = getBoardTasks().sort((a, b) => new Date(b.updatedDate || b.createdDate) - new Date(a.updatedDate || a.createdDate));

  els.board.innerHTML = STATUS_ORDER.map((status) => {
    const list = tasks.filter((t) => t.status === status).map(taskCardMarkup).join('');
    return `
      <section class="column" data-status="${status}">
        <div class="column-header">
          <h3>${status}</h3>
          <button class="btn icon-only" data-add-status="${status}" title="Add Task to ${status}" aria-label="Add Task to ${status}">＋</button>
        </div>
        <div class="task-list" data-drop-status="${status}">${list}</div>
      </section>
    `;
  }).join('');

  els.board.querySelectorAll('[data-add-status]').forEach((button) => {
    button.addEventListener('click', () => openTaskModal(null, button.dataset.addStatus));
  });

  // Archive buttons on cards
  els.board.querySelectorAll('.card-archive-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await archiveTask(btn.dataset.archiveTask);
    });
  });

  els.board.querySelectorAll('.card').forEach((cardEl) => {
    cardEl.addEventListener('click', () => openTaskModal(cardEl.dataset.taskId));
    cardEl.addEventListener('dragstart', (event) => {
      event.dataTransfer.setData('text/plain', cardEl.dataset.taskId);
      cardEl.classList.add('dragging');
    });
    cardEl.addEventListener('dragend', () => cardEl.classList.remove('dragging'));
  });

  els.board.querySelectorAll('.task-list').forEach((listEl) => {
    listEl.addEventListener('dragover', (event) => {
      event.preventDefault();
      listEl.closest('.column').classList.add('drag-over');
    });

    listEl.addEventListener('dragleave', () => {
      listEl.closest('.column').classList.remove('drag-over');
    });

    listEl.addEventListener('drop', async (event) => {
      event.preventDefault();
      const taskId = event.dataTransfer.getData('text/plain');
      const nextStatus = listEl.dataset.dropStatus;
      listEl.closest('.column').classList.remove('drag-over');
      await moveTask(taskId, nextStatus);
    });
  });

}

async function moveTask(taskId, nextStatus) {
  const task = state.data.tasks.find((t) => t.id === taskId);
  if (!task || task.status === nextStatus) return;
  task.status = nextStatus;
  task.updatedDate = nowIso();
  if (nextStatus === 'Done') {
    task.completedDate = nowIso();
  } else {
    delete task.completedDate;
  }

  try {
    await saveAndRender();
  } catch (error) {
    alert(error.message);
  }
}

function openModal(modal) {
  modal.classList.remove('hidden');
  // Auto-focus title if it's the task modal
  if (modal === els.taskModal) {
    setTimeout(() => els.taskTitle.focus(), 50);
  }
}

function closeModal(modal) {
  modal.classList.add('hidden');
}

function getAllKnownTags(projectId) {
  const tagSet = new Set();
  state.data.tasks.forEach((t) => {
    if (projectId && t.projectId !== projectId) return;
    if (Array.isArray(t.tags)) t.tags.forEach((tag) => { if (tag) tagSet.add(tag); });
  });
  return [...tagSet].sort((a, b) => a.localeCompare(b));
}

function renderTagCheckboxes(selectedTags = [], projectId = null) {
  const known = getAllKnownTags(projectId);
  els.taskTagsCheckboxes.innerHTML = '';
  known.forEach((tag) => {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = tag;
    cb.checked = selectedTags.includes(tag);
    if (cb.checked) label.classList.add('checked');
    label.appendChild(cb);
    label.appendChild(document.createTextNode(tag));
    cb.addEventListener('change', () => {
      label.classList.toggle('checked', cb.checked);
    });
    els.taskTagsCheckboxes.appendChild(label);
  });
}

function getSelectedTags() {
  // Combine checked checkboxes + new tags from input
  const checked = [...els.taskTagsCheckboxes.querySelectorAll('input:checked')].map((cb) => cb.value);
  const newTags = els.taskTags.value.split(',').map((v) => v.trim()).filter(Boolean);
  return [...new Set([...checked, ...newTags])];
}

function openTaskModal(taskId = null, defaultStatus = 'To Do') {
  fillProjectSelect(els.taskProjectId, null);
  const task = taskId ? state.data.tasks.find((t) => t.id === taskId) : null;

  if (task) {
    els.taskModalTitle.textContent = '✎ Task';
    els.taskId.value = task.id;
    els.taskProjectId.value = task.projectId;
    els.taskTitle.value = task.title || '';
    els.taskDescription.value = task.description || '';
    els.taskStatus.value = task.status || 'To Do';
    setTaskType(task.type || 'Task');
    const taskTagList = Array.isArray(task.tags) ? task.tags : [];
    renderTagCheckboxes(taskTagList, task.projectId);
    els.taskTags.value = '';
    els.taskTimestamps.innerHTML = `Created: ${shortDate(task.createdDate)}<br/>Updated: ${shortDate(task.updatedDate)}${task.completedDate ? '<br/>Completed: ' + shortDate(task.completedDate) : ''}`;
    fillTaskAssigneeCheckboxes(task.projectId, task.assignees || []);
    els.deleteTaskBtn.classList.remove('hidden');
    els.archiveTaskBtn.classList.remove('hidden');
  } else {
    els.taskModalTitle.textContent = '＋ Task';
    els.taskId.value = '';
    els.taskTitle.value = '';
    els.taskDescription.value = '';
    els.taskStatus.value = defaultStatus;
    setTaskType('Task');
    renderTagCheckboxes([], els.taskProjectId.value || state.selectedProjectId || '');
    els.taskTags.value = '';
    els.taskTimestamps.textContent = 'New task will get timestamps on save.';
    fillTaskAssigneeCheckboxes(els.taskProjectId.value || state.selectedProjectId || '', [...DEFAULT_ASSIGNEES]);
    els.deleteTaskBtn.classList.add('hidden');
    els.archiveTaskBtn.classList.add('hidden');
  }

  if (!els.taskProjectId.value) {
    els.taskProjectId.value = state.selectedProjectId || state.data.projects[0]?.id || '';
  }

  fillTaskAssigneeCheckboxes(els.taskProjectId.value, task?.assignees || [...DEFAULT_ASSIGNEES]);
  openModal(els.taskModal);
}

async function handleTaskSubmit(event) {
  event.preventDefault();

  if (state.data.projects.length === 0) {
    alert('Create a project first.');
    return;
  }

  const id = els.taskId.value;
  const payload = {
    projectId: els.taskProjectId.value,
    title: els.taskTitle.value.trim(),
    description: els.taskDescription.value.trim(),
    status: els.taskStatus.value,
    type: getTaskType(),
    assignees: getSelectedTaskAssignees(),
    tags: getSelectedTags()
  };

  if (!payload.projectId || !payload.title) {
    alert('Task title and project are required.');
    return;
  }

  const timestamp = nowIso();

  if (id) {
    const task = state.data.tasks.find((t) => t.id === id);
    if (!task) return;
    Object.assign(task, payload, { updatedDate: timestamp });
    if (payload.status === 'Done' && !task.completedDate) {
      task.completedDate = timestamp;
    } else if (payload.status !== 'Done') {
      delete task.completedDate;
    }
  } else {
    state.data.tasks.push({
      id: generateId('task'),
      createdDate: timestamp,
      updatedDate: timestamp,
      ...payload
    });
  }

  try {
    await saveAndRender();
    closeModal(els.taskModal);
  } catch (error) {
    alert(error.message);
  }
}

async function handleTaskArchive() {
  const id = els.taskId.value;
  if (!id) return;
  await archiveTask(id);
  closeModal(els.taskModal);
}

async function handleTaskDelete() {
  const id = els.taskId.value;
  if (!id) return;

  const confirmed = window.confirm('Delete this task?');
  if (!confirmed) return;

  state.data.tasks = state.data.tasks.filter((t) => t.id !== id);

  try {
    await saveAndRender();
    closeModal(els.taskModal);
  } catch (error) {
    alert(error.message);
  }
}

function openProjectModal(projectId = null) {
  const project = projectId ? state.data.projects.find((p) => p.id === projectId) : null;

  if (project) {
    els.projectModalTitle.textContent = '✎ Project';
    els.projectId.value = project.id;
    els.projectName.value = project.name || '';
    els.projectDescription.value = project.description || '';
    els.projectColor.value = project.color || '#4c8dff';
    els.projectAssignees.value = ensureDefaultAssignees(project.assignees).join(', ');
    els.projectRepoUrl.value = project.repoUrl || '';
    els.projectDemoUrl.value = project.demoUrl || '';
    renderProjectColorPalette(project.color || '#4c8dff');
    els.deleteProjectBtn.classList.remove('hidden');
  } else {
    els.projectModalTitle.textContent = '＋ Project';
    els.projectId.value = '';
    els.projectName.value = '';
    els.projectDescription.value = '';
    els.projectColor.value = '#4c8dff';
    els.projectAssignees.value = DEFAULT_ASSIGNEES.join(', ');
    els.projectRepoUrl.value = '';
    els.projectDemoUrl.value = '';
    renderProjectColorPalette('#4c8dff');
    els.deleteProjectBtn.classList.add('hidden');
  }

  openModal(els.projectModal);
}

async function handleProjectSubmit(event) {
  event.preventDefault();

  const id = els.projectId.value;
  const name = els.projectName.value.trim();
  const description = els.projectDescription.value.trim();
  const color = els.projectColor.value;
  const assignees = ensureDefaultAssignees(els.projectAssignees.value.split(','));
  const repoUrl = normalizeUrl(els.projectRepoUrl.value);
  const demoUrl = normalizeUrl(els.projectDemoUrl.value);

  if (!name) {
    alert('Project name is required.');
    return;
  }

  if (id) {
    const project = state.data.projects.find((p) => p.id === id);
    if (!project) return;
    Object.assign(project, { name, description, color, assignees, repoUrl, demoUrl });
  } else {
    const newProject = {
      id: generateId('proj'),
      name,
      description,
      color,
      assignees,
      repoUrl,
      demoUrl,
      createdDate: nowIso()
    };
    state.data.projects.push(newProject);
    state.selectedProjectId = newProject.id;
    state.currentView = 'board';
  }

  try {
    await saveAndRender();
    closeModal(els.projectModal);
  } catch (error) {
    alert(error.message);
  }
}

async function handleProjectDelete() {
  const id = els.projectId.value;
  if (!id) return;

  const linkedTasks = state.data.tasks.filter((t) => t.projectId === id).length;
  const confirmed = window.confirm(`Delete this project and ${linkedTasks} task(s)?`);
  if (!confirmed) return;

  state.data.projects = state.data.projects.filter((p) => p.id !== id);
  state.data.tasks = state.data.tasks.filter((t) => t.projectId !== id);

  if (state.selectedProjectId === id) {
    state.selectedProjectId = null;
    state.currentView = 'overview';
  }

  try {
    await saveAndRender();
    closeModal(els.projectModal);
  } catch (error) {
    alert(error.message);
  }
}

async function archiveTask(taskId) {
  const task = state.data.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.archived = true;
  task.archivedDate = nowIso();
  task.updatedDate = nowIso();
  try {
    await saveAndRender();
  } catch (error) {
    alert(error.message);
  }
}

async function restoreTask(taskId) {
  const task = state.data.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.archived = false;
  delete task.archivedDate;
  task.updatedDate = nowIso();
  try {
    await saveAndRender();
  } catch (error) {
    alert(error.message);
  }
}

async function deleteArchivedTask(taskId) {
  if (!window.confirm('Permanently delete this task?')) return;
  state.data.tasks = state.data.tasks.filter((t) => t.id !== taskId);
  try {
    await saveAndRender();
  } catch (error) {
    alert(error.message);
  }
}

function renderArchiveDrawer() {
  // Determine which project(s) to show archive for
  let projectId = null;
  let projectColor = DEFAULT_ACCENT;

  if (state.selectedProjectId) {
    projectId = state.selectedProjectId;
    const p = getProjectById(projectId);
    if (p) projectColor = p.color || DEFAULT_ACCENT;
  }

  const archived = state.data.tasks
    .filter((t) => t.archived && (projectId ? t.projectId === projectId : true))
    .sort((a, b) => new Date(b.archivedDate || b.updatedDate) - new Date(a.archivedDate || a.updatedDate));

  if (archived.length === 0) return; // Don't show drawer if no archived tasks

  const isOpen = state._archiveOpen ? 'open' : '';

  const drawer = document.createElement('div');
  drawer.className = `archive-drawer ${isOpen}`;
  drawer.innerHTML = `
    <button class="archive-toggle">
      <span class="archive-arrow">&#x25B6;</span>
      Archive
      <span class="archive-count">${archived.length}</span>
    </button>
    <div class="archive-body">
      <div class="archive-list">
        ${archived.map((task) => {
          const tp = getProjectById(task.projectId);
          const tc = tp?.color || DEFAULT_ACCENT;
          return `
          <div class="archive-item">
            <div class="ai-color" style="background:${escapeHtml(tc)}"></div>
            <div class="ai-body">
              <div class="ai-title">${escapeHtml(task.title)}</div>
              <div class="ai-meta">
                <span class="badge type-badge">${TYPE_ICONS[task.type] || '•'} ${escapeHtml(task.type || 'Task')}</span>
                <span>${(task.assignees || []).map((a) => '@' + escapeHtml(a)).join(', ') || 'Unassigned'}</span>
                ${false ? `<span class="project-chip" style="--chip-color:${escapeHtml(tc)};">${escapeHtml(tp.name)}</span>` : ''}
                <span>Archived: ${shortDate(task.archivedDate || task.updatedDate)}</span>
              </div>
            </div>
            <button class="restore-btn" data-restore-task="${escapeHtml(task.id)}">Restore</button>
            <button class="delete-btn" data-delete-archived="${escapeHtml(task.id)}" title="Delete permanently">&#x1F5D1;</button>
          </div>`;
        }).join('')}
      </div>
    </div>
  `;

  drawer.querySelector('.archive-toggle').addEventListener('click', () => {
    state._archiveOpen = !state._archiveOpen;
    drawer.classList.toggle('open');
  });

  drawer.querySelectorAll('[data-restore-task]').forEach((btn) => {
    btn.addEventListener('click', () => restoreTask(btn.dataset.restoreTask));
  });
  drawer.querySelectorAll('[data-delete-archived]').forEach((btn) => {
    btn.addEventListener('click', () => deleteArchivedTask(btn.dataset.deleteArchived));
  });

  els.mainContent.appendChild(drawer);
}

function render() {
  fillAssigneeFilter();
  fillTagFilter();
  renderProjectSidebar();

  const selectedProject = getSelectedProject();
  applyProjectVisualIdentity(selectedProject);
  const tasksForCounter = getBoardTasks();

  if (state.currentView === 'overview') {
    els.viewTitle.textContent = '◫ Overview';
    els.taskCounter.textContent = `${state.data.tasks.filter((t) => !t.archived).length} total task(s)`;
    els.overview.classList.remove('hidden');
    els.board.classList.add('hidden');
    // Remove archive drawer in overview
    const oldDrawer2 = els.mainContent.querySelector('.archive-drawer');
    if (oldDrawer2) oldDrawer2.remove();
    renderOverview();
    return;
  }

  const title = selectedProject ? selectedProject.name : 'Board';
  els.viewTitle.textContent = title;
  els.taskCounter.textContent = `${tasksForCounter.length} task(s) shown`;
  els.overview.classList.add('hidden');
  els.board.classList.remove('hidden');
  renderBoard();

  // Remove old archive drawer and re-render
  const oldDrawer = els.mainContent.querySelector('.archive-drawer');
  if (oldDrawer) oldDrawer.remove();
  renderArchiveDrawer();
}

/* ── Browser history ──────────────────────────────────────────────────── */
let _skipPush = false;

function viewState() {
  return {
    currentView: state.currentView,
    selectedProjectId: state.selectedProjectId,
  };
}

function pushView() {
  if (_skipPush) return;
  history.pushState(viewState(), '');
}

function restoreView(vs) {
  if (!vs) return;
  _skipPush = true;
  state.currentView = vs.currentView || 'overview';
  state.selectedProjectId = vs.selectedProjectId || null;
  render();
  _skipPush = false;
}

window.addEventListener('popstate', (e) => {
  if (e.state) {
    restoreView(e.state);
  } else {
    // No state = initial page load state
    _skipPush = true;
    state.currentView = 'overview';
    state.selectedProjectId = null;
    render();
    _skipPush = false;
  }
});

function setTaskType(type) {
  document.querySelectorAll('#taskType .type-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === type);
  });
}

function getTaskType() {
  const active = document.querySelector('#taskType .type-btn.active');
  return active ? active.dataset.type : 'Task';
}

function wireEvents() {
  // Type selector buttons
  document.querySelectorAll('#taskType .type-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTaskType(btn.dataset.type));
  });

  // Sidebar collapse/expand
  const shell = document.querySelector('.app-shell');
  const collapseBtn = document.getElementById('sidebarCollapseBtn');
  const expandBtn = document.getElementById('sidebarExpandBtn');

  collapseBtn.addEventListener('click', () => {
    shell.classList.add('sidebar-collapsed');
    expandBtn.style.display = 'block';
  });
  expandBtn.addEventListener('click', () => {
    shell.classList.remove('sidebar-collapsed');
    expandBtn.style.display = 'none';
  });

  els.overviewBtn.addEventListener('click', () => {
    state.currentView = 'overview';
    pushView();
    render();
  });

  els.newProjectBtn.addEventListener('click', () => openProjectModal());

  els.newTaskGlobalBtn.addEventListener('click', () => {
    if (state.data.projects.length === 0) {
      alert('Create a project first.');
      return;
    }
    openTaskModal(null, 'To Do');
  });

  els.taskProjectId.addEventListener('change', () => {
    fillTaskAssigneeCheckboxes(els.taskProjectId.value, [...DEFAULT_ASSIGNEES]);
    // Re-render tag checkboxes scoped to new project, preserving current selections
    const currentChecked = [...els.taskTagsCheckboxes.querySelectorAll('input:checked')].map((cb) => cb.value);
    renderTagCheckboxes(currentChecked, els.taskProjectId.value);
  });

  els.taskForm.addEventListener('submit', handleTaskSubmit);
  els.deleteTaskBtn.addEventListener('click', handleTaskDelete);
  els.archiveTaskBtn.addEventListener('click', handleTaskArchive);

  els.projectForm.addEventListener('submit', handleProjectSubmit);
  els.deleteProjectBtn.addEventListener('click', handleProjectDelete);

  els.searchInput.addEventListener('input', (event) => {
    state.filters.search = event.target.value;
    render();
  });

  els.filterType.addEventListener('change', (event) => {
    state.filters.type = event.target.value;
    render();
  });

  els.filterAssignee.addEventListener('change', (event) => {
    state.filters.assignee = event.target.value;
    render();
  });

  els.filterStatus.addEventListener('change', (event) => {
    state.filters.status = event.target.value;
    render();
  });

  els.filterTag.addEventListener('change', (event) => {
    state.filters.tag = event.target.value;
    render();
  });

  els.themeToggle.addEventListener('click', () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    refreshThemeIcon();
  });

  els.projectColor.addEventListener('input', () => {
    renderProjectColorPalette(els.projectColor.value);
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const modal = document.getElementById(btn.dataset.close);
      closeModal(modal);
    });
  });

  [els.taskModal, els.projectModal].forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal(modal);
    });
  });
}

async function bootstrap() {
  wireEvents();
  renderProjectColorPalette('#4c8dff');
  refreshThemeIcon();

  try {
    await loadData();
  } catch (error) {
    alert(`Failed to load app data: ${error.message}`);
  }

  if (state.data.projects.length > 0) {
    state.selectedProjectId = state.data.projects[0].id;
  }

  // Set initial history state
  history.replaceState(viewState(), '');
  render();
}

bootstrap();
