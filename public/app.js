let currentUserId = null;
let currentAccountId = null;
let txCurrentPage = 1;

// API runs on the exact same host/port.
const API_URL = ''; 

document.addEventListener('DOMContentLoaded', () => {
  checkAuthOnLoad();
});

// Premium Toast System
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span>${message}</span>
    <button onclick="this.parentElement.remove()" style="background: none; width: auto; padding: 0.2rem; font-weight: bold; border:none; cursor:pointer; color:inherit;">✕</button>
  `;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 6000);
}

// Request Wrapper (handles parsing and centralized error throwing)
async function apiRequest(endpoint, options = {}) {
  try {
    const res = await fetch(API_URL + endpoint, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    
    // Handle NoContent success
    if (res.status === 204) return null;
    
    let data = null;
    try {
      data = await res.json();
    } catch(err) { /* Not JSON */ }

    if (!res.ok) {
      // Safely parse NestJS exception schema
      const errMsg = data?.message 
        ? (Array.isArray(data.message) ? data.message[0] : data.message) 
        : 'An unexpected error occurred';
      throw new Error(errMsg);
    }
    
    return data;
  } catch (err) {
    showToast(err.message, 'error');
    throw err;
  }
}

// ================= AUTHENTICATION =================
async function checkAuthOnLoad() {
  try {
    const me = await fetch(API_URL + '/users/me');
    if (me.ok) {
      const data = await me.json();
      currentUserId = data.id;
      currentAccountId = data.account?.id;
      showDashboard(data);
    } else {
      showAuth();
    }
  } catch (e) {
    showAuth();
  }
}

function showAuth() {
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('dashboard-view').classList.add('hidden');
}

function showDashboard(userData) {
  document.getElementById('auth-view').classList.add('hidden');
  document.getElementById('dashboard-view').classList.remove('hidden');
  
  // Bind dynamic data to UI
  document.getElementById('nav-user-email').textContent = userData.email;
  document.getElementById('user-id').textContent = userData.id;
  
  if (userData.account) {
    document.getElementById('user-balance').textContent = '$' + Number(userData.account.balance).toFixed(2);
    document.getElementById('user-currency').textContent = userData.account.currency;
  }
  
  loadTransactions(1);
}

let currentAuthMode = 'login';
function switchAuthTab(mode) {
  currentAuthMode = mode;
  document.getElementById('auth-tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('auth-tab-register').classList.toggle('active', mode === 'register');
  
  const btn = document.getElementById('auth-submit-btn');
  btn.textContent = mode === 'login' ? 'Sign In' : 'Create Account';
  btn.className = mode === 'login' ? '' : 'btn-danger';
}

async function handleAuth(e) {
  e.preventDefault();
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  
  try {
    const endpoint = currentAuthMode === 'login' ? '/auth/login' : '/auth/register';
    await apiRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    
    showToast(`Successfully ${currentAuthMode === 'login' ? 'logged in' : 'registered'}!`);
    
    // Wipe fields
    document.getElementById('email').value = '';
    document.getElementById('password').value = '';
    
    checkAuthOnLoad();
  } catch (e) {
    // API throws
  }
}

async function handleLogout() {
  try {
    await fetch(API_URL + '/auth/logout', { method: 'POST' });
    currentUserId = null;
    currentAccountId = null;
    showAuth();
    showToast('Logged out successfully');
  } catch (e) {}
}

// ================= BILLING & TRANSACTIONS =================
let currentTxMode = 'deposit';
function switchTxTab(mode) {
  currentTxMode = mode;
  document.getElementById('tx-tab-deposit').classList.toggle('active', mode === 'deposit');
  document.getElementById('tx-tab-transfer').classList.toggle('active', mode === 'transfer');
  
  document.getElementById('deposit-form').classList.toggle('hidden', mode !== 'deposit');
  document.getElementById('transfer-form').classList.toggle('hidden', mode !== 'transfer');
}

async function handleDeposit(e) {
  e.preventDefault();
  const amount = parseFloat(document.getElementById('deposit-amount').value);
  try {
    await apiRequest('/billing/deposit', {
      method: 'POST',
      body: JSON.stringify({ amount })
    });
    showToast(`Successfully deposited $${amount.toFixed(2)}`);
    document.getElementById('deposit-amount').value = '';
    checkAuthOnLoad(); // Refresh dashboard balance
  } catch (e) {}
}

async function handleTransfer(e) {
  e.preventDefault();
  const amount = parseFloat(document.getElementById('transfer-amount').value);
  const toUserEmail = document.getElementById('transfer-to').value;
  try {
    await apiRequest('/billing/transfer', {
      method: 'POST',
      body: JSON.stringify({ toUserEmail, amount })
    });
    showToast(`Successfully transferred $${amount.toFixed(2)}`);
    document.getElementById('transfer-amount').value = '';
    document.getElementById('transfer-to').value = '';
    checkAuthOnLoad(); // Refresh
  } catch (e) {}
}

async function cancelTrx(txId) {
  try {
    await apiRequest(`/billing/transactions/${txId}/cancel`, { method: 'PATCH' });
    showToast('Transaction successfully reversed!');
    checkAuthOnLoad();
  } catch(e) {}
}

async function loadTransactions(page = 1) {
  txCurrentPage = page;
  try {
    const data = await apiRequest(`/billing/transactions?page=${page}&limit=5`);
    const tbody = document.getElementById('transactions-body');
    
    if (data.data.length === 0) {
       tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding: 2rem;">No transaction history found</td></tr>`;
    } else {
       tbody.innerHTML = data.data.map(tx => {
         const isSender = tx.sourceAccount?.id === currentAccountId;
         const sign = tx.type === 'deposit' ? '+' : (isSender ? '-' : '+');
         const amountColor = sign === '+' ? 'amount-positive' : 'amount-negative';
         
         const canCancel = tx.status.toLowerCase() === 'done';
         
         return `
          <tr>
            <td style="color: var(--text-muted); font-size: 0.85rem;">${new Date(tx.createdAt).toLocaleString(undefined, {
              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            })}</td>
            <td style="text-transform: capitalize; font-weight: 500;">${tx.type}</td>
            <td class="${amountColor}"><strong>${sign}$${tx.amount.toFixed(2)}</strong></td>
            <td><span class="status-badge status-${tx.status.toUpperCase()}">${tx.status}</span></td>
            <td>
              ${canCancel ? `<button class="btn-sm btn-danger" style="padding: 0.2rem 0.6rem;" onclick="cancelTrx('${tx.id}')">Cancel</button>` : ''}
            </td>
          </tr>
         `;
       }).join('');
    }
    
    // Handle manual pagination buttons
    let totalPages = Math.ceil(data.total / data.limit);
    if (totalPages === 0 || isNaN(totalPages)) totalPages = 1;
    document.getElementById('tx-page-info').textContent = `Page ${data.page} of ${totalPages}`;
    document.getElementById('btn-prev-page').disabled = data.page <= 1;
    document.getElementById('btn-next-page').disabled = (data.page * data.limit) >= data.total || data.total === 0;
  } catch(e) {}
}

window.changeTxPage = function(delta) {
  loadTransactions(txCurrentPage + delta);
};
