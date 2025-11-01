document.addEventListener('DOMContentLoaded', () => {
    // --- CONFIGURATION ---
    const firebaseConfig = {
        apiKey: "AIzaSyANc-6Olw3nUF-Q3sRwaJrOpcL88NZY7Y8",
        authDomain: "oswal--attdance.firebaseapp.com",
        projectId: "oswal--attdance",
        storageBucket: "oswal--attdance.appspot.com",
        messagingSenderId: "73229971643",
        appId: "1:73229971643:web:d966e2696e1c5d687bf99e"
    };

    // --- INITIALIZE FIREBASE ---
    firebase.initializeApp(firebaseConfig);
    const db = firebase.firestore();
    const auth = firebase.auth();

    // --- DOM REFERENCES ---
    const adminContent=document.getElementById('admin-content'),adminLogoutBtn=document.getElementById('admin-logout-btn'),exportCsvBtn=document.getElementById('export-csv-btn'),employeeList=document.getElementById('employee-list'),monthSelect=document.getElementById('month-select'),yearSelect=document.getElementById('year-select'),fetchLogsBtn=document.getElementById('fetch-logs-btn'),logsTableBody=document.getElementById('logs-table-body'),employeeForm=document.getElementById('employee-form'),employeeIdInput=document.getElementById('employee-id-input'),employeeNameInput=document.getElementById('employee-name-input'),employeePinInput=document.getElementById('employee-pin-input'),saveEmployeeBtn=document.getElementById('save-employee-btn'),cancelEditBtn=document.getElementById('cancel-edit-btn'),selfieModal=document.getElementById('selfie-modal'),selfieModalTitle=document.getElementById('selfie-modal-title'),selfieModalImage=document.getElementById('selfie-modal-image'),closeSelfieModalBtn=document.getElementById('close-selfie-modal-btn');
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    // --- SECURITY GUARD ---
    auth.onAuthStateChanged(user => {
        if (user) {
            adminContent.style.display = 'block';
            initializeDashboard();
        } else {
            window.location.href = 'index.html';
        }
    });

    function initializeDashboard() {
        populateDateFilters();
        fetchAndDisplayEmployees();
        // Automatically fetch logs for the current month on load
        fetchLogs(); 
    }

    // --- EMPLOYEE MANAGEMENT (CRUD) ---
    async function fetchAndDisplayEmployees() {
        employeeList.innerHTML = '<li>Loading employees...</li>';
        try {
            const snapshot = await db.collection('employees').orderBy('name').get();
            employeeList.innerHTML = '';
            if (snapshot.empty) {
                employeeList.innerHTML = '<li class="text-gray-500">No employees found.</li>';
                return;
            }
            snapshot.forEach(doc => {
                const employee = { id: doc.id, ...doc.data() };
                const li = document.createElement('li');
                li.className = 'employee-item p-2 flex justify-between items-center';
                li.innerHTML = `<div><span class="font-semibold">${employee.name}</span><span class="text-sm text-gray-500 ml-2">PIN: ${employee.pin}</span></div><div class="flex space-x-2"><button data-id="${employee.id}" class="edit-btn text-blue-500 hover:text-blue-700 text-xs">Edit</button><button data-id="${employee.id}" class="delete-btn text-red-500 hover:text-red-700 text-xs">Delete</button></div>`;
                employeeList.appendChild(li);
            });
        } catch (error) {
            console.error("Error fetching employees:", error);
            employeeList.innerHTML = '<li class="text-red-500">Could not load employees. Check Firestore rules.</li>';
        }
    }

    async function handleSaveEmployee(e) {
        e.preventDefault();
        const id = employeeIdInput.value;
        const name = employeeNameInput.value.trim();
        const pin = employeePinInput.value.trim();
        if (!name || !pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
            alert('Please enter a valid name and a 4-digit PIN.');
            return;
        }
        try {
            if (id) {
                await db.collection('employees').doc(id).update({ name, pin });
            } else {
                await db.collection('employees').add({ name, pin });
            }
            resetEmployeeForm();
            fetchAndDisplayEmployees();
        } catch (error) {
            console.error("Error saving employee: ", error);
            alert('Failed to save employee. Check Firestore rules.');
        }
    }

    function handleEmployeeListClick(e) {
        const target = e.target;
        const id = target.dataset.id;
        if (target.classList.contains('edit-btn')) {
            const name = target.parentElement.parentElement.querySelector('span.font-semibold').textContent;
            const pin = target.parentElement.parentElement.querySelector('span.text-sm').textContent.replace('PIN: ', '');
            employeeIdInput.value = id; employeeNameInput.value = name; employeePinInput.value = pin;
            saveEmployeeBtn.textContent = 'Update Employee'; cancelEditBtn.classList.remove('hidden');
        }
        if (target.classList.contains('delete-btn')) {
            if (confirm('Are you sure you want to delete this employee?')) {
                db.collection('employees').doc(id).delete().then(() => fetchAndDisplayEmployees()).catch(err => alert('Could not delete employee.'));
            }
        }
    }

    function resetEmployeeForm() {
        employeeForm.reset();
        employeeIdInput.value = '';
        saveEmployeeBtn.textContent = 'Save Employee';
        cancelEditBtn.classList.add('hidden');
    }

    // --- LOGS & REPORTING ---
    async function fetchLogs() {
        logsTableBody.innerHTML = `<tr><td colspan="4" class="text-center p-4">Fetching logs...</td></tr>`;
        const month = parseInt(monthSelect.value), year = parseInt(yearSelect.value);
        const startDate = new Date(year, month, 1), endDate = new Date(year, month + 1, 1);
        try {
            const querySnapshot = await db.collection('attendance_logs').where('timestamp', '>=', startDate).where('timestamp', '<', endDate).orderBy('timestamp', 'desc').get();
            logsTableBody.innerHTML = '';
            if (querySnapshot.empty) {
                logsTableBody.innerHTML = `<tr><td colspan="4" class="text-center p-4">No logs found for this period.</td></tr>`;
                return;
            }
            querySnapshot.forEach(doc => {
                const log = { id: doc.id, ...doc.data() };
                if (log.timestamp && log.timestamp.toDate) {
                    const logDate = log.timestamp.toDate();
                    const tr = document.createElement('tr');
                    tr.innerHTML = `<td class="px-4 py-3">${log.userName}</td><td class="px-4 py-3">${log.eventType.replace('-', ' ')}</td><td class="px-4 py-3 text-sm">${logDate.toLocaleDateString()} ${logDate.toLocaleTimeString()}</td><td class="px-4 py-3">${log.photoURL ? `<button data-url="${log.photoURL}" data-name="${log.userName}" class="view-selfie-btn text-blue-500 hover:underline text-sm">View</button>` : 'N/A'}</td>`;
                    logsTableBody.appendChild(tr);
                }
            });
        } catch (error) {
            console.error("Error fetching logs:", error);
            logsTableBody.innerHTML = `<tr><td colspan="4" class="text-center p-4 text-red-500">Error fetching logs.</td></tr>`;
        }
    }
    
    // **NEW**: Added the export function
    async function exportDataToCSV() {
        const month = parseInt(monthSelect.value);
        const year = parseInt(yearSelect.value);
        const startDate = new Date(year, month, 1);
        const endDate = new Date(year, month + 1, 1);
        
        try {
            const querySnapshot = await db.collection('attendance_logs')
                .where('timestamp', '>=', startDate)
                .where('timestamp', '<', endDate)
                .orderBy('timestamp', 'asc')
                .get();
            
            if (querySnapshot.empty) {
                alert("No data found for the selected month to export.");
                return;
            }

            let csvContent = "data:text/csv;charset=utf-8,Employee Name,Event,Date,Time,Photo URL\r\n";
            
            querySnapshot.forEach(doc => {
                const log = doc.data();
                if (log.timestamp && log.timestamp.toDate) {
                    const logDate = log.timestamp.toDate();
                    const date = logDate.toLocaleDateString('en-GB');
                    const time = logDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
                    // Handle potential commas in names
                    const name = `"${log.userName}"`;
                    csvContent += `${name},${log.eventType},${date},${time},${log.photoURL || ''}\r\n`;
                }
            });
            
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `attendance_${year}_${months[month]}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (error) {
            console.error("Error exporting data: ", error);
            alert("Failed to export data. Check console for details.");
        }
    }
    
    function populateDateFilters(){const currentYear=new Date().getFullYear();monthSelect.innerHTML=months.map((m,i)=>`<option value="${i}">${m}</option>`).join('');yearSelect.innerHTML='';for(let i=0;i<5;i++){yearSelect.innerHTML+=`<option value="${currentYear-i}">${currentYear-i}</option>`;}monthSelect.value=new Date().getMonth();yearSelect.value=currentYear;}
    function handleLogsTableClick(e){if(e.target.classList.contains('view-selfie-btn')){selfieModalImage.src=e.target.dataset.url;selfieModalTitle.textContent=`Selfie for ${e.target.dataset.name}`;selfieModal.classList.remove('hidden');}}

    // --- EVENT LISTENERS ---
    adminLogoutBtn.addEventListener('click', () => auth.signOut());
    employeeForm.addEventListener('submit', handleSaveEmployee);
    cancelEditBtn.addEventListener('click', resetEmployeeForm);
    employeeList.addEventListener('click', handleEmployeeListClick);
    fetchLogsBtn.addEventListener('click', fetchLogs);
    logsTableBody.addEventListener('click', handleLogsTableClick);
    closeSelfieModalBtn.addEventListener('click', () => selfieModal.classList.add('hidden'));
    
    // **NEW**: Added the event listener for the export button
    exportCsvBtn.addEventListener('click', exportDataToCSV);
});