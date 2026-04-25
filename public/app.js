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
  showAllProjects: false,
  filters: {
    search: '',
    type: '',
    assignee: '',
    status: ''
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
  allProjectsToggle: document.getElementById('allProjectsToggle'),
  searchInput: document.getElementById('searchInput'),
  filterType: document.getElementById('filterType'),
  filterAssignee: document.getElementById('filterAssignee'),
  filterStatus: document.getElementById('filterStatus'),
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
  projectColorPalette: document.getElementById('projectColorPalette')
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
  return state.data.tasks.filter((t) => t.projectId === projectId).length;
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
      tags: Array.isArray(copy.tags) ? copy.tags : []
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
  if (state.showAllProjects) {
    return [...new Set(state.data.projects.flatMap((p) => p.assignees || []))].sort();
  }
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
  const isProjectBoard = state.currentView === 'board' && !state.showAllProjects && selectedProject;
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

  if (state.showAllProjects) {
    base = [...state.data.tasks];
  } else if (state.selectedProjectId) {
    base = state.data.tasks.filter((t) => t.projectId === state.selectedProjectId);
  } else {
    base = [...state.data.tasks];
  }

  const search = state.filters.search.toLowerCase().trim();

  return base
    .filter((t) => {
      if (!search) return true;
      const hay = `${t.title || ''} ${t.description || ''}`.toLowerCase();
      return hay.includes(search);
    })
    .filter((t) => !state.filters.type || t.type === state.filters.type)
    .filter((t) => !state.filters.assignee || (t.assignees || []).some((a) => a.toLowerCase() === state.filters.assignee.toLowerCase()))
    .filter((t) => !state.filters.status || t.status === state.filters.status);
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
    button.className = `project-item ${state.selectedProjectId === project.id && state.currentView === 'board' && !state.showAllProjects ? 'active-link' : ''}`;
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
        ${project.repoUrl ? `<a href="${escapeHtml(project.repoUrl)}" target="_blank" rel="noopener noreferrer" data-project-link="1" title="Repository">⎇</a>` : ''}
        ${project.demoUrl ? `<a href="${escapeHtml(project.demoUrl)}" target="_blank" rel="noopener noreferrer" data-project-link="1" title="Live Demo">↗</a>` : ''}
      </small>
    `;

    const activate = () => {
      state.selectedProjectId = project.id;
      state.currentView = 'board';
      state.showAllProjects = false;
      els.allProjectsToggle.checked = false;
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

  els.overviewBtn.classList.toggle('active-link', state.currentView === 'overview' && !state.showAllProjects);
}

function renderOverview() {
  const totals = STATUS_ORDER.reduce((acc, status) => {
    acc[status] = state.data.tasks.filter((t) => t.status === status).length;
    return acc;
  }, {});

  const recent = [...state.data.tasks]
    .sort((a, b) => new Date(b.updatedDate || b.createdDate) - new Date(a.updatedDate || a.createdDate))
    .slice(0, 8);

  const rows = state.data.projects.map((project) => {
    const projectTasks = state.data.tasks.filter((t) => t.projectId === project.id);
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
  const showProjectChip = state.showAllProjects;
  return `
    <article class="card" draggable="true" data-task-id="${escapeHtml(task.id)}" data-type="${escapeHtml(task.type || 'Task')}" style="border-left: 4px solid ${escapeHtml(projectColor)};">
      <div class="card-title">${escapeHtml(task.title)}</div>
      <div class="card-meta">
        <span class="badge type-badge">${escapeHtml(icon)} ${escapeHtml(task.type || 'Task')}</span>
        <span>${(task.assignees || []).length > 0 ? task.assignees.map((a) => '<span class="assignee-chip">@' + escapeHtml(a) + '</span>').join(' ') : '<span class="assignee-chip">Unassigned</span>'}</span>
        ${showProjectChip ? `<span class="project-chip" style="--chip-color:${escapeHtml(projectColor)};">${escapeHtml(project?.name || 'Project')}</span>` : ''}
      </div>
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

  try {
    await saveAndRender();
  } catch (error) {
    alert(error.message);
  }
}

function openModal(modal) {
  modal.classList.remove('hidden');
}

function closeModal(modal) {
  modal.classList.add('hidden');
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
    els.taskType.value = task.type || 'Task';
    els.taskTags.value = Array.isArray(task.tags) ? task.tags.join(', ') : '';
    els.taskTimestamps.innerHTML = `Created: ${shortDate(task.createdDate)}<br/>Updated: ${shortDate(task.updatedDate)}`;
    fillTaskAssigneeCheckboxes(task.projectId, task.assignees || []);
    els.deleteTaskBtn.classList.remove('hidden');
  } else {
    els.taskModalTitle.textContent = '＋ Task';
    els.taskId.value = '';
    els.taskTitle.value = '';
    els.taskDescription.value = '';
    els.taskStatus.value = defaultStatus;
    els.taskType.value = 'Task';
    els.taskTags.value = '';
    els.taskTimestamps.textContent = 'New task will get timestamps on save.';
    fillTaskAssigneeCheckboxes(els.taskProjectId.value || state.selectedProjectId || '', [...DEFAULT_ASSIGNEES]);
    els.deleteTaskBtn.classList.add('hidden');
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
    type: els.taskType.value,
    assignees: getSelectedTaskAssignees(),
    tags: els.taskTags.value.split(',').map((v) => v.trim()).filter(Boolean)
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
    state.showAllProjects = false;
    els.allProjectsToggle.checked = false;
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

function render() {
  fillAssigneeFilter();
  renderProjectSidebar();

  const selectedProject = getSelectedProject();
  applyProjectVisualIdentity(selectedProject);
  const tasksForCounter = getBoardTasks();

  if (state.currentView === 'overview' && !state.showAllProjects) {
    els.viewTitle.textContent = '◫ Overview';
    els.taskCounter.textContent = `${state.data.tasks.length} total task(s)`;
    els.overview.classList.remove('hidden');
    els.board.classList.add('hidden');
    renderOverview();
    return;
  }

  const title = state.showAllProjects ? 'All Projects Board' : (selectedProject ? selectedProject.name : 'Board');
  els.viewTitle.textContent = title;
  els.taskCounter.textContent = `${tasksForCounter.length} task(s) shown`;
  els.overview.classList.add('hidden');
  els.board.classList.remove('hidden');
  renderBoard();
}

function wireEvents() {
  els.overviewBtn.addEventListener('click', () => {
    state.currentView = 'overview';
    state.showAllProjects = false;
    els.allProjectsToggle.checked = false;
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
  });

  els.taskForm.addEventListener('submit', handleTaskSubmit);
  els.deleteTaskBtn.addEventListener('click', handleTaskDelete);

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

  els.allProjectsToggle.addEventListener('change', (event) => {
    state.showAllProjects = event.target.checked;
    if (state.showAllProjects) {
      state.currentView = 'board';
    }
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

  render();
}

bootstrap();
