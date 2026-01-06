// ==========================================
// LÓGICA DO APLICATIVO (JAVASCRIPT PURO)
// ==========================================

// Estado Global
let currentUser = null;
let activeVehicleId = null;
let chartInstance = null;

// Variáveis de Controle de Edição
let editingVehicleId = null;
let editingLogId = null;

// --- Inicialização ---
document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    
    // Auto-cálculo de combustível
    const litInput = document.getElementById('f-liters');
    const priceInput = document.getElementById('f-price');
    const totalInput = document.getElementById('f-total');
    
    const calcTotal = () => {
        const l = parseFloat(litInput.value) || 0;
        const p = parseFloat(priceInput.value) || 0;
        if(l && p) totalInput.value = (l * p).toFixed(2);
    };
    litInput.addEventListener('input', calcTotal);
    priceInput.addEventListener('input', calcTotal);
});

// --- Autenticação ---
function handleLogin() {
    const userIn = document.getElementById('auth-username').value;
    if(!userIn) return showToast('Digite um usuário', 'error');

    const storedData = localStorage.getItem(`user_${userIn}`);
    if(storedData) {
        currentUser = JSON.parse(storedData);
        showToast(`Bem-vindo de volta, ${currentUser.username}!`);
    } else {
        showToast('Usuário não encontrado. Crie uma conta.', 'error');
        return;
    }
    startSession();
}

function handleRegister() {
    const userIn = document.getElementById('auth-username').value;
    if(!userIn) return showToast('Escolha um nome de usuário', 'error');

    if(localStorage.getItem(`user_${userIn}`)) {
        return showToast('Usuário já existe', 'error');
    }

    currentUser = { username: userIn, vehicles: [] };
    saveUserData();
    showToast('Conta criada com sucesso!');
    startSession();
}

function startSession() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    document.getElementById('user-display-name').innerText = currentUser.username;
    document.getElementById('user-avatar').innerText = currentUser.username.charAt(0).toUpperCase();
    
    loadVehiclesUI();
    
    if(currentUser.vehicles.length > 0) {
        setActiveVehicle(currentUser.vehicles[0].id);
    } else {
        prepareNewVehicle(); // Abre modal de criação
        showToast('Cadastre seu primeiro veículo!', 'info');
    }
    switchView('dashboard');
}

function logout() {
    currentUser = null;
    location.reload();
}

function saveUserData() {
    if(currentUser) localStorage.setItem(`user_${currentUser.username}`, JSON.stringify(currentUser));
}

function checkSession() {
    // Implementar persistência de sessão se desejar
}

// --- CRUD Veículos ---

function prepareNewVehicle() {
    editingVehicleId = null;
    document.getElementById('vehicle-modal-title').innerText = "Adicionar Veículo";
    document.getElementById('v-model').value = "";
    document.getElementById('v-plate').value = "";
    document.getElementById('v-type').value = "car";
    document.getElementById('v-km').value = "";
    document.getElementById('v-oil-interval').value = "5000";
    openModal('vehicle-modal');
}

function prepareEditVehicle(id) {
    const v = currentUser.vehicles.find(v => v.id === id);
    if(!v) return;

    editingVehicleId = id;
    document.getElementById('vehicle-modal-title').innerText = "Editar Veículo";
    document.getElementById('v-model').value = v.model;
    document.getElementById('v-plate').value = v.plate || "";
    document.getElementById('v-type').value = v.type;
    document.getElementById('v-km').value = v.currentKm;
    document.getElementById('v-oil-interval').value = v.oilInterval;
    openModal('vehicle-modal');
}

function saveVehicle(e) {
    e.preventDefault();
    const model = document.getElementById('v-model').value;
    const type = document.getElementById('v-type').value;
    const km = parseInt(document.getElementById('v-km').value);
    const oilInterval = parseInt(document.getElementById('v-oil-interval').value);
    const plate = document.getElementById('v-plate').value;

    if (editingVehicleId) {
        // EDICAO
        const v = currentUser.vehicles.find(v => v.id === editingVehicleId);
        if(v) {
            v.model = model;
            v.type = type;
            v.currentKm = km;
            v.plate = plate;
            v.oilInterval = oilInterval;
            showToast('Veículo atualizado!');
        }
    } else {
        // CRIAÇÃO
        const newVehicle = {
            id: Date.now(),
            model, type, currentKm: km, plate, oilInterval,
            nextOilChangeKm: km + oilInterval,
            logs: [], fuelLogs: []
        };
        currentUser.vehicles.push(newVehicle);
        showToast('Veículo adicionado!');
        setActiveVehicle(newVehicle.id);
    }

    saveUserData();
    closeModal('vehicle-modal');
    loadVehiclesUI();
    if(editingVehicleId === activeVehicleId) refreshDashboard();
}

function loadVehiclesUI() {
    const select = document.getElementById('active-vehicle-select');
    const grid = document.getElementById('vehicles-grid');
    
    select.innerHTML = '';
    grid.innerHTML = '';

    if(currentUser.vehicles.length === 0) {
        select.innerHTML = '<option>Nenhum veículo</option>';
        return;
    }

    currentUser.vehicles.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.innerText = v.model;
        select.appendChild(opt);

        const card = document.createElement('div');
        card.className = "bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex justify-between items-center";
        const icon = v.type === 'car' ? 'fa-car' : 'fa-motorcycle';
        card.innerHTML = `
            <div class="flex items-center gap-3">
                <div class="bg-slate-100 p-3 rounded-full text-slate-600"><i class="fa-solid ${icon}"></i></div>
                <div>
                    <h4 class="font-bold">${v.model}</h4>
                    <p class="text-xs text-slate-500">${v.plate || 'Sem placa'}</p>
                </div>
            </div>
            <div class="flex gap-2">
                <button onclick="prepareEditVehicle(${v.id})" class="text-blue-500 hover:text-blue-700 p-2"><i class="fa-solid fa-pen-to-square"></i></button>
                <button onclick="deleteVehicle(${v.id})" class="text-red-400 hover:text-red-600 p-2"><i class="fa-solid fa-trash"></i></button>
            </div>
        `;
        grid.appendChild(card);
    });

    if(activeVehicleId) select.value = activeVehicleId;
}

function deleteVehicle(id) {
    if(confirm('Tem certeza? Todo histórico será apagado.')) {
        currentUser.vehicles = currentUser.vehicles.filter(v => v.id !== id);
        saveUserData();
        loadVehiclesUI();
        if(currentUser.vehicles.length > 0) setActiveVehicle(currentUser.vehicles[0].id);
        else {
            activeVehicleId = null;
            resetDashboard();
        }
    }
}

// --- Funções Auxiliares Comuns ---
function changeActiveVehicle() {
    const select = document.getElementById('active-vehicle-select');
    setActiveVehicle(parseInt(select.value));
}

function setActiveVehicle(id) {
    activeVehicleId = id;
    document.getElementById('active-vehicle-select').value = id;
    refreshDashboard();
    refreshMaintenanceList();
    refreshFuelList();
}

function getActiveVehicle() {
    return currentUser.vehicles.find(v => v.id === activeVehicleId);
}

// --- CRUD Manutenção ---

function prepareNewMaintenance() {
    editingLogId = null;
    document.getElementById('maintenance-modal-title').innerText = "Nova Manutenção";
    document.getElementById('m-type').value = "preventive";
    document.getElementById('m-desc').value = "";
    document.getElementById('m-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('m-km').value = "";
    document.getElementById('m-cost').value = "";
    toggleOilField();
    openModal('maintenance-modal');
}

function prepareEditMaintenance(logId) {
    const v = getActiveVehicle();
    const log = v.logs.find(l => l.id === logId);
    if(!log) return;

    editingLogId = logId;
    document.getElementById('maintenance-modal-title').innerText = "Editar Manutenção";
    document.getElementById('m-type').value = log.type;
    document.getElementById('m-desc').value = log.desc;
    document.getElementById('m-date').value = log.date;
    document.getElementById('m-km').value = log.km;
    document.getElementById('m-cost').value = log.cost;
    toggleOilField();
    openModal('maintenance-modal');
}

function saveMaintenance(e) {
    e.preventDefault();
    const v = getActiveVehicle();
    if(!v) return;

    const type = document.getElementById('m-type').value;
    const km = parseInt(document.getElementById('m-km').value);
    const cost = parseFloat(document.getElementById('m-cost').value);
    const date = document.getElementById('m-date').value;
    const desc = document.getElementById('m-desc').value;

    if(editingLogId) {
        // Editar Existente
        const log = v.logs.find(l => l.id === editingLogId);
        if(log) {
            log.type = type;
            log.km = km;
            log.cost = cost;
            log.date = date;
            log.desc = desc;
        }
    } else {
        // Criar Novo
        const log = { id: Date.now(), type, date, km, cost, desc };
        v.logs.push(log);
        
        if(km > v.currentKm) v.currentKm = km;
        
        if(type === 'oil_change') {
            const nextOil = parseInt(document.getElementById('m-next-oil').value);
            if(nextOil) v.nextOilChangeKm = nextOil;
        }
    }

    v.logs.sort((a,b) => new Date(b.date) - new Date(a.date));

    saveUserData();
    closeModal('maintenance-modal');
    refreshMaintenanceList();
    refreshDashboard();
    showToast(editingLogId ? 'Registro atualizado!' : 'Manutenção salva!');
}

function deleteMaintenance(logId) {
    if(!confirm("Apagar este registro?")) return;
    const v = getActiveVehicle();
    v.logs = v.logs.filter(l => l.id !== logId);
    saveUserData();
    refreshMaintenanceList();
    refreshDashboard();
}

function refreshMaintenanceList() {
    const list = document.getElementById('maintenance-list');
    const empty = document.getElementById('empty-maintenance');
    list.innerHTML = '';
    
    const v = getActiveVehicle();
    if(!v || v.logs.length === 0) {
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');

    const typeLabels = {
        'preventive': '<span class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">Preventiva</span>',
        'corrective': '<span class="px-2 py-1 bg-red-100 text-red-700 rounded text-xs">Corretiva</span>',
        'oil_change': '<span class="px-2 py-1 bg-yellow-100 text-yellow-700 rounded text-xs">Troca de Óleo</span>'
    };

    v.logs.forEach(log => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50 border-b border-slate-50";
        tr.innerHTML = `
            <td class="p-4 text-slate-600">${formatDate(log.date)}</td>
            <td class="p-4">${typeLabels[log.type]}</td>
            <td class="p-4 font-medium text-slate-800">${log.desc}</td>
            <td class="p-4 text-slate-500">${log.km} km</td>
            <td class="p-4 text-right font-bold text-slate-700">R$ ${log.cost.toFixed(2)}</td>
            <td class="p-4 text-center">
                <button onclick="prepareEditMaintenance(${log.id})" class="text-blue-500 hover:text-blue-700 mr-2"><i class="fa-solid fa-pen-to-square"></i></button>
                <button onclick="deleteMaintenance(${log.id})" class="text-red-400 hover:text-red-600"><i class="fa-solid fa-trash"></i></button>
            </td>
        `;
        list.appendChild(tr);
    });
}

function toggleOilField() {
    const type = document.getElementById('m-type').value;
    const field = document.getElementById('next-oil-field');
    if(type === 'oil_change') {
        field.classList.remove('hidden');
        const v = getActiveVehicle();
        const kmNow = document.getElementById('m-km').value;
        if(v && kmNow) {
            document.getElementById('m-next-oil').value = parseInt(kmNow) + v.oilInterval;
        }
    } else {
        field.classList.add('hidden');
    }
}

// --- CRUD Combustível ---

function prepareNewFuel() {
    editingLogId = null;
    document.getElementById('fuel-modal-title').innerText = "Novo Abastecimento";
    document.getElementById('f-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('f-km').value = "";
    document.getElementById('f-liters').value = "";
    document.getElementById('f-price').value = "";
    document.getElementById('f-total').value = "";
    openModal('fuel-modal');
}

function prepareEditFuel(logId) {
    const v = getActiveVehicle();
    const log = v.fuelLogs.find(l => l.id === logId);
    if(!log) return;

    editingLogId = logId;
    document.getElementById('fuel-modal-title').innerText = "Editar Abastecimento";
    document.getElementById('f-date').value = log.date;
    document.getElementById('f-km').value = log.km;
    document.getElementById('f-liters').value = log.liters;
    document.getElementById('f-price').value = log.price;
    document.getElementById('f-total').value = log.total.toFixed(2);
    openModal('fuel-modal');
}

function saveFuel(e) {
    e.preventDefault();
    const v = getActiveVehicle();
    if(!v) return;

    const date = document.getElementById('f-date').value;
    const km = parseInt(document.getElementById('f-km').value);
    const liters = parseFloat(document.getElementById('f-liters').value);
    const price = parseFloat(document.getElementById('f-price').value);
    const total = liters * price;

    if(editingLogId) {
        // Editar
        const log = v.fuelLogs.find(l => l.id === editingLogId);
        if(log) {
            log.date = date;
            log.km = km;
            log.liters = liters;
            log.price = price;
            log.total = total;
        }
    } else {
        // Novo
        let efficiency = null;
        if(v.fuelLogs.length > 0 && km > v.fuelLogs[0].km) {
            const lastLog = v.fuelLogs[0];
            const dist = km - lastLog.km;
            efficiency = (dist / liters).toFixed(2);
        }
        
        const log = { id: Date.now(), date, km, liters, price, total, efficiency };
        v.fuelLogs.unshift(log);
        if(km > v.currentKm) v.currentKm = km;
    }

    saveUserData();
    closeModal('fuel-modal');
    refreshFuelList();
    refreshDashboard();
    showToast('Salvo com sucesso!');
}

function deleteFuel(logId) {
    if(!confirm("Apagar abastecimento?")) return;
    const v = getActiveVehicle();
    v.fuelLogs = v.fuelLogs.filter(l => l.id !== logId);
    saveUserData();
    refreshFuelList();
    refreshDashboard();
}

function refreshFuelList() {
    const list = document.getElementById('fuel-list');
    const empty = document.getElementById('empty-fuel');
    list.innerHTML = '';
    
    const v = getActiveVehicle();
    if(!v || v.fuelLogs.length === 0) {
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');

    v.fuelLogs.forEach(log => {
        const tr = document.createElement('tr');
        const effDisplay = log.efficiency 
            ? `<span class="font-bold text-blue-600">${log.efficiency} km/L</span>` 
            : '<span class="text-gray-400">-</span>';

        tr.innerHTML = `
            <td class="p-4 text-slate-600">${formatDate(log.date)}</td>
            <td class="p-4 text-slate-600">${log.liters} L</td>
            <td class="p-4 text-right font-bold text-slate-700">R$ ${log.total.toFixed(2)}</td>
            <td class="p-4 text-center">${effDisplay}</td>
            <td class="p-4 text-center">
                 <button onclick="prepareEditFuel(${log.id})" class="text-blue-500 hover:text-blue-700 mr-2"><i class="fa-solid fa-pen-to-square"></i></button>
                <button onclick="deleteFuel(${log.id})" class="text-red-400 hover:text-red-600"><i class="fa-solid fa-trash"></i></button>
            </td>
        `;
        list.appendChild(tr);
    });
}

// --- Dashboard & Gráficos ---
function refreshDashboard() {
    const v = getActiveVehicle();
    if(!v) return resetDashboard();

    // Óleo
    const kmRestante = v.nextOilChangeKm - v.currentKm;
    const oilBar = document.getElementById('oil-progress-bar');
    const oilText = document.getElementById('oil-status-text');
    
    document.getElementById('oil-next-km').innerText = `${v.nextOilChangeKm} km`;
    
    const estimatedLastChange = v.nextOilChangeKm - v.oilInterval;
    const kmDrivenSinceChange = v.currentKm - estimatedLastChange;
    let percentUsed = (kmDrivenSinceChange / v.oilInterval) * 100;
    if(percentUsed < 0) percentUsed = 0; if(percentUsed > 100) percentUsed = 100;

    oilBar.style.width = `${percentUsed}%`;
    
    if(kmRestante <= 0) {
        oilBar.className = "bg-red-600 h-2 rounded-full";
        oilText.innerText = "VENCIDA!";
        oilText.className = "text-xs text-red-600 font-bold animate-pulse";
    } else {
        oilBar.className = kmRestante < 1000 ? "bg-orange-500 h-2 rounded-full" : "bg-green-500 h-2 rounded-full";
        oilText.innerText = `${kmRestante} km restantes`;
        oilText.className = kmRestante < 1000 ? "text-xs text-orange-600" : "text-xs text-green-600";
    }

    // Financeiro
    const now = new Date();
    const currM = now.getMonth();
    const currY = now.getFullYear();

    const maintCost = v.logs.filter(l => {
        const d = new Date(l.date); return d.getMonth() === currM && d.getFullYear() === currY;
    }).reduce((s, l) => s + l.cost, 0);
    
    const fuelCost = v.fuelLogs.filter(l => {
        const d = new Date(l.date); return d.getMonth() === currM && d.getFullYear() === currY;
    }).reduce((s, l) => s + l.total, 0);

    document.getElementById('month-expense').innerText = `R$ ${(maintCost + fuelCost).toFixed(2)}`;

    // Média
    const valids = v.fuelLogs.filter(l => l.efficiency).map(l => parseFloat(l.efficiency));
    const avg = valids.length ? (valids.reduce((a,b)=>a+b,0)/valids.length).toFixed(2) : "---";
    document.getElementById('avg-consumption').innerText = `${avg} km/L`;

    updateChart(v);
}

function resetDashboard() {
    document.getElementById('oil-next-km').innerText = "---";
    document.getElementById('month-expense').innerText = "R$ 0,00";
    document.getElementById('avg-consumption').innerText = "---";
}

function updateChart(vehicle) {
    const ctx = document.getElementById('expensesChart').getContext('2d');
    const months = [], dataFuel = [], dataMaint = [];
    
    for(let i=5; i>=0; i--) {
        const d = new Date(); d.setMonth(d.getMonth() - i);
        months.push(d.toLocaleDateString('pt-BR', { month: 'short' }));
        
        const fCost = vehicle.fuelLogs.filter(l => {
            const ld = new Date(l.date); return ld.getMonth() === d.getMonth() && ld.getFullYear() === d.getFullYear();
        }).reduce((a,c) => a + c.total, 0);
        
        const mCost = vehicle.logs.filter(l => {
            const ld = new Date(l.date); return ld.getMonth() === d.getMonth() && ld.getFullYear() === d.getFullYear();
        }).reduce((a,c) => a + c.cost, 0);
            
        dataFuel.push(fCost); dataMaint.push(mCost);
    }

    if(chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: months,
            datasets: [
                { label: 'Combustível', data: dataFuel, backgroundColor: '#6366f1', borderRadius: 4 },
                { label: 'Manutenção', data: dataMaint, backgroundColor: '#ef4444', borderRadius: 4 }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, grid: { display: false } }, x: { grid: { display: false } } },
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

// --- Helpers ---
function switchView(viewId) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
    document.getElementById(`view-${viewId}`).classList.remove('hidden');
    if(viewId === 'dashboard') refreshDashboard();
}

function toggleMobileMenu() { document.getElementById('mobile-menu').classList.toggle('hidden'); }
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function showToast(msg, type='success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    const color = type === 'error' ? 'bg-red-500' : (type === 'info' ? 'bg-blue-500' : 'bg-green-500');
    toast.className = `${color} text-white px-6 py-3 rounded-lg shadow-lg transform transition-all duration-300 translate-x-full opacity-0 flex items-center gap-2`;
    toast.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-triangle-exclamation' : 'fa-check-circle'}"></i> <span>${msg}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-x-full', 'opacity-0'));
    setTimeout(() => { toast.classList.add('opacity-0', 'translate-y-[-10px]'); setTimeout(() => toast.remove(), 300); }, 3000);
}

function formatDate(dateStr) {
    if(!dateStr) return "-";
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
}