document.addEventListener('DOMContentLoaded', () => {
    // --- CONFIGURATION ---
    const firebaseConfig = {
        apiKey: "AIzaSyANc-6Olw3nUF-Q3sRwaJrOpcL88NZY7Y8",
        authDomain: "oswal--attdance.firebaseapp.com",
        projectId: "oswal--attdance",
        storageBucket: "oswal--attdance.firebasestorage.app",
        messagingSenderId: "73229971643",
        appId: "1:73229971643:web:d966e2696e1c5d687bf99e"
    };
    const COMPANY_LOCATION = { latitude: 23.091909, longitude: 70.144769 };
    const GEOFENCE_RADIUS_METERS = 200;

    // --- INITIALIZE FIREBASE ---
    firebase.initializeApp(firebaseConfig);
    const db = firebase.firestore();
    const auth = firebase.auth();
    const storage = firebase.storage();

    // --- DOM REFERENCES ---
    const loginView=document.getElementById('login-view'),mainView=document.getElementById('main-view'),loginError=document.getElementById('login-error'),welcomeMessage=document.getElementById('welcome-message'),currentDateEl=document.getElementById('current-date'),currentTimeEl=document.getElementById('current-time'),distanceStatus=document.getElementById('distance-status'),clockInBtn=document.getElementById('clock-in-btn'),clockOutBtn=document.getElementById('clock-out-btn'),lunchStartBtn=document.getElementById('lunch-start-btn'),lunchEndBtn=document.getElementById('lunch-end-btn'),activityLog=document.getElementById('activity-log'),logoutBtn=document.getElementById('logout-btn'),cameraModal=document.getElementById('camera-modal'),cameraFeed=document.getElementById('camera-feed'),photoCanvas=document.getElementById('photo-canvas'),captureBtn=document.getElementById('capture-btn'),cancelCaptureBtn=document.getElementById('cancel-capture-btn'),cameraStatus=document.getElementById('camera-status'),pinDisplay=document.getElementById('pin-display'),keypad=document.getElementById('keypad');

    // --- APP STATE ---
    let enteredPin = '', isLoggingIn = false, currentUser=null, locationWatcherId=null, isWithinGeofence=false, appState={clockedIn:!1,onLunch:!1}, currentLogType=null, cameraStream=null;

    // --- KEYPAD LOGIC ---
    function createKeypad(){keypad.innerHTML='';const buttons=['1','2','3','4','5','6','7','8','9','Clear','0','⌫'];buttons.forEach(label=>{const button=document.createElement('button');button.textContent=label;button.classList.add('keypad-btn');button.addEventListener('click',()=>handleKeypadInput(label));keypad.appendChild(button);});}
    function handleKeypadInput(key){if(isLoggingIn)return;loginError.textContent='';if(key>='0'&&key<='9'){if(enteredPin.length<4)enteredPin+=key;}else if(key==='⌫'){enteredPin=enteredPin.slice(0,-1);}else if(key==='Clear'){enteredPin='';}updatePinDisplay();if(enteredPin.length===4){handleLogin();}}
    function updatePinDisplay(){let displayHTML='';for(let i=0;i<4;i++){if(i<enteredPin.length)displayHTML+='●';else displayHTML+='○';}pinDisplay.innerHTML=displayHTML;}
    
    // --- LOGIN/LOGOUT LOGIC ---
    async function handleLogin() {
        if (isLoggingIn) return;
        isLoggingIn = true;
        loginError.textContent = 'Verifying PIN...';
        const pin = enteredPin;
        try {
            const snapshot = await db.collection('employees').where('pin', '==', pin).get();
            if (snapshot.empty) { throw new Error('Invalid PIN'); }
            const employeeDoc = snapshot.docs[0];
            const user = { id: employeeDoc.id, ...employeeDoc.data() };
            if (user.pin === '0000') {
                loginError.textContent = 'Admin login...';
                await auth.signInAnonymously();
                window.location.href = 'admin.html';
                return;
            }
            loginError.textContent = 'Logging in...';
            await auth.signInAnonymously();
            currentUser = user;
            currentUser.authId = auth.currentUser.uid; // Save the temporary auth ID
            loginError.textContent = '';
            showMainView();
        } catch (error) {
            console.error("Login Error:", error);
            loginError.textContent = 'Invalid PIN. Please try again.';
            setTimeout(() => { enteredPin = ''; updatePinDisplay(); loginError.textContent = ''; }, 1000);
        } finally {
            isLoggingIn = false;
        }
    }
    
    function handleLogout(){auth.signOut();currentUser=null;if(locationWatcherId)navigator.geolocation.clearWatch(locationWatcherId);loginView.classList.remove('hidden');mainView.classList.add('hidden');enteredPin='';updatePinDisplay();}

    // --- PHOTO CAPTURE (FIXED) ---
    async function captureAndUploadPhoto(){
        cameraStatus.textContent="Processing...",captureBtn.disabled=!0;
        const t=photoCanvas.getContext("2d");
        photoCanvas.width=cameraFeed.videoWidth,photoCanvas.height=cameraFeed.videoHeight,t.drawImage(cameraFeed,0,0,photoCanvas.width,photoCanvas.height);
        photoCanvas.toBlob(async t=>{
            // **FIX**: Use the temporary login ID (authId) for the folder path to match the security rules.
            const e=`attendance_photos/${currentUser.authId}/${Date.now()}.jpg`; 
            const a=storage.ref(e);
            try{
                const e=a.put(t);
                e.on("state_changed", t=>{cameraStatus.textContent="Uploading..."}, t=>{throw t},
                async()=>{
                    const t=await e.snapshot.ref.getDownloadURL();
                    await logEvent(currentLogType,t),hideCamera()
                })
            } catch(t){ console.error("Upload failed:",t),cameraStatus.textContent="Upload failed."; } finally { captureBtn.disabled=!1 }
        },"image/jpeg")
    }

    // --- FIRESTORE OPERATIONS ---
    async function logEvent(t,e=null){
        if(!auth.currentUser||!currentUser)return void alert("Authentication error.");
        try{
            const a={
                userId: currentUser.id, // Use PERMANENT employee ID
                authId: currentUser.authId, // Also save the temporary auth ID for security
                userName:currentUser.name,
                eventType:t,
                timestamp:firebase.firestore.Timestamp.fromDate(new Date),
                photoURL:e
            };
            await db.collection("attendance_logs").add(a);
            await fetchTodaysLogs()
        }catch(t){ console.error("Error logging event: ",t),alert("Could not save log.") }
    }

    async function fetchTodaysLogs() {
        if (!auth.currentUser || !currentUser) return;
        activityLog.innerHTML = "<li>Loading logs...</li>";
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
        try {
            const querySnapshot = await db.collection('attendance_logs')
                .where('userId', '==', currentUser.id) // Use PERMANENT employee ID
                .orderBy('timestamp', 'desc')
                .get();
            
            const allLogs = querySnapshot.docs.map(doc => ({ ...doc.data(), timestamp: doc.data().timestamp.toDate() }));
            const todaysLogs = allLogs.filter(log => log.timestamp >= today && log.timestamp < tomorrow);
            
            renderActivityLog(todaysLogs);
            setAppStateFromLogs(todaysLogs);
        } catch (error) {
            console.error("Error fetching logs: ", error);
            activityLog.innerHTML = '<li>Error fetching logs. Permission denied?</li>';
        }
    }
    
    // --- UTILITY & UI FUNCTIONS (UNCHANGED) ---
    function getDistance(lat1,lon1,lat2,lon2){const R=6371e3,φ1=lat1*Math.PI/180,φ2=lat2*Math.PI/180,Δφ=(lat2-lat1)*Math.PI/180,Δλ=(lon2-lon1)*Math.PI/180,a=Math.sin(Δφ/2)*Math.sin(Δφ/2)+Math.cos(φ1)*Math.cos(φ2)*Math.sin(Δλ/2)*Math.sin(Δλ/2);return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))}
    function formatTime(t){return t.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",hour12:!0})}
    function updateDateTime(){const t=new Date;currentDateEl.textContent=t.toLocaleDateString("en-GB",{weekday:"long",year:"numeric",month:"long",day:"numeric"}),currentTimeEl.textContent=formatTime(t)}
    async function showCamera(t){currentLogType=t,cameraModal.classList.remove("hidden");try{cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:!1}),cameraFeed.srcObject=cameraStream}catch(t){console.error("Camera Error:",t),cameraStatus.textContent="Could not access camera."}}
    function hideCamera(){cameraStream&&cameraStream.getTracks().forEach(t=>t.stop()),cameraModal.classList.add("hidden"),cameraStatus.textContent=""}
    function showMainView(){loginView.classList.add("hidden"),mainView.classList.remove("hidden"),welcomeMessage.textContent=`Welcome, ${currentUser.name}!`,startLocationWatcher(),fetchTodaysLogs()}
    function startLocationWatcher(){navigator.geolocation||(distanceStatus.textContent="Geolocation is not supported."),locationWatcherId=navigator.geolocation.watchPosition(updatePosition,handleLocationError,{enableHighAccuracy:!0})}
    function updatePosition(t){const{latitude:e,longitude:a}=t.coords,n=getDistance(e,a,COMPANY_LOCATION.latitude,COMPANY_LOCATION.longitude);isWithinGeofence=n<=GEOFENCE_RADIUS_METERS,isWithinGeofence?(distanceStatus.textContent=`In range (${Math.round(n)}m)`,distanceStatus.classList.remove("text-red-500"),distanceStatus.classList.add("text-green-600")):(distanceStatus.textContent=`Out of range (${Math.round(n)}m)`,distanceStatus.classList.remove("text-green-600"),distanceStatus.classList.add("text-red-500")),updateButtonStates()}
    function handleLocationError(t){distanceStatus.textContent=`Location error: ${t.message}`,isWithinGeofence=!1,updateButtonStates()}
    function updateButtonStates(){const t=isWithinGeofence;clockInBtn.disabled=!t||appState.clockedIn,clockOutBtn.disabled=!t||!appState.clockedIn||appState.onLunch,lunchStartBtn.disabled=!t||!appState.clockedIn||appState.onLunch,lunchEndBtn.disabled=!t||!appState.clockedIn||!appState.onLunch}
    function setAppStateFromLogs(t){appState.clockedIn=!1,appState.onLunch=!1;let e=null,a=null,n=null,o=null;t.forEach(t=>{"clock-in"===t.eventType&&(e=t.timestamp),"clock-out"===t.eventType&&(a=t.timestamp),"lunch-start"===t.eventType&&(n=t.timestamp),"lunch-end"===t.eventType&&(o=t.timestamp)}),e&&(!a||e>a)&&(appState.clockedIn=!0),n&&(!o||n>o)&&(appState.onLunch=!0),updateButtonStates()}
    function renderActivityLog(t){activityLog.innerHTML="",0===t.length?activityLog.innerHTML='<li class="text-gray-500 text-center">No activity recorded today.</li>':t.slice().sort((a,b)=>a.timestamp-b.timestamp).forEach(t=>{const e=document.createElement("li");e.className="log-item";const a=t.eventType.replace("-"," ").replace(/\b\w/g,t=>t.toUpperCase());e.innerHTML=`<span>${a}</span><span class="font-semibold">${formatTime(t.timestamp)}</span>`,activityLog.appendChild(e)})}
    
    // --- EVENT LISTENERS ---
    clockInBtn.addEventListener('click',()=>showCamera('clock-in'));clockOutBtn.addEventListener('click',()=>showCamera('clock-out'));lunchStartBtn.addEventListener('click',()=>logEvent('lunch-start'));lunchEndBtn.addEventListener('click',()=>logEvent('lunch-end'));captureBtn.addEventListener('click',captureAndUploadPhoto);cancelCaptureBtn.addEventListener('click',hideCamera);logoutBtn.addEventListener('click',handleLogout);

    // --- APP INITIALIZATION ---
    createKeypad();
    updatePinDisplay();
    setInterval(updateDateTime, 1000);
    updateDateTime();
});