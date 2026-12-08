// State variables
let isAdmin = false;
let isEditMode = false;
let apps = [];
let draggedTile = null;
let preventAppClick = false;

// Dynamic API Base URL detection
const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ? (window.location.port === '5000' ? '' : 'http://localhost:5000')
  : (window.location.protocol === 'file:' ? 'http://localhost:5000' : '');

const DEFAULT_THUMBNAIL = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&h=128&fit=crop&q=80';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function getSafeImageSrc(thumbnail) {
  if (typeof thumbnail !== 'string' || !thumbnail.trim()) return DEFAULT_THUMBNAIL;
  const trimmed = thumbnail.trim();
  if (trimmed.startsWith('/uploads/')) return `${API_BASE}${trimmed}`;
  if (/^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed)) return trimmed;
  return DEFAULT_THUMBNAIL;
}

// DOM Elements
const appsContainer = document.getElementById('apps-container');
const searchInput = document.getElementById('search-input');
const adminTrigger = document.getElementById('admin-trigger');
const adminBtnText = document.getElementById('admin-btn-text');
const adminDrawerOverlay = document.getElementById('admin-drawer-overlay');
const adminDrawer = document.getElementById('admin-drawer');
const addAppModal = document.getElementById('add-app-modal');
const addAppForm = document.getElementById('add-app-form');
const editAppModal = document.getElementById('edit-app-modal');
const editAppForm = document.getElementById('edit-app-form');
const editModeToggle = document.getElementById('edit-mode-toggle');
const pagesViewport = document.getElementById('pages-viewport');
const pageIndicators = document.getElementById('page-indicators');

// View Containers in Admin Drawer
const authView = document.getElementById('auth-view');
const adminDashboardView = document.getElementById('admin-dashboard-view');
const changePasscodeView = document.getElementById('change-passcode-view');

// Initialize app
window.addEventListener('DOMContentLoaded', () => {
  initClock();
  initTheme();
  checkDatabaseStatus();
  checkAuthStatus();
  fetchApps();
  setupEventListeners();
  initPullToRefresh();
});

// --- Live Clock ---
function initClock() {
  const clockEl = document.getElementById('live-clock');
  function updateClock() {
    const now = new Date();
    let hours = now.getHours();
    let minutes = now.getMinutes();
    
    // Format minutes with leading zero
    minutes = minutes < 10 ? '0' + minutes : minutes;
    // 24h Clock format
    clockEl.textContent = `${hours}:${minutes}`;
  }
  updateClock();
  setInterval(updateClock, 1000);
}

// --- Setup Event Listeners ---
function setupEventListeners() {
  // Page indicators scroll detection
  pagesViewport.addEventListener('scroll', () => {
    const pageIndex = Math.round(pagesViewport.scrollLeft / pagesViewport.clientWidth);
    updateActiveIndicator(pageIndex);
  });

  // Admin trigger
  adminTrigger.addEventListener('click', (e) => {
    e.preventDefault();
    openAdminDrawer();
  });

  // Search input filtering
  searchInput.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const filtered = apps.filter(app => app.name.toLowerCase().includes(term));
    renderApps(filtered);
  });

  // Close modals on clicking outside the cards
  adminDrawerOverlay.addEventListener('click', (e) => {
    if (e.target === adminDrawerOverlay) closeAdminDrawer();
  });
  addAppModal.addEventListener('click', (e) => {
    if (e.target === addAppModal) closeAddModal();
  });

  // Setup file drop zone listeners
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('app-thumbnail-file');

  dropZone.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    handleFileSelect(fileInput.files[0]);
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'var(--primary)';
    dropZone.style.background = 'rgba(88, 86, 214, 0.08)';
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.style.borderColor = 'rgba(255, 255, 255, 0.15)';
    dropZone.style.background = 'rgba(255, 255, 255, 0.02)';
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'rgba(255, 255, 255, 0.15)';
    dropZone.style.background = 'rgba(255, 255, 255, 0.02)';
    
    if (e.dataTransfer.files.length > 0) {
      fileInput.files = e.dataTransfer.files;
      handleFileSelect(e.dataTransfer.files[0]);
    }
  });

  // Edit App Modal Overlay click to close
  editAppModal.addEventListener('click', (e) => {
    if (e.target === editAppModal) closeEditModal();
  });

  // Setup edit file drop zone listeners
  const editDropZone = document.getElementById('edit-drop-zone');
  const editFileInput = document.getElementById('edit-app-thumbnail-file');

  editDropZone.addEventListener('click', () => editFileInput.click());

  editFileInput.addEventListener('change', () => {
    handleEditFileSelect(editFileInput.files[0]);
  });

  editDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    editDropZone.style.borderColor = 'var(--primary)';
    editDropZone.style.background = 'rgba(88, 86, 214, 0.08)';
  });

  editDropZone.addEventListener('dragleave', () => {
    editDropZone.style.borderColor = 'rgba(255, 255, 255, 0.15)';
    editDropZone.style.background = 'rgba(255, 255, 255, 0.02)';
  });

  editDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    editDropZone.style.borderColor = 'rgba(255, 255, 255, 0.15)';
    editDropZone.style.background = 'rgba(255, 255, 255, 0.02)';
    
    if (e.dataTransfer.files.length > 0) {
      editFileInput.files = e.dataTransfer.files;
      handleEditFileSelect(e.dataTransfer.files[0]);
    }
  });

  // Close theme panel on clicking outside
  document.addEventListener('click', (e) => {
    const themePanel = document.getElementById('theme-panel');
    if (themePanel && themePanel.classList.contains('open') && !e.target.closest('#theme-panel') && !e.target.closest('#theme-toggle-btn')) {
      themePanel.classList.remove('open');
    }
  });
}

// File Select handler
function handleFileSelect(file) {
  const preview = document.getElementById('file-preview');
  const previewContainer = document.getElementById('file-preview-container');
  const filenameLabel = document.getElementById('file-name-label');
  const dropZoneIcon = document.querySelector('.drop-zone-icon');
  const dropZoneTexts = document.querySelectorAll('.file-drop-zone p, .file-drop-zone span');

  if (file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      preview.src = e.target.result;
      previewContainer.style.display = 'flex';
      filenameLabel.textContent = file.name;
      dropZoneIcon.style.display = 'none';
      dropZoneTexts.forEach(el => el.style.display = 'none');
    };
    reader.readAsDataURL(file);
  }
}

// Reset Dropzone UI
function resetDropZone() {
  const previewContainer = document.getElementById('file-preview-container');
  const dropZoneIcon = document.querySelector('.drop-zone-icon');
  const dropZoneTexts = document.querySelectorAll('.file-drop-zone p, .file-drop-zone span');
  const fileInput = document.getElementById('app-thumbnail-file');

  fileInput.value = '';
  previewContainer.style.display = 'none';
  dropZoneIcon.style.display = 'block';
  dropZoneTexts.forEach(el => el.style.display = 'block');
}

// --- Check Authorization Token ---
async function checkAuthStatus() {
  const token = localStorage.getItem('admin_token');
  if (!token) {
    setAdminState(false);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/verify`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (res.ok) {
      setAdminState(true);
    } else {
      localStorage.removeItem('admin_token');
      setAdminState(false);
    }
  } catch (err) {
    console.error('Auth verification failed:', err);
    setAdminState(false);
  }
}

// Update local UI state depending on admin access
function setAdminState(status) {
  isAdmin = status;
  if (status) {
    adminBtnText.textContent = 'Admin Mode';
    adminTrigger.style.borderColor = 'rgba(52, 199, 89, 0.4)';
    adminTrigger.style.background = 'rgba(52, 199, 89, 0.08)';
    adminTrigger.style.color = '#30d158';
    fetchPendingRequests(); // Load moderation queue
  } else {
    adminBtnText.textContent = 'Admin Panel';
    adminTrigger.style.borderColor = 'rgba(255, 255, 255, 0.05)';
    adminTrigger.style.background = 'rgba(0, 0, 0, 0.2)';
    adminTrigger.style.color = 'var(--text-muted)';
    isEditMode = false;
    if (editModeToggle) editModeToggle.checked = false;
  }
}

// --- Fetch and Render Apps ---
async function fetchApps() {
  try {
    const res = await fetch(`${API_BASE}/api/apps`);
    if (!res.ok) throw new Error('Failed to load apps');
    apps = await res.json();
    renderApps(apps);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderApps(appList) {
  appsContainer.innerHTML = '';

  if (appList.length === 0) {
    appsContainer.innerHTML = `
      <div style="width: 100%; text-align: center; padding: 40px 0; color: var(--text-muted); font-size: 13px;">
        No apps installed
      </div>
    `;
    renderPageIndicators(0);
    return;
  }

  // Chunk apps into pages of 16 (4x4 grid)
  const pageSize = 16;
  const pages = [];
  for (let i = 0; i < appList.length; i += pageSize) {
    pages.push(appList.slice(i, i + pageSize));
  }

  const isSearchActive = Boolean(searchInput && searchInput.value.trim().length > 0);
  const canReorder = isAdmin && isEditMode && !isSearchActive;

  pages.forEach((pageApps, pageIndex) => {
    const pageGrid = document.createElement('div');
    pageGrid.className = 'page-grid';
    pageGrid.setAttribute('data-page-index', pageIndex);

    pageApps.forEach(app => {
      const tile = document.createElement('div');
      tile.className = 'app-tile';
      if (isAdmin && isEditMode) {
        tile.classList.add('jiggling');
      }
      tile.setAttribute('draggable', canReorder ? 'true' : 'false');
      tile.setAttribute('data-id', app.id);
      tile.setAttribute('data-position', app.position);

      const safeId = Number(app.id);
      // Delete & Edit badges
      let actionBadgesHtml = '';
      if (isAdmin && isEditMode) {
        actionBadgesHtml = `
          <div class="delete-badge" onclick="deleteApp(event, ${safeId})" title="Delete shortcut">
            <i data-lucide="trash-2"></i>
          </div>
          <div class="edit-badge" onclick="openEditModal(event, ${safeId})" title="Edit shortcut">
            <i data-lucide="edit-3"></i>
          </div>
        `;
      }

      const thumbnailSrc = getSafeImageSrc(app.thumbnail);
      const safeName = escapeHtml(app.name);

      tile.innerHTML = `
        ${actionBadgesHtml}
        <div class="icon-wrapper">
          <img src="${escapeHtml(thumbnailSrc)}" alt="${safeName}" onerror="this.src='${DEFAULT_THUMBNAIL}'">
        </div>
        <span class="app-label">${safeName}</span>
      `;

      // Click behavior
      tile.addEventListener('click', (e) => {
        if (preventAppClick) {
          preventAppClick = false;
          e.preventDefault();
          return;
        }
        if (isAdmin && isEditMode) {
          e.preventDefault();
          return;
        }
        if (e.target.closest('.delete-badge') || e.target.closest('.edit-badge')) return;
        if (isSafeHttpUrl(app.link)) {
          window.open(app.link, '_blank', 'noopener,noreferrer');
        }
      });

      // Drag and Drop Event Listeners (disabled while search filter is non-empty)
      if (canReorder) {
        tile.addEventListener('dragstart', handleDragStart);
        tile.addEventListener('dragover', handleDragOver);
        tile.addEventListener('dragleave', handleDragLeave);
        tile.addEventListener('drop', handleDrop);
        tile.addEventListener('dragend', handleDragEnd);
      }

      pageGrid.appendChild(tile);
    });

    appsContainer.appendChild(pageGrid);
  });

  renderPageIndicators(pages.length);
  // Re-instantiate icons
  lucide.createIcons();
}

// --- Page Indicators Rendering ---
function renderPageIndicators(pageCount) {
  pageIndicators.innerHTML = '';
  if (pageCount <= 1) return;

  const activePageIndex = Math.round(pagesViewport.scrollLeft / pagesViewport.clientWidth) || 0;

  for (let i = 0; i < pageCount; i++) {
    const dot = document.createElement('span');
    dot.className = 'indicator-dot';
    if (i === activePageIndex) {
      dot.classList.add('active');
    }
    dot.addEventListener('click', () => {
      pagesViewport.scrollTo({
        left: i * pagesViewport.clientWidth,
        behavior: 'smooth'
      });
    });
    pageIndicators.appendChild(dot);
  }
}

// Update Active Dot State
function updateActiveIndicator(pageIndex) {
  const dots = pageIndicators.querySelectorAll('.indicator-dot');
  dots.forEach((dot, idx) => {
    dot.classList.toggle('active', idx === pageIndex);
  });
}

// --- Drag & Drop Implementation ---
let dragScrollInterval = null;

function handleDragStart(e) {
  draggedTile = this;
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function handleDragOver(e) {
  e.preventDefault();
  if (this !== draggedTile) {
    this.classList.add('drag-over');
  }

  // Edge auto-scroll boundary detection
  const rect = pagesViewport.getBoundingClientRect();
  const mouseX = e.clientX;
  const scrollSpeed = 16;
  const zoneWidth = 50;

  if (mouseX < rect.left + zoneWidth) {
    if (!dragScrollInterval) {
      dragScrollInterval = setInterval(() => {
        pagesViewport.scrollLeft -= scrollSpeed;
      }, 30);
    }
  } else if (mouseX > rect.right - zoneWidth) {
    if (!dragScrollInterval) {
      dragScrollInterval = setInterval(() => {
        pagesViewport.scrollLeft += scrollSpeed;
      }, 30);
    }
  } else {
    if (dragScrollInterval) {
      clearInterval(dragScrollInterval);
      dragScrollInterval = null;
    }
  }
}

function handleDragLeave() {
  this.classList.remove('drag-over');
  if (dragScrollInterval) {
    clearInterval(dragScrollInterval);
    dragScrollInterval = null;
  }
}

function handleDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-over');
  if (dragScrollInterval) {
    clearInterval(dragScrollInterval);
    dragScrollInterval = null;
  }

  if (this !== draggedTile) {
    // Find all tiles across all page grids
    const allTiles = Array.from(appsContainer.querySelectorAll('.app-tile'));
    const draggedIndex = allTiles.indexOf(draggedTile);
    const targetIndex = allTiles.indexOf(this);

    if (draggedIndex < targetIndex) {
      this.after(draggedTile);
    } else {
      this.before(draggedTile);
    }

    saveNewOrder();
  }
}

function handleDragEnd() {
  this.classList.remove('dragging');
  draggedTile = null;
  if (dragScrollInterval) {
    clearInterval(dragScrollInterval);
    dragScrollInterval = null;
  }
  // Cleanup any left over drag-over outlines
  document.querySelectorAll('.app-tile').forEach(t => t.classList.remove('drag-over'));
}

// Save position indices in DB
async function saveNewOrder() {
  if (searchInput && searchInput.value.trim().length > 0) return;
  const token = localStorage.getItem('admin_token');
  if (!token) return;

  const tiles = Array.from(appsContainer.querySelectorAll('.app-tile'));
  const orders = tiles.map((tile, index) => {
    return {
      id: parseInt(tile.getAttribute('data-id')),
      position: index
    };
  });

  try {
    const res = await fetch(`${API_BASE}/api/apps/reorder`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ orders })
    });

    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || 'Failed to save order');
    }
    
    // Update local state positions
    apps.forEach(app => {
      const match = orders.find(o => o.id === app.id);
      if (match) app.position = match.position;
    });
    apps.sort((a, b) => a.position - b.position);
    
    showToast('App order updated', 'success');
    renderApps(apps); // Re-render to properly distribute tiles across pages
  } catch (err) {
    showToast(err.message, 'error');
    fetchApps(); // Reload to restore previous order
  }
}

// --- Admin Controls ---
function openAdminDrawer() {
  adminDrawerOverlay.classList.add('open');
  if (isAdmin) {
    showDashboardView();
  } else {
    showAuthView();
  }
}

function closeAdminDrawer() {
  adminDrawerOverlay.classList.remove('open');
  // Clear password inputs
  document.getElementById('admin-password-input').value = '';
}

function showAuthView() {
  authView.classList.add('active');
  adminDashboardView.classList.remove('active');
  changePasscodeView.classList.remove('active');
}

function showDashboardView() {
  authView.classList.remove('active');
  adminDashboardView.classList.add('active');
  changePasscodeView.classList.remove('active');
}

function showPasswordChangeForm() {
  authView.classList.remove('active');
  adminDashboardView.classList.remove('active');
  changePasscodeView.classList.add('active');
}

// Alphanumeric visibility toggle
function togglePassVisibility(id) {
  const input = document.getElementById(id);
  const type = input.type === 'password' ? 'text' : 'password';
  input.type = type;
  
  // Update toggle eye icon
  const button = input.nextElementSibling;
  const icon = button.querySelector('i');
  if (type === 'text') {
    icon.setAttribute('data-lucide', 'eye-off');
  } else {
    icon.setAttribute('data-lucide', 'eye');
  }
  lucide.createIcons();
}

// Submit Admin Login
async function submitLogin(e) {
  e.preventDefault();
  const password = document.getElementById('admin-password-input').value;

  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Authentication failed');

    localStorage.setItem('admin_token', data.token);
    setAdminState(true);
    showToast('Unlocked Admin Mode', 'success');
    showDashboardView();
    fetchApps(); // Re-render to load drag and drop configurations if needed
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Toggle Edit Mode checkbox
function toggleEditMode(checked) {
  isEditMode = checked;
  renderApps(apps);
}

// Change Admin Password
async function submitChangePassword(e) {
  e.preventDefault();
  const currentPassword = document.getElementById('current-password').value;
  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  if (newPassword !== confirmPassword) {
    showToast('New passwords do not match', 'error');
    return;
  }

  const token = localStorage.getItem('admin_token');
  try {
    const res = await fetch(`${API_BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ currentPassword, newPassword })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to change password');

    showToast('Password updated successfully', 'success');
    // Clear form
    document.getElementById('change-passcode-form').reset();
    showDashboardView();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Admin Logout
function logoutAdmin() {
  localStorage.removeItem('admin_token');
  setAdminState(false);
  showToast('Logged out of Admin Mode', 'success');
  closeAdminDrawer();
  fetchApps(); // Restore regular display grid (remove jiggles)
}

// --- App Insertion Modal ---
function openAddModal(e) {
  e.preventDefault();
  addAppModal.classList.add('open');

  const emailGroup = document.getElementById('app-email-group');
  const emailInput = document.getElementById('app-email');
  
  if (isAdmin) {
    emailGroup.classList.add('hidden');
    emailInput.required = false;
    emailInput.value = '';
  } else {
    emailGroup.classList.remove('hidden');
    emailInput.required = true;
  }
}

function closeAddModal() {
  addAppModal.classList.remove('open');
  addAppForm.reset();
  resetDropZone();
  toggleThumbInput('file');
}

// Switch between file selection or image url selection
function toggleThumbInput(type) {
  const fileGroup = document.getElementById('thumb-file-group');
  const urlGroup = document.getElementById('thumb-url-group');
  const fileInput = document.getElementById('app-thumbnail-file');
  const urlInput = document.getElementById('app-thumbnail-url');

  if (type === 'file') {
    fileGroup.classList.remove('hidden');
    urlGroup.classList.add('hidden');
    urlInput.value = '';
    urlInput.required = false;
  } else {
    fileGroup.classList.add('hidden');
    urlGroup.classList.remove('hidden');
    urlInput.required = true;
    resetDropZone();
  }
}

// Submit adding app
async function submitAddApp(e) {
  e.preventDefault();
  const name = document.getElementById('app-name').value;
  const link = document.getElementById('app-link').value;
  const thumbType = document.querySelector('input[name="thumb-type"]:checked').value;
  
  const formData = new FormData();
  formData.append('name', name);
  formData.append('link', link);

  if (!isAdmin) {
    const email = document.getElementById('app-email').value;
    formData.append('email', email);
  }

  if (thumbType === 'file') {
    const fileInput = document.getElementById('app-thumbnail-file');
    if (fileInput.files.length > 0) {
      formData.append('thumbnailFile', fileInput.files[0]);
    }
  } else {
    const urlInput = document.getElementById('app-thumbnail-url').value;
    formData.append('thumbnailUrl', urlInput);
  }

  const headers = {};
  const token = localStorage.getItem('admin_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE}/api/apps`, {
      method: 'POST',
      headers,
      body: formData
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to add web shortcut');

    if (data.status === 'pending') {
      showToast('Your app shortcut will be revised and you will get feedback on email ASAP.', 'success');
    } else {
      showToast(`Added ${name} successfully!`, 'success');
    }
    
    closeAddModal();
    fetchApps(); // Reload app shortcuts
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Delete App shortcut
async function deleteApp(e, id) {
  e.stopPropagation(); // Prevent launching app or triggering drag
  
  const token = localStorage.getItem('admin_token');
  if (!token) return;

  const targetApp = apps.find(a => a.id === id);
  const confirmText = targetApp ? `Remove ${targetApp.name} shortcut?` : 'Remove app shortcut?';

  if (!confirm(confirmText)) return;

  try {
    const res = await fetch(`${API_BASE}/api/apps/${id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to remove app');

    showToast('App shortcut removed', 'success');
    fetchApps(); // Reload apps lists
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// --- Toast System ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  let iconName = 'info';
  if (type === 'success') iconName = 'check-circle-2';
  if (type === 'error') iconName = 'alert-triangle';

  toast.innerHTML = `
    <i data-lucide="${iconName}"></i>
    <span>${escapeHtml(message)}</span>
  `;

  container.appendChild(toast);
  lucide.createIcons();

  // Remove toast from DOM after animations complete
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

// --- Theme Management System ---

// Toggle Theme Selector Panel
function toggleThemePanel(e) {
  e.stopPropagation();
  const themePanel = document.getElementById('theme-panel');
  if (themePanel) {
    themePanel.classList.toggle('open');
  }
}

// Select and apply a theme
function selectTheme(themeName) {
  // Save selected theme
  localStorage.setItem('selected_theme', themeName);

  // List of all themes
  const themes = ['theme-nebula', 'theme-aurora', 'theme-sunset', 'theme-midnight', 'theme-cyberpunk'];
  
  // Remove other themes
  themes.forEach(t => document.body.classList.remove(t));
  
  // Add selected theme
  document.body.classList.add(`theme-${themeName}`);

  // Update active state of button options in selector
  const opts = document.querySelectorAll('.theme-opt');
  opts.forEach(opt => {
    const isMatch = opt.getAttribute('data-theme') === themeName;
    opt.classList.toggle('active', isMatch);
  });
}

// Initialize theme from storage
function initTheme() {
  const savedTheme = localStorage.getItem('selected_theme') || 'nebula';
  selectTheme(savedTheme);
}

// --- Admin Moderation System ---

// Fetch pending app suggestions
async function fetchPendingRequests() {
  const token = localStorage.getItem('admin_token');
  if (!token) return;

  try {
    const res = await fetch(`${API_BASE}/api/pending-apps`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!res.ok) throw new Error('Failed to load pending requests');
    const data = await res.json();
    renderPendingRequests(data);
  } catch (err) {
    console.error('Fetch pending requests error:', err.message);
  }
}

// Render list of pending requests inside the admin drawer
function renderPendingRequests(requests) {
  const container = document.getElementById('requests-list');
  if (!container) return;

  container.innerHTML = '';

  if (requests.length === 0) {
    container.innerHTML = '<div class="no-requests">No pending requests</div>';
    return;
  }

  requests.forEach(req => {
    const item = document.createElement('div');
    item.className = 'request-item';

    const thumbnailSrc = getSafeImageSrc(req.thumbnail);
    const safeName = escapeHtml(req.name);
    const safeLinkText = escapeHtml(req.link);
    const safeHref = isSafeHttpUrl(req.link) ? escapeHtml(req.link) : '#';
    const safeEmail = escapeHtml(req.email);
    const safeId = Number(req.id);

    item.innerHTML = `
      <img class="request-thumb" src="${escapeHtml(thumbnailSrc)}" alt="${safeName}" onerror="this.src='${DEFAULT_THUMBNAIL}'">
      <div class="request-details">
        <span class="request-name" title="${safeName}">${safeName}</span>
        <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="request-link" title="${safeLinkText}">${safeLinkText}</a>
        <span class="request-email" title="Requester: ${safeEmail}">${safeEmail}</span>
      </div>
      <div class="request-actions">
        <button class="req-btn approve" onclick="approveRequest(${safeId})" title="Approve Request">
          <i data-lucide="check"></i>
        </button>
        <button class="req-btn reject" onclick="rejectRequest(${safeId})" title="Reject Request">
          <i data-lucide="x"></i>
        </button>
      </div>
    `;

    container.appendChild(item);
  });

  // Re-render Lucide icons inside the requests list
  lucide.createIcons();
}

// Approve pending suggestion
async function approveRequest(id) {
  const token = localStorage.getItem('admin_token');
  if (!token) return;

  try {
    showToast('Approving request and sending email...', 'info');
    const res = await fetch(`${API_BASE}/api/pending-apps/${id}/approve`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to approve request');

    showToast('Request approved and notification sent!', 'success');
    fetchPendingRequests();
    fetchApps(); // Reload apps container to show approved shortcut
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Reject pending suggestion with message feedback
async function rejectRequest(id) {
  const token = localStorage.getItem('admin_token');
  if (!token) return;

  const rejectionMessage = prompt('Please enter the reason for rejecting this shortcut request:');
  if (rejectionMessage === null) return; // Cancelled by user
  if (rejectionMessage.trim() === '') {
    showToast('Rejection reason cannot be empty', 'error');
    return;
  }

  try {
    showToast('Rejecting request and sending email...', 'info');
    const res = await fetch(`${API_BASE}/api/pending-apps/${id}/reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ rejectionMessage })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reject request');

    showToast('Request rejected and notification sent!', 'success');
    fetchPendingRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// --- App Edit Modal ---
function openEditModal(e, id) {
  e.preventDefault();
  e.stopPropagation();

  const appToEdit = apps.find(a => a.id === id);
  if (!appToEdit) return;

  document.getElementById('edit-app-id').value = id;
  document.getElementById('edit-app-name').value = appToEdit.name;
  document.getElementById('edit-app-link').value = appToEdit.link;

  // Clear/Reset drop zone preview
  resetEditDropZone();

  // Determine thumbnail type toggle
  const isUrl = typeof appToEdit.thumbnail === 'string' && appToEdit.thumbnail.startsWith('http') && (!API_BASE || !appToEdit.thumbnail.startsWith(API_BASE));
  if (isUrl) {
    document.getElementById('edit-thumb-type-url').checked = true;
    toggleEditThumbInput('url');
    document.getElementById('edit-app-thumbnail-url').value = appToEdit.thumbnail;
  } else {
    document.getElementById('edit-thumb-type-file').checked = true;
    toggleEditThumbInput('file');
    // If it has local upload, show preview
    if (appToEdit.thumbnail.startsWith('/uploads/')) {
      const preview = document.getElementById('edit-file-preview');
      const previewContainer = document.getElementById('edit-file-preview-container');
      const filenameLabel = document.getElementById('edit-file-name-label');
      const dropZoneIcon = document.querySelector('#edit-drop-zone .drop-zone-icon');
      const dropZoneTexts = document.querySelectorAll('#edit-drop-zone p, #edit-drop-zone .file-limit');

      const filename = appToEdit.thumbnail.split('/').pop();
      preview.src = `${API_BASE}${appToEdit.thumbnail}`;
      filenameLabel.textContent = filename;
      previewContainer.style.display = 'flex';
      dropZoneIcon.style.display = 'none';
      dropZoneTexts.forEach(el => el.style.display = 'none');
    }
  }

  editAppModal.classList.add('open');
  lucide.createIcons();
}

function closeEditModal() {
  editAppModal.classList.remove('open');
  editAppForm.reset();
  resetEditDropZone();
  toggleEditThumbInput('file');
}

// Switch between file selection or image url selection in edit
function toggleEditThumbInput(type) {
  const fileGroup = document.getElementById('edit-thumb-file-group');
  const urlGroup = document.getElementById('edit-thumb-url-group');
  const fileInput = document.getElementById('edit-app-thumbnail-file');
  const urlInput = document.getElementById('edit-app-thumbnail-url');

  if (type === 'file') {
    fileGroup.classList.remove('hidden');
    urlGroup.classList.add('hidden');
    urlInput.value = '';
    urlInput.required = false;
  } else {
    fileGroup.classList.add('hidden');
    urlGroup.classList.remove('hidden');
    urlInput.required = true;
    resetEditDropZone();
  }
}

// File Select handler for edit drop zone
function handleEditFileSelect(file) {
  const preview = document.getElementById('edit-file-preview');
  const previewContainer = document.getElementById('edit-file-preview-container');
  const filenameLabel = document.getElementById('edit-file-name-label');
  const dropZoneIcon = document.querySelector('#edit-drop-zone .drop-zone-icon');
  const dropZoneTexts = document.querySelectorAll('#edit-drop-zone p, #edit-drop-zone .file-limit');

  if (file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      preview.src = e.target.result;
      filenameLabel.textContent = file.name;
      previewContainer.style.display = 'flex';
      dropZoneIcon.style.display = 'none';
      dropZoneTexts.forEach(el => el.style.display = 'none');
    };
    reader.readAsDataURL(file);
  }
}

// Reset edit drop zone file uploads state
function resetEditDropZone() {
  const preview = document.getElementById('edit-file-preview');
  const previewContainer = document.getElementById('edit-file-preview-container');
  const filenameLabel = document.getElementById('edit-file-name-label');
  const dropZoneIcon = document.querySelector('#edit-drop-zone .drop-zone-icon');
  const dropZoneTexts = document.querySelectorAll('#edit-drop-zone p, #edit-drop-zone .file-limit');
  const fileInput = document.getElementById('edit-app-thumbnail-file');

  if (fileInput) fileInput.value = '';
  if (previewContainer) previewContainer.style.display = 'none';
  if (dropZoneIcon) dropZoneIcon.style.display = 'block';
  if (dropZoneTexts) dropZoneTexts.forEach(el => el.style.display = 'block');
}

// Submit editing app
async function submitEditApp(e) {
  e.preventDefault();
  const id = document.getElementById('edit-app-id').value;
  const name = document.getElementById('edit-app-name').value;
  const link = document.getElementById('edit-app-link').value;
  const thumbType = document.querySelector('input[name="edit-thumb-type"]:checked').value;
  
  const formData = new FormData();
  formData.append('name', name);
  formData.append('link', link);

  if (thumbType === 'file') {
    const fileInput = document.getElementById('edit-app-thumbnail-file');
    if (fileInput.files.length > 0) {
      formData.append('thumbnailFile', fileInput.files[0]);
    }
  } else {
    const urlInput = document.getElementById('edit-app-thumbnail-url').value;
    formData.append('thumbnailUrl', urlInput);
  }

  const token = localStorage.getItem('admin_token');
  try {
    const res = await fetch(`${API_BASE}/api/apps/${id}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: formData
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update web shortcut');

    showToast(`Updated ${name} successfully!`, 'success');
    closeEditModal();
    fetchApps(); // Reload app shortcuts
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// --- Check database connection status ---
async function checkDatabaseStatus() {
  try {
    const res = await fetch(`${API_BASE}/api/status`);
    if (res.ok) {
      const data = await res.json();
      if (!data.databaseConnected) {
        showOfflineBanner();
      }
    }
  } catch (err) {
    console.error('Failed to check database status:', err);
    showOfflineBanner();
  }
}

// Inject glassmorphic offline database banner
function showOfflineBanner() {
  if (document.getElementById('db-offline-banner')) return;

  const banner = document.createElement('div');
  banner.id = 'db-offline-banner';
  banner.className = 'offline-banner';
  banner.innerHTML = `
    <i data-lucide="database-backup" class="banner-icon"></i>
    <div class="banner-text">
      <strong>Demo Mode Active</strong>
      <span>Database offline. Configure DATABASE_URL to save shortcuts.</span>
    </div>
  `;

  const screenContent = document.querySelector('.screen-content');
  if (screenContent) {
    screenContent.insertBefore(banner, screenContent.firstChild);
    lucide.createIcons();
  }
}

// --- Pull-to-Refresh Gesture Handler ---
function initPullToRefresh() {
  const screenContent = document.querySelector('.screen-content');
  const pullIndicator = document.getElementById('pull-indicator');

  if (!screenContent || !pullIndicator) return;

  let isPulling = false;
  let isVerticalDrag = false;
  let startY = 0;
  let startX = 0;
  let pullDistance = 0;
  let isRefreshing = false;
  const PULL_THRESHOLD = 60; // Pixels required to trigger refresh
  const MAX_PULL = 100; // Cap pulling distance

  const startDrag = (e) => {
    // Disable during edit mode (jiggling) and when already loading
    if (isEditMode || isRefreshing) return;

    // Ignore events originating from inputs, buttons, panels, or badges
    if (e.target.closest('input') || 
        e.target.closest('button') || 
        e.target.closest('form') || 
        e.target.closest('.drawer-panel') || 
        e.target.closest('.modal-card') ||
        e.target.closest('.theme-panel') ||
        e.target.closest('.delete-badge') ||
        e.target.closest('.edit-badge')) {
      return;
    }

    isPulling = true;
    isVerticalDrag = false;
    preventAppClick = false;
    startY = (e.clientY !== undefined) ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
    startX = (e.clientX !== undefined) ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
    pullDistance = 0;

    // Clear animations during manual drag
    screenContent.style.transition = 'none';
    pullIndicator.style.transition = 'none';
  };

  const moveDrag = (e) => {
    if (!isPulling || isRefreshing) return;

    const currentY = (e.clientY !== undefined) ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
    const currentX = (e.clientX !== undefined) ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);

    const diffY = currentY - startY;
    const diffX = currentX - startX;

    // Only determine direction once we have moved a bit (e.g. 8 pixels)
    if (!isVerticalDrag) {
      const distanceX = Math.abs(diffX);
      const distanceY = Math.abs(diffY);
      
      if (distanceX > 8 || distanceY > 8) {
        if (distanceX > distanceY) {
          // It's a horizontal swipe, cancel pull-to-refresh
          cancelDrag();
          return;
        } else if (diffY > 0) {
          // Locked in as a vertical pull!
          isVerticalDrag = true;
        } else {
          // Pulling up, ignore
          cancelDrag();
          return;
        }
      } else {
        // Not moved enough to determine direction, wait for next event
        return;
      }
    }

    // Prevent default scroll behavior
    if (e.cancelable) e.preventDefault();

    // Apply damping curve to pull distance
    pullDistance = Math.min(MAX_PULL, diffY * 0.45);

    // Apply visual translation
    screenContent.style.transform = `translateY(${pullDistance}px)`;
    
    // Lock app clicks since drag is verified
    if (pullDistance > 10) {
      preventAppClick = true;
    }
    
    // Scale, rotate, and fade indicator
    pullIndicator.style.opacity = Math.min(1, pullDistance / PULL_THRESHOLD);
    const scale = Math.min(1.1, 0.7 + (pullDistance / PULL_THRESHOLD) * 0.35);
    const rotation = pullDistance * 6;
    pullIndicator.style.transform = `translateX(-50%) scale(${scale}) rotate(${rotation}deg)`;

    // Toggle threshold classes
    if (pullDistance >= PULL_THRESHOLD) {
      pullIndicator.classList.add('ready');
    } else {
      pullIndicator.classList.remove('ready');
    }
  };

  const endDrag = async () => {
    if (!isPulling) return;
    isPulling = false;

    // Re-enable smooth transition timings
    screenContent.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
    pullIndicator.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)';

    if (pullDistance >= PULL_THRESHOLD) {
      isRefreshing = true;
      pullIndicator.classList.remove('ready');
      pullIndicator.classList.add('refreshing');

      // Standby translation during active request
      screenContent.style.transform = `translateY(${PULL_THRESHOLD}px)`;
      pullIndicator.style.transform = 'translateX(-50%) scale(1)';
      pullIndicator.style.opacity = '1';

      const fetchStart = Date.now();
      try {
        await fetchApps();
      } catch (err) {
        console.error('Failed to refresh data:', err);
      }

      // Maintain loading state for at least 800ms to allow animation to feel premium
      const elapsed = Date.now() - fetchStart;
      const delay = Math.max(0, 800 - elapsed);

      setTimeout(() => {
        resetPTR();
      }, delay);
    } else {
      resetPTR();
    }
  };

  const cancelDrag = () => {
    if (!isPulling) return;
    isPulling = false;
    screenContent.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
    pullIndicator.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
    resetPTR();
  };

  const resetPTR = () => {
    isRefreshing = false;
    screenContent.style.transform = 'translateY(0)';
    pullIndicator.style.transform = 'translateX(-50%) scale(0.7)';
    pullIndicator.style.opacity = '0';
    pullIndicator.classList.remove('ready');
    pullIndicator.classList.remove('refreshing');
  };

  // Prevent browser native image dragging when not in edit mode
  screenContent.addEventListener('dragstart', (e) => {
    if (!isEditMode) {
      e.preventDefault();
    }
  });

  // Attach touch listeners
  screenContent.addEventListener('touchstart', startDrag, { passive: false });
  screenContent.addEventListener('touchmove', moveDrag, { passive: false });
  screenContent.addEventListener('touchend', endDrag);
  screenContent.addEventListener('touchcancel', cancelDrag);

  // Attach mouse listeners for desktop simulation / pairing testing
  screenContent.addEventListener('mousedown', startDrag);
  window.addEventListener('mousemove', (e) => {
    if (isPulling) moveDrag(e);
  });
  window.addEventListener('mouseup', () => {
    if (isPulling) endDrag();
  });
}
