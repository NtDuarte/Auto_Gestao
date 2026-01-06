// ==========================================
// AUTO GESTÃO AI - SISTEMA COMPLETO (JS PURO)
// ==========================================

let currentUser = null;
let activeVehicleId = null;
let chartInstance = null;
let editingVehicleId = null;
let editingLogId = null;

// --- 1. INICIALIZAÇÃO E SESSÃO ---
document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    
    // Auto-cálculo de combustível
    const litInput = document.getElementById('f-liters');
    const priceInput = document.getElementById('f-price');
    const totalInput = document.getElementById('f-total');
    
    if (litInput && priceInput) {
        const calcTotal = () => {
            const l = parseFloat(litInput.value) || 0;
            const p = parseFloat(priceInput.value) || 0;
            if(l && p) totalInput.value = (l * p).toFixed(2);
        };
        litInput.addEventListener('input', calcTotal);
        priceInput.addEventListener('input', calcTotal);
    }
});

function checkSession() {
    const lastUser = localStorage.getItem('autoGestao_loggedUser');
    if (lastUser) {
        const userData = localStorage.getItem(`user_${lastUser}`);
        if (userData) {
            currentUser = JSON.parse(userData);
            startSession();
        }
    }
}

function handleLogin() {
    const userIn = document.getElementById('auth-username').value.trim();
    if(!userIn) return showToast('Digite um usuário', 'error');

    const storedData = localStorage.getItem(`user_${userIn}`);
    if(storedData) {
        currentUser = JSON.parse(storedData);
        localStorage.setItem('autoGestao_loggedUser', userIn);
        startSession();
        showToast(`Fala, ${currentUser.username}!`);
    } else {
        showToast('Usuário não encontrado!', 'error');
    }
}

function handleRegister() {
    const userIn = document.getElementById('auth-username').value.trim();
    if(!userIn) return showToast('Escolha um nome de usuário', 'error');
    if(localStorage.getItem(`user_${userIn}`)) return showToast('Usuário já existe!', 'error');

    currentUser = { username: userIn, vehicles: [] };
    saveUserData();
    localStorage.setItem('autoGestao_loggedUser', userIn);
    startSession();
    showToast('Conta criada com sucesso!');
}

function startSession() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    document.getElementById('user-display-name').innerText = currentUser.username;
    document.getElementById('user-avatar').innerText = currentUser.username.charAt(0).toUpperCase();
    
    loadVehiclesUI();
    
    if(currentUser.vehicles.length > 0) {
        const lastV = localStorage.getItem(`lastVehicle_${currentUser.username}`);
        setActiveVehicle(parseInt(lastV) || currentUser.vehicles[0].id);
    } else {
        switchView('vehicles');
        prepareNewVehicle();
    }
}

function saveUserData() {
    if(currentUser) localStorage.setItem(`user_${currentUser.username}`, JSON.stringify(currentUser));
}

function logout() {
    localStorage.removeItem('autoGestao_loggedUser');
    location.reload();
}

// --- 2. GERENCIAMENTO DE VEÍCULOS (GARAGEM) ---

function prepareNewVehicle() {
    editingVehicleId = null;
    document.getElementById('vehicle-modal-title').innerText = "Novo Veículo";
    document.getElementById('v-model').value = "";
    document.getElementById('v-plate').value = "";
    document.getElementById('v-km').value = "";
    document.getElementById('v-oil-interval').value = "5000";
    openModal('vehicle-modal');
}

function saveVehicle(e) {
    e.preventDefault();
    const model = document.getElementById('v-model').value;
    const type = document.getElementById('v-type').value;
    const km = parseInt(document.getElementById('v-km').value);
    const oilInt = parseInt(document.getElementById('v-oil-interval').value);
    const plate = document.getElementById('v-plate').value;

    const newV = {
        id: Date.now(),
        model, type, currentKm: km, plate, oilInterval: oilInt,
        nextOilChangeKm: km + oilInt,
        logs: [], fuelLogs: []
    };

    currentUser.vehicles.push(newV);
    saveUserData();
    closeModal('vehicle-modal');
    loadVehiclesUI();
    setActiveVehicle(newV.id);
    showToast('Veículo salvo!');
}

function loadVehiclesUI() {
    const select = document.getElementById('active-vehicle-select');
    const grid = document.getElementById('vehicles-grid');
    if(!select || !grid) return;
    
    select.innerHTML = '';
    grid.innerHTML = '';

    currentUser.vehicles.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id; opt.innerText = v.model;
        select.appendChild(opt);

        const card = document.createElement('div');
        card.className = "bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex justify-between items-center";
        card.innerHTML = `
            <div class="flex items-center gap-3">
                <div class="bg-blue-50 p-3 rounded-full text-blue-600"><i class="fa-solid ${v.type === 'car' ? 'fa-car' : 'fa-motorcycle'}"></i></div>
                <div><h4 class="font-bold">${v.model}</h4><p class="text-xs text-slate-500">${v.plate || 'S/ PLACA'}</p></div>
            </div>
            <button onclick="deleteVehicle(${v.id})" class="text-red-400 p-2"><i class="fa-solid fa-trash"></i></button>
        `;
        grid.appendChild(card);
    });
}

function deleteVehicle(id) {
    if(confirm('Apagar veículo?')) {
        currentUser.vehicles = currentUser.vehicles.filter(v => v.id !== id);
        saveUserData();
        location.reload();
    }
}

// --- 3. MANUTENÇÃO ---

function prepareNewMaintenance() {
    const v = getActiveVehicle();
    if(!v) return showToast('Cadastre um veículo primeiro', 'error');
    document.getElementById('m-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('m-desc').value = "";
    document.getElementById('m-km').value = v.currentKm;
    document.getElementById('m-cost').value = "";
    toggleOilField();
    openModal('maintenance-modal');
}

function saveMaintenance(e) {
    e.preventDefault();
    const v = getActiveVehicle();
    const type = document.getElementById('m-type').value;
    const km = parseInt(document.getElementById('m-km').value);
    const cost = parseFloat(document.getElementById('m-cost').value);
    
    const log = {
        id: Date.now(),
        type,
        date: document.getElementById('m-date').value,
        km, cost,
        desc: document.getElementById('m-desc').value
    };

    v.logs.unshift(log); // Adiciona no topo
    if(km > v.currentKm) v.currentKm = km;
    
    // Se for troca de óleo, atualiza o próximo KM
    if(type === 'oil_change') {
        const nextOil = document.getElementById('m-next-oil').value;
        v.nextOilChangeKm = nextOil ? parseInt(nextOil) : km + v.oilInterval;
    }

    saveUserData();
    closeModal('maintenance-modal');
    refreshDashboard();
    refreshMaintenanceList();
    showToast('Manutenção registrada!');
}

function refreshMaintenanceList() {
    const list = document.getElementById('maintenance-list');
    const empty = document.getElementById('empty-maintenance');
    const v = getActiveVehicle();
    if(!list || !v) return;

    if(v.logs.length === 0) {
        empty.classList.remove('hidden');
        list.innerHTML = '';
        return;
    }
    empty.classList.add('hidden');

    list.innerHTML = v.logs.map(log => `
        <tr class="border-b border-slate-50 hover:bg-slate-50">
            <td class="p-4 text-xs">${formatDate(log.date)}</td>
            <td class="p-4 text-slate-800 font-medium">${log.desc}</td>
            <td class="p-4 text-xs text-slate-500">${log.km} km</td>
            <td class="p-4 text-right font-bold text-slate-700">R$ ${log.cost.toFixed(2)}</td>
            <td class="p-4 text-center">
                <button onclick="deleteLog(${log.id}, 'logs')" class="text-red-400"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

// --- 4. ABASTECIMENTO ---

function prepareNewFuel() {
    const v = getActiveVehicle();
    if(!v) return showToast('Cadastre um veículo primeiro', 'error');
    document.getElementById('f-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('f-km').value = v.currentKm;
    document.getElementById('f-liters').value = "";
    document.getElementById('f-price').value = "";
    document.getElementById('f-total').value = "";
    openModal('fuel-modal');
}

function saveFuel(e) {
    e.preventDefault();
    const v = getActiveVehicle();
    const km = parseInt(document.getElementById('f-km').value);
    const liters = parseFloat(document.getElementById('f-liters').value);
    const total = parseFloat(document.getElementById('f-total').value);
    const price = parseFloat(document.getElementById('f-price').value);

    let efficiency = null;
    if(v.fuelLogs.length > 0) {
        const lastLog = v.fuelLogs[0];
        const dist = km - lastLog.km;
        if(dist > 0) efficiency = (dist / liters).toFixed(2);
    }

    v.fuelLogs.unshift({ id: Date.now(), date: document.getElementById('f-date').value, km, liters, price, total, efficiency });
    if(km > v.currentKm) v.currentKm = km;

    saveUserData();
    closeModal('fuel-modal');
    refreshDashboard();
    refreshFuelList();
    showToast('Abastecido!');
}

function refreshFuelList() {
    const list = document.getElementById('fuel-list');
    const empty = document.getElementById('empty-fuel');
    const v = getActiveVehicle();
    if(!list || !v) return;

    if(v.fuelLogs.length === 0) {
        empty.classList.remove('hidden');
        list.innerHTML = '';
        return;
    }
    empty.classList.add('hidden');

    list.innerHTML = v.fuelLogs.map(f => `
        <tr class="border-b border-slate-50 hover:bg-slate-50">
            <td class="p-4 text-xs">${formatDate(f.date)}</td>
            <td class="p-4 text-slate-600">${f.liters}L</td>
            <td class="p-4 text-right font-bold text-slate-700">R$ ${f.total.toFixed(2)}</td>
            <td class="p-4 text-center text-blue-600 font-bold">${f.efficiency ? f.efficiency + ' km/L' : '-'}</td>
            <td class="p-4 text-center">
                <button onclick="deleteLog(${f.id}, 'fuelLogs')" class="text-red-400"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

// --- 5. DASHBOARD E IA ---

function refreshDashboard() {
    const v = getActiveVehicle();
    if(!v) return;

    // Óleo
    const kmRestante = v.nextOilChangeKm - v.currentKm;
    document.getElementById('oil-next-km').innerText = `${v.nextOilChangeKm} km`;
    const oilBar = document.getElementById('oil-progress-bar');
    const oilText = document.getElementById('oil-status-text');
    
    let percent = ((v.oilInterval - kmRestante) / v.oilInterval) * 100;
    percent = Math.min(Math.max(percent, 0), 100);
    oilBar.style.width = `${percent}%`;

    if(kmRestante <= 0) {
        oilBar.className = "bg-red-600 h-2 rounded-full";
        oilText.innerText = "VENCIDA!";
        oilText.className = "text-[10px] text-red-600 font-bold uppercase";
    } else {
        oilBar.className = kmRestante < 500 ? "bg-orange-500 h-2 rounded-full" : "bg-green-500 h-2 rounded-full";
        oilText.innerText = `${kmRestante} km restantes`;
        oilText.className = "text-[10px] text-slate-400 font-bold uppercase";
    }

    // Financeiro (Mês)
    const now = new Date();
    const totalMaint = v.logs.filter(l => new Date(l.date).getMonth() === now.getMonth()).reduce((s, i) => s + i.cost, 0);
    const totalFuel = v.fuelLogs.filter(l => new Date(l.date).getMonth() === now.getMonth()).reduce((s, i) => s + i.total, 0);
    document.getElementById('month-expense').innerText = `R$ ${(totalMaint + totalFuel).toFixed(2)}`;

    // Consumo Médio
    const effs = v.fuelLogs.filter(f => f.efficiency).map(f => parseFloat(f.efficiency));
    const avg = effs.length ? (effs.reduce((a,b)=>a+b,0)/effs.length).toFixed(2) : "---";
    document.getElementById('avg-consumption').innerText = `${avg} km/L`;

    runAiDiagnostic();
    updateChart(v);
}

function runAiDiagnostic() {
    const v = getActiveVehicle();
    const msg = document.getElementById('ai-status-message');
    const card = document.getElementById('ai-assistant-card');
    if(!v || !msg) return;

    const kmRestante = v.nextOilChangeKm - v.currentKm;
    if(kmRestante <= 0) {
        msg.innerText = `🚨 Duarte, o óleo do ${v.model} tá vencido há ${Math.abs(kmRestante)}km! Troca isso logo!`;
        card.className = "bg-gradient-to-r from-red-600 to-red-800 p-5 rounded-2xl shadow-lg text-white flex items-center justify-between ai-pulse";
    } else if (kmRestante < 500) {
        msg.innerText = `⚠️ Atenção: A troca de óleo do ${v.model} tá quase lá. Só mais ${kmRestante}km.`;
        card.className = "bg-gradient-to-r from-orange-500 to-orange-700 p-5 rounded-2xl shadow-lg text-white flex items-center justify-between ai-pulse";
    } else {
        msg.innerText = `✅ Fala Duarte! Tudo certo com o ${v.model}. A manutenção tá em dia!`;
        card.className = "bg-gradient-to-r from-blue-600 to-indigo-700 p-5 rounded-2xl shadow-lg text-white flex items-center justify-between";
    }
}

// --- 6. HELPERS E MODAIS ---

function switchView(viewId) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
    document.getElementById(`view-${viewId}`).classList.remove('hidden');
    
    // Estilo dos botões da sidebar
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('bg-blue-50', 'text-blue-700');
    });
    
    if(viewId === 'dashboard') refreshDashboard();
}

function setActiveVehicle(id) {
    activeVehicleId = id;
    localStorage.setItem(`lastVehicle_${currentUser.username}`, id);
    const select = document.getElementById('active-vehicle-select');
    if(select) select.value = id;
    refreshDashboard();
    refreshMaintenanceList();
    refreshFuelList();
}

function getActiveVehicle() { return currentUser.vehicles.find(v => v.id === activeVehicleId); }

function updateChart(v) {
    const canvas = document.getElementById('expensesChart');
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    if(chartInstance) chartInstance.destroy();
    
    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Mês Atual'],
            datasets: [
                { label: 'Manutenção', data: [v.logs.reduce((s,l)=>s+l.cost,0)], backgroundColor: '#3b82f6' },
                { label: 'Combustível', data: [v.fuelLogs.reduce((s,l)=>s+l.total,0)], backgroundColor: '#6366f1' }
            ]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
function formatDate(d) { return d.split('-').reverse().join('/'); }

function toggleOilField() {
    const isOil = document.getElementById('m-type').value === 'oil_change';
    const field = document.getElementById('next-oil-field');
    field.classList.toggle('hidden', !isOil);
    if(isOil) {
        const v = getActiveVehicle();
        const kmInput = document.getElementById('m-km').value;
        document.getElementById('m-next-oil').value = parseInt(kmInput || 0) + (v ? v.oilInterval : 5000);
    }
}

function changeActiveVehicle() { setActiveVehicle(parseInt(document.getElementById('active-vehicle-select').value)); }

function toggleMobileMenu() { document.getElementById('mobile-menu').classList.toggle('hidden'); }

function deleteLog(id, arrayName) {
    if(confirm('Apagar este registro?')) {
        const v = getActiveVehicle();
        v[arrayName] = v[arrayName].filter(l => l.id !== id);
        saveUserData();
        refreshDashboard();
        arrayName === 'logs' ? refreshMaintenanceList() : refreshFuelList();
    }
}

function showToast(msg, type='success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `p-4 rounded-xl shadow-2xl text-white font-bold mb-2 ${type === 'error' ? 'bg-red-500' : 'bg-blue-600'} fade-in flex items-center gap-2`;
    toast.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${msg}`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('opacity-0');
        setTimeout(() => toast.remove(), 500);
    }, 3000);
}