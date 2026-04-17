// ============================================
// SISTEMA DE GESTIÓN DE REPOSTERÍA
// Aplicación JavaScript Completa
// ============================================

// ============================================
// SISTEMA DE AUTENTICACIÓN Y USUARIOS
// ============================================

// Previene XSS escapando caracteres HTML especiales antes de insertar en innerHTML
function esc(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
}

// Referencias a Firestore
const usersRef = db.collection('users');
const rolesRef = db.collection('roles');

// Estado de autenticación
let currentUser = null;

// Verificar si hay sesión activa
function checkAuth() {
    const userData = localStorage.getItem('currentUser');
    if (userData) {
        currentUser = JSON.parse(userData);
        showApp();
        return true;
    } else {
        showLogin();
        return false;
    }
}

// Mostrar pantalla de login
function showLogin() {
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('appContainer').style.display = 'none';
}

// Mostrar aplicación principal
function showApp() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appContainer').style.display = 'flex';
    updateUserInfo();
}

// Actualizar información del usuario en la interfaz
function updateUserInfo() {
    if (!currentUser) return;

    // Mostrar nombre y rol en el header
    const headerActions = document.querySelector('.header-actions');
    if (headerActions && !document.getElementById('logoutBtn')) {
        headerActions.innerHTML = `
            <div class="user-info">
                <span class="user-name">${currentUser.nombre_usuario}</span>
                <span class="user-role">${capitalizeFirst(currentUser.rol)}</span>
            </div>
            <button class="btn btn-secondary btn-sm" id="logoutBtn">
                <i data-lucide="log-out" style="width:14px;height:14px;"></i>
            </button>
        ` + headerActions.innerHTML;
        lucide.createIcons();
        document.getElementById('logoutBtn').addEventListener('click', logout);
    }

    // Mostrar menú de usuarios solo a administradores
    applyNavPermissions();
}

// Función para capitalizar primera letra
function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// Todas las secciones configurables por rol
const ALL_SECTIONS = [
    { id: 'dashboard',   label: 'Dashboard' },
    { id: 'quoter',      label: 'Cotizador' },
    { id: 'ventas',      label: 'Ventas' },
    { id: 'clientes',    label: 'Clientes' },
    { id: 'postres',     label: 'Postres' },
    { id: 'ingredients', label: 'Ingredientes' },
    { id: 'inventory',   label: 'Inventario' },
    { id: 'statistics',  label: 'Estadísticas' },
    { id: 'settings',    label: 'Configuración' },
];
const ADMIN_ONLY_SECTIONS = ['users', 'roles'];

function canAccess(sectionId) {
    if (!currentUser) return false;
    if (currentUser.rol === 'administrador') return true;
    if (ADMIN_ONLY_SECTIONS.includes(sectionId)) return false;
    if (!currentUser.permisos) return true;
    return currentUser.permisos.includes(sectionId);
}

function applyNavPermissions() {
    document.querySelectorAll('.nav-item[data-section]').forEach(item => {
        const section = item.dataset.section;
        const visible = canAccess(section);
        item.style.display = visible ? 'flex' : 'none';
    });
}

async function fetchRolePermisos(rolName) {
    if (rolName === 'administrador') return null; // null = acceso total
    try {
        const snap = await rolesRef.where('nombre', '==', rolName).get();
        if (!snap.empty) return snap.docs[0].data().permisos || [];
    } catch (e) {}
    return ALL_SECTIONS.map(s => s.id); // fallback: todo acceso
}

// Login de usuario
async function login(username, password) {
    try {
        const querySnapshot = await usersRef.where('nombre_usuario', '==', username).get();

        if (querySnapshot.empty) throw new Error('Usuario no encontrado');

        const userDoc = querySnapshot.docs[0];
        const userData = userDoc.data();

        if (!userData.estado || userData.estado === 'inactivo') throw new Error('Usuario inactivo');
        if (password !== userData.password) throw new Error('Contraseña incorrecta');

        const permisos = await fetchRolePermisos(userData.rol);

        currentUser = {
            id: userDoc.id,
            nombre_usuario: userData.nombre_usuario,
            rol: userData.rol,
            estado: userData.estado,
            permisos
        };

        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        showApp();
        return { success: true };

    } catch (error) {
        console.error('Error en login:', error);
        return { success: false, error: error.message };
    }
}

// Logout de usuario
function logout() {
    localStorage.removeItem('currentUser');
    currentUser = null;
    showLogin();
}

// Crear usuario administrador inicial
async function createInitialAdmin() {
    try {
        const querySnapshot = await usersRef.where('nombre_usuario', '==', 'laila').get();

        if (!querySnapshot.empty) {
            console.log('Usuario administrador ya existe');
            return;
        }

        // Contraseña en texto plano temporalmente
        const adminUser = {
            nombre_usuario: 'laila',
            password: 'laila123',
            rol: 'administrador',
            estado: 'activo',
            fecha_creation: new Date().toISOString()
        };

        await usersRef.add(adminUser);
        console.log('Usuario administrador creado exitosamente');

    } catch (error) {
        console.error('Error creando usuario administrador:', error);
    }
}

// ============================================
// CRUD DE USUARIOS
// ============================================

async function getRolesOptions(selectedRol = '') {
    let options = '';
    try {
        const snap = await rolesRef.orderBy('nombre').get();
        if (!snap.empty) {
            snap.forEach(doc => {
                const r = doc.data();
                options += `<option value="${r.nombre}" ${r.nombre === selectedRol ? 'selected' : ''}>${capitalizeFirst(r.nombre)}</option>`;
            });
            return options;
        }
    } catch (e) {}
    // fallback si no hay roles en BD
    const defaults = ['administrador', 'usuario'];
    return defaults.map(r => `<option value="${r}" ${r === selectedRol ? 'selected' : ''}>${capitalizeFirst(r)}</option>`).join('');
}

async function loadUsers() {
    try {
        const querySnapshot = await usersRef.get();
        const usersTableBody = document.getElementById('usersTableBody');
        if (!usersTableBody) return;

        if (querySnapshot.empty) {
            usersTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--text-secondary);">Sin usuarios registrados.</td></tr>`;
            return;
        }

        usersTableBody.innerHTML = '';
        querySnapshot.forEach((doc) => {
            const user = doc.data();
            const statusClass = user.estado === 'activo' ? 'success' : 'danger';
            const rolClass = user.rol === 'administrador' ? 'badge-admin' : 'badge-user';
            const isProtected = user.nombre_usuario === 'laila';
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                        <div class="user-avatar">${user.nombre_usuario.charAt(0).toUpperCase()}</div>
                        <strong>${esc(user.nombre_usuario)}</strong>
                    </div>
                </td>
                <td><span class="badge ${rolClass}">${capitalizeFirst(user.rol)}</span></td>
                <td><span class="status-badge ${statusClass}">${capitalizeFirst(user.estado)}</span></td>
                <td>${formatDate(user.fecha_creation)}</td>
                <td>
                    <div style="display:flex;gap:6px;">
                        <button class="btn btn-secondary btn-sm" onclick="editUser('${doc.id}')" title="Editar">
                            <i data-lucide="edit-2" style="width:14px;height:14px;"></i>
                        </button>
                        <button class="btn btn-sm ${user.estado === 'activo' ? 'btn-warning' : 'btn-success'}" onclick="toggleUserStatus('${doc.id}', '${user.estado}')" title="${user.estado === 'activo' ? 'Desactivar' : 'Activar'}">
                            <i data-lucide="${user.estado === 'activo' ? 'user-x' : 'user-check'}" style="width:14px;height:14px;"></i>
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="deleteUser('${doc.id}')" title="Eliminar" ${isProtected ? 'disabled' : ''}>
                            <i data-lucide="trash-2" style="width:14px;height:14px;"></i>
                        </button>
                    </div>
                </td>
            `;
            usersTableBody.appendChild(row);
        });
        lucide.createIcons();
    } catch (error) {
        console.error('Error cargando usuarios:', error);
    }
}

async function showAddUserModal() {
    const rolesOpts = await getRolesOptions('usuario');
    const modalBody = `
        <div class="form-group">
            <label>Nombre de usuario *</label>
            <input type="text" id="userUsername" class="form-input" placeholder="Ej: maria123" required>
        </div>
        <div class="form-group">
            <label>Contraseña *</label>
            <input type="password" id="userPassword" class="form-input" placeholder="Mínimo 6 caracteres" required>
        </div>
        <div class="form-group">
            <label>Rol *</label>
            <select id="userRole" class="form-select">${rolesOpts}</select>
        </div>
        <div class="form-group">
            <label>Estado</label>
            <select id="userStatus" class="form-select">
                <option value="activo">Activo</option>
                <option value="inactivo">Inactivo</option>
            </select>
        </div>
        <button class="btn btn-primary" style="width:100%;margin-top:8px;" onclick="saveUser()">
            <i data-lucide="save" style="width:15px;height:15px;margin-right:6px;"></i>Guardar Usuario
        </button>
    `;
    document.getElementById('modalTitle').textContent = 'Nuevo Usuario';
    document.getElementById('modalBody').innerHTML = modalBody;
    document.getElementById('modal').classList.add('show');
    lucide.createIcons();
}

async function saveUser(userId = null) {
    try {
        const username = document.getElementById('userUsername').value.trim();
        const password = document.getElementById('userPassword').value;
        const role = document.getElementById('userRole').value;
        const status = document.getElementById('userStatus').value;

        if (!username) { alert('El nombre de usuario es requerido'); return; }
        if (!userId && !password) { alert('La contraseña es requerida'); return; }

        if (userId) {
            const editedDoc = await usersRef.doc(userId).get();
            const editedUser = editedDoc.data();
            const isSelf = editedUser.nombre_usuario === currentUser.nombre_usuario;
            const updateData = { rol: role, estado: isSelf ? 'activo' : status };
            if (password) updateData.password = password;
            await usersRef.doc(userId).update(updateData);
        } else {
            const existing = await usersRef.where('nombre_usuario', '==', username).get();
            if (!existing.empty) { alert('El usuario ya existe'); return; }
            await usersRef.add({
                nombre_usuario: username,
                password: password,
                rol: role,
                estado: status,
                fecha_creation: new Date().toISOString()
            });
        }
        closeModal();
        loadUsers();
    } catch (error) {
        console.error('Error guardando usuario:', error);
        alert('Error al guardar usuario');
    }
}

async function editUser(userId) {
    try {
        const userDoc = await usersRef.doc(userId).get();
        const user = userDoc.data();
        const rolesOpts = await getRolesOptions(user.rol);
        const isSelf = user.nombre_usuario === currentUser.nombre_usuario;

        const statusField = isSelf
            ? `<div class="form-group">
                <label>Estado</label>
                <input type="text" class="form-input" value="Activo" readonly style="opacity:0.6;cursor:not-allowed;">
                <small style="color:var(--text-secondary);font-size:12px;">No puedes cambiar tu propio estado.</small>
               </div>`
            : `<div class="form-group">
                <label>Estado</label>
                <select id="userStatus" class="form-select">
                    <option value="activo" ${user.estado === 'activo' ? 'selected' : ''}>Activo</option>
                    <option value="inactivo" ${user.estado === 'inactivo' ? 'selected' : ''}>Inactivo</option>
                </select>
               </div>`;

        const modalBody = `
            <div class="form-group">
                <label>Nombre de usuario</label>
                <input type="text" id="userUsername" class="form-input" value="${esc(user.nombre_usuario)}" readonly style="opacity:0.6;cursor:not-allowed;">
            </div>
            <div class="form-group">
                <label>Nueva Contraseña <span style="font-size:12px;color:var(--text-secondary);">(dejar vacío para mantener)</span></label>
                <input type="password" id="userPassword" class="form-input" placeholder="••••••••">
            </div>
            <div class="form-group">
                <label>Rol *</label>
                <select id="userRole" class="form-select">${rolesOpts}</select>
            </div>
            ${statusField}
            <button class="btn btn-primary" style="width:100%;margin-top:8px;" onclick="saveUser('${userId}')">
                <i data-lucide="save" style="width:15px;height:15px;margin-right:6px;"></i>Guardar Cambios
            </button>
        `;
        document.getElementById('modalTitle').textContent = 'Editar Usuario';
        document.getElementById('modalBody').innerHTML = modalBody;
        document.getElementById('modal').classList.add('show');
        lucide.createIcons();
    } catch (error) {
        console.error('Error cargando usuario:', error);
    }
}

async function countActiveAdmins() {
    const snap = await usersRef.where('rol', '==', 'administrador').where('estado', '==', 'activo').get();
    return snap.size;
}

async function toggleUserStatus(userId, currentStatus) {
    try {
        const userDoc = await usersRef.doc(userId).get();
        const user = userDoc.data();

        if (user.nombre_usuario === currentUser.nombre_usuario) {
            alert('No puedes desactivarte a ti mismo mientras tienes la sesión activa.');
            return;
        }

        if (currentStatus === 'activo' && user.rol === 'administrador') {
            const activeAdmins = await countActiveAdmins();
            if (activeAdmins <= 1) {
                alert('No puedes desactivar al único administrador activo del sistema.');
                return;
            }
        }

        const newStatus = currentStatus === 'activo' ? 'inactivo' : 'activo';
        await usersRef.doc(userId).update({ estado: newStatus });
        loadUsers();
    } catch (error) {
        console.error('Error cambiando estado:', error);
    }
}

async function deleteUser(userId) {
    try {
        const userDoc = await usersRef.doc(userId).get();
        const user = userDoc.data();

        if (user.nombre_usuario === currentUser.nombre_usuario) {
            alert('No puedes eliminar tu propio usuario.');
            return;
        }

        if (user.rol === 'administrador') {
            const activeAdmins = await countActiveAdmins();
            if (activeAdmins <= 1) {
                alert('No puedes eliminar al único administrador activo del sistema.');
                return;
            }
        }

        if (!confirm('¿Eliminar este usuario? Esta acción no se puede deshacer.')) return;
        await usersRef.doc(userId).delete();
        loadUsers();
    } catch (error) {
        console.error('Error eliminando usuario:', error);
    }
}

function filterUsersTable(searchTerm) {
    const rows = document.getElementById('usersTableBody').getElementsByTagName('tr');
    for (let row of rows) {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
    }
}

// Formatear fecha
function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric' });
}

// ============================================
// CRUD DE ROLES
// ============================================

async function loadRoles() {
    try {
        const snap = await rolesRef.orderBy('nombre').get();
        const tbody = document.getElementById('rolesTableBody');
        if (!tbody) return;

        if (snap.empty) {
            await seedDefaultRoles();
            return loadRoles();
        }

        // Contar usuarios por rol
        const usersSnap = await usersRef.get();
        const rolCount = {};
        usersSnap.forEach(doc => {
            const r = doc.data().rol || 'sin rol';
            rolCount[r] = (rolCount[r] || 0) + 1;
        });

        tbody.innerHTML = '';
        snap.forEach(doc => {
            const rol = doc.data();
            const count = rolCount[rol.nombre] || 0;
            const isSystem = rol.nombre === 'administrador' || rol.nombre === 'usuario';
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <i data-lucide="shield" style="width:16px;height:16px;color:var(--primary);"></i>
                        <strong>${capitalizeFirst(rol.nombre)}</strong>
                    </div>
                </td>
                <td style="color:var(--text-secondary);">${rol.descripcion || '—'}</td>
                <td><span class="status-badge ${count > 0 ? 'success' : 'warning'}">${count} usuario${count !== 1 ? 's' : ''}</span></td>
                <td>
                    <div style="display:flex;gap:6px;">
                        <button class="btn btn-secondary btn-sm" onclick="editRole('${doc.id}')" title="Editar">
                            <i data-lucide="edit-2" style="width:14px;height:14px;"></i>
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="deleteRole('${doc.id}', '${esc(rol.nombre)}')" title="Eliminar" ${isSystem ? 'disabled' : ''}>
                            <i data-lucide="trash-2" style="width:14px;height:14px;"></i>
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(row);
        });
        lucide.createIcons();
    } catch (error) {
        console.error('Error cargando roles:', error);
    }
}

async function seedDefaultRoles() {
    const allPermisos = ALL_SECTIONS.map(s => s.id);
    await rolesRef.add({ nombre: 'administrador', descripcion: 'Acceso completo al sistema', permisos: null });
    await rolesRef.add({ nombre: 'usuario', descripcion: 'Acceso estándar de operación', permisos: allPermisos });
}

function buildPermisosHTML(selectedPermisos, isAdmin) {
    if (isAdmin) {
        return `
            <div class="form-group">
                <label>Permisos</label>
                <div class="permisos-grid permisos-locked">
                    ${ALL_SECTIONS.map(s => `
                        <label class="permiso-item permiso-checked">
                            <input type="checkbox" checked disabled>
                            <span>${s.label}</span>
                        </label>`).join('')}
                </div>
                <small style="color:var(--text-secondary);font-size:12px;">El administrador siempre tiene acceso completo.</small>
            </div>`;
    }
    return `
        <div class="form-group">
            <label>Permisos — secciones visibles</label>
            <div class="permisos-grid">
                ${ALL_SECTIONS.map(s => {
                    const checked = !selectedPermisos || selectedPermisos.includes(s.id) ? 'checked' : '';
                    return `<label class="permiso-item ${checked ? 'permiso-checked' : ''}">
                        <input type="checkbox" value="${s.id}" ${checked} onchange="togglePermisoBadge(this)">
                        <span>${s.label}</span>
                    </label>`;
                }).join('')}
            </div>
        </div>`;
}

function togglePermisoBadge(checkbox) {
    checkbox.closest('.permiso-item').classList.toggle('permiso-checked', checkbox.checked);
}

function getSelectedPermisos() {
    return [...document.querySelectorAll('.permisos-grid input[type=checkbox]:not(:disabled):checked')]
        .map(cb => cb.value);
}

function showAddRoleModal() {
    document.getElementById('modalTitle').textContent = 'Nuevo Rol';
    document.getElementById('modalBody').innerHTML = `
        <div class="form-group">
            <label>Nombre del rol *</label>
            <input type="text" id="roleName" class="form-input" placeholder="Ej: supervisor" required>
        </div>
        <div class="form-group">
            <label>Descripción</label>
            <input type="text" id="roleDesc" class="form-input" placeholder="Ej: Supervisa operaciones de venta">
        </div>
        ${buildPermisosHTML(null, false)}
        <button class="btn btn-primary" style="width:100%;margin-top:8px;" onclick="saveRole()">
            <i data-lucide="save" style="width:15px;height:15px;margin-right:6px;"></i>Guardar Rol
        </button>
    `;
    document.getElementById('modal').classList.add('show');
    lucide.createIcons();
}

async function editRole(roleId) {
    try {
        const doc = await rolesRef.doc(roleId).get();
        const rol = doc.data();
        const isAdmin = rol.nombre === 'administrador';
        document.getElementById('modalTitle').textContent = 'Editar Rol';
        document.getElementById('modalBody').innerHTML = `
            <div class="form-group">
                <label>Nombre del rol *</label>
                <input type="text" id="roleName" class="form-input" value="${esc(rol.nombre)}" ${isAdmin ? 'readonly style="opacity:0.6;cursor:not-allowed;"' : ''} required>
            </div>
            <div class="form-group">
                <label>Descripción</label>
                <input type="text" id="roleDesc" class="form-input" value="${rol.descripcion || ''}">
            </div>
            ${buildPermisosHTML(rol.permisos, isAdmin)}
            <button class="btn btn-primary" style="width:100%;margin-top:8px;" onclick="saveRole('${roleId}')">
                <i data-lucide="save" style="width:15px;height:15px;margin-right:6px;"></i>Guardar Cambios
            </button>
        `;
        document.getElementById('modal').classList.add('show');
        lucide.createIcons();
    } catch (e) {
        console.error('Error cargando rol:', e);
    }
}

async function saveRole(roleId = null) {
    const nombre = document.getElementById('roleName').value.trim().toLowerCase();
    const descripcion = document.getElementById('roleDesc').value.trim();
    if (!nombre) { alert('El nombre del rol es requerido'); return; }
    const isAdmin = nombre === 'administrador';
    const permisos = isAdmin ? null : getSelectedPermisos();
    try {
        if (roleId) {
            await rolesRef.doc(roleId).update({ nombre, descripcion, permisos });
        } else {
            const existing = await rolesRef.where('nombre', '==', nombre).get();
            if (!existing.empty) { alert('Ya existe un rol con ese nombre'); return; }
            await rolesRef.add({ nombre, descripcion, permisos });
        }
        closeModal();
        loadRoles();
    } catch (e) {
        console.error('Error guardando rol:', e);
        alert('Error al guardar rol');
    }
}

async function deleteRole(roleId, roleName) {
    if (!confirm(`¿Eliminar el rol "${roleName}"? Los usuarios con este rol quedarán sin rol definido.`)) return;
    try {
        await rolesRef.doc(roleId).delete();
        loadRoles();
    } catch (e) {
        console.error('Error eliminando rol:', e);
    }
}

// Configurar formulario de login
function setupLoginForm() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const username = document.getElementById('loginUsername').value;
            const password = document.getElementById('loginPassword').value;
            const errorDiv = document.getElementById('loginError');
            
            // Ocultar error anterior
            errorDiv.classList.remove('show');
            
            // Intentar login
            const result = await login(username, password);
            
            if (!result.success) {
                errorDiv.textContent = result.error;
                errorDiv.classList.add('show');
            }
        });
    }
    
    // Crear usuario administrador inicial
    createInitialAdmin();
}

// ============================================
// DATOS INICIALES - Ingredientes con precios México
// ============================================

const initialIngredients = [
    { name: 'Leche', unit: 'litro', price: 24.50 },
    { name: 'Leche condensada', unit: 'lata', price: 28.00 },
    { name: 'Leche evaporada', unit: 'lata', price: 22.00 },
    { name: 'Crema para batir', unit: 'litro', price: 45.00 },
    { name: 'Crema ácida', unit: 'litro', price: 38.00 },
    { name: 'Mantequilla', unit: 'kg', price: 95.00 },
    { name: 'Aceite vegetal', unit: 'litro', price: 35.00 },
    { name: 'Manteca vegetal', unit: 'kg', price: 55.00 },
    { name: 'Agua', unit: 'litro', price: 0.50 },
    { name: 'Esencia de vainilla líquida', unit: 'ml', price: 0.15 },
    { name: 'Limones', unit: 'pieza', price: 3.00 },
    { name: 'Ralladura de naranja', unit: 'pieza', price: 5.00 },
    { name: 'Canela', unit: 'kg', price: 180.00 },
    { name: 'Harina de trigo', unit: 'kg', price: 28.00 },
    { name: 'Fécula de maíz', unit: 'kg', price: 32.00 },
    { name: 'Polvo para hornear', unit: 'paquete', price: 18.00 },
    { name: 'Bicarbonato de sodio', unit: 'paquete', price: 15.00 },
    { name: 'Levadura en polvo', unit: 'paquete', price: 12.00 },
    { name: 'Grenetina', unit: 'sobre', price: 8.00 },
    { name: 'Huevos', unit: 'pieza', price: 4.50 },
    { name: 'Queso crema', unit: 'kg', price: 85.00 },
    { name: 'Yogur', unit: 'litro', price: 32.00 },
    { name: 'Azúcar blanca', unit: 'kg', price: 22.00 },
    { name: 'Azúcar morena', unit: 'kg', price: 28.00 },
    { name: 'Azúcar glass', unit: 'kg', price: 35.00 },
    { name: 'Azúcar mascabado', unit: 'kg', price: 30.00 },
    { name: 'Nueces', unit: 'kg', price: 220.00 },
    { name: 'Almendras', unit: 'kg', price: 280.00 },
    { name: 'Cacahuates', unit: 'kg', price: 95.00 },
    { name: 'Coco rallado', unit: 'kg', price: 75.00 },
    { name: 'Chocolate en barra', unit: 'tabla', price: 35.00 },
    { name: 'Cacao en polvo', unit: 'kg', price: 120.00 },
    { name: 'Mermeladas', unit: 'frasco', price: 45.00 },
    { name: 'Mantequilla de maní', unit: 'frasco', price: 65.00 },
    { name: 'Leche en polvo', unit: 'kg', price: 85.00 },
    { name: 'Cajeta', unit: 'frasco', price: 55.00 },
    { name: 'Nutella', unit: 'frasco', price: 85.00 },
    { name: 'Crema de cacahuate', unit: 'frasco', price: 65.00 },
    { name: 'Crema Veneciana', unit: 'frasco', price: 45.00 },
    { name: 'Fresas', unit: 'kg', price: 85.00 },
    { name: 'Durazno', unit: 'kg', price: 65.00 },
    { name: 'Piña', unit: 'pieza', price: 35.00 },
    { name: 'Mango', unit: 'kg', price: 55.00 },
    { name: 'Manzana', unit: 'kg', price: 45.00 },
    { name: 'Plátano', unit: 'kg', price: 28.00 },
    { name: 'Malvaviscos', unit: 'paquete', price: 25.00 },
    { name: 'Frutas deshidratadas', unit: 'kg', price: 150.00 },
    { name: 'Galletas Marías', unit: 'paquete', price: 18.00 },
    { name: 'Galletas Oreo', unit: 'paquete', price: 22.00 },
    { name: 'Pan de caja', unit: 'paquete', price: 35.00 },
    { name: 'Colorantes alimentarios', unit: 'frasco', price: 35.00 },
    { name: 'Sprinkles', unit: 'paquete', price: 28.00 },
    { name: 'Granillo', unit: 'kg', price: 45.00 },
    { name: 'Chispas de colores', unit: 'paquete', price: 32.00 }
];

// Postres disponibles
const desserts = [
    'Pay de queso tortuga (base Oreo)',
    'Pay de queso fresa (base galleta María)',
    'Pastisetas',
    'Carlota de limón',
    'Carlota de fresa',
    'Carlota de durazno',
    'Roles de canela',
    'Pizza dulce',
    'Donas',
    'Pasteles diseño sencillo',
    'Brownies',
    'Gelatina de mosaico',
    'Pastel en vaso'
];

// Postres iniciales con recetas realistas
const initialPostres = [
    {
        id: 'r01', name: 'Pay de queso tortuga (base Oreo)',
        ingredients: [
            { name: 'Galletas Oreo',               quantity: 1,    unit: 'paquete', price: 22.00 },
            { name: 'Mantequilla',                  quantity: 0.05, unit: 'kg',      price: 95.00 },
            { name: 'Queso crema',                  quantity: 0.5,  unit: 'kg',      price: 85.00 },
            { name: 'Azúcar glass',                 quantity: 0.15, unit: 'kg',      price: 35.00 },
            { name: 'Crema para batir',             quantity: 0.25, unit: 'litro',   price: 45.00 },
            { name: 'Cajeta',                       quantity: 0.5,  unit: 'frasco',  price: 55.00 },
            { name: 'Nueces',                       quantity: 0.1,  unit: 'kg',      price: 220.00}
        ]
    },
    {
        id: 'r02', name: 'Pay de queso fresa (base galleta María)',
        ingredients: [
            { name: 'Galletas Marías',              quantity: 1,    unit: 'paquete', price: 18.00 },
            { name: 'Mantequilla',                  quantity: 0.05, unit: 'kg',      price: 95.00 },
            { name: 'Queso crema',                  quantity: 0.5,  unit: 'kg',      price: 85.00 },
            { name: 'Azúcar glass',                 quantity: 0.15, unit: 'kg',      price: 35.00 },
            { name: 'Crema para batir',             quantity: 0.25, unit: 'litro',   price: 45.00 },
            { name: 'Fresas',                       quantity: 0.3,  unit: 'kg',      price: 85.00 },
            { name: 'Grenetina',                    quantity: 1,    unit: 'sobre',   price: 8.00  }
        ]
    },
    {
        id: 'r03', name: 'Pastisetas',
        ingredients: [
            { name: 'Mantequilla',                  quantity: 0.25, unit: 'kg',      price: 95.00 },
            { name: 'Azúcar glass',                 quantity: 0.2,  unit: 'kg',      price: 35.00 },
            { name: 'Harina de trigo',              quantity: 0.5,  unit: 'kg',      price: 28.00 },
            { name: 'Huevos',                       quantity: 2,    unit: 'pieza',   price: 4.50  },
            { name: 'Esencia de vainilla líquida',  quantity: 5,    unit: 'ml',      price: 0.15  },
            { name: 'Mermeladas',                   quantity: 0.5,  unit: 'frasco',  price: 45.00 }
        ]
    },
    {
        id: 'r04', name: 'Carlota de limón',
        ingredients: [
            { name: 'Galletas Marías',              quantity: 2,    unit: 'paquete', price: 18.00 },
            { name: 'Leche condensada',             quantity: 1,    unit: 'lata',    price: 28.00 },
            { name: 'Crema para batir',             quantity: 0.5,  unit: 'litro',   price: 45.00 },
            { name: 'Limones',                      quantity: 8,    unit: 'pieza',   price: 3.00  },
            { name: 'Grenetina',                    quantity: 1,    unit: 'sobre',   price: 8.00  }
        ]
    },
    {
        id: 'r05', name: 'Carlota de fresa',
        ingredients: [
            { name: 'Galletas Marías',              quantity: 2,    unit: 'paquete', price: 18.00 },
            { name: 'Leche condensada',             quantity: 1,    unit: 'lata',    price: 28.00 },
            { name: 'Crema para batir',             quantity: 0.5,  unit: 'litro',   price: 45.00 },
            { name: 'Fresas',                       quantity: 0.5,  unit: 'kg',      price: 85.00 },
            { name: 'Grenetina',                    quantity: 1,    unit: 'sobre',   price: 8.00  },
            { name: 'Azúcar blanca',               quantity: 0.1,  unit: 'kg',      price: 22.00 }
        ]
    },
    {
        id: 'r06', name: 'Carlota de durazno',
        ingredients: [
            { name: 'Galletas Marías',              quantity: 2,    unit: 'paquete', price: 18.00 },
            { name: 'Leche condensada',             quantity: 1,    unit: 'lata',    price: 28.00 },
            { name: 'Crema para batir',             quantity: 0.5,  unit: 'litro',   price: 45.00 },
            { name: 'Durazno',                      quantity: 0.5,  unit: 'kg',      price: 65.00 },
            { name: 'Grenetina',                    quantity: 1,    unit: 'sobre',   price: 8.00  },
            { name: 'Azúcar blanca',               quantity: 0.1,  unit: 'kg',      price: 22.00 }
        ]
    },
    {
        id: 'r07', name: 'Roles de canela',
        ingredients: [
            { name: 'Harina de trigo',              quantity: 0.5,  unit: 'kg',      price: 28.00 },
            { name: 'Leche',                        quantity: 0.2,  unit: 'litro',   price: 24.50 },
            { name: 'Levadura en polvo',            quantity: 1,    unit: 'paquete', price: 12.00 },
            { name: 'Mantequilla',                  quantity: 0.1,  unit: 'kg',      price: 95.00 },
            { name: 'Azúcar blanca',               quantity: 0.05, unit: 'kg',      price: 22.00 },
            { name: 'Huevos',                       quantity: 1,    unit: 'pieza',   price: 4.50  },
            { name: 'Azúcar morena',               quantity: 0.15, unit: 'kg',      price: 28.00 },
            { name: 'Canela',                       quantity: 0.02, unit: 'kg',      price: 180.00},
            { name: 'Azúcar glass',                 quantity: 0.1,  unit: 'kg',      price: 35.00 },
            { name: 'Queso crema',                  quantity: 0.1,  unit: 'kg',      price: 85.00 }
        ]
    },
    {
        id: 'r08', name: 'Pizza dulce',
        ingredients: [
            { name: 'Harina de trigo',              quantity: 0.35, unit: 'kg',      price: 28.00 },
            { name: 'Levadura en polvo',            quantity: 1,    unit: 'paquete', price: 12.00 },
            { name: 'Aceite vegetal',               quantity: 0.03, unit: 'litro',   price: 35.00 },
            { name: 'Agua',                         quantity: 0.2,  unit: 'litro',   price: 0.50  },
            { name: 'Nutella',                      quantity: 0.5,  unit: 'frasco',  price: 85.00 },
            { name: 'Fresas',                       quantity: 0.2,  unit: 'kg',      price: 85.00 },
            { name: 'Plátano',                      quantity: 0.2,  unit: 'kg',      price: 28.00 },
            { name: 'Chispas de colores',           quantity: 0.5,  unit: 'paquete', price: 32.00 }
        ]
    },
    {
        id: 'r09', name: 'Donas',
        ingredients: [
            { name: 'Harina de trigo',              quantity: 0.5,  unit: 'kg',      price: 28.00 },
            { name: 'Levadura en polvo',            quantity: 1,    unit: 'paquete', price: 12.00 },
            { name: 'Leche',                        quantity: 0.15, unit: 'litro',   price: 24.50 },
            { name: 'Mantequilla',                  quantity: 0.06, unit: 'kg',      price: 95.00 },
            { name: 'Azúcar blanca',               quantity: 0.08, unit: 'kg',      price: 22.00 },
            { name: 'Huevos',                       quantity: 2,    unit: 'pieza',   price: 4.50  },
            { name: 'Esencia de vainilla líquida',  quantity: 5,    unit: 'ml',      price: 0.15  },
            { name: 'Aceite vegetal',               quantity: 0.5,  unit: 'litro',   price: 35.00 },
            { name: 'Azúcar glass',                 quantity: 0.2,  unit: 'kg',      price: 35.00 },
            { name: 'Sprinkles',                    quantity: 1,    unit: 'paquete', price: 28.00 }
        ]
    },
    {
        id: 'r10', name: 'Pasteles diseño sencillo',
        ingredients: [
            { name: 'Harina de trigo',              quantity: 0.5,  unit: 'kg',      price: 28.00 },
            { name: 'Azúcar blanca',               quantity: 0.3,  unit: 'kg',      price: 22.00 },
            { name: 'Huevos',                       quantity: 3,    unit: 'pieza',   price: 4.50  },
            { name: 'Mantequilla',                  quantity: 0.15, unit: 'kg',      price: 95.00 },
            { name: 'Polvo para hornear',           quantity: 1,    unit: 'paquete', price: 18.00 },
            { name: 'Leche',                        quantity: 0.2,  unit: 'litro',   price: 24.50 },
            { name: 'Esencia de vainilla líquida',  quantity: 10,   unit: 'ml',      price: 0.15  },
            { name: 'Azúcar glass',                 quantity: 0.5,  unit: 'kg',      price: 35.00 },
            { name: 'Colorantes alimentarios',      quantity: 0.5,  unit: 'frasco',  price: 35.00 }
        ]
    },
    {
        id: 'r11', name: 'Brownies',
        ingredients: [
            { name: 'Chocolate en barra',           quantity: 3,    unit: 'tabla',   price: 35.00 },
            { name: 'Mantequilla',                  quantity: 0.1,  unit: 'kg',      price: 95.00 },
            { name: 'Azúcar blanca',               quantity: 0.3,  unit: 'kg',      price: 22.00 },
            { name: 'Huevos',                       quantity: 3,    unit: 'pieza',   price: 4.50  },
            { name: 'Harina de trigo',              quantity: 0.1,  unit: 'kg',      price: 28.00 },
            { name: 'Cacao en polvo',               quantity: 0.03, unit: 'kg',      price: 120.00},
            { name: 'Nueces',                       quantity: 0.1,  unit: 'kg',      price: 220.00}
        ]
    },
    {
        id: 'r12', name: 'Gelatina de mosaico',
        ingredients: [
            { name: 'Grenetina',                    quantity: 4,    unit: 'sobre',   price: 8.00  },
            { name: 'Leche condensada',             quantity: 1,    unit: 'lata',    price: 28.00 },
            { name: 'Crema para batir',             quantity: 0.25, unit: 'litro',   price: 45.00 },
            { name: 'Agua',                         quantity: 1,    unit: 'litro',   price: 0.50  },
            { name: 'Colorantes alimentarios',      quantity: 1,    unit: 'frasco',  price: 35.00 },
            { name: 'Azúcar blanca',               quantity: 0.1,  unit: 'kg',      price: 22.00 }
        ]
    },
    {
        id: 'r13', name: 'Pastel en vaso',
        ingredients: [
            { name: 'Galletas Marías',              quantity: 1,    unit: 'paquete', price: 18.00 },
            { name: 'Leche condensada',             quantity: 1,    unit: 'lata',    price: 28.00 },
            { name: 'Crema para batir',             quantity: 0.25, unit: 'litro',   price: 45.00 },
            { name: 'Queso crema',                  quantity: 0.25, unit: 'kg',      price: 85.00 },
            { name: 'Fresas',                       quantity: 0.2,  unit: 'kg',      price: 85.00 },
            { name: 'Mermeladas',                   quantity: 0.5,  unit: 'frasco',  price: 45.00 }
        ]
    }
];

// ============================================
// GESTIÓN DE FIRESTORE
// ============================================

// Guarda un campo específico en el documento de Firestore
async function saveData(key, value) {
    try {
        await dataRef.update({ [key]: value });
    } catch (error) {
        // Si el documento no existe aún, lo crea
        if (error.code === 'not-found') {
            await dataRef.set({ [key]: value });
        } else {
            console.error('Error al guardar en Firestore:', error);
        }
    }
}

function populateIngredientSelect() {
    // Refresca selects de ingredientes en modales abiertos (si aplica)
    const select = document.getElementById('quoterIngredientSelect');
    if (!select) return;
    const currentVal = select.value;
    select.innerHTML = '<option value="">-- Seleccionar --</option>';
    appState.ingredients.forEach(ing => {
        const opt = document.createElement('option');
        opt.value = ing.name;
        opt.textContent = `${ing.name} (${ing.unit}) - ${formatCurrency(ing.price)}`;
        select.appendChild(opt);
    });
    select.value = currentVal;
}

// ============================================
// ESTADO DE LA APLICACIÓN
// ============================================

let appState = {
    ingredients: [],
    postres: [],
    inventory: {},
    clients: [],
    sales: [],
    settings: {
        globalMargin: 50,
        currency: 'MXN',
        taxRate: 16,
        lowStockAlert: 5
    },
    currentQuoter: {
        postre: '',
        ingredients: []
    }
};

// ============================================
// INICIALIZACIÓN
// ============================================

async function initializeApp() {
    const isAuthenticated = checkAuth();

    if (!isAuthenticated) {
        setupLoginForm();
        return;
    }

    // Refrescar permisos desde Firestore (por si cambiaron desde el último login)
    currentUser.permisos = await fetchRolePermisos(currentUser.rol);
    localStorage.setItem('currentUser', JSON.stringify(currentUser));

    const addUserBtn = document.getElementById('addUserBtn');
    const usersSearch = document.getElementById('usersSearch');
    const addRoleBtn = document.getElementById('addRoleBtn');
    if (addUserBtn) addUserBtn.addEventListener('click', showAddUserModal);
    if (usersSearch) usersSearch.addEventListener('input', (e) => filterUsersTable(e.target.value.toLowerCase()));
    if (addRoleBtn) addRoleBtn.addEventListener('click', showAddRoleModal);

    lucide.createIcons();
    setupNavigation();
    setupEventListeners();
    updateDateDisplay();

    // Escuchar cambios en Firestore en tiempo real
    dataRef.onSnapshot((doc) => {
        if (!doc.exists) {
            // Primera vez: crear el documento con datos por defecto
            const defaultInventory = {};
            initialIngredients.forEach(ing => {
                defaultInventory[ing.name] = { quantity: 10, unit: ing.unit };
            });
            dataRef.set({
                ingredients: initialIngredients,
                postres: initialPostres,
                inventory: defaultInventory,
                settings: appState.settings
            });
            return;
        }

        const data = doc.data();
        appState.ingredients = data.ingredients || initialIngredients;
        // Compatibilidad: leer de 'postres', si no existe intentar 'recipes'
        appState.postres    = data.postres || data.recipes || [];
        appState.inventory  = data.inventory  || {};
        appState.clients    = data.clients    || [];
        appState.sales      = data.sales      || [];
        appState.settings   = data.settings   || appState.settings;

        // Renderizar toda la interfaz con los datos actualizados
        populatePostreSelect();
        loadSettings();
        updateDashboard();
        renderIngredientsTable();
        renderInventoryTable();
        renderPostresTable();
        renderClientsTable();
        renderSalesTable();

        // Ocultar pantalla de carga la primera vez
        const loadingScreen = document.getElementById('loadingScreen');
        if (loadingScreen && !loadingScreen.classList.contains('hidden')) {
            loadingScreen.classList.add('hidden');
            setTimeout(() => loadingScreen.remove(), 450);
        }

    }, (error) => {
        console.error('Error de conexión con Firestore:', error);
        document.querySelector('.loading-text').textContent = 'Error de conexión';
    });
}

// ============================================
// NAVEGACIÓN
// ============================================

function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.section');
    const sectionTitle = document.getElementById('sectionTitle');

    applyNavPermissions();

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();

            const sectionId = item.dataset.section;
            if (!canAccess(sectionId)) return;

            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            
            // Ocultar todas las secciones
            sections.forEach(section => {
                section.classList.remove('active');
                section.style.display = '';
            });
            
            // Mostrar sección correspondiente
            const sectionElement = document.getElementById(sectionId);
            if (sectionElement) {
                sectionElement.classList.add('active');
            } else {
                console.error('Sección no encontrada:', sectionId);
            }
            
            // Actualizar título
            const titles = {
                dashboard: 'Dashboard',
                quoter: 'Cotizador de Postres',
                users: 'Gestión de Usuarios',
                roles: 'Gestión de Roles',
                ventas: 'Ventas',
                clientes: 'Clientes',
                postres: 'Mis Postres',
                ingredients: 'Ingredientes y Precios',
                inventory: 'Inventario',
                statistics: 'Estadísticas',
                settings: 'Configuración'
            };
            sectionTitle.textContent = titles[sectionId];
            
            // Actualizar datos según la sección
            if (sectionId === 'dashboard') {
                updateDashboard();
            } else if (sectionId === 'statistics') {
                updateStatistics();
            } else if (sectionId === 'users' && currentUser && currentUser.rol === 'administrador') {
                loadUsers();
            } else if (sectionId === 'roles' && currentUser && currentUser.rol === 'administrador') {
                loadRoles();
            }
        });
    });
}

// ============================================
// EVENT LISTENERS
// ============================================

function setupEventListeners() {
    // Sidebar helpers
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');

    function openSidebar() {
        sidebar.classList.add('open');
        overlay.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function closeSidebar() {
        sidebar.classList.remove('open');
        overlay.classList.remove('show');
        document.body.style.overflow = '';
    }

    // Mobile menu button (logo in header)
    document.getElementById('sidebarToggle').addEventListener('click', () => {
        if (sidebar.classList.contains('open')) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });

    // Close sidebar when clicking overlay
    document.getElementById('sidebarOverlay').addEventListener('click', closeSidebar);

    // Close button inside sidebar (mobile)
    const sidebarCloseBtn = document.getElementById('sidebarClose');
    if (sidebarCloseBtn) {
        sidebarCloseBtn.addEventListener('click', closeSidebar);
    }

    // Close sidebar on nav item click (only on mobile)
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                closeSidebar();
            }
        });
    });

    // On resize: if going back to desktop, reset sidebar state
    window.addEventListener('resize', () => {
        if (window.innerWidth > 768) {
            sidebar.classList.remove('open');
            overlay.classList.remove('show');
            document.body.style.overflow = '';
        }
    });

    // Close modal when clicking outside
    document.getElementById('modal').addEventListener('click', (e) => {
        if (e.target.id === 'modal') {
            closeModal();
        }
    });

    // Theme toggle
    document.getElementById('openAddIngredientModalBtn').addEventListener('click', showQuoterAddIngredientModal);
    document.getElementById('calculateBtn').addEventListener('click', calculateQuoter);
    document.getElementById('exportPdfBtn').addEventListener('click', exportToPDF);
    document.getElementById('savePostreBtn').addEventListener('click', saveCurrentQuoterAsPostre);

    // Ventas
    document.getElementById('addSaleBtn').addEventListener('click', showAddSaleModal);

    // Clientes
    document.getElementById('addClientBtn').addEventListener('click', showAddClientModal);

    // Postres
    document.getElementById('addPostreBtn').addEventListener('click', goToNuevoPostre);

    // Ingredientes
    document.getElementById('addIngredientBtn').addEventListener('click', showAddIngredientModal);

    // Inventario
    document.getElementById('updateInventoryBtn').addEventListener('click', showUpdateInventoryModal);

    // Búsqueda en tiempo real para todas las secciones
    setupSearch();

    // Configuración
    document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
    document.getElementById('resetDataBtn').addEventListener('click', resetAllData);

    // Modal
    document.getElementById('modalClose').addEventListener('click', closeModal);
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            closeModal();
        }
    });
}

// ============================================
// FUNCIONES DE UTILIDAD
// ============================================

function formatCurrency(amount) {
    const currency = appState.settings.currency;
    const symbols = { MXN: '$', USD: 'US$', EUR: '€' };
    return `${symbols[currency] || '$'}${amount.toFixed(2)}`;
}

function updateDateDisplay() {
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('dateDisplay').textContent = now.toLocaleDateString('es-ES', options);
}

// ============================================
// DASHBOARD
// ============================================

function updateDashboard() {
    const postres = appState.postres;
    const totalPostres = postres.length;

    let totalCost = 0, totalSellPrice = 0;
    postres.forEach(postre => {
        const cost = calculateRecipeCost(postre);
        totalCost += cost;
        totalSellPrice += calculateSellPrice(cost);
    });

    const avgCost  = totalPostres > 0 ? totalCost / totalPostres : 0;
    const avgPrice = totalPostres > 0 ? totalSellPrice / totalPostres : 0;

    // Ventas reales acumuladas
    const ventasTotal = appState.sales
        .filter(s => s.estado !== 'cancelado')
        .reduce((sum, s) => sum + s.total, 0);

    document.getElementById('avgCost').textContent    = formatCurrency(avgCost);
    document.getElementById('avgPrice').textContent   = formatCurrency(avgPrice);
    document.getElementById('avgProfit').textContent  = formatCurrency(ventasTotal);
    document.getElementById('totalRecipes').textContent = totalPostres;

    const elClients = document.getElementById('totalClients');
    const elSales   = document.getElementById('totalSales');
    if (elClients) elClients.textContent = appState.clients.length;
    if (elSales)   elSales.textContent   = appState.sales.filter(s => s.estado !== 'cancelado').length;

    // Actualizar gráficas
    updateDashboardCharts(postres);
}

function updateDashboardCharts(postres) {
    // Usa appState.postres si no se pasa argumento
    if (!postres) postres = appState.postres;
    // Gráfica de distribución de costos
    const costData = postres.map(p => calculateRecipeCost(p));
    const labels = postres.map(p => p.name);

    createChart('costDistributionChart', 'doughnut', {
        labels: labels.length > 0 ? labels : ['Sin datos'],
        datasets: [{
            data: costData.length > 0 ? costData : [1],
            backgroundColor: [
                '#A67C5B', '#D9B79B', '#C4A484', '#D4A574', '#8B5E3C',
                '#E8D5C4', '#C9B8A8', '#B8A080', '#A68B68', '#9A8476'
            ]
        }]
    }, {
        responsive: true,
        plugins: {
            legend: {
                position: 'right'
            }
        }
    });

    // Gráfica de ingredientes más caros
    const sortedIngredients = [...appState.ingredients].sort((a, b) => b.price - a.price).slice(0, 10);
    createChart('expensiveIngredientsChart', 'bar', {
        labels: sortedIngredients.map(i => i.name),
        datasets: [{
            label: 'Precio Unitario',
            data: sortedIngredients.map(i => i.price),
            backgroundColor: '#A67C5B'
        }]
    }, {
        responsive: true,
        indexAxis: 'y',
        plugins: {
            legend: {
                display: false
            }
        }
    });

    // Gráfica de ganancia por postre
    const profitData = postres.map(p => {
        const cost = calculateRecipeCost(p);
        return calculateSellPrice(cost) - cost;
    });

    createChart('profitByDessertChart', 'bar', {
        labels: labels.length > 0 ? labels : ['Sin datos'],
        datasets: [{
            label: 'Ganancia',
            data: profitData.length > 0 ? profitData : [0],
            backgroundColor: '#C4A484'
        }]
    }, {
        responsive: true,
        plugins: {
            legend: {
                display: false
            }
        }
    });
}

// ============================================
// COTIZADOR
// ============================================

function populatePostreSelect() {
    const select = document.getElementById('quoterPostre');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">-- Ninguno (nuevo postre) --</option>';
    appState.postres.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        select.appendChild(opt);
    });
    // Restaurar selección si aún existe
    if (current && appState.postres.find(p => p.id === current)) {
        select.value = current;
    }
}

function handlePostreChange() {
    const postreId = document.getElementById('quoterPostre').value;
    const nameGroup = document.getElementById('quoterPostreNameGroup');

    if (!postreId) {
        // Ninguno → modo nuevo postre
        appState.currentQuoter.postre = '';
        appState.currentQuoter.ingredients = [];
        nameGroup.style.display = 'block';
        renderQuoterTable();
        updateSavePostreButton();
        return;
    }

    const postre = appState.postres.find(p => p.id === postreId);
    if (postre) {
        appState.currentQuoter.postre = postreId;
        appState.currentQuoter.ingredients = JSON.parse(JSON.stringify(postre.ingredients));
        nameGroup.style.display = 'none';
        renderQuoterTable();
        updateSavePostreButton();
    }
}

function updateSavePostreButton() {
    const btn = document.getElementById('savePostreBtn');
    if (!btn) return;
    btn.textContent = appState.currentQuoter.postre ? 'Guardar cambios' : 'Guardar postre';
}

function showQuoterAddIngredientModal() {
    const modalBody = document.getElementById('modalBody');
    
    const ingredientsOptions = appState.ingredients.map(ing => 
        `<option value="${ing.name}">${ing.name} (${ing.unit}) - ${formatCurrency(ing.price)}</option>`
    ).join('');
    
    modalBody.innerHTML = `
        <div style="margin-bottom: 20px;">
            <div style="display: flex; gap: 10px; margin-bottom: 20px; border-bottom: 1px solid #e0e0e0; padding-bottom: 15px;">
                <button type="button" class="btn btn-secondary" id="selectExistingTab" style="flex: 1;">Seleccionar Existente</button>
                <button type="button" class="btn btn-secondary" id="createNewTab" style="flex: 1; background: #e0e0e0;">Crear Nuevo</button>
            </div>
            
            <div id="selectExistingSection">
                <div class="form-group">
                    <label>Seleccionar Ingrediente</label>
                    <select id="quoterIngredientSelect" class="form-select">
                        <option value="">-- Seleccionar --</option>
                        ${ingredientsOptions}
                    </select>
                </div>
                <div class="form-group">
                    <label>Cantidad</label>
                    <input type="number" id="quoterIngredientQuantity" class="form-input" placeholder="0.00" step="0.01" min="0">
                </div>
                <button type="button" class="btn btn-primary" onclick="addExistingIngredientToQuoter()">Agregar</button>
            </div>
            
            <div id="createNewSection" style="display: none;">
                <div class="form-group">
                    <label>Nombre del Ingrediente</label>
                    <input type="text" id="newQuoterIngredientName" class="form-input" placeholder="Nombre">
                </div>
                <div class="form-group">
                    <label>Unidad</label>
                    <select id="newQuoterIngredientUnit" class="form-select">
                        <option value="kg">kg</option>
                        <option value="gramos">gramos</option>
                        <option value="litros">litros</option>
                        <option value="ml">ml</option>
                        <option value="pieza">pieza</option>
                        <option value="paquete">paquete</option>
                        <option value="lata">lata</option>
                        <option value="frasco">frasco</option>
                        <option value="sobre">sobre</option>
                        <option value="tabla">tabla</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Precio Unitario</label>
                    <input type="number" id="newQuoterIngredientPrice" class="form-input" placeholder="0.00" step="0.01" min="0">
                </div>
                <div class="form-group">
                    <label>Cantidad a Usar</label>
                    <input type="number" id="newQuoterIngredientQuantity" class="form-input" placeholder="0.00" step="0.01" min="0">
                </div>
                <button type="button" class="btn btn-primary" onclick="createAndAddIngredientToQuoter()">Crear y Agregar</button>
            </div>
        </div>
    `;
    
    document.getElementById('modalTitle').textContent = 'Agregar Ingrediente';
    document.getElementById('modal').classList.add('show');
    
    // Reinitialize Lucide icons in modal
    lucide.createIcons();
    
    // Setup tab switching
    document.getElementById('selectExistingTab').addEventListener('click', () => {
        document.getElementById('selectExistingSection').style.display = 'block';
        document.getElementById('createNewSection').style.display = 'none';
        document.getElementById('selectExistingTab').style.background = '';
        document.getElementById('createNewTab').style.background = '#e0e0e0';
    });
    
    document.getElementById('createNewTab').addEventListener('click', () => {
        document.getElementById('selectExistingSection').style.display = 'none';
        document.getElementById('createNewSection').style.display = 'block';
        document.getElementById('selectExistingTab').style.background = '#e0e0e0';
        document.getElementById('createNewTab').style.background = '';
    });
}

function addExistingIngredientToQuoter() {
    const ingredientName = document.getElementById('quoterIngredientSelect').value;
    const quantity = parseFloat(document.getElementById('quoterIngredientQuantity').value);
    
    if (!ingredientName || !quantity || quantity <= 0) {
        alert('Por favor seleccione un ingrediente e ingrese una cantidad válida');
        return;
    }
    
    const ingredient = appState.ingredients.find(i => i.name === ingredientName);
    if (!ingredient) return;
    
    appState.currentQuoter.ingredients.push({
        name: ingredientName,
        quantity: quantity,
        unit: ingredient.unit,
        price: ingredient.price
    });
    
    renderQuoterTable();
    closeModal();
}

function createAndAddIngredientToQuoter() {
    const name = document.getElementById('newQuoterIngredientName').value;
    const unit = document.getElementById('newQuoterIngredientUnit').value;
    const price = parseFloat(document.getElementById('newQuoterIngredientPrice').value);
    const quantity = parseFloat(document.getElementById('newQuoterIngredientQuantity').value);
    
    if (!name || !price || !quantity || price <= 0 || quantity <= 0) {
        alert('Por favor complete todos los campos con valores válidos');
        return;
    }
    
    // Check if ingredient already exists
    const existingIngredient = appState.ingredients.find(i => i.name.toLowerCase() === name.toLowerCase());
    
    if (existingIngredient) {
        if (!confirm(`El ingrediente "${name}" ya existe. ¿Desea usar el existente?`)) {
            return;
        }
        
        // Use existing ingredient
        appState.currentQuoter.ingredients.push({
            name: existingIngredient.name,
            quantity: quantity,
            unit: existingIngredient.unit,
            price: existingIngredient.price
        });
    } else {
        // Create new ingredient
        const newIngredient = { name, unit, price };
        appState.ingredients.push(newIngredient);
        appState.inventory[name] = { quantity: 10, unit: unit };

        saveData('ingredients', appState.ingredients);
        saveData('inventory', appState.inventory);
        
        appState.currentQuoter.ingredients.push({
            name: name,
            quantity: quantity,
            unit: unit,
            price: price
        });
        
        renderIngredientsTable();
        renderInventoryTable();
    }
    
    renderQuoterTable();
    closeModal();
}

function removeIngredientFromQuoter(index) {
    appState.currentQuoter.ingredients.splice(index, 1);
    renderQuoterTable();
}

function updateIngredientQuantity(index, newQuantity) {
    appState.currentQuoter.ingredients[index].quantity = parseFloat(newQuantity) || 0;
}

function renderQuoterTable() {
    const tbody = document.getElementById('quoterTableBody');
    tbody.innerHTML = '';
    
    appState.currentQuoter.ingredients.forEach((ing, index) => {
        const cost = ing.quantity * ing.price;
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${esc(ing.name)}</td>
            <td>
                <input type="number" class="quantity-input" value="${ing.quantity}" 
                       onchange="updateIngredientQuantity(${index}, this.value)" min="0" step="0.01">
            </td>
            <td>${esc(ing.unit)}</td>
            <td>${formatCurrency(ing.price)}</td>
            <td>${formatCurrency(cost)}</td>
            <td>
                <button class="btn btn-sm btn-danger" onclick="removeIngredientFromQuoter(${index})">Eliminar</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function calculateQuoter() {
    const totalCost = appState.currentQuoter.ingredients.reduce((sum, ing) => sum + (ing.quantity * ing.price), 0);
    const margin = appState.settings.globalMargin;
    const suggestedPrice = calculateSellPrice(totalCost);
    
    document.getElementById('totalCost').textContent = formatCurrency(totalCost);
    document.getElementById('profitMargin').textContent = `${margin}%`;
    document.getElementById('suggestedPrice').textContent = formatCurrency(suggestedPrice);
}

function saveCurrentQuoterAsPostre() {
    if (appState.currentQuoter.ingredients.length === 0) {
        alert('Agrega al menos un ingrediente');
        return;
    }

    if (appState.currentQuoter.postre) {
        // Modo edición: actualizar postre existente
        const idx = appState.postres.findIndex(p => p.id === appState.currentQuoter.postre);
        if (idx === -1) { alert('No se encontró el postre'); return; }
        appState.postres[idx].ingredients = JSON.parse(JSON.stringify(appState.currentQuoter.ingredients));
        saveData('postres', appState.postres);
        alert('Cambios guardados');
    } else {
        // Modo nuevo postre
        const name = document.getElementById('quoterPostreName').value.trim();
        if (!name) { alert('Escribe el nombre del postre'); return; }

        const postre = {
            id: Date.now().toString(),
            name,
            ingredients: JSON.parse(JSON.stringify(appState.currentQuoter.ingredients))
        };

        appState.postres.push(postre);
        saveData('postres', appState.postres);

        // Pasar a modo edición del postre recién creado
        appState.currentQuoter.postre = postre.id;

        // Agregar al select y seleccionarlo
        const select = document.getElementById('quoterPostre');
        const opt = new Option(postre.name, postre.id);
        select.appendChild(opt);
        select.value = postre.id;

        document.getElementById('quoterPostreNameGroup').style.display = 'none';
        updateSavePostreButton();
        alert('Postre guardado');
    }

    renderPostresTable();
    populatePostreSelect();
    updateDashboard();
}

// Navegar al cotizador en modo "nuevo postre"
function goToNuevoPostre() {
    document.getElementById('quoterPostre').value = '';
    handlePostreChange();
    document.querySelector('[data-section="quoter"]').click();
}

// ============================================
// POSTRES
// ============================================

function renderPostresTable() {
    const tbody = document.getElementById('postresTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (appState.postres.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-light);padding:32px;">Sin postres. Crea uno desde el Cotizador.</td></tr>';
        return;
    }

    appState.postres.forEach(postre => {
        const cost      = calculateRecipeCost(postre);
        const suggested = calculateSellPrice(cost);
        const profit    = suggested - cost;
        const margin    = cost > 0 ? ((profit / suggested) * 100).toFixed(0) : 0;

        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${esc(postre.name)}</strong></td>
            <td style="color:var(--text-secondary);">${postre.ingredients.length} ingrediente${postre.ingredients.length !== 1 ? 's' : ''}</td>
            <td>${formatCurrency(cost)}</td>
            <td><strong style="color:var(--primary-dark);">${formatCurrency(suggested)}</strong></td>
            <td><span style="color:#4A7C4F;font-weight:600;">${formatCurrency(profit)}</span> <span style="color:var(--text-light);font-size:11px;">(${margin}%)</span></td>
            <td>
                <button class="btn btn-sm btn-secondary" onclick="loadPostreToQuoter('${postre.id}')">Ver / Editar</button>
                <button class="btn btn-sm btn-danger" onclick="deletePostre('${postre.id}')">Eliminar</button>
            </td>
        `;
        tbody.appendChild(row);
    });
    applySearch('postresSearch', 'postresTableBody');
}

function loadPostreToQuoter(postreId) {
    document.getElementById('quoterPostre').value = postreId;
    handlePostreChange();
    document.querySelector('[data-section="quoter"]').click();
}

function deletePostre(postreId) {
    if (!confirm('¿Eliminar este postre?')) return;
    appState.postres = appState.postres.filter(p => p.id !== postreId);
    saveData('postres', appState.postres);
    populatePostreSelect();
    renderPostresTable();
    updateDashboard();
}

function calculateRecipeCost(recipe) {
    return recipe.ingredients.reduce((sum, ing) => sum + (ing.quantity * ing.price), 0);
}

function calculateSellPrice(cost) {
    const margin = appState.settings.globalMargin / 100;
    const tax = appState.settings.taxRate / 100;
    const priceWithMargin = cost / (1 - margin);
    return priceWithMargin * (1 + tax);
}

// ============================================
// INGREDIENTES
// ============================================

function renderIngredientsTable() {
    const tbody = document.getElementById('ingredientsTableBody');
    tbody.innerHTML = '';
    
    appState.ingredients.forEach((ing, index) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${esc(ing.name)}</td>
            <td>${esc(ing.unit)}</td>
            <td>${formatCurrency(ing.price)}</td>
            <td>
                <button class="btn btn-sm btn-secondary" onclick="editIngredient(${index})">Editar</button>
                <button class="btn btn-sm btn-danger" onclick="deleteIngredient(${index})">Eliminar</button>
            </td>
        `;
        tbody.appendChild(row);
    });
    applySearch('ingredientsSearch', 'ingredientsTableBody');
}

function showAddIngredientModal() {
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <div class="form-group">
            <label>Nombre del Ingrediente</label>
            <input type="text" id="newIngredientName" class="form-input" placeholder="Ej: Chocolate blanco">
        </div>
        <div class="form-group">
            <label>Unidad Base</label>
            <select id="newIngredientUnit" class="form-select">
                <option value="kg">kg</option>
                <option value="gramos">gramos</option>
                <option value="litros">litros</option>
                <option value="ml">ml</option>
                <option value="pieza">pieza</option>
                <option value="paquete">paquete</option>
                <option value="lata">lata</option>
                <option value="frasco">frasco</option>
                <option value="sobre">sobre</option>
                <option value="tabla">tabla</option>
            </select>
        </div>
        <div class="form-group">
            <label>Precio Unitario</label>
            <input type="number" id="newIngredientPrice" class="form-input" placeholder="0.00" step="0.01" min="0">
        </div>
        <button class="btn btn-primary" onclick="addNewIngredient()">Agregar</button>
    `;
    
    document.getElementById('modalTitle').textContent = 'Nuevo Ingrediente';
    document.getElementById('modal').classList.add('show');
    
    // Reinitialize Lucide icons
    lucide.createIcons();
}

function addNewIngredient() {
    const name = document.getElementById('newIngredientName').value;
    const unit = document.getElementById('newIngredientUnit').value;
    const price = parseFloat(document.getElementById('newIngredientPrice').value);
    
    if (!name || !price) {
        alert('Por favor completa todos los campos');
        return;
    }
    
    appState.ingredients.push({ name, unit, price });
    appState.inventory[name] = { quantity: 10, unit: unit };

    saveData('ingredients', appState.ingredients);
    saveData('inventory', appState.inventory);

    closeModal();
    renderIngredientsTable();
    renderInventoryTable();
    populateIngredientSelect();
}

function editIngredient(index) {
    const ing = appState.ingredients[index];
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <div class="form-group">
            <label>Nombre del Ingrediente</label>
            <input type="text" id="editIngredientName" class="form-input" value="${ing.name}">
        </div>
        <div class="form-group">
            <label>Unidad Base</label>
            <select id="editIngredientUnit" class="form-select">
                <option value="kg" ${ing.unit === 'kg' ? 'selected' : ''}>kg</option>
                <option value="gramos" ${ing.unit === 'gramos' ? 'selected' : ''}>gramos</option>
                <option value="litros" ${ing.unit === 'litros' ? 'selected' : ''}>litros</option>
                <option value="ml" ${ing.unit === 'ml' ? 'selected' : ''}>ml</option>
                <option value="pieza" ${ing.unit === 'pieza' ? 'selected' : ''}>pieza</option>
                <option value="paquete" ${ing.unit === 'paquete' ? 'selected' : ''}>paquete</option>
                <option value="lata" ${ing.unit === 'lata' ? 'selected' : ''}>lata</option>
                <option value="frasco" ${ing.unit === 'frasco' ? 'selected' : ''}>frasco</option>
                <option value="sobre" ${ing.unit === 'sobre' ? 'selected' : ''}>sobre</option>
                <option value="tabla" ${ing.unit === 'tabla' ? 'selected' : ''}>tabla</option>
            </select>
        </div>
        <div class="form-group">
            <label>Precio Unitario</label>
            <input type="number" id="editIngredientPrice" class="form-input" value="${ing.price}" step="0.01" min="0">
        </div>
        <button class="btn btn-primary" onclick="updateIngredient(${index})">Actualizar</button>
    `;
    
    document.getElementById('modalTitle').textContent = 'Editar Ingrediente';
    document.getElementById('modal').classList.add('show');
    
    // Reinitialize Lucide icons
    lucide.createIcons();
}

function updateIngredient(index) {
    const name = document.getElementById('editIngredientName').value;
    const unit = document.getElementById('editIngredientUnit').value;
    const price = parseFloat(document.getElementById('editIngredientPrice').value);
    
    if (!name || !price) {
        alert('Por favor completa todos los campos');
        return;
    }
    
    const oldName = appState.ingredients[index].name;
    appState.ingredients[index] = { name, unit, price };

    // Actualizar inventario si cambió el nombre
    if (oldName !== name) {
        appState.inventory[name] = appState.inventory[oldName];
        delete appState.inventory[oldName];
        appState.inventory[name].unit = unit;
    }

    saveData('ingredients', appState.ingredients);
    saveData('inventory', appState.inventory);
    
    closeModal();
    renderIngredientsTable();
    renderInventoryTable();
    populateIngredientSelect();
    updateDashboard();
}

function deleteIngredient(index) {
    const ing = appState.ingredients[index];
    if (!confirm(`¿Estás seguro de eliminar ${ing.name}?`)) return;
    
    appState.ingredients.splice(index, 1);
    delete appState.inventory[ing.name];

    saveData('ingredients', appState.ingredients);
    saveData('inventory', appState.inventory);
    
    renderIngredientsTable();
    renderInventoryTable();
    populateIngredientSelect();
}

// ============================================
// INVENTARIO
// ============================================

function renderInventoryTable() {
    const tbody = document.getElementById('inventoryTableBody');
    tbody.innerHTML = '';
    
    const lowStockThreshold = appState.settings.lowStockAlert;
    
    Object.keys(appState.inventory).forEach(name => {
        const item = appState.inventory[name];
        const isLowStock = item.quantity <= lowStockThreshold;
        const statusClass = isLowStock ? 'danger' : 'success';
        const statusText = isLowStock ? 'Bajo' : 'OK';
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${name}</td>
            <td>${item.quantity}</td>
            <td>${item.unit}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td>
                <button class="btn btn-sm btn-secondary" onclick="editInventoryItem('${name}')">Editar</button>
            </td>
        `;
        tbody.appendChild(row);
    });
    applySearch('inventorySearch', 'inventoryTableBody');
}

function showUpdateInventoryModal() {
    const modalBody = document.getElementById('modalBody');
    let ingredientsHtml = '';
    
    Object.keys(appState.inventory).forEach(name => {
        const item = appState.inventory[name];
        ingredientsHtml += `
            <div class="form-group" style="border-bottom: 1px solid #e0e0e0; padding-bottom: 10px; margin-bottom: 10px;">
                <label>${name}</label>
                <input type="number" class="form-input inventory-quantity-input" 
                       data-ingredient="${name}" value="${item.quantity}" min="0" step="0.1">
            </div>
        `;
    });
    
    modalBody.innerHTML = `
        <div style="max-height: 400px; overflow-y: auto;">
            ${ingredientsHtml}
        </div>
        <button class="btn btn-primary" onclick="updateAllInventory()">Actualizar Todo</button>
    `;
    
    document.getElementById('modalTitle').textContent = 'Actualizar Inventario';
    document.getElementById('modal').classList.add('show');
    
    // Reinitialize Lucide icons
    lucide.createIcons();
}

function updateAllInventory() {
    const inputs = document.querySelectorAll('.inventory-quantity-input');
    inputs.forEach(input => {
        const name = input.dataset.ingredient;
        const quantity = parseFloat(input.value) || 0;
        appState.inventory[name].quantity = quantity;
    });
    
    saveData('inventory', appState.inventory);
    closeModal();
    renderInventoryTable();
}

function editInventoryItem(name) {
    const item = appState.inventory[name];
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <div class="form-group">
            <label>${name}</label>
            <input type="number" id="editInventoryQuantity" class="form-input" value="${item.quantity}" min="0" step="0.1">
        </div>
        <button class="btn btn-primary" onclick="updateInventoryItem('${name}')">Actualizar</button>
    `;
    
    document.getElementById('modalTitle').textContent = 'Editar Inventario';
    document.getElementById('modal').classList.add('show');
    
    // Reinitialize Lucide icons
    lucide.createIcons();
}

function updateInventoryItem(name) {
    const quantity = parseFloat(document.getElementById('editInventoryQuantity').value) || 0;
    appState.inventory[name].quantity = quantity;

    saveData('inventory', appState.inventory);
    closeModal();
    renderInventoryTable();
}

// ============================================
// ESTADÍSTICAS
// ============================================

function updateStatistics() {
    const postres = appState.postres;

    // Gráfica de costo por postre
    createChart('costByDessertChart', 'bar', {
        labels: postres.map(p => p.name),
        datasets: [{
            label: 'Costo',
            data: postres.map(p => calculateRecipeCost(p)),
            backgroundColor: '#D9B79B'
        }]
    }, {
        responsive: true,
        plugins: { legend: { display: false } }
    });

    // Gráfica de ingredientes más usados
    const ingredientUsage = {};
    postres.forEach(postre => {
        postre.ingredients.forEach(ing => {
            if (!ingredientUsage[ing.name]) {
                ingredientUsage[ing.name] = 0;
            }
            ingredientUsage[ing.name]++;
        });
    });

    const sortedUsage = Object.entries(ingredientUsage)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    createChart('mostUsedIngredientsChart', 'bar', {
        labels: sortedUsage.map(i => i[0]),
        datasets: [{
            label: 'Veces usado',
            data: sortedUsage.map(i => i[1]),
            backgroundColor: '#8B5E3C'
        }]
    }, {
        responsive: true,
        indexAxis: 'y',
        plugins: {
            legend: {
                display: false
            }
        }
    });

    // Gráfica de ganancia estimada total
    const profitData = postres.map(p => {
        const cost = calculateRecipeCost(p);
        return calculateSellPrice(cost) - cost;
    });

    createChart('totalProfitChart', 'line', {
        labels: postres.map(p => p.name),
        datasets: [{
            label: 'Ganancia Estimada',
            data: profitData,
            borderColor: '#A67C5B',
            backgroundColor: 'rgba(166, 124, 91, 0.15)',
            fill: true,
            tension: 0.4
        }]
    }, {
        responsive: true,
        plugins: {
            legend: {
                display: false
            }
        }
    });
}

// ============================================
// CONFIGURACIÓN
// ============================================

function loadSettings() {
    document.getElementById('globalMargin').value = appState.settings.globalMargin;
    document.getElementById('currency').value = appState.settings.currency;
    document.getElementById('taxRate').value = appState.settings.taxRate;
    document.getElementById('lowStockAlert').value = appState.settings.lowStockAlert;
}

function saveSettings() {
    appState.settings.globalMargin = parseFloat(document.getElementById('globalMargin').value) || 50;
    appState.settings.currency = document.getElementById('currency').value;
    appState.settings.taxRate = parseFloat(document.getElementById('taxRate').value) || 16;
    appState.settings.lowStockAlert = parseFloat(document.getElementById('lowStockAlert').value) || 5;
    
    saveData('settings', appState.settings);

    alert('Configuración guardada exitosamente');
    updateDashboard();
    renderInventoryTable();
}

async function resetAllData() {
    if (!confirm('¿Estás seguro de restaurar todos los datos a los valores iniciales? Esta acción afectará a TODOS los usuarios.')) {
        return;
    }

    const defaultInventory = {};
    initialIngredients.forEach(ing => {
        defaultInventory[ing.name] = { quantity: 10, unit: ing.unit };
    });

    await dataRef.set({
        ingredients: initialIngredients,
        postres: initialPostres,
        inventory: defaultInventory,
        settings: { globalMargin: 50, currency: 'MXN', taxRate: 16, lowStockAlert: 5 }
    });

    alert('Datos restaurados correctamente.');
}

// ============================================
// EXPORTACIÓN PDF
// ============================================

function exportToPDF() {
    if (appState.currentQuoter.ingredients.length === 0) {
        alert('No hay ingredientes para exportar');
        return;
    }
    
    calculateQuoter();
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Colores
    const primaryColor = [233, 30, 99];
    
    // Título
    doc.setFontSize(20);
    doc.setTextColor(...primaryColor);
    doc.text('Cotización de Postre', 14, 20);
    
    // Información del postre
    const postreActual = appState.currentQuoter.postre
        ? appState.postres.find(p => p.id === appState.currentQuoter.postre)
        : null;
    const postreNombre = postreActual ? postreActual.name : 'Nuevo postre';
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(`Postre: ${postreNombre}`, 14, 35);

    // Fecha
    const now = new Date();
    doc.text(`Fecha: ${now.toLocaleDateString('es-ES')}`, 14, 42);
    
    // Tabla de ingredientes
    const tableData = appState.currentQuoter.ingredients.map(ing => [
        ing.name,
        ing.quantity.toString(),
        ing.unit,
        formatCurrency(ing.price),
        formatCurrency(ing.quantity * ing.price)
    ]);
    
    const totalCost = appState.currentQuoter.ingredients.reduce((sum, ing) => sum + (ing.quantity * ing.price), 0);
    const suggestedPrice = calculateSellPrice(totalCost);
    
    tableData.push([
        '',
        '',
        '',
        'TOTAL',
        formatCurrency(totalCost)
    ]);
    
    doc.autoTable({
        startY: 55,
        head: [['Ingrediente', 'Cantidad', 'Unidad', 'Precio Unitario', 'Costo']],
        body: tableData,
        theme: 'striped',
        headStyles: {
            fillColor: primaryColor
        },
        footStyles: {
            fillColor: [200, 200, 200],
            fontStyle: 'bold'
        }
    });
    
    // Resumen
    const finalY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(14);
    doc.setTextColor(...primaryColor);
    doc.text('Resumen', 14, finalY);
    
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(`Costo Total: ${formatCurrency(totalCost)}`, 14, finalY + 10);
    doc.text(`Margen de Ganancia: ${appState.settings.globalMargin}%`, 14, finalY + 17);
    doc.text(`Impuestos: ${appState.settings.taxRate}%`, 14, finalY + 24);
    doc.setFontSize(14);
    doc.setTextColor(...primaryColor);
    doc.text(`Precio Sugerido: ${formatCurrency(suggestedPrice)}`, 14, finalY + 34);
    
    // Guardar PDF
    const fileName = `cotizacion_${postreNombre.replace(/\s+/g, '_')}_${now.getTime()}.pdf`;
    doc.save(fileName);
}

// ============================================
// MODAL
// ============================================

function closeModal() {
    document.getElementById('modal').classList.remove('show');
}

// ============================================
// GRÁFICAS
// ============================================

const charts = {};

function createChart(canvasId, type, data, options) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    // Destruir gráfica existente si hay una
    if (charts[canvasId]) {
        charts[canvasId].destroy();
    }

    const ctx = canvas.getContext('2d');
    charts[canvasId] = new Chart(ctx, {
        type: type,
        data: data,
        options: {
            ...options,
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                ...options.plugins,
                legend: {
                    ...options.plugins?.legend,
                    display: window.innerWidth > 480,
                    position: window.innerWidth > 768 ? (options.plugins?.legend?.position || 'right') : 'bottom'
                }
            }
        }
    });
}

// ============================================
// BÚSQUEDA / FILTRO
// ============================================

function filterTable(tbodyId, query) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    const q = query.toLowerCase().trim();
    Array.from(tbody.querySelectorAll('tr')).forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
}

function applySearch(inputId, tbodyId) {
    const input = document.getElementById(inputId);
    if (input && input.value.trim()) filterTable(tbodyId, input.value);
}

function setupSearch() {
    const pairs = [
        ['ventasSearch',      'salesTableBody'],
        ['clientesSearch',    'clientsTableBody'],
        ['postresSearch',     'postresTableBody'],
        ['ingredientsSearch', 'ingredientsTableBody'],
        ['inventorySearch',   'inventoryTableBody'],
    ];
    pairs.forEach(([inputId, tbodyId]) => {
        const input = document.getElementById(inputId);
        if (input) input.addEventListener('input', () => filterTable(tbodyId, input.value));
    });
}

// ============================================
// CLIENTES
// ============================================

function renderClientsTable() {
    const tbody = document.getElementById('clientsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (appState.clients.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-light);padding:32px;">Sin clientes registrados</td></tr>';
        return;
    }

    appState.clients.forEach(client => {
        const compras = appState.sales.filter(s => s.clientId === client.id);
        const totalGastado = compras.reduce((sum, s) => sum + s.total, 0);
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${esc(client.nombre)}</strong></td>
            <td>${esc(client.telefono) || '—'}</td>
            <td>${esc(client.email) || '—'}</td>
            <td>${compras.length} compra${compras.length !== 1 ? 's' : ''} · <strong>${formatCurrency(totalGastado)}</strong></td>
            <td>
                <button class="btn btn-sm btn-secondary" onclick="editClient('${client.id}')">Editar</button>
                <button class="btn btn-sm btn-danger" onclick="deleteClient('${client.id}')">Eliminar</button>
            </td>
        `;
        tbody.appendChild(row);
    });
    applySearch('clientesSearch', 'clientsTableBody');
}

function showAddClientModal() {
    document.getElementById('modalTitle').textContent = 'Nuevo Cliente';
    document.getElementById('modalBody').innerHTML = buildClientForm();
    document.getElementById('modal').classList.add('show');
    lucide.createIcons();
}

function buildClientForm(client = {}) {
    return `
        <div class="form-group">
            <label>Nombre completo *</label>
            <input type="text" id="clientNombre" class="form-input" placeholder="Ej: María López" value="${client.nombre || ''}">
        </div>
        <div class="form-grid-2">
            <div class="form-group">
                <label>Teléfono</label>
                <input type="tel" id="clientTelefono" class="form-input" placeholder="555-0000" value="${client.telefono || ''}">
            </div>
            <div class="form-group">
                <label>Email</label>
                <input type="email" id="clientEmail" class="form-input" placeholder="correo@ejemplo.com" value="${client.email || ''}">
            </div>
        </div>
        <div class="form-group">
            <label>Notas</label>
            <textarea id="clientNotas" class="form-input" rows="2" placeholder="Preferencias, alergias, etc." style="resize:vertical;">${client.notas || ''}</textarea>
        </div>
        <button class="btn btn-primary" style="width:100%;" onclick="${client.id ? `updateClient('${client.id}')` : 'addNewClient()'}">
            ${client.id ? 'Actualizar Cliente' : 'Guardar Cliente'}
        </button>
    `;
}

async function addNewClient() {
    const nombre = document.getElementById('clientNombre').value.trim();
    if (!nombre) { alert('El nombre es obligatorio'); return; }

    const newClient = {
        id: Date.now().toString(),
        nombre,
        telefono: document.getElementById('clientTelefono').value.trim(),
        email: document.getElementById('clientEmail').value.trim(),
        notas: document.getElementById('clientNotas').value.trim()
    };

    appState.clients.push(newClient);
    await saveData('clients', appState.clients);
    closeModal();
    renderClientsTable();
}

function editClient(id) {
    const client = appState.clients.find(c => c.id === id);
    if (!client) return;
    document.getElementById('modalTitle').textContent = 'Editar Cliente';
    document.getElementById('modalBody').innerHTML = buildClientForm(client);
    document.getElementById('modal').classList.add('show');
    lucide.createIcons();
}

async function updateClient(id) {
    const nombre = document.getElementById('clientNombre').value.trim();
    if (!nombre) { alert('El nombre es obligatorio'); return; }

    const idx = appState.clients.findIndex(c => c.id === id);
    if (idx === -1) return;

    appState.clients[idx] = {
        ...appState.clients[idx],
        nombre,
        telefono: document.getElementById('clientTelefono').value.trim(),
        email: document.getElementById('clientEmail').value.trim(),
        notas: document.getElementById('clientNotas').value.trim()
    };

    await saveData('clients', appState.clients);
    closeModal();
    renderClientsTable();
}

async function deleteClient(id) {
    const client = appState.clients.find(c => c.id === id);
    if (!confirm(`¿Eliminar a ${client.nombre}? Sus ventas asociadas se conservarán.`)) return;
    appState.clients = appState.clients.filter(c => c.id !== id);
    await saveData('clients', appState.clients);
    renderClientsTable();
}

// ============================================
// VENTAS
// ============================================

function renderSalesTable() {
    const tbody = document.getElementById('salesTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (appState.sales.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-light);padding:32px;">Sin ventas registradas</td></tr>';
        return;
    }

    const sorted = [...appState.sales].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    sorted.forEach(sale => {
        const statusClass = sale.estado === 'pagado' ? 'success' : sale.estado === 'cancelado' ? 'danger' : 'warning';
        const estadoLabel = { pagado: 'Pagado', pendiente: 'Pendiente', cancelado: 'Cancelado' }[sale.estado] || sale.estado;
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${esc(sale.clientName)}</strong></td>
            <td>${esc(sale.postreName)}</td>
            <td>${formatDate(sale.fecha)}</td>
            <td>${sale.cantidad}</td>
            <td><strong>${formatCurrency(sale.total)}</strong></td>
            <td><span class="status-badge ${statusClass}">${estadoLabel}</span></td>
            <td>
                <button class="btn btn-sm btn-secondary" onclick="changeEstado('${sale.id}')">Estado</button>
                <button class="btn btn-sm btn-danger" onclick="deleteSale('${sale.id}')">Eliminar</button>
            </td>
        `;
        tbody.appendChild(row);
    });
    applySearch('ventasSearch', 'salesTableBody');
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
}

function showAddSaleModal() {
    const clientOptions = appState.clients.map(c =>
        `<option value="${c.id}">${c.nombre}</option>`
    ).join('');

    const postreOptions = appState.postres.map(p => {
        const cost      = calculateRecipeCost(p);
        const suggested = calculateSellPrice(cost).toFixed(2);
        return `<option value="${p.id}" data-price="${suggested}" data-cost="${cost.toFixed(2)}">${p.name}</option>`;
    }).join('');

    const today = new Date().toISOString().split('T')[0];

    document.getElementById('modalTitle').textContent = 'Nueva Venta';
    document.getElementById('modalBody').innerHTML = `
        <div class="form-group">
            <label>Cliente *</label>
            <div class="input-with-btn">
                <select id="saleClient" class="form-select">
                    <option value="">-- Seleccionar cliente --</option>
                    ${clientOptions}
                </select>
                <button type="button" class="btn btn-secondary btn-sm" onclick="toggleInlineClient()">+ Nuevo</button>
            </div>
        </div>

        <div id="inlineClientBox" style="display:none;" class="inline-form">
            <p class="inline-form-title">Agregar cliente rápido</p>
            <div class="form-group">
                <label>Nombre *</label>
                <input type="text" id="inlineClientNombre" class="form-input" placeholder="Nombre completo">
            </div>
            <div class="form-grid-2">
                <div class="form-group">
                    <label>Teléfono</label>
                    <input type="tel" id="inlineClientTel" class="form-input" placeholder="555-0000">
                </div>
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" id="inlineClientEmail" class="form-input" placeholder="correo@ejemplo.com">
                </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" onclick="saveInlineClient()">Guardar y seleccionar</button>
        </div>

        <div class="form-group">
            <label>Postre *</label>
            <select id="salePostre" class="form-select" onchange="onSalePostreChange()">
                <option value="">-- Seleccionar postre --</option>
                ${postreOptions}
            </select>
        </div>

        <div class="form-grid-2">
            <div class="form-group">
                <label>Fecha *</label>
                <input type="date" id="saleDate" class="form-input" value="${today}">
            </div>
            <div class="form-group">
                <label>Cantidad</label>
                <input type="number" id="saleCantidad" class="form-input" value="1" min="1" oninput="calcSaleTotal()">
            </div>
        </div>

        <div class="form-grid-2">
            <div class="form-group">
                <label>Precio unitario</label>
                <input type="number" id="salePrecio" class="form-input" placeholder="0.00" step="0.01" oninput="calcSaleTotal()">
            </div>
            <div class="form-group">
                <label>Total</label>
                <input type="text" id="saleTotal" class="form-input" value="$0.00" readonly style="background:var(--background);font-weight:700;color:var(--primary-dark);">
            </div>
        </div>

        <div class="form-group">
            <label>Estado</label>
            <select id="saleEstado" class="form-select">
                <option value="pendiente">Pendiente</option>
                <option value="pagado">Pagado</option>
                <option value="cancelado">Cancelado</option>
            </select>
        </div>

        <div class="form-group">
            <label>Notas</label>
            <textarea id="saleNotas" class="form-input" rows="2" placeholder="Decoraciones, entrega, observaciones..." style="resize:vertical;"></textarea>
        </div>

        <button class="btn btn-primary" style="width:100%;margin-top:8px;" onclick="addNewSale()">Registrar Venta</button>
    `;
    document.getElementById('modal').classList.add('show');
    lucide.createIcons();
}

function toggleInlineClient() {
    const box = document.getElementById('inlineClientBox');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
}

function onSalePostreChange() {
    const sel = document.getElementById('salePostre');
    const opt = sel.options[sel.selectedIndex];

    // Limpiar info box si existe
    const existingInfo = document.getElementById('postreInfoBox');
    if (existingInfo) existingInfo.remove();

    if (!opt || !opt.value) return;

    // Auto-rellenar precio sugerido
    document.getElementById('salePrecio').value = opt.dataset.price || '';
    calcSaleTotal();

    // Mostrar caja de info debajo del select
    const cost      = parseFloat(opt.dataset.cost)  || 0;
    const suggested = parseFloat(opt.dataset.price) || 0;
    const profit    = suggested - cost;

    const infoBox = document.createElement('div');
    infoBox.id = 'postreInfoBox';
    infoBox.style.cssText = 'background:#F0F7ED;border:1px solid #C8DFC2;border-radius:8px;padding:12px 14px;margin-top:-8px;margin-bottom:12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;';
    infoBox.innerHTML = `
        <div style="text-align:center;">
            <div style="font-size:10px;color:#6B8F5E;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Costo</div>
            <div style="font-size:16px;font-weight:700;color:#3B2A1F;">${formatCurrency(cost)}</div>
        </div>
        <div style="text-align:center;border-left:1px solid #C8DFC2;border-right:1px solid #C8DFC2;">
            <div style="font-size:10px;color:#6B8F5E;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Precio sugerido</div>
            <div style="font-size:16px;font-weight:700;color:#8B5E3C;">${formatCurrency(suggested)}</div>
        </div>
        <div style="text-align:center;">
            <div style="font-size:10px;color:#6B8F5E;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Ganancia</div>
            <div style="font-size:16px;font-weight:700;color:#4A7C4F;">${formatCurrency(profit)}</div>
        </div>
    `;

    // Insertar después del select de postre
    sel.closest('.form-group').insertAdjacentElement('afterend', infoBox);
}

function calcSaleTotal() {
    const cantidad = parseFloat(document.getElementById('saleCantidad').value) || 0;
    const precio   = parseFloat(document.getElementById('salePrecio').value)   || 0;
    document.getElementById('saleTotal').value = formatCurrency(cantidad * precio);
}

async function saveInlineClient() {
    const nombre = document.getElementById('inlineClientNombre').value.trim();
    if (!nombre) { alert('El nombre es obligatorio'); return; }

    const newClient = {
        id: Date.now().toString(),
        nombre,
        telefono: document.getElementById('inlineClientTel').value.trim(),
        email:    document.getElementById('inlineClientEmail').value.trim(),
        notas: ''
    };

    appState.clients.push(newClient);
    await saveData('clients', appState.clients);

    // Agregar al select y seleccionarlo
    const select = document.getElementById('saleClient');
    const opt = new Option(newClient.nombre, newClient.id);
    select.appendChild(opt);
    select.value = newClient.id;

    document.getElementById('inlineClientBox').style.display = 'none';
    renderClientsTable();
}

async function addNewSale() {
    const clientId  = document.getElementById('saleClient').value;
    const postreId  = document.getElementById('salePostre').value;
    const fecha     = document.getElementById('saleDate').value;
    const cantidad  = parseFloat(document.getElementById('saleCantidad').value) || 0;
    const precio    = parseFloat(document.getElementById('salePrecio').value)   || 0;
    const estado    = document.getElementById('saleEstado').value;
    const notas     = document.getElementById('saleNotas').value.trim();

    if (!clientId || !postreId || !fecha || cantidad <= 0 || precio <= 0) {
        alert('Completa cliente, postre, fecha y precio para continuar.');
        return;
    }

    const client = appState.clients.find(c => c.id === clientId);
    const postre = appState.postres.find(p => p.id === postreId);

    const sale = {
        id: Date.now().toString(),
        clientId,
        clientName: client ? client.nombre : 'Desconocido',
        postreId,
        postreName: postre ? postre.name : '—',
        fecha,
        cantidad,
        precioUnitario: precio,
        total: cantidad * precio,
        estado,
        notas
    };

    appState.sales.push(sale);
    await saveData('sales', appState.sales);
    closeModal();
    renderSalesTable();
    updateDashboard();
}

async function deleteSale(id) {
    if (!confirm('¿Eliminar esta venta?')) return;
    appState.sales = appState.sales.filter(s => s.id !== id);
    await saveData('sales', appState.sales);
    renderSalesTable();
    updateDashboard();
}

function changeEstado(id) {
    const sale = appState.sales.find(s => s.id === id);
    if (!sale) return;
    document.getElementById('modalTitle').textContent = 'Cambiar Estado';
    document.getElementById('modalBody').innerHTML = `
        <p style="margin-bottom:12px;color:var(--text-secondary);">Venta: <strong>${sale.clientName}</strong> — ${sale.recipeName}</p>
        <div class="form-group">post
            <label>Estado</label>
            <select id="newEstado" class="form-select">
                <option value="pendiente" ${sale.estado==='pendiente'?'selected':''}>Pendiente</option>
                <option value="pagado"    ${sale.estado==='pagado'   ?'selected':''}>Pagado</option>
                <option value="cancelado" ${sale.estado==='cancelado'?'selected':''}>Cancelado</option>
            </select>
        </div>
        <button class="btn btn-primary" style="width:100%;" onclick="applyEstado('${id}')">Guardar</button>
    `;
    document.getElementById('modal').classList.add('show');
}

async function applyEstado(id) {
    const idx = appState.sales.findIndex(s => s.id === id);
    if (idx === -1) return;
    appState.sales[idx].estado = document.getElementById('newEstado').value;
    await saveData('sales', appState.sales);
    closeModal();
    renderSalesTable();
}

// ============================================
// INICIALIZAR APLICACIÓN
// ============================================

document.addEventListener('DOMContentLoaded', initializeApp);
