let currentUser = null;
let activeVehicleId = null;
let chartInstance = null;

document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    
    // Cálculo de abastecimento em tempo real
    const l = document.getElementById('f-liters');
    const p = document.getElementById('f-price');
    const t = document.getElementById('f-total');
    if(l && p) {
        const update = () => t.value = ((parseFloat(l.value) || 0) * (parseFloat(p.value) || 0)).toFixed(2);
        l.addEventListener('input', update);
        p.addEventListener('input', update);
    }
});

// --- SESSÃO E LOGIN (COM SENHA) ---
function checkSession() {
    const user = localStorage.getItem('loggedUser');
    if(user) {
        const data = localStorage.getItem(`user_${user}`);
        if(data) {
            currentUser = JSON.parse(data);
            startSession();
        }
    }
}

function handleLogin() {
    const user = document.getElementById('auth-username').value.trim();
    const pass = document.getElementById('auth-password').value.trim();

    if(!user || !pass) return showToast('Preencha todos os campos', 'error');

    const data = localStorage.getItem(`user_${user}`);
    if(data) {
        const foundUser = JSON.parse(data);
        if(foundUser.password === pass) {
            currentUser = foundUser;
            localStorage.setItem('loggedUser', user);
            startSession();
            showToast('Bem-vindo!');
        } else {
            showToast('Senha incorreta!', 'error');
        }
    } else {
        showToast('Usuário não encontrado!', 'error');
    }
}

function handleRegister() {
    const user = document.getElementById('auth-username').value.trim();
    const pass = document.getElementById('auth-password').value.trim();

    if(!user || pass.length < 4) return showToast('Usuário e senha (min 4 chars) obrigatórios', 'error');
    if(localStorage.getItem(`user_${user}`)) return showToast('Usuário já existe', 'error');

    currentUser = { username: user, password: pass, vehicles: [] };
    saveData();
    localStorage.setItem('loggedUser', user);
    startSession();
    showToast('Conta criada!');
}

function startSession() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    document.getElementById('user-display-name').innerText = currentUser.username;
    document.getElementById('user-avatar').innerText = currentUser.username.charAt(0).toUpperCase();
    
    if(currentUser.vehicles.length > 0) {
        const last = localStorage.getItem(`lastV_${currentUser.username}`);
        setActiveVehicle(parseInt(last) || currentUser.vehicles[0].id);
    } else {
        switchView('vehicles');
    }
    refreshUI();
}

function logout() {
    localStorage.removeItem('loggedUser');
    location.reload();
}

function saveData() {
    if(currentUser) localStorage.setItem(`user_${currentUser.username}`, JSON.stringify(currentUser));
}

// --- VEÍCULOS ---
function saveVehicle(e) {
    e.preventDefault();
    const v = {
        id: Date.now(),
        model: document.getElementById('v-model').value,
        plate: document.getElementById('v-plate').value,
        type: document.getElementById('v-type').value,
        currentKm: parseInt(document.getElementById('v-km').value),
        oilInterval: parseInt(document.getElementById('v-oil-interval').value),
        nextOilChangeKm: parseInt(document.getElementById('v-km').value) + parseInt(document.getElementById('v-oil-interval').value),
        logs: [],
        fuelLogs: []
    };
    currentUser.vehicles.push(v);
    saveData();
    closeModal('vehicle-modal');
    setActiveVehicle(v.id);
    showToast('Veículo cadastrado!');
}

function deleteVehicle(id) {
    if(!confirm('Excluir este veículo?')) return;
    currentUser.vehicles = currentUser.vehicles.filter(v => v.id !== id);
    if(activeVehicleId === id) activeVehicleId = currentUser.vehicles[0]?.id || null;
    saveData();
    refreshUI();
}

// --- MANUTENÇÃO ---
function prepareNewMaintenance() {
    if(!activeVehicleId) return showToast('Cadastre um veículo primeiro', 'error');
    const v = getActiveV();
    document.getElementById('m-km').value = v.currentKm;
    document.getElementById('m-date').value = new Date().toISOString().split('T')[0];
    openModal('maintenance-modal');
}

function saveMaintenance(e) {
    e.preventDefault();
    const v = getActiveV();
    const km = parseInt(document.getElementById('m-km').value);
    const type = document.getElementById('m-type').value;
    const log = {
        id: Date.now(),
        type,
        desc: document.getElementById('m-desc').value,
        date: document.getElementById('m-date').value,
        km,
        cost: parseFloat(document.getElementById('m-cost').value)
    };
    v.logs.unshift(log);
    if(km > v.currentKm) v.currentKm = km;
    if(type === 'oil_change') {
        const next = document.getElementById('m-next-oil').value;
        v.nextOilChangeKm = next ? parseInt(next) : km + v.oilInterval;
    }
    saveData();
    closeModal('maintenance-modal');
    refreshUI();
    showToast('Manutenção salva!');
}

// --- ABASTECIMENTO ---
function prepareNewFuel() {
    if(!activeVehicleId) return showToast('Cadastre um veículo primeiro', 'error');
    const v = getActiveV();
    document.getElementById('f-km').value = v.currentKm;
    document.getElementById('f-date').value = new Date().toISOString().split('T')[0];
    openModal('fuel-modal');
}

function saveFuel(e) {
    e.preventDefault();
    const v = getActiveV();
    const km = parseInt(document.getElementById('f-km').value);
    const lit = parseFloat(document.getElementById('f-liters').value);
    let eff = null;
    if(v.fuelLogs.length > 0) eff = ((km - v.fuelLogs[0].km) / lit).toFixed(2);
    
    v.fuelLogs.unshift({
        id: Date.now(),
        date: document.getElementById('f-date').value,
        km, liters: lit,
        total: parseFloat(document.getElementById('f-total').value),
        efficiency: eff
    });
    if(km > v.currentKm) v.currentKm = km;
    saveData();
    closeModal('fuel-modal');
    refreshUI();
    showToast('Abastecido!');
}

function deleteLog(id, type) {
    if(!confirm('Excluir?')) return;
    const v = getActiveV();
    if(type === 'm') v.logs = v.logs.filter(l => l.id !== id);
    else v.fuelLogs = v.fuelLogs.filter(l => l.id !== id);
    saveData();
    refreshUI();
}

// --- REFRESH DA UI ---
function refreshUI() {
    const select = document.getElementById('active-vehicle-select');
    const grid = document.getElementById('vehicles-grid');
    const mList = document.getElementById('maintenance-list');
    const fList = document.getElementById('fuel-list');

    select.innerHTML = currentUser.vehicles.length ? '' : '<option value="">Sem veículos</option>';
    grid.innerHTML = '';
    mList.innerHTML = '';
    fList.innerHTML = '';

    currentUser.vehicles.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id; opt.innerText = v.model;
        select.appendChild(opt);

        grid.innerHTML += `
            <div class="bg-white p-4 rounded-xl border flex justify-between items-center shadow-sm">
                <div><h4 class="font-bold text-slate-700">${v.model}</h4><p class="text-xs text-slate-400">${v.plate}</p></div>
                <button onclick="deleteVehicle(${v.id})" class="text-red-400 hover:text-red-600"><i class="fa-solid fa-trash"></i></button>
            </div>`;
    });

    if(activeVehicleId) {
        select.value = activeVehicleId;
        const v = getActiveV();
        
        // Dashboard Stats
        const left = v.nextOilChangeKm - v.currentKm;
        document.getElementById('oil-next-km').innerText = `${v.nextOilChangeKm} km`;
        const percent = Math.min(100, Math.max(0, ((v.oilInterval - left) / v.oilInterval) * 100));
        document.getElementById('oil-progress-bar').style.width = `${percent}%`;
        document.getElementById('oil-status-text').innerText = left <= 0 ? 'TROCA VENCIDA!' : `${left} km restantes`;
        document.getElementById('oil-status-text').className = left <= 0 ? 'text-[10px] mt-1 font-bold text-red-600' : 'text-[10px] mt-1 font-bold text-slate-400';

        const now = new Date();
        const mCost = v.logs.filter(l => new Date(l.date).getMonth() === now.getMonth()).reduce((s,i)=>s+i.cost,0);
        const fCost = v.fuelLogs.filter(l => new Date(l.date).getMonth() === now.getMonth()).reduce((s,i)=>s+i.total,0);
        document.getElementById('month-expense').innerText = `R$ ${(mCost + fCost).toFixed(2)}`;

        const effs = v.fuelLogs.filter(f => f.efficiency).map(f => parseFloat(f.efficiency));
        const avg = effs.length ? (effs.reduce((a,b)=>a+b,0)/effs.length).toFixed(2) : "---";
        document.getElementById('avg-consumption').innerText = `${avg} km/L`;

        // IA Card
        const card = document.getElementById('ai-assistant-card');
        const msg = document.getElementById('ai-status-message');
        if(left <= 0) {
            msg.innerText = `🚨 Duarte, o óleo do ${v.model} venceu! Troca isso logo.`;
            card.className = "bg-gradient-to-r from-red-600 to-red-800 p-5 rounded-2xl shadow-lg text-white ai-pulse";
        } else {
            msg.innerText = `✅ Tudo ok com o ${v.model}. Manutenção em dia!`;
            card.className = "bg-gradient-to-r from-blue-600 to-indigo-700 p-5 rounded-2xl shadow-lg text-white";
        }

        // Tabelas
        v.logs.forEach(l => mList.innerHTML += `<tr><td class="p-4 text-slate-500">${l.date.split('-').reverse().join('/')}</td><td class="p-4 font-medium">${l.desc}</td><td class="p-4 text-slate-400">${l.km}</td><td class="p-4 font-bold">R$ ${l.cost.toFixed(2)}</td><td class="p-4"><button onclick="deleteLog(${l.id},'m')" class="text-red-400"><i class="fa-solid fa-trash"></i></button></td></tr>`);
        v.fuelLogs.forEach(f => fList.innerHTML += `<tr><td class="p-4 text-slate-500">${f.date.split('-').reverse().join('/')}</td><td class="p-4">${f.liters}L</td><td class="p-4 font-bold">R$ ${f.total.toFixed(2)}</td><td class="p-4 text-blue-600 font-bold">${f.efficiency || '-'}</td><td class="p-4"><button onclick="deleteLog(${f.id},'f')" class="text-red-400"><i class="fa-solid fa-trash"></i></button></td></tr>`);
        
        document.getElementById('empty-maintenance').classList.toggle('hidden', v.logs.length > 0);
        document.getElementById('empty-fuel').classList.toggle('hidden', v.fuelLogs.length > 0);
        
        updateChart(v);
    }
}

// --- OUTROS HELPERS ---
function getActiveV() { return currentUser.vehicles.find(v => v.id === activeVehicleId); }
function setActiveVehicle(id) { activeVehicleId = id; localStorage.setItem(`lastV_${currentUser.username}`, id); refreshUI(); }
function changeActiveVehicle() { const val = document.getElementById('active-vehicle-select').value; if(val) setActiveVehicle(parseInt(val)); }
function switchView(id) { document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden')); document.getElementById(`view-${id}`).classList.remove('hidden'); if(id === 'dashboard') refreshUI(); }
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
function toggleOilField() {
    const isOil = document.getElementById('m-type').value === 'oil_change';
    document.getElementById('next-oil-field').classList.toggle('hidden', !isOil);
    if(isOil) document.getElementById('m-next-oil').value = parseInt(document.getElementById('m-km').value) + getActiveV().oilInterval;
}
function updateChart(v) {
    const ctx = document.getElementById('expensesChart').getContext('2d');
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
function showToast(msg, type='success') {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = `p-4 rounded-xl shadow-lg text-white font-bold mb-2 fade-in ${type === 'error' ? 'bg-red-500' : 'bg-blue-600'}`;
    t.innerText = msg;
    c.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 500); }, 3000);
}