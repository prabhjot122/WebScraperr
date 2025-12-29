// ========================================
// State Management
// ========================================
let currentContacts = [];
let currentUrl = '';
const BATCH_SIZE = 50; // Number of rows to render at a time
let renderedCount = 0;

// ========================================
// DOM Elements
// ========================================
const urlInput = document.getElementById('urlInput');
const scrapeBtn = document.getElementById('scrapeBtn');
const resultsSection = document.getElementById('resultsSection');
const contactCount = document.getElementById('contactCount');
const tableBody = document.getElementById('tableBody');
const exportBtn = document.getElementById('exportBtn');
const clearBtn = document.getElementById('clearBtn');
const historyContainer = document.getElementById('historyContainer');
const refreshHistory = document.getElementById('refreshHistory');
const loadingMore = document.getElementById('loadingMore');
const toastContainer = document.getElementById('toastContainer');

// ========================================
// Event Listeners
// ========================================
document.addEventListener('DOMContentLoaded', () => {
    loadHistory();
    setupInfiniteScroll();
});

urlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        scrapeUrl();
    }
});

scrapeBtn.addEventListener('click', scrapeUrl);
exportBtn.addEventListener('click', exportToCSV);
clearBtn.addEventListener('click', clearResults);
refreshHistory.addEventListener('click', loadHistory);

// ========================================
// API Functions
// ========================================
async function scrapeUrl() {
    const url = urlInput.value.trim();
    
    if (!url) {
        showToast('Please enter a URL', 'error');
        urlInput.focus();
        return;
    }
    
    // Show loading state
    scrapeBtn.classList.add('loading');
    scrapeBtn.disabled = true;
    
    try {
        const response = await fetch('/api/scrape', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url }),
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to scrape URL');
        }
        
        if (!data.success) {
            throw new Error(data.message || 'Scraping failed');
        }
        
        // Store results
        currentContacts = data.contacts;
        currentUrl = data.url;
        
        // Display results
        displayResults(data);
        showToast(`Found ${data.total_contacts} contacts`, 'success');
        
        // Refresh history
        loadHistory();
        
    } catch (error) {
        console.error('Scraping error:', error);
        showToast(error.message, 'error');
    } finally {
        scrapeBtn.classList.remove('loading');
        scrapeBtn.disabled = false;
    }
}

async function exportToCSV() {
    if (currentContacts.length === 0) {
        showToast('No contacts to export', 'error');
        return;
    }
    
    exportBtn.disabled = true;
    
    try {
        const response = await fetch('/api/export', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contacts: currentContacts,
                url: currentUrl,
            }),
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Failed to export');
        }
        
        // Trigger download
        const downloadUrl = data.download_url;
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = data.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showToast('CSV exported successfully', 'success');
        
    } catch (error) {
        console.error('Export error:', error);
        showToast(error.message, 'error');
    } finally {
        exportBtn.disabled = false;
    }
}

async function loadHistory() {
    try {
        const response = await fetch('/api/history');
        const data = await response.json();
        
        displayHistory(data.history);
        
    } catch (error) {
        console.error('Failed to load history:', error);
    }
}

// ========================================
// Display Functions
// ========================================
function displayResults(data) {
    resultsSection.classList.remove('hidden');
    contactCount.textContent = `${data.total_contacts} contact${data.total_contacts !== 1 ? 's' : ''}`;
    
    // Clear previous results
    tableBody.innerHTML = '';
    renderedCount = 0;
    
    // Render first batch
    renderNextBatch();
    
    // Scroll to results
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderNextBatch() {
    const contacts = currentContacts;
    const endIndex = Math.min(renderedCount + BATCH_SIZE, contacts.length);
    
    const fragment = document.createDocumentFragment();
    
    for (let i = renderedCount; i < endIndex; i++) {
        const contact = contacts[i];
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${i + 1}</td>
            <td>${escapeHtml(contact.name || '-')}</td>
            <td>${contact.email ? `<a href="mailto:${escapeHtml(contact.email)}" style="color: var(--primary-light)">${escapeHtml(contact.email)}</a>` : '-'}</td>
            <td>${escapeHtml(contact.phone || '-')}</td>
            <td>${escapeHtml(contact.designation || '-')}</td>
        `;
        fragment.appendChild(row);
    }
    
    tableBody.appendChild(fragment);
    renderedCount = endIndex;
    
    // Show/hide loading more indicator
    if (renderedCount < contacts.length) {
        loadingMore.classList.remove('hidden');
    } else {
        loadingMore.classList.add('hidden');
    }
}

function setupInfiniteScroll() {
    const tableContainer = document.querySelector('.table-container');
    if (!tableContainer) return;
    
    tableContainer.addEventListener('scroll', () => {
        if (tableContainer.scrollTop + tableContainer.clientHeight >= tableContainer.scrollHeight - 100) {
            if (renderedCount < currentContacts.length) {
                renderNextBatch();
            }
        }
    });
}

function displayHistory(history) {
    if (!history || history.length === 0) {
        historyContainer.innerHTML = `
            <div class="empty-state">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/>
                    <polyline points="12,6 12,12 16,14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <p>No scraping history yet</p>
            </div>
        `;
        return;
    }
    
    historyContainer.innerHTML = history.map(item => `
        <div class="history-item" onclick="reScrape('${escapeHtml(item.url)}')">
            <div class="history-item-info">
                <div class="history-item-url">${escapeHtml(item.url)}</div>
                <div class="history-item-meta">
                    <span>${formatDate(item.scraped_at)}</span>
                </div>
            </div>
            <span class="history-item-badge">${item.total_contacts} contacts</span>
        </div>
    `).join('');
}

function clearResults() {
    resultsSection.classList.add('hidden');
    tableBody.innerHTML = '';
    currentContacts = [];
    currentUrl = '';
    renderedCount = 0;
    urlInput.value = '';
    urlInput.focus();
}

function reScrape(url) {
    urlInput.value = url;
    scrapeUrl();
}

// ========================================
// Toast Notifications
// ========================================
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-message">${escapeHtml(message)}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
        </button>
    `;
    
    toastContainer.appendChild(toast);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.animation = 'slideOutRight 0.3s ease forwards';
            setTimeout(() => toast.remove(), 300);
        }
    }, 5000);
}

// ========================================
// Utility Functions
// ========================================
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const diff = now - date;
    
    // Less than a minute
    if (diff < 60000) {
        return 'Just now';
    }
    
    // Less than an hour
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes} min${minutes > 1 ? 's' : ''} ago`;
    }
    
    // Less than a day
    if (diff < 86400000) {
        const hours = Math.floor(diff / 3600000);
        return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    }
    
    // Format as date
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

// Add CSS animation for toast exit
const style = document.createElement('style');
style.textContent = `
    @keyframes slideOutRight {
        to {
            opacity: 0;
            transform: translateX(100px);
        }
    }
`;
document.head.appendChild(style);
