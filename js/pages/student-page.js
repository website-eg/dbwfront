// js/pages/student-page.js

// المتغيرات العامة
let currentStudentStars = 0;
let currentStudentId = null;
let currentBookingId = null;
let currentLbTab = "stars";

// متغيرات الدردشة والفيديو
let activeChatUnsubscribe = null;
let myTeacherId = null;
let chatListener = null;
let mediaRecorder = null;
let audioChunks = [];
let statusListener = null;
let currentStudentName = "";

// متغيرات حجز السرد
let tempSelectedSlot = null;
let allowedSardDays = [0, 1, 2, 3, 4, 5, 6];

document.addEventListener("DOMContentLoaded", async () => {
  if (Notification.permission !== "granted") {
    Notification.requestPermission();
  }

  try {
    const sem = Utils.getCurrentSemester();
    const semDisplay = document.getElementById("current-semester-display");
    if (semDisplay) semDisplay.textContent = sem.name;

    // 🔥 إصلاح عرض التاريخ في الهيدر
    const dateDisplay = document.getElementById("header-date-display");
    const dayDisplay = document.getElementById("day-name-display");
    if (dateDisplay) {
      const today = new Date();
      dateDisplay.textContent = today.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      if (dayDisplay) {
        dayDisplay.textContent = Utils.getArabicDay(today);
      }
    }
  } catch (e) { }

  setTimeout(() => {
    const loader = document.getElementById("initial-loader");
    if (loader) loader.style.display = "none";
  }, 3000);

  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // 🔥 1. تعيين حالة الطالب إلى "متصل"
      // 🔥 1. تفعيل نظام الحضور الذكي (RTDB Presence)
      ChatService.setUserStatus(user.uid);

      const profile = await AuthService.getCurrentUserProfile();
      if (profile && profile.role === "student") {
        initStudentDashboard(profile);
      }
    }
    const loader = document.getElementById("initial-loader");
    if (loader) loader.style.display = "none";
  });
});

async function initStudentDashboard(user) {
  const uid = user.uid;
  currentStudentId = uid;
  currentStudentName = user.fullName || "طالب";

  document.getElementById("student-welcome-name").textContent =
    user.fullName || "طالب";

  let teacherName = "غير محدد";
  let halaqaName = "غير مسند";

  if (user.halaqaId) {
    halaqaName = user.halaqaName || "جاري التحميل...";
    loadTeacherAnnouncements(user.halaqaId);

    try {
      const hDoc = await db.collection("halaqat").doc(user.halaqaId).get();
      if (hDoc.exists) {
        const hData = hDoc.data();
        myTeacherId = hData.teacherId;
        teacherName = hData.teacherName || "غير محدد";

        showStudentChatButton();
        await monitorTeacherMessages(myTeacherId);
      }
    } catch (e) {
      console.error("Chat Init Error:", e);
    }
  }

  renderStudentDetailedProfile(user, teacherName, halaqaName);

  db.collection("students")
    .doc(uid)
    .onSnapshot((doc) => {
      if (doc.exists) {
        const data = doc.data();
        currentStudentStars = data.stars || 0;
        document.getElementById("student-total-stars").textContent =
          currentStudentStars;
        const balanceEl = document.getElementById("store-balance");
        if (balanceEl) balanceEl.textContent = currentStudentStars;

        renderSard(data.sard || []);
        loadStoreItems();

        // عرض مربعات تقدم القاعدة النورانية (تظهر دائماً)
        const level = data.currentLevel || 1;
        window.studentCurrentLevel = level; // حفظ المستوى الحالي للاستخدام في القارئ
        const progression = data.qaidaProgression || {};
        renderQaidaProgressGrid(level, progression);
      }
    });

  loadTodayReport(uid, user.halaqaId);
  loadHistory(uid);
  loadExamsAndCerts(uid);
  loadLeaderboard();
  loadGeneralAnnouncement();
  loadPendingOrders(uid);
  generateQRCode(uid);
  listenForCalls(uid);
  loadSardHistory(uid);
  setupBookingSystem(uid);
}

// متغيرات لتعقب حالة التقدم في لوحة التحكم
let dashboardSelectedLesson = 1;
let globalStudentLevel = 1;
let globalStudentProgression = {};

// ==========================================
// 📖 عرض مربعات تقدم القاعدة النورانية للطالب
// ==========================================
function renderQaidaProgressGrid(level, progression, isInitialCall = true) {
  const section = document.getElementById("qaida-progress-section");
  const gridEl = document.getElementById("qaida-student-grid");
  const navEl = document.getElementById("dashboard-qaida-nav");
  const lessonTitleEl = document.getElementById("qaida-current-lesson");

  // عناصر العرض لمدى التقدم
  const fromDisplay = document.getElementById("qaida-from-display");
  const toDisplay = document.getElementById("qaida-to-display");
  const nextFromDisplay = document.getElementById("qaida-next-from-display");
  const nextToDisplay = document.getElementById("qaida-next-to-display");

  if (!section || !gridEl) return;

  // إظهار القسم
  section.classList.remove("hidden");

  // حفظ البيانات العالمية عند أول استدعاء (من Firebase)
  if (isInitialCall) {
    globalStudentLevel = level || 1;
    globalStudentProgression = progression || {};
    dashboardSelectedLesson = globalStudentLevel;
  }

  // 1. توليد شريط التنقل في لوحة التحكم
  if (navEl) {
    const lessonsCount = Object.keys(QAIDA_BOOK_DATA).length;
    let navHtml = '';
    for (let i = 1; i <= lessonsCount; i++) {
      const isLocked = i > globalStudentLevel;
      const isActive = i === dashboardSelectedLesson;

      const btnClass = isActive ? 'bg-emerald-500 text-white shadow-lg' :
        (isLocked ? 'bg-slate-800/30 text-slate-600 cursor-not-allowed opacity-50' : 'bg-slate-800 text-slate-300 hover:bg-slate-700');

      const lockIcon = isLocked ? '🔒' : '';

      navHtml += `
            <button onclick="${isLocked ? `ui.toast('تنبيه', 'هذا الدرس مغلق حالياً', 'warning')` : `switchDashboardLesson(${i})`}"
                class="shrink-0 min-w-[45px] h-9 px-2 rounded-xl flex items-center justify-center gap-1 text-[11px] font-black transition-all border border-white/5 ${btnClass}">
                ${i} ${lockIcon}
            </button>
        `;
    }
    navEl.innerHTML = navHtml;

    // التمرير للدرس المختار
    const activeBtn = navEl.querySelector('.bg-emerald-500');
    if (activeBtn) activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }

  // 2. تحديث العنوان والبيانات الرقمية
  if (lessonTitleEl) lessonTitleEl.textContent = dashboardSelectedLesson;

  let currentDoneFrom = 0, currentDoneTo = 0, currentNextFrom = 0, currentNextTo = 0;

  if (dashboardSelectedLesson < globalStudentLevel) {
    // درس سابق -> نعتبره مكتملاً بالكامل
    const lessonData = QAIDA_BOOK_DATA[dashboardSelectedLesson];
    const itemsCount = lessonData ? lessonData.content.length : 30;
    currentDoneFrom = 1;
    currentDoneTo = itemsCount;
  } else if (dashboardSelectedLesson === globalStudentLevel) {
    // الدرس الحالي -> نأخذ البيانات الحقيقية من المعلم
    currentDoneFrom = parseInt(globalStudentProgression.doneFrom) || 0;
    currentDoneTo = parseInt(globalStudentProgression.doneTo) || 0;
    currentNextFrom = parseInt(globalStudentProgression.nextFrom) || 0;
    currentNextTo = parseInt(globalStudentProgression.nextTo) || 0;
  }

  // تعبئة خانات العرض
  if (fromDisplay) fromDisplay.textContent = currentDoneFrom || "-";
  if (toDisplay) toDisplay.textContent = currentDoneTo || "-";
  if (nextFromDisplay) nextFromDisplay.textContent = currentNextFrom || "-";
  if (nextToDisplay) nextToDisplay.textContent = currentNextTo || "-";

  // 3. توليد شبكة المربعات (باستخدام QaidaService)
  // إذا كان الدرس الحالي، نستخدم التقدم الفعلي.
  // إذا كان درس سابق، نعتبره مكتملاً (إلا إذا أردنا محاكاة دقيقة، لكن DoneFrom/DoneTo للدرس الحالي فقط)
  // منطق العرض: 
  // - درس سابق: كله أخضر
  // - درس حالي: نستخدم حسابات الخدمة مع البيانات الحقيقية

  let gridState = {};
  if (dashboardSelectedLesson < globalStudentLevel) {
    // محاكاة درس مكتمل
    const lessonData = QAIDA_BOOK_DATA[dashboardSelectedLesson];
    const itemsCount = lessonData ? lessonData.content.length : 30;
    for (let i = 1; i <= itemsCount; i++) gridState[i] = 'done';
  } else {
    // حساب الألوان باستخدام الخدمة
    gridState = qaidaService.calculateGridColors(globalStudentProgression, dashboardSelectedLesson);
  }

  const lessonData = QAIDA_BOOK_DATA[dashboardSelectedLesson];
  const itemsCount = lessonData ? lessonData.content.length : 30;

  let gridHtml = "";
  for (let i = 1; i <= itemsCount; i++) {
    const state = gridState[i] || 'none';
    let bgClass = "bg-slate-900 text-slate-700";

    if (state === 'next') {
      bgClass = "bg-amber-500 text-slate-900";
    } else if (state === 'done') {
      bgClass = "bg-emerald-600 text-white border-emerald-500";
    }

    gridHtml += `
      <div class="aspect-square ${bgClass} border border-white/5 rounded-lg flex items-center justify-center text-[11px] sm:text-[13px] font-black shadow-inner">
        ${i}
      </div>
    `;
  }
  gridEl.innerHTML = gridHtml;
}

// دالة تبديل الدرس في لوحة التحكم
window.switchDashboardLesson = (lessonNum) => {
  dashboardSelectedLesson = lessonNum;
  renderQaidaProgressGrid(globalStudentLevel, globalStudentProgression, false);
};

// ==========================================
// 📅 1. نظام حجز السرد (المعدل مع شرط القراءة)
// ==========================================
async function setupBookingSystem(studentId) {
  const dateInput = document.getElementById("booking-date");
  if (!dateInput) return;

  // تحديد أقل تاريخ مسموح (اليوم)
  dateInput.min = Utils.getLocalDate();

  // جلب أيام السرد المسموحة من قاعدة البيانات
  try {
    const settingsDoc = await db
      .collection("app_settings")
      .doc("sard_config")
      .get();
    if (settingsDoc.exists) {
      allowedSardDays = settingsDoc.data().allowedDays || [];
    }
  } catch (e) {
    console.warn("Sard settings error, defaults used.");
  }

  // 🔥 الإضافة الجديدة: منع فتح التقويم قبل الموافقة على الشروط
  dateInput.addEventListener("mousedown", (e) => {
    const hasRead = localStorage.getItem("hasReadSardConditions");
    if (!hasRead) {
      e.preventDefault(); // منع فتح التقويم
      dateInput.blur(); // إلغاء التركيز
      showSardConditions(); // إظهار الشروط إجبارياً
    }
  });

  // التحقق من اليوم المختار
  dateInput.addEventListener("change", () => {
    const selectedDateStr = dateInput.value;
    if (!selectedDateStr) return;

    const selectedDate = new Date(selectedDateStr);
    const dayOfWeek = selectedDate.getDay();

    if (!allowedSardDays.includes(dayOfWeek)) {
      ui.toast("عذراً، هذا اليوم غير متاح للحجز 🚫", "error");
      dateInput.value = "";
      dateInput.classList.add("border-red-500", "bg-red-500/10");
      setTimeout(
        () => dateInput.classList.remove("border-red-500", "bg-red-500/10"),
        2000
      );
      document.getElementById("booking-slots-container").innerHTML = "";
      return;
    }

    dateInput.classList.remove("border-red-500", "bg-red-500/10");
    dateInput.classList.add("border-emerald-500");
    loadSlots(selectedDateStr);
  });

  checkMyBooking(studentId);
}

// ==========================================
// 📜 2. نافذة شروط السرد المنبثقة
// ==========================================
window.showSardConditions = () => {
  const modalId = "sard-conditions-modal";
  if (document.getElementById(modalId)) return;

  const overlay = document.createElement("div");
  overlay.id = modalId;
  overlay.className =
    "fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in";

  overlay.innerHTML = `
    <div class="bg-slate-900 border border-emerald-500/30 w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl transform transition-all scale-100 shadow-emerald-500/10">
        <div class="bg-emerald-600 p-4 text-center relative">
            <h2 class="text-white font-bold text-lg">📜 شروط قبول السرد</h2>
            <p class="text-emerald-100 text-[10px]">أكاديمية بر الوالدين</p>
            <button onclick="document.getElementById('${modalId}').remove()" class="absolute top-4 left-4 text-white/50 hover:text-white">✕</button>
        </div>

        <div class="p-6 max-h-[70vh] overflow-y-auto custom-scrollbar text-right" dir="rtl">
            <p class="text-amber-400 font-bold text-xs mb-4 border-b border-slate-800 pb-2 italic">
                عزيزي الطالب، يرجى قراءة الشروط التالية بعناية لضمان قبول سردك:
            </p>
            
            <ul class="space-y-3">
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">1</span>
                    <p class="text-slate-200 text-xs leading-relaxed font-bold">تكرار السرد (١٠) مرات على الأقل قبل عرضه على الإدارة.</p>
                </li>
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">2</span>
                    <p class="text-slate-200 text-xs leading-relaxed italic">إتقان الحروف اللثوية <span class="text-emerald-400">(ث - ذ - ظ)</span> دون أي خطأ.</p>
                </li>
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">3</span>
                    <p class="text-slate-200 text-xs leading-relaxed">الزمن المخصص لسرد الجزء: <span class="text-blue-400 font-bold">٢٠ دقيقة فقط</span>.</p>
                </li>
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">4</span>
                    <p class="text-slate-200 text-xs leading-relaxed text-red-300">يُمنع الوقوف أو التأتأة أثناء السرد.</p>
                </li>
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">5</span>
                    <p class="text-slate-200 text-xs leading-relaxed">الخطأ مرتين يلغي السرد مباشرة.</p>
                </li>
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">6</span>
                    <p class="text-slate-200 text-xs leading-relaxed">اختبار على الأجزاء المسرودة سابقاً قبل قبول سرد الجديد.</p>
                </li>
                <li class="flex gap-3 items-start">
                    <span class="bg-emerald-500/20 text-emerald-400 w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 mt-1 font-bold">7</span>
                    <p class="text-slate-200 text-xs leading-relaxed font-bold">الحضور بكامل الأدوات (المصحف - السجل - قلم رصاص).</p>
                </li>
            </ul>

            <div class="mt-6 p-3 bg-red-500/5 border border-red-500/20 rounded-xl">
                <p class="text-[10px] text-red-400 leading-relaxed font-bold text-center">
                    ⚠️ تنبيه: من لم يلتزم بهذه الشروط يُلغى سرده، ولن يُحدد له درس جديد حتى يُجاز من الإدارة.
                </p>
            </div>
        </div>

        <div class="p-4 bg-slate-950/50 flex gap-2">
            <button onclick="acceptSardConditions('${modalId}')" 
                    class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-2xl text-xs transition-all active:scale-95 shadow-lg shadow-emerald-900/20">
                فهمت وقرأت الشروط وأوافق عليها ✅
            </button>
        </div>
    </div>`;

  document.body.appendChild(overlay);
};

// ==========================================
// ✅ 3. دالة قبول الشروط وفتح الحجز
// ==========================================
window.acceptSardConditions = (modalId) => {
  // حفظ حالة القراءة في ذاكرة المتصفح
  localStorage.setItem("hasReadSardConditions", "true");

  // إغلاق النافذة
  const modal = document.getElementById(modalId);
  if (modal) modal.remove();

  // إشعار الطالب وتلوين حقل التاريخ ليعرف أنه فُتح
  ui.toast("تم تسجيل موافقتك بنجاح ✅", "success");

  const dateInput = document.getElementById("booking-date");
  if (dateInput) {
    dateInput.classList.add("ring-2", "ring-emerald-500");
    setTimeout(
      () => dateInput.classList.remove("ring-2", "ring-emerald-500"),
      1500
    );
  }
};

async function loadSlots(date) {
  const container = document.getElementById("booking-slots-container");
  const confirmArea = document.getElementById("booking-confirm-area");
  container.innerHTML =
    '<div class="col-span-full text-center text-slate-500 py-2">جاري فحص المواعيد...</div>';
  if (confirmArea) confirmArea.classList.add("hidden");
  tempSelectedSlot = null;
  const hours = [9, 10, 11, 12, 13];
  try {
    const snap = await db
      .collection("sard_bookings")
      .where("date", "==", date)
      .get();
    const bookingsMap = {};
    snap.forEach((doc) => {
      const h = doc.data().hour;
      if (!bookingsMap[h]) bookingsMap[h] = 0;
      bookingsMap[h]++;
    });
    container.innerHTML = "";
    hours.forEach((h) => {
      const currentCount = bookingsMap[h] || 0;
      const isFull = currentCount >= 4;
      const label = formatTime(h);
      const now = new Date();
      const isToday = date === Utils.getLocalDate();
      const isPast = isToday && now.getHours() > h;
      let btnClass =
        "bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-500 hover:text-emerald-400 cursor-pointer";
      let clickAction = `selectSlot(${h}, '${label}')`;
      let statusText = `<span class="text-emerald-500">${4 - currentCount
        } أماكن</span>`;
      if (isFull) {
        btnClass =
          "bg-red-900/10 border-red-900/30 text-slate-600 cursor-not-allowed opacity-60";
        clickAction = "";
        statusText = "<span class='text-red-500'>مكتمل</span>";
      } else if (isPast) {
        btnClass =
          "bg-slate-900/30 border-slate-800 text-slate-600 cursor-not-allowed";
        clickAction = "";
        statusText = "انتهى";
      }
      container.innerHTML += `<div id="slot-btn-${h}" onclick="${clickAction}" class="slot-btn border-2 rounded-xl p-3 flex flex-col items-center justify-center gap-1 transition-all ${btnClass}"><span class="font-bold text-sm pointer-events-none">${label}</span><span class="text-[10px] font-mono pointer-events-none">${statusText}</span></div>`;
    });
  } catch (e) {
    container.innerHTML =
      '<div class="text-red-400 text-xs">خطأ في الاتصال</div>';
  }
}

window.selectSlot = function (hour, label) {
  if (currentBookingId)
    return ui.toast("لديك حجز بالفعل، قم بإلغائه أولاً", "error");
  document.querySelectorAll(".slot-btn").forEach((btn) => {
    if (!btn.classList.contains("cursor-not-allowed")) {
      btn.className =
        "slot-btn border-2 rounded-xl p-3 flex flex-col items-center justify-center gap-1 transition-all bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-500 cursor-pointer";
    }
  });
  const selectedBtn = document.getElementById(`slot-btn-${hour}`);
  if (selectedBtn)
    selectedBtn.className =
      "slot-btn border-2 rounded-xl p-3 flex flex-col items-center justify-center gap-1 transition-all bg-emerald-600 text-white border-emerald-400 shadow-lg scale-105 ring-2 ring-emerald-500/30 cursor-pointer";
  const date = document.getElementById("booking-date").value;
  tempSelectedSlot = { date, hour };
  const confirmArea = document.getElementById("booking-confirm-area");
  const displaySpan = document.getElementById("selected-slot-display");
  if (displaySpan) displaySpan.textContent = `${date} | الساعة ${label}`;
  if (confirmArea) confirmArea.classList.remove("hidden");
};

window.confirmBookingAction = async function () {
  if (!tempSelectedSlot) return;
  const { date, hour } = tempSelectedSlot;
  if (currentBookingId) return ui.toast("لديك حجز بالفعل", "error");
  const btn = document.querySelector("#booking-confirm-area button");
  const originalText = btn ? btn.innerHTML : "تأكيد";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = "⏳ جاري الحجز...";
  }
  try {
    await db.runTransaction(async (transaction) => {
      const query = await db
        .collection("sard_bookings")
        .where("date", "==", date)
        .where("hour", "==", hour)
        .get();
      if (query.size >= 4) throw "عذراً، اكتمل العدد في هذه اللحظة!";
      const newRef = db.collection("sard_bookings").doc();
      transaction.set(newRef, {
        studentId: currentStudentId,
        studentName: document.getElementById("student-welcome-name")
          .textContent,
        date: date,
        hour: hour,
        createdAt: new Date(),
      });
    });
    ui.toast("تم الحجز بنجاح ✅", "success");
    checkMyBooking(currentStudentId);
    loadSlots(date);
    document.getElementById("booking-confirm-area").classList.add("hidden");
  } catch (e) {
    ui.toast("خطأ", typeof e === "string" ? e : "حدث خطأ أثناء الحجز", "error");
    console.error("Booking Error:", e);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  }
};

function checkMyBooking(uid) {
  const today = Utils.getLocalDate();
  db.collection("sard_bookings")
    .where("studentId", "==", uid)
    .where("date", ">=", today)
    .orderBy("date", "asc")
    .limit(1)
    .onSnapshot((snap) => {
      const infoDiv = document.getElementById("my-booking-info");
      const slotsDiv = document.getElementById("booking-slots-container");
      const dateInput = document.getElementById("booking-date");
      const confirmArea = document.getElementById("booking-confirm-area");
      if (!snap.empty) {
        const b = snap.docs[0].data();
        currentBookingId = snap.docs[0].id;
        if (infoDiv) {
          infoDiv.classList.remove("hidden");
          const timeDisplay = document.getElementById("booking-display-time");
          if (timeDisplay)
            timeDisplay.textContent = `${b.date} | ${formatTime(b.hour)}`;
        }
        if (slotsDiv)
          slotsDiv.classList.add("opacity-50", "pointer-events-none");
        if (dateInput) dateInput.disabled = true;
        if (confirmArea) confirmArea.classList.add("hidden");
      } else {
        currentBookingId = null;
        if (infoDiv) infoDiv.classList.add("hidden");
        if (slotsDiv)
          slotsDiv.classList.remove("opacity-50", "pointer-events-none");
        if (dateInput) dateInput.disabled = false;
      }
    });
}

window.cancelBooking = function () {
  if (!currentBookingId) return;
  ui.confirm(
    "إلغاء الموعد 📅",
    "هل أنت متأكد من رغبتك في إلغاء حجز موعد السرد؟",
    async () => {
      try {
        await db.collection("sard_bookings").doc(currentBookingId).delete();
        ui.toast("تم الإلغاء", "تم إلغاء الحجز بنجاح 🗑️", "info");
        document.getElementById("my-booking-info").classList.add("hidden");
        document
          .getElementById("booking-slots-container")
          .classList.remove("hidden");
        document.getElementById("booking-confirm-area").classList.add("hidden");
        currentBookingId = null;
        const dateVal = document.getElementById("booking-date").value;
        if (dateVal) loadSlots(dateVal);
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "حدثت مشكلة أثناء الإلغاء، حاول مرة أخرى", "error");
      }
    },
    null,
    "📅"
  );
};

// ==========================================
//  3. المتصدرين (Leaderboard) 🔥 مصححة
// ==========================================

window.switchLeaderboard = (type) => {
  currentLbTab = type;
  ["stars", "sard", "elite"].forEach((t) => {
    const btn = document.getElementById(`lb-tab-${t}`);
    if (btn) {
      if (t === type)
        btn.className =
          "px-3 py-1 text-[10px] rounded-md font-bold transition-all bg-slate-800 text-yellow-400 shadow scale-105";
      else
        btn.className =
          "px-3 py-1 text-[10px] rounded-md font-bold transition-all text-slate-400 hover:text-white hover:bg-slate-900";
    }
  });
  loadLeaderboard();
};

// ============================================================
// 🏆 دالة لوحة المتصدرين المطورة (Stars, Sard, Elite)
// ============================================================
async function loadLeaderboard() {
  const list = document.getElementById("leaderboard-list");
  if (!list) return;

  // 1. إظهار مؤشر التحميل (Spinner)
  list.innerHTML = `
    <div class="flex justify-center py-10">
        <div class="w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
    </div>`;

  try {
    let rankData = [];

    // --- أ. تبويب النجوم (يظهر فقط من لديه نجوم > 0) ---
    if (currentLbTab === "stars") {
      const snap = await db
        .collection("students")
        .where("stars", ">", 0)
        .orderBy("stars", "desc")
        .limit(10)
        .get();

      snap.forEach((doc) => {
        const s = doc.data();
        rankData.push({
          name: s.fullName,
          value: s.stars || 0,
          suffix: "⭐",
          color: "text-yellow-400",
          borderColor: "border-yellow-500/10",
          bgColor: "bg-yellow-500/5",
          rawScore: s.stars, // للترتيب الداخلي إن لزم
        });
      });

      // --- ب. تبويب السرد (يظهر فقط من لديه أجزاء مسرودة فعلياً) ---
    } else if (currentLbTab === "sard") {
      const snap = await db.collection("students").get();
      let tempSard = [];

      snap.forEach((doc) => {
        const s = doc.data();
        const sardCount = s.sard && Array.isArray(s.sard) ? s.sard.length : 0;

        // لا نقبل إلا من لديه إنجاز حقيقي في السرد
        if (sardCount > 0) {
          tempSard.push({
            name: s.fullName,
            value: sardCount,
            suffix: "جزء",
            color: "text-emerald-400",
            borderColor: "border-emerald-500/10",
            bgColor: "bg-emerald-500/5",
          });
        }
      });
      // ترتيب حسب عدد الأجزاء
      tempSard.sort((a, b) => b.value - a.value);
      rankData = tempSard.slice(0, 10);

      // --- ج. تبويب المميزون (النخبة): يعتمد على (نجوم + سرد) فقط 🔥 ---
    } else if (currentLbTab === "elite" || currentLbTab === "featured") {
      const snap = await db
        .collection("students")
        .where("stars", ">=", 5) // شرط مبدئي: 5 نجوم على الأقل
        .get();

      let tempElite = [];
      snap.forEach((doc) => {
        const s = doc.data();
        const sardCount = s.sard && Array.isArray(s.sard) ? s.sard.length : 0;

        // 🚨 التميز = نجوم + سرد معاً (لا يظهر من لديه أحدهما فقط)
        if (sardCount > 0) {
          tempElite.push({
            name: s.fullName,
            // عرض الإنجاز المركب
            value: `${s.stars}⭐ + ${sardCount}📖`,
            suffix: "🏆",
            color: "text-purple-400",
            borderColor: "border-purple-500/20",
            bgColor: "bg-purple-500/10",
            // وزن التميز (كل جزء بـ 10 نجوم للترتيب)
            weight: s.stars + sardCount * 10,
          });
        }
      });
      // ترتيب النخبة حسب الوزن الإجمالي للإنجاز
      tempElite.sort((a, b) => b.weight - a.weight);
      rankData = tempElite.slice(0, 10);
    }

    // --- 2. معالجة حالة "لا يوجد بيانات" ---
    list.innerHTML = "";
    if (rankData.length === 0) {
      let emptyIcon = "🍃";
      let emptyMsg = "لا توجد بيانات مسجلة حالياً";

      if (currentLbTab === "stars") {
        emptyIcon = "⭐";
        emptyMsg = "لا يوجد طلاب لديهم نجوم حالياً";
      } else if (currentLbTab === "sard") {
        emptyIcon = "📖";
        emptyMsg = "لا يوجد سجلات سرد لهذا الشهر";
      } else {
        emptyIcon = "🏆";
        emptyMsg = "لم يستوفِ أحد شروط التميز بعد";
      }

      list.innerHTML = `
        <div class="flex flex-col items-center justify-center py-16 opacity-50 animate-fade-in">
            <div class="text-6xl mb-4 grayscale">${emptyIcon}</div>
            <p class="text-sm font-bold text-slate-500">${emptyMsg}</p>
        </div>`;
      return;
    }

    // --- 3. رسم القائمة النهائية (للناجحين في التقييم فقط) ---
    rankData.forEach((item, index) => {
      let rankBadge = `<span class="text-slate-500 font-mono font-bold w-6 text-center text-xs">#${index + 1
        }</span>`;
      if (index === 0)
        rankBadge = `<span class="text-lg w-6 text-center">🥇</span>`;
      if (index === 1)
        rankBadge = `<span class="text-lg w-6 text-center">🥈</span>`;
      if (index === 2)
        rankBadge = `<span class="text-lg w-6 text-center">🥉</span>`;

      const safeName = Utils.escapeHTML(item.name);

      list.innerHTML += `
        <div class="flex justify-between items-center p-3 bg-slate-950/40 border border-slate-800/60 rounded-xl mb-2 hover:bg-slate-900 hover:border-slate-700 transition-all group animate-fade-in">
            <div class="flex items-center gap-3 flex-1 overflow-hidden">
                ${rankBadge}
                <span class="text-slate-200 font-bold text-xs truncate group-hover:text-white transition-colors">
                    ${safeName}
                </span>
            </div>
            <div class="flex items-center gap-1.5 ${item.bgColor} px-3 py-1 rounded-lg border ${item.borderColor} shadow-sm">
                <span class="${item.color} font-mono text-xs font-bold whitespace-nowrap">${item.value}</span>
                <span class="text-[10px] text-slate-400">${item.suffix}</span>
            </div>
        </div>`;
    });
  } catch (error) {
    console.error("Leaderboard Error:", error);
    list.innerHTML =
      '<div class="text-center text-red-400 text-xs py-10">⚠️ فشل تحميل البيانات، تأكد من الاتصال.</div>';
  }
}

async function loadHistory(uid) {
  const div = document.getElementById("student-history-list");
  if (!div) return;
  try {
    const snap = await db
      .collection("attendance")
      .where("studentId", "==", uid)
      .limit(10)
      .get();
    let docs = snap.docs.map((d) => d.data());
    docs.sort((a, b) => new Date(b.date) - new Date(a.date));
    div.innerHTML = "";
    if (docs.length === 0) {
      div.innerHTML =
        '<div class="text-center text-slate-500 text-xs py-8 opacity-50">لا يوجد سجل سابق</div>';
      return;
    }
    docs.forEach((val) => {
      let statusConfig = {};
      if (val.status === "present")
        statusConfig = {
          text: "حاضر",
          icon: "✅",
          borderGradient: "from-emerald-500 to-emerald-600",
          bgOverlay: "bg-emerald-500/5",
          textColor: "text-emerald-400",
          shadowColor: "shadow-emerald-900/10"
        };
      else if (val.status === "excused")
        statusConfig = {
          text: "إذن",
          icon: "✋",
          borderGradient: "from-yellow-500 to-yellow-600",
          bgOverlay: "bg-yellow-500/5",
          textColor: "text-yellow-400",
          shadowColor: "shadow-yellow-900/10"
        };
      else
        statusConfig = {
          text: "غائب",
          icon: "❌",
          borderGradient: "from-red-500 to-red-600",
          bgOverlay: "bg-red-500/5",
          textColor: "text-red-400",
          shadowColor: "shadow-red-900/10"
        };

      div.innerHTML += `
        <div class="relative bg-slate-950/80 p-3 rounded-2xl border border-slate-800 flex items-center justify-between mb-2 shadow-lg group hover:bg-slate-900 hover:border-slate-700 transition-all overflow-hidden ${statusConfig.shadowColor}">
             <div class="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b ${statusConfig.borderGradient}"></div>
             <div class="absolute inset-0 ${statusConfig.bgOverlay} opacity-50"></div>
             
             <div class="flex items-center gap-3 relative z-10">
                 <div class="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-lg shadow-inner group-hover:scale-110 transition-transform">
                    ${statusConfig.icon}
                 </div>
                 <div class="flex flex-col">
                     <span class="text-xs font-black text-white tracking-wide font-mono">${val.date}</span>
                     <span class="text-[9px] text-slate-500 font-bold">حالة اليوم</span>
                 </div>
             </div>
             
             <span class="relative z-10 text-[10px] font-black ${statusConfig.textColor} bg-slate-900/80 px-3 py-1 rounded-lg border border-slate-800 shadow-sm">
                ${statusConfig.text}
             </span>
        </div>`;
    });
  } catch (e) {
    div.innerHTML =
      '<div class="text-center text-red-400 text-xs">خطأ في التحميل</div>';
  }
}

async function loadExamsAndCerts(uid) {
  const exDiv = document.getElementById("student-exams-list");
  const certDiv = document.getElementById("student-certs-list");
  try {
    const exams = await ReportService.getStudentExams(uid);
    exDiv.innerHTML = "";
    if (exams) exams.sort((a, b) => new Date(b.date) - new Date(a.date));
    if (!exams || exams.length === 0) {
      exDiv.innerHTML =
        '<div class="text-center text-slate-500 text-xs py-4 opacity-50">لا توجد اختبارات مسجلة</div>';
    } else {
      exams.forEach((e) => {
        const examDate = new Date(e.date);
        const monthName = examDate.toLocaleString("ar-EG", { month: "long" });
        const typeText = e.type === "quran-oral" ? "شفوي" : "تحريري";
        const typeColor =
          e.type === "quran-oral" ? "text-emerald-400" : "text-blue-400";
        // 🔥 استخدام escapeHTML
        const safeTitle = Utils.escapeHTML(e.title);
        exDiv.innerHTML += `<div class="bg-slate-950/50 border border-slate-800 p-3 rounded-xl flex flex-col gap-3 group hover:border-blue-500/30 transition-all shadow-sm relative overflow-hidden"><div class="absolute top-0 right-0 w-12 h-12 bg-blue-500/5 rounded-bl-full -mr-2 -mt-2"></div><div class="flex justify-between items-start z-10"><div><h4 class="text-xs font-bold text-white mb-0.5">${safeTitle}</h4><span class="text-[10px] bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded border border-slate-800">${monthName}</span></div></div><div class="grid grid-cols-2 gap-2 text-[10px]"><div class="bg-slate-900 p-1.5 rounded-lg border border-slate-800 text-center"><span class="text-slate-500 block mb-0.5">النوع</span><span class="${typeColor} font-bold">${typeText}</span></div><div class="bg-slate-900 p-1.5 rounded-lg border border-slate-800 text-center relative overflow-hidden"><div class="absolute inset-0 bg-yellow-500/5"></div><span class="text-slate-500 block mb-0.5">الدرجة</span><span class="text-yellow-400 font-bold text-sm">${e.score}</span></div></div></div>`;
      });
    }
  } catch (e) { }
  try {
    const certs = await ReportService.getStudentCertificates(uid);
    if (certDiv) certDiv.innerHTML = "";
    if (certs)
      certs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (!certs || certs.length === 0) {
      document
        .getElementById("student-certs-empty")
        ?.classList.remove("hidden");
    } else {
      document.getElementById("student-certs-empty")?.classList.add("hidden");
      certs.forEach((c) => {
        // 🔥 استخدام escapeHTML
        const safeTitle = Utils.escapeHTML(c.title);
        const safeName = Utils.escapeHTML(
          document.getElementById("student-welcome-name").textContent
        );

        certDiv.innerHTML += `
            <div class="relative bg-slate-950/80 border border-amber-500/20 p-4 rounded-2xl flex justify-between items-center mb-3 shadow-lg group hover:border-amber-500/40 hover:bg-slate-900 transition-all overflow-hidden cursor-pointer" onclick="downloadCertPDF('${safeName}', '${safeTitle}', '${c.date}')">
                <div class="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-amber-400 to-amber-600"></div>
                <div class="absolute right-0 top-0 w-16 h-16 bg-gradient-to-br from-amber-500/10 to-transparent rounded-bl-full"></div>
                
                <div class="flex items-center gap-4 relative z-10">
                    <div class="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-xl shadow-inner group-hover:scale-110 transition-transform">
                        🎓
                    </div>
                    <div class="flex flex-col">
                        <span class="text-xs text-amber-100 font-black tracking-wide">${safeTitle}</span>
                        <span class="text-[9px] text-amber-500/70 font-mono mt-1 flex items-center gap-1">
                            <span>📅</span> ${c.date}
                        </span>
                    </div>
                </div>
                
                <button class="relative z-10 w-8 h-8 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white hover:bg-emerald-600 hover:border-emerald-500 transition-all shadow-md active:scale-95" title="تحميل الشهادة">
                    ⬇️
                </button>
            </div>`;
      });
    }
  } catch (e) { }
}

async function loadSardHistory(uid) {
  const container = document.getElementById("sard-history-details");
  if (!container) return;
  try {
    const snap = await db
      .collection("sard_history")
      .where("studentId", "==", uid)
      .orderBy("createdAt", "desc")
      .limit(20)
      .get();
    if (snap.empty) {
      container.innerHTML =
        '<div class="text-center text-slate-500 text-xs py-8 opacity-70">لا يوجد سجل تسميع سابق</div>';
      return;
    }
    container.innerHTML = "";
    snap.forEach((doc) => {
      const d = doc.data();
      const isApproved = d.status === "approved";
      const statusIcon = isApproved ? "✅" : "❌";
      const statusText = isApproved ? "تم قبول السرد" : "إعادة / رفض";
      const statusColor = isApproved ? "text-emerald-400" : "text-red-400";
      const borderColor = isApproved ? "border-slate-800" : "border-red-900/30";
      const bgStyle = isApproved ? "bg-slate-950/50" : "bg-red-900/5";
      const dateStr = d.createdAt
        ? new Date(d.createdAt.seconds * 1000).toLocaleDateString("ar-EG")
        : d.date;

      // 🔥 استخدام escapeHTML للملاحظات
      const safeNotes = d.notes ? Utils.escapeHTML(d.notes) : "";

      container.innerHTML += `
        <div class="bg-slate-950/80 border ${borderColor} p-4 rounded-2xl flex flex-col gap-3 relative group hover:bg-slate-900 hover:border-slate-600 transition-all shadow-lg overflow-hidden">
            <div class="absolute top-0 right-0 w-full h-0.5 ${isApproved ? 'bg-emerald-500' : 'bg-red-500'} opacity-50"></div>
            
            <!-- Header -->
            <div class="flex justify-between items-start">
                <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-sm shadow-inner">
                        ${statusIcon}
                    </div>
                    <div>
                        <span class="text-xs font-bold text-white block">${dateStr}</span>
                        <span class="text-[9px] ${statusColor} font-bold opacity-80">${statusText}</span>
                    </div>
                </div>
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-3 gap-2 px-1">
                <div class="bg-slate-900/50 p-2 rounded-xl border border-slate-800 text-center flex flex-col items-center group/stat hover:border-red-500/30 transition-colors">
                    <span class="text-[9px] text-slate-500 font-bold mb-1">أخطاء</span>
                    <span class="text-red-400 font-black text-xs font-mono bg-slate-950 px-2 py-0.5 rounded-md border border-red-500/10">${d.mistakes || 0}</span>
                </div>
                <div class="bg-slate-900/50 p-2 rounded-xl border border-slate-800 text-center flex flex-col items-center group/stat hover:border-yellow-500/30 transition-colors">
                    <span class="text-[9px] text-slate-500 font-bold mb-1">ترددات</span>
                    <span class="text-yellow-400 font-black text-xs font-mono bg-slate-950 px-2 py-0.5 rounded-md border border-yellow-500/10">${d.hesitations || 0}</span>
                </div>
                <div class="bg-slate-900/50 p-2 rounded-xl border border-slate-800 text-center flex flex-col items-center group/stat hover:border-blue-500/30 transition-colors">
                    <span class="text-[9px] text-slate-500 font-bold mb-1">الزمن</span>
                    <span class="text-blue-400 font-black text-xs font-mono bg-slate-950 px-2 py-0.5 rounded-md border border-blue-500/10 dir-ltr">${d.duration || 0} د</span>
                </div>
            </div>

            ${safeNotes ? `
            <div class="text-[10px] text-slate-300 bg-slate-900 p-3 rounded-xl border border-slate-800 relative mt-1">
                <div class="absolute -top-1.5 right-3 w-3 h-3 bg-slate-900 border-t border-l border-slate-800 rotate-45"></div>
                <span class="text-blue-400 font-bold ml-1">✍️ ملاحظات:</span> ${safeNotes}
            </div>` : ''}
        </div>`;
    });
  } catch (e) {
    container.innerHTML =
      '<div class="text-center text-red-400 text-xs py-4">خطأ في تحميل السجل</div>';
  }
}

function renderStudentDetailedProfile(user, teacherName, halaqaName) {
  // Helpers
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const setHTML = (id, val) => { const el = document.getElementById(id); if (el) el.innerHTML = val; };

  // 1. Basic Text Fields
  setText("profile-code", user.code || "---");
  setText("profile-halaqa", halaqaName || "-");
  setText("profile-birth", user.birthDate || "-");
  setText("profile-edu", user.educationType === "azhari" ? "أزهري" : "عام");
  setText("profile-student-phone", user.studentPhone || "---");
  setText("profile-parent-phone", user.parentPhone || "---");
  setText("profile-national-id", user.nationalId || "---");
  setText("profile-teacher-name", teacherName || "---");

  // 1.1 Residency Badge
  const residencyBadge = user.residency === "expat"
    ? '<span class="text-[9px] bg-purple-500/10 text-purple-400 px-2 py-0.5 rounded border border-purple-500/20 shadow-sm">✈️ مغترب</span>'
    : '<span class="text-[9px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700 shadow-sm">🏠 مقيم</span>';
  setHTML("profile-residency-badge", residencyBadge);

  // 2. Badges (Mushaf & Plan)
  const mushafStatus = user.receivedMushaf
    ? '<span class="text-emerald-400">تم الاستلام ✅</span>'
    : '<span class="text-red-400 opacity-80">لم يستلم ❌</span>';
  setHTML("profile-mushaf", mushafStatus);

  const planStatus = user.receivedPlan
    ? '<span class="text-emerald-400">تم الاستلام ✅</span>'
    : '<span class="text-red-400 opacity-80">لم يستلم ❌</span>';
  setHTML("profile-plan", planStatus);

  // Optional: update other fields if they exist in HTML
  setText("profile-teacher", teacherName);

  // 🔥 إظهار زر القارئ الرقمي فقط لطلاب القاعدة النورانية + تبديل الواجهة
  const btnReader = document.getElementById("btn-qaida-reader-trigger");
  const sardBooking = document.getElementById("sard-booking-section");
  const sardProgress = document.getElementById("sard-progress-section");
  const sardHistory = document.getElementById("sard-history-section");
  const qaidaHistory = document.getElementById("qaida-progress-section");

  if (btnReader) {
    const isQaida = (halaqaName && halaqaName.includes("نورانية")) || (user.halaqaName && user.halaqaName.includes("نورانية"));

    if (isQaida) {
      btnReader.classList.remove("hidden");
      // إخفاء أقسام السرد
      if (sardBooking) sardBooking.classList.add("hidden");
      if (sardProgress) sardProgress.classList.add("hidden");
      if (sardHistory) sardHistory.classList.add("hidden");
      // إظهار قسم القاعدة
      if (qaidaHistory) {
        qaidaHistory.classList.remove("hidden");
        loadQaidaHistory(user.uid, user.currentLevel || 1);
      }
    } else {
      btnReader.classList.add("hidden");
      // إظهار أقسام السرد
      if (sardBooking) sardBooking.classList.remove("hidden");
      if (sardProgress) sardProgress.classList.remove("hidden");
      if (sardHistory) sardHistory.classList.remove("hidden");
      // إخفاء قسم القاعدة
      if (qaidaHistory) qaidaHistory.classList.add("hidden");
    }
  }
}

// ------------------------------------------------------------
// 📊 دالة تحميل سجل تقدم القاعدة النورانية (الجديدة)
// ------------------------------------------------------------
let globalQaidaRecords = []; // لتخزين البيانات محلياً للفلترة

async function loadQaidaHistory(uid, currentLevel) {
  const container = document.getElementById("qaida-history-details");
  const gridContainer = document.getElementById("qaida-lessons-grid");

  try {
    // 1. جلب البيانات (زيادة الحد لضمان تغطية الدروس السابقة)
    const snap = await db.collection("progress")
      .where("studentId", "==", uid)
      .where("isQaida", "==", true)
      .orderBy("date", "desc")
      .limit(50)
      .get();

    globalQaidaRecords = [];
    if (!snap.empty) {
      globalQaidaRecords = snap.docs.map(doc => doc.data());
    }

    // 2. رسم الخارطة (Grid) وتفعيل التفاعل
    if (gridContainer) {
      gridContainer.innerHTML = "";
      for (let i = 1; i <= 17; i++) {
        let statusClass = "bg-slate-900/50 border-slate-800 text-slate-600 opacity-50"; // Locked
        let icon = "";
        let cursor = "cursor-not-allowed";
        let clickAction = "";

        // Completed
        if (i < currentLevel) {
          statusClass = "bg-emerald-600 text-white border-emerald-500 shadow-lg shadow-emerald-500/20";
          icon = "✅";
          cursor = "cursor-pointer hover:scale-105";
          clickAction = `onclick="filterQaidaList(${i})"`;
        }
        // Current
        else if (i == currentLevel) {
          statusClass = "bg-amber-500 text-slate-900 border-amber-400 font-black animate-pulse shadow-lg shadow-amber-500/20 scale-105 z-10";
          icon = "📍";
          cursor = "cursor-pointer hover:scale-110";
          clickAction = `onclick="filterQaidaList(${i})"`;
        }
        // Next (Unlocked but not current)
        else if (i == currentLevel + 1) {
          statusClass = "bg-slate-800 text-slate-400 border-slate-700";
          icon = "🔒";
        }

        // Highlight active filter if exists? (Optional, handled in filter function)

        gridContainer.innerHTML += `
              <div id="q-lesson-btn-${i}" ${clickAction} class="aspect-square ${statusClass} ${cursor} border rounded-xl flex flex-col items-center justify-center text-[10px] sm:text-xs font-bold transition-all relative group select-none">
                  ${icon ? `<span class="mb-0.5 text-[8px] sm:text-[10px]">${icon}</span>` : ''}
                  <span>درس ${i}</span>
              </div>
          `;
      }
    }

    // 3. عرض القائمة كاملة افتراضياً
    renderQaidaList(globalQaidaRecords);

  } catch (e) {
    console.error("Qaida History Error:", e);
    if (container) container.innerHTML = '<div class="text-center text-red-400 text-xs py-4">خطأ في تحميل السجل</div>';
  }
}

// دالة الفلترة عند الضغط على الدرس
window.filterQaidaList = (lessonNum) => {
  // تحديث حالة الشبكة (Visual Feedback)
  document.querySelectorAll('[id^="q-lesson-btn-"]').forEach(btn => {
    btn.classList.remove("ring-4", "ring-white/20");
  });
  const activeBtn = document.getElementById(`q-lesson-btn-${lessonNum}`);
  if (activeBtn) activeBtn.classList.add("ring-4", "ring-white/20");

  // فلترة البيانات
  const filtered = globalQaidaRecords.filter(r => r.currentLevel == lessonNum);

  // عرض رسالة مخصصة في العنوان
  const title = document.querySelector("#qaida-progress-section h3:nth-of-type(2)");
  if (title) {
    title.innerHTML = `<span>📊</span> تفاصيل الدرس ${lessonNum} <button onclick="resetQaidaFilter()" class="mr-auto text-[10px] text-slate-400 hover:text-white underline">عرض الكل</button>`;
  }

  renderQaidaList(filtered, `لا يوجد سجلات لهذا الدرس بعد`);
};

window.resetQaidaFilter = () => {
  document.querySelectorAll('[id^="q-lesson-btn-"]').forEach(btn => {
    btn.classList.remove("ring-4", "ring-white/20");
  });
  const title = document.querySelector("#qaida-progress-section h3:nth-of-type(2)");
  if (title) title.innerHTML = `<span>📊</span> سجل التقييمات`;

  renderQaidaList(globalQaidaRecords);
};

// دالة العرض المشتركة
function renderQaidaList(data, emptyMsg = "لا يوجد سجل تقييم سابق") {
  const container = document.getElementById("qaida-history-details");
  if (!container) return;

  if (!data || data.length === 0) {
    container.innerHTML = `<div class="text-center text-slate-500 text-[10px] py-8 opacity-70 border-2 border-dashed border-slate-800 rounded-xl bg-slate-900/20">${emptyMsg}</div>`;
    return;
  }

  container.innerHTML = "";
  data.forEach(d => {
    const scores = d.scores || { input1: 0, input2: 0 };
    const totalScore = scores.input1 + scores.input2;
    const notes = (d.texts?.notes || "").trim();
    const lesson = d.texts?.lessonName || `درس ${d.currentLevel}`;

    // استخراج تفاصيل الإنجاز (من وإلى)
    const gridData = d.grid || {};
    const fromVal = gridData.doneFrom || "بداية";
    const toVal = gridData.doneTo || "نهاية";

    // تقييم الأداء
    let statusColor = "text-slate-400";
    let borderColor = "border-slate-800";
    if (totalScore >= 11) { statusColor = "text-emerald-400"; borderColor = "border-emerald-500/30"; }
    else if (totalScore >= 8) { statusColor = "text-blue-400"; borderColor = "border-blue-500/30"; }
    else { statusColor = "text-amber-400"; borderColor = "border-amber-500/30"; }

    // تحسين عرض التاريخ
    const dateStr = d.date;

    container.innerHTML += `
        <div class="bg-slate-950/80 border ${borderColor} p-4 rounded-2xl flex flex-col gap-3 relative group hover:bg-slate-900 transition-all shadow-lg overflow-hidden animate-fade-in-up">
            <div class="flex justify-between items-start">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-lg shadow-inner font-bold text-white">
                        ${d.currentLevel || "?"}
                    </div>
                    <div>
                        <span class="text-xs font-bold text-white block">${lesson}</span>
                        <span class="text-[9px] text-slate-500 font-bold flex items-center gap-1">
                            📅 ${dateStr}
                        </span>
                    </div>
                </div>
                 <div class="flex flex-col items-end">
                    <span class="text-lg font-black ${statusColor}">${totalScore}<span class="text-[10px] text-slate-600">/12</span></span>
                    ${d.hasStar ? '<span class="text-[10px] bg-yellow-500/10 text-yellow-400 px-2 py-0.5 rounded-full border border-yellow-500/20 shadow-sm shadow-yellow-500/5">⭐ نجمة</span>' : ''}
                </div>
            </div>

            <!-- مربعات الإنجاز (جديد) -->
            <div class="flex items-center gap-2 mt-2">
                 <div class="flex-1 bg-slate-800/50 border border-slate-700/50 rounded-lg p-2 flex items-center justify-between">
                    <span class="text-[8px] text-slate-400 font-bold">من:</span>
                    <span class="text-[10px] font-black text-white bg-slate-700 px-2 py-0.5 rounded shadow-sm min-w-[30px] text-center">${fromVal}</span>
                 </div>
                 <div class="flex-1 bg-slate-800/50 border border-slate-700/50 rounded-lg p-2 flex items-center justify-between">
                    <span class="text-[8px] text-slate-400 font-bold">إلى:</span>
                    <span class="text-[10px] font-black text-white bg-slate-700 px-2 py-0.5 rounded shadow-sm min-w-[30px] text-center">${toVal}</span>
                 </div>
            </div>

            <!-- تفاصيل الدرجات -->
            <div class="grid grid-cols-2 gap-2 mt-1">
                 <div class="bg-slate-900/50 p-2 rounded-xl text-center border border-white/5">
                    <span class="block text-[8px] text-slate-500 mb-1">المدخل الأول</span>
                    <span class="text-sm font-bold text-white text-shadow-sm">${scores.input1}/6</span>
                 </div>
                 <div class="bg-slate-900/50 p-2 rounded-xl text-center border border-white/5">
                    <span class="block text-[8px] text-slate-500 mb-1">المدخل الثاني</span>
                    <span class="text-sm font-bold text-white text-shadow-sm">${scores.input2}/6</span>
                 </div>
            </div>

            ${notes ? `
            <div class="text-[10px] text-slate-300 bg-slate-900 p-3 rounded-xl border border-slate-800 relative mt-1">
                 <div class="absolute -top-1.5 right-3 w-3 h-3 bg-slate-900 border-t border-l border-slate-800 rotate-45"></div>
                <span class="text-blue-400 font-bold ml-1">✍️ ملاحظات:</span> ${notes}
            </div>` : ''}
        </div>`;
  });
}

function showStudentChatButton() {
  const teacherTab = document.getElementById("tab-btn-teacher");
  if (teacherTab) {
    teacherTab.classList.remove("hidden");
    // Auto-setup onclick if needed, but it's already in HTML

    // Also, we might want to trigger openChat logic silently to preload? 
    // No, monitorTeacherMessages handles pre-loading notifications.
    // However, we need to make sure openChat is called when the tab is clicked, 
    // OR the tab switch just shows the view and openChat is called... when?
    // In HTML: onclick="switchChatTab('teacher')"
    // This just switches view. It doesn't initialize the chat (subscribe).
    // We should probably init chat when tab is clicked.
    // Let's add an event listener here.
    teacherTab.onclick = () => {
      if (typeof switchChatTab === 'function') switchChatTab('teacher');
      openChat(myTeacherId, "المعلم");
    };
  }
}

async function monitorTeacherMessages(teacherId) {
  if (!teacherId) return;
  const studentId = auth.currentUser.uid;
  const chatId = ChatService.getChatId(teacherId, studentId);
  try {
    await db
      .collection("chats")
      .doc(chatId)
      .set(
        {
          participants: [teacherId, studentId],
          lastUpdated: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
  } catch (e) { }
  if (chatListener) chatListener();
  chatListener = db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .where("read", "==", false)
    .where("senderId", "==", teacherId)
    .onSnapshot(
      (snapshot) => {
        const count = snapshot.size;
        const badge = document.getElementById("student-msg-badge");
        if (badge) {
          if (count > 0) {
            badge.textContent = count;
            badge.classList.remove("hidden");
            const unifiedWin = document.getElementById("unified-chat-window");
            const teacherContent = document.getElementById("chat-content-teacher");

            // Check if chat is closed OR user is on AI tab
            if (
              document.hidden ||
              !unifiedWin || unifiedWin.classList.contains("hidden") ||
              !teacherContent || teacherContent.classList.contains("hidden")
            ) {
              snapshot.docChanges().forEach((change) => {
                if (change.type === "added")
                  sendSystemNotification("المعلم", change.doc.data().text);
              });
            }
          } else {
            badge.classList.add("hidden");
          }
        }
      },
      (error) => console.log("Chat waiting...")
    );
}

function sendSystemNotification(senderName, text) {
  if (Notification.permission === "granted")
    new Notification(`رسالة جديدة من ${senderName}`, {
      body: text,
      icon: "/icons/icon-192.png",
      tag: "chat-msg",
    });
}

window.openChat = async (otherId, otherName) => {
  if (!otherId) return ui.toast("لم يتم تحديد المعلم", "error");

  const unifiedWin = document.getElementById("unified-chat-window");
  if (unifiedWin.classList.contains("hidden") && typeof toggleUnifiedChat === 'function') toggleUnifiedChat();
  if (typeof switchChatTab === 'function') switchChatTab('teacher');

  const messagesArea = document.getElementById("chat-messages-area");
  const badge = document.getElementById("student-msg-badge");
  if (badge) badge.classList.add("hidden");

  // Status Listener Logic
  if (statusListener) statusListener();
  statusListener = ChatService.listenToUserStatus(otherId, (isOnline) => {
    const teacherTabBtn = document.getElementById("tab-btn-teacher");
    if (teacherTabBtn) {
      if (isOnline) teacherTabBtn.innerHTML = `👨‍🏫 المعلم <span class="text-emerald-400">●</span>`;
      else teacherTabBtn.innerHTML = `👨‍🏫 المعلم`;
    }
  });

  messagesArea.innerHTML =
    '<div class="text-center text-xs text-slate-500 mt-4">جاري التحميل...</div>';
  document.getElementById("student-msg-badge").classList.add("hidden");


  let lastMessages = [];
  let isTeacherOnline = false;

  // تحديث حالة المعلم
  if (statusListener) statusListener();
  statusListener = ChatService.listenToUserStatus(otherId, (isOnline) => {
    isTeacherOnline = isOnline;
    const statusEl = document.getElementById("chat-user-status");
    if (statusEl) {
      statusEl.innerHTML = isOnline ? '<span class="text-emerald-400">● متصل الآن</span>' : "غير متصل";
    }
    // إعادة رسم الرسائل لتحديث الصحين عند تغير الحالة
    if (lastMessages.length > 0) renderMessages(lastMessages);
  });

  // دالة الرسم المنفصلة
  const renderMessages = (messages) => {
    messagesArea.innerHTML = "";
    if (messages.length === 0)
      messagesArea.innerHTML = '<div class="text-center text-xs text-slate-500 mt-10 opacity-50">ابدأ المحادثة بالسلام 👋</div>';

    messages.forEach((msg) => {
      const isMe = msg.senderId === currentStudentId;
      let contentHtml = "";

      if (msg.type === "image") {
        contentHtml = `<a href="${msg.fileUrl}" target="_blank"><img src="${msg.fileUrl}" class="max-w-[200px] max-h-[200px] rounded-lg border border-slate-600 my-1 cursor-pointer hover:opacity-90"></a>`;
      } else if (msg.type === "audio") {
        contentHtml = `<audio controls src="${msg.fileUrl}" class="max-w-[220px] h-8 mt-1"></audio>`;
      } else {
        contentHtml = `<div class="break-words">${Utils.escapeHTML(msg.text)}</div>`;
      }

      const time = new Date(msg.createdAt?.seconds * 1000 || Date.now()).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });

      // 🔥 منطق علامات الصح (1 vs 2)
      let ticksHtml = "";
      if (isMe) {
        let tickColor = "text-white/50";
        let iconHtml = "";
        let title = "تم الإرسال";

        if (msg.read) {
          // 1. تمت القراءة (أزرق + صحين + توهج)
          tickColor = "text-cyan-300 drop-shadow-[0_0_3px_rgba(103,232,249,0.8)]";
          title = "تمت القراءة";
          iconHtml = `
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 -mr-2.5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
              `;
        } else if (isTeacherOnline) {
          // 2. تم الاستلام (رمادي + صحين)
          tickColor = "text-white/70";
          title = "تم الاستلام";
          iconHtml = `
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 -mr-2.5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
              `;
        } else {
          // 3. تم الإرسال فقط (رمادي + صح واحد)
          tickColor = "text-white/50";
          title = "تم الإرسال للخادم";
          iconHtml = `
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
              `;
        }

        ticksHtml = `<div class="flex items-center ${tickColor} ml-1 min-w-[24px]" title="${title}">${iconHtml}</div>`;
      }

      messagesArea.innerHTML += `
              <div class="flex flex-col ${isMe ? "items-start" : "items-end"} mb-2 animate-fade-in">
                  <div class="${isMe ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-200"} px-3 py-2 rounded-xl text-xs max-w-[85%] shadow-sm relative group">
                      ${contentHtml}
                      <div class="flex justify-end items-center gap-1 mt-1 opacity-70">
                          <span class="text-[9px] text-slate-200">${time}</span>
                          ${ticksHtml}
                      </div>
                  </div>
              </div>`;
    });
    messagesArea.scrollTop = messagesArea.scrollHeight;
  };

  activeChatUnsubscribe = ChatService.subscribeToChat(
    currentStudentId,
    otherId,
    (messages) => {
      lastMessages = messages;
      renderMessages(messages);
    }
  );



  // 4. إعادة ربط الأحداث (في كل مرة لضمان تحديث otherId)
  const form = document.getElementById("chat-form");
  const fileInput = document.getElementById("chat-file-input");
  const micBtn = document.getElementById("btn-mic");
  const attachBtn = document.getElementById("btn-attach");
  const myName = document.getElementById("student-welcome-name").textContent;

  // إزالة المستمعين القدامى عبر استبدال العنصر (clone) أو استخدام onsubmit
  // الحل الأبسط: استخدام onsubmit بدلاً من addEventListener لتجاوز التراكم
  form.onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    try {
      if (!otherId) throw new Error("المعلم غير محدد");
      await ChatService.sendMessage(currentStudentId, otherId, text, myName, "text");
    } catch (err) {
      console.error(err);
      ui.toast("فشل الإرسال", "error");
    }
  };


  attachBtn.onclick = () => fileInput.click();
  fileInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    ui.toast("جاري رفع الصورة... ⏳", "info");
    try {
      const url = await Utils.uploadMedia(file);
      await ChatService.sendMessage(
        currentStudentId,
        otherId,
        "",
        myName,
        "image",
        url
      );
      ui.toast("تم إرسال الصورة", "success");
    } catch (err) {
      ui.toast("فشل رفع الصورة", "error");
    }
    fileInput.value = "";
  };

  micBtn.onclick = async () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      document.getElementById("recording-indicator").classList.add("hidden");
      micBtn.classList.remove("text-red-500", "animate-pulse");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];
      mediaRecorder.ondataavailable = (event) => audioChunks.push(event.data);
      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
        ui.toast("جاري إرسال المقطع الصوتي... ⏳", "info");
        try {
          const url = await Utils.uploadMedia(audioBlob);
          await ChatService.sendMessage(
            currentStudentId,
            otherId,
            "",
            myName,
            "audio",
            url
          );
        } catch (err) {
          ui.toast("فشل إرسال الصوت", "error");
        }
        stream.getTracks().forEach((track) => track.stop());
      };
      mediaRecorder.start();
      document.getElementById("recording-indicator").classList.remove("hidden");
      micBtn.classList.add("text-red-500", "animate-pulse");
    } catch (err) {
      ui.toast("لا يمكن الوصول للمايكروفون", "error");
    }
  };
};

window.closeChatWindow = () => {
  document.getElementById("chat-widget").classList.add("hidden");
  if (activeChatUnsubscribe) {
    activeChatUnsubscribe();
    activeChatUnsubscribe = null;
  }
};

function listenForCalls(myId) {
  db.collection("call_signals")
    .doc(myId)
    .onSnapshot((doc) => {
      if (doc.exists) {
        const d = doc.data();
        if (d.status === "ringing") {
          document
            .getElementById("incoming-call-modal")
            .classList.remove("hidden");
          window.pendingRoomName = d.roomName;
        } else {
          document
            .getElementById("incoming-call-modal")
            .classList.add("hidden");
        }
      }
    });
}
window.acceptCall = () => {
  document.getElementById("incoming-call-modal").classList.add("hidden");
  openJitsiMeeting(
    window.pendingRoomName,
    document.getElementById("student-welcome-name").textContent
  );
  db.collection("call_signals")
    .doc(currentStudentId)
    .update({ status: "connected" });
};
window.rejectCall = () => {
  document.getElementById("incoming-call-modal").classList.add("hidden");
  DataService.clearCallSignal(currentStudentId);
};
function openJitsiMeeting(roomName, userName) {
  document.getElementById("meeting-modal").classList.remove("hidden");
  window.jitsiApi = new JitsiMeetExternalAPI("meet.guifi.net", {
    roomName: roomName,
    width: "100%",
    height: "100%",
    parentNode: document.querySelector("#meeting-container"),
    userInfo: { displayName: userName },
    configOverwrite: {
      startWithAudioMuted: false,
      startWithVideoMuted: false,
      prejoinPageEnabled: false,
      disableDeepLinking: true,
    },
    interfaceConfigOverwrite: {
      TOOLBAR_BUTTONS: ["microphone", "camera", "hangup", "chat", "tileview"],
      MOBILE_APP_PROMO: false,
    },
  });
  window.jitsiApi.addEventListeners({
    videoConferenceLeft: () => window.endVideoCall(),
  });
}
window.endVideoCall = async () => {
  if (window.jitsiApi) window.jitsiApi.dispose();
  document.getElementById("meeting-modal").classList.add("hidden");
};

async function loadGeneralAnnouncement() {
  const data = await ReportService.getGeneralAnnouncement();
  if (data && data.isVisible && data.message) {
    const container = document.getElementById("general-announcement-container");
    const text = document.getElementById("general-announcement-text");
    if (container && text) {
      container.classList.remove("hidden");
      text.textContent = data.message;
      document.getElementById(
        "general-announcement-box"
      ).className = `rounded-2xl p-4 border flex items-start sm:items-center gap-4 shadow-lg relative overflow-hidden ${data.type || "bg-blue-900/50 border-blue-500"
      }`;
    }
  }
}

async function loadTodayReport(uid, halaqaId) {
  const container = document.getElementById("student-today-status");
  const todayDate = Utils.getLocalDate();
  if (document.getElementById("report-date-label"))
    document.getElementById(
      "report-date-label"
    ).innerHTML = `📝 تقرير اليوم <span class="text-xs text-slate-400 font-normal">(${todayDate})</span>`;

  try {
    const [attSnap, progSnap] = await Promise.all([
      db
        .collection("attendance")
        .where("studentId", "==", uid)
        .where("date", "==", todayDate)
        .limit(1)
        .get(),
      db
        .collection("progress")
        .where("studentId", "==", uid)
        .where("date", "==", todayDate)
        .limit(1)
        .get(),
    ]);

    if (attSnap.empty || progSnap.empty) {
      container.innerHTML = `<div class="flex flex-col items-center justify-center py-6 text-slate-500 opacity-70"><span class="text-3xl mb-2">⏳</span><p class="text-sm">لم يتم رصد الحضور لهذا اليوم بعد</p></div>`;
      return;
    }
    const att = attSnap.docs[0].data();
    const prog = progSnap.docs[0].data();
    let statusHtml =
      att.status === "present"
        ? '<div class="inline-block px-6 py-2 rounded-full text-sm font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm mb-4">✅ حاضر اليوم</div>'
        : att.status === "excused"
          ? '<div class="inline-block px-6 py-2 rounded-full text-sm font-bold bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 shadow-sm mb-4">✋ إذن اليوم</div>'
          : '<div class="inline-block px-6 py-2 rounded-full text-sm font-bold bg-red-500/10 text-red-400 border border-red-500/20 shadow-sm mb-4">❌ غائب اليوم</div>';

    let detailsHtml = "";
    if (att.status === "present") {
      // 🔥 تعقيم الملاحظات
      const safeNotes = prog.notes ? Utils.escapeHTML(prog.notes) : "";

      detailsHtml = `
            <div class="w-full grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div class="bg-slate-950/50 p-3 rounded-xl border border-slate-800 text-center"><span class="block text-[10px] text-slate-500 mb-1">الدرس</span><span class="block text-xl font-bold text-emerald-400">${prog.lessonScore || "-"
        } <span class="text-[10px] text-slate-600">/3</span></span></div>
                <div class="bg-slate-950/50 p-3 rounded-xl border border-slate-800 text-center"><span class="block text-[10px] text-slate-500 mb-1">المراجعة</span><span class="block text-xl font-bold text-blue-400">${prog.revisionScore || "-"
        } <span class="text-[10px] text-slate-600">/3</span></span></div>
                <div class="bg-slate-950/50 p-3 rounded-xl border border-slate-800 text-center"><span class="block text-[10px] text-slate-500 mb-1">التلاوة</span><span class="block text-xl font-bold text-purple-400">${prog.tilawaScore || "-"
        } <span class="text-[10px] text-slate-600">/3</span></span></div>
                <div class="bg-slate-950/50 p-3 rounded-xl border border-slate-800 text-center"><span class="block text-[10px] text-slate-500 mb-1">الواجب</span><span class="block text-xl font-bold text-amber-400">${prog.homeworkScore || "-"
        } <span class="text-[10px] text-slate-600">/3</span></span></div>
            </div>
            <div class="w-full bg-slate-950/30 p-4 rounded-xl border border-slate-800 space-y-3 mt-3 text-xs">
                <div class="flex flex-col sm:flex-row gap-2 justify-between border-b border-slate-800/50 pb-2"><span class="text-slate-500">الدرس القادم:</span><span class="text-white font-bold text-sm">${prog.nextLesson || "-"
        }</span></div>
                <div class="flex flex-col sm:flex-row gap-2 justify-between border-b border-slate-800/50 pb-2"><span class="text-slate-500">المراجعة القادمة:</span><span class="text-white font-bold text-sm">${prog.nextRevision || "-"
        }</span></div>
                <div class="flex flex-col sm:flex-row gap-2 justify-between border-b border-slate-800/50 pb-2"><span class="text-amber-500/80 font-bold">الواجب القادم:</span><span class="text-amber-100 font-bold text-sm">${prog.nextHomework || "-"
        }</span></div>
                ${safeNotes
          ? `<div class="pt-1 text-slate-400"><span class="text-blue-400">ملاحظة:</span> ${safeNotes}</div>`
          : ""
        }
            </div>
            ${prog.hasStar
          ? `<div class="w-full text-center bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3 text-yellow-400 font-bold text-sm flex justify-center items-center gap-2 animate-bounce mt-4 shadow-[0_0_15px_rgba(234,179,8,0.2)]">⭐ مبارك! حصلت على نجمة اليوم</div>`
          : ""
        }`;
    }
    container.innerHTML = `<div class="flex flex-col items-center w-full animate-fade-in">${statusHtml}${detailsHtml}</div>`;
  } catch (e) {
    container.innerHTML =
      '<div class="text-center text-red-400 py-4">خطأ في تحميل التقرير</div>';
  }
}

async function loadStoreItems() {
  const container = document.getElementById("store-items-grid");
  try {
    const snap = await db
      .collection("store_items")
      .orderBy("createdAt", "desc")
      .get();
    if (snap.empty) {
      container.innerHTML =
        '<div class="col-span-full text-center text-slate-500 text-xs py-4">المتجر فارغ حالياً</div>';
      return;
    }
    container.innerHTML = "";
    snap.forEach((doc) => {
      const item = doc.data();
      const canAfford = currentStudentStars >= item.price;
      // 🔥 تعقيم اسم الجائزة
      const safeItemName = Utils.escapeHTML(item.name);

      container.innerHTML += `
        <div class="bg-slate-950/80 p-3 rounded-2xl border ${canAfford ? "border-yellow-500/30" : "border-slate-800"} flex flex-col gap-3 relative overflow-hidden group hover:bg-slate-900 transition-all shadow-lg">
            <div class="absolute top-0 right-0 w-full h-1 bg-gradient-to-l from-yellow-500 to-transparent opacity-0 group-hover:opacity-20 transition-opacity"></div>
            
            <div class="w-full aspect-square bg-slate-900 rounded-xl flex items-center justify-center relative overflow-hidden border border-white/5">
                 <div class="absolute inset-0 bg-yellow-500/5 group-hover:bg-yellow-500/10 transition-colors"></div>
                 <span class="text-4xl filter drop-shadow-lg group-hover:scale-110 transition-transform duration-300">🎁</span>
                 ${canAfford ? '<div class="absolute top-2 right-2 w-2 h-2 bg-emerald-500 rounded-full shadow-lg shadow-emerald-500/50"></div>' : ''}
            </div>
            
            <div class="flex flex-col gap-1">
                <span class="font-bold text-white text-xs truncate" title="${safeItemName}">${safeItemName}</span>
                <span class="w-fit bg-slate-900 px-2 py-0.5 rounded-lg text-[10px] text-yellow-400 border border-yellow-500/20 font-mono shadow-inner">${item.price} ⭐</span>
            </div>
            
            <button onclick="redeemItem('${doc.id}', '${safeItemName}', ${item.price})" 
                class="w-full py-2.5 rounded-xl text-[10px] font-black tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 ${canAfford
          ? "bg-gradient-to-r from-yellow-600 to-yellow-500 hover:from-yellow-500 hover:to-yellow-400 text-white shadow-yellow-900/20 active:translate-y-0.5"
          : "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
        }" ${canAfford ? "" : "disabled"}>
                ${canAfford ? '<span>شراء</span> 🛒' : 'رصيدك لا يكفي'}
            </button>
        </div>`;
    });
  } catch (e) { }
}

async function redeemItem(itemId, itemName, price) {
  ui.confirm(
    "تأكيد الشراء 🎁",
    `هل أنت متأكد من استبدال ${price} نجمة مقابل الحصول على "${itemName}"؟`,
    async () => {
      try {
        const batch = db.batch();
        const reqRef = db.collection("redemptions").doc();
        batch.set(reqRef, {
          studentId: currentStudentId,
          studentName: document.getElementById("student-welcome-name")
            .textContent,
          itemId: itemId,
          itemName: itemName,
          cost: price,
          status: "pending",
          createdAt: new Date(),
        });
        const studentRef = db.collection("students").doc(currentStudentId);
        batch.update(studentRef, {
          stars: firebase.firestore.FieldValue.increment(-price),
        });
        await batch.commit();
        ui.toast(
          "تم بنجاح",
          "تم إرسال طلبك للمعلم، سيتم تسليم الجائزة قريباً 🎉",
          "success"
        );
        loadPendingOrders(currentStudentId);
        const balanceEl = document.getElementById("store-balance");
        const headerStars = document.getElementById("student-total-stars");
        if (balanceEl)
          balanceEl.textContent = parseInt(balanceEl.textContent || 0) - price;
        if (headerStars)
          headerStars.textContent =
            parseInt(headerStars.textContent || 0) - price;
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "حدث مشكلة أثناء الطلب، حاول مرة أخرى", "error");
      }
    },
    null,
    "🎁"
  );
}

async function loadPendingOrders(uid) {
  const container = document.getElementById("pending-orders");
  const snap = await db
    .collection("redemptions")
    .where("studentId", "==", uid)
    .where("status", "==", "pending")
    .get();
  if (!snap.empty) {
    container.classList.remove("hidden");
    let html =
      '<div class="text-[10px] text-slate-400 mb-1">طلبات قيد المراجعة:</div>';
    snap.forEach((doc) => {
      const d = doc.data();
      const safeName = Utils.escapeHTML(d.itemName);
      html += `<div class="bg-blue-500/10 border border-blue-500/20 px-3 py-2 rounded-lg text-xs text-blue-200 flex justify-between items-center mb-1"><span>🎁 ${safeName}</span><span class="text-[10px] opacity-70">انتظار الموافقة...</span></div>`;
    });
    container.innerHTML = html;
  } else {
    container.classList.add("hidden");
  }
}

function generateQRCode(uid) {
  const container = document.getElementById("my-qr-code");
  container.innerHTML = "";
  new QRCode(container, {
    text: uid,
    width: 180,
    height: 180,
    colorDark: "#000000",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H,
  });
}
window.showMyQR = () =>
  document.getElementById("qr-modal").classList.remove("hidden");

function renderSard(parts) {
  const container = document.getElementById("sard-progress-container");
  if (!container) return;
  const safeParts = Array.isArray(parts) ? parts : [];
  let html = "";
  for (let i = 1; i <= 30; i++) {
    const isDone = safeParts.includes(i);
    const className = isDone
      ? "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-lg shadow-emerald-500/30 scale-105 font-bold ring-1 ring-white/20"
      : "bg-slate-900/50 text-slate-600 border border-slate-800 hover:border-slate-600 hover:bg-slate-900 transition-colors";

    const title = isDone ? `✅ الجزء ${i} (تم)` : `الجزء ${i}`;
    html += `
    <div title="${title}" 
         class="aspect-square flex items-center justify-center rounded-xl text-xs sm:text-sm transition-all duration-300 select-none cursor-default relative overflow-hidden group ${className}">
         ${isDone ? '<div class="absolute inset-0 bg-white/20 animate-pulse-slow"></div>' : ''}
         <span class="relative z-10 font-mono">${i}</span>
    </div>`;
  }
  container.innerHTML = html;
}

async function loadTeacherAnnouncements(halaqaId) {
  const data = await ReportService.getLatestHalaqaAnnouncement(halaqaId);
  if (data) {
    document
      .getElementById("teacher-announcement-container")
      .classList.remove("hidden");
    document.getElementById("teacher-announcement-text").textContent =
      data.text;
    document.getElementById(
      "announcement-teacher-name"
    ).textContent = `(${data.teacherName})`;
    document.getElementById("announcement-date").textContent = data.date;
  }
}

window.downloadCertPDF = function (name, title, date) {
  const printArea = document.getElementById("certificate-print-area");
  document.getElementById("print-cert-name").textContent = name;
  document.getElementById("print-cert-title").textContent = title;
  document.getElementById("print-cert-date").textContent = date;
  const opt = {
    margin: 0,
    filename: `شهادة_${name}.pdf`,
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true },
    jsPDF: { unit: "mm", format: "a4", orientation: "landscape" },
  };
  printArea.classList.remove("hidden");
  printArea.style.zIndex = "9999";
  html2pdf()
    .set(opt)
    .from(printArea)
    .save()
    .then(() => {
      printArea.classList.add("hidden");
      ui.toast("تم تحميل الشهادة PDF 📄", "success");
    });
};

window.openPasswordModal = () => {
  document.getElementById("password-modal").classList.remove("hidden");
  document.getElementById("new-password-input").value = "";
  document.getElementById("new-password-input").focus();
};
window.closePasswordModal = () =>
  document.getElementById("password-modal").classList.add("hidden");
window.handlePasswordChange = (e) => {
  e.preventDefault();
  const newPass = document.getElementById("new-password-input").value;
  if (newPass.length < 6)
    return ui.toast(
      "تنبيه",
      "كلمة المرور قصيرة جداً (6 أحرف على الأقل)",
      "warning"
    );
  ui.confirm(
    "تغيير كلمة المرور 🔐",
    "هل أنت متأكد من رغبتك في تغيير كلمة المرور الحالية؟",
    async () => {
      try {
        await AuthService.changePassword(newPass);
        ui.toast("تم بنجاح", "تم تغيير كلمة المرور بنجاح ✅", "success");
        closePasswordModal();
        document.getElementById("new-password-input").value = "";
      } catch (error) {
        console.error(error);
        if (error.code === "auth/requires-recent-login")
          ui.toast(
            "إجراء أمني",
            "يجب تسجيل الخروج والدخول مرة أخرى لتأكيد هويتك أولاً",
            "error"
          );
        else ui.toast("خطأ", "حدث خطأ غير متوقع، حاول مرة أخرى", "error");
      }
    },
    null,
    "🔐"
  );
};

document
  .getElementById("logout-btn")
  .addEventListener("click", () => AuthService.logout());

function formatTime(h) {
  if (h === 12) return "12:00 م";
  if (h > 12) return `${h - 12}:00 م`;
  return `${h}:00 ص`;
}

window.handleExcuseUpload = async (input) => {
  if (!input.files[0]) return;
  const status = document.getElementById("upload-status");
  status.textContent = "⏳ جاري الرفع...";

  try {
    const file = input.files[0];

    // 1. الدالة ترجع الرابط مباشرة كنص
    const fileUrl = await Utils.uploadMedia(file);

    if (!fileUrl) throw new Error("لم يتم استلام رابط الملف");

    // 2. إرسال البيانات لـ Firestore
    await db.collection("leave_requests").add({
      studentId: auth.currentUser.uid,
      studentName: currentStudentName, // أصبح الآن معرفاً
      fileUrl: fileUrl, // نستخدم الرابط مباشرة لأنه نص
      status: "pending",
      createdAt: new Date(),
    });

    ui.toast("تم الإرسال", "سيتم مراجعة العذر من قبل الإدارة", "success");
    status.textContent = "✅ تم رفع المستند بنجاح";
    input.value = ""; // تفريغ الحقل
  } catch (e) {
    console.error("Upload Logic Error:", e); // 🔥 سيظهر لك الخطأ الآن في الكونسول
    ui.toast("خطأ", "فشل الرفع، حاول مرة أخرى", "error");
    status.textContent = "❌ فشل الرفع";
  }
};

// دالة الفتح والإغلاق
function toggleAIChat() {
  const win = document.getElementById("ai-chat-window");
  win.classList.toggle("hidden");
}

// معالجة الإرسال
document.getElementById("ai-form").onsubmit = async (e) => {
  e.preventDefault();
  const input = document.getElementById("ai-user-input");
  const btn = document.getElementById("ai-send-btn");
  const msgList = document.getElementById("ai-messages-list");

  const text = input.value.trim();
  if (!text) return;

  // 1. عرض رسالة المستخدم
  appendMsg("user", text);
  input.value = "";
  btn.disabled = true;

  // 2. إظهار "جاري التفكير"
  const typing = appendMsg("ai", "جاري التفكير... ⏳");

  // 3. جلب بيانات المستخدم الحالية (من نظامك)
  // ملاحظة: تأكد من أن متغير profile متاح في صفحتك
  const userRole = window.currentUserRole || "student";
  const userName = window.currentUserName || "مستخدم الأكاديمية";

  // 4. الاتصال بـ Groq
  const response = await GroqService.ask(text, userRole, userName);

  // 5. تحديث الرسالة بالرد الحقيقي
  typing.innerText = response;
  btn.disabled = false;
  msgList.scrollTop = msgList.scrollHeight;
};

function appendMsg(role, text) {
  const list = document.getElementById("ai-messages-list");
  const div = document.createElement("div");
  div.className =
    role === "user"
      ? "bg-emerald-600 text-white p-3 rounded-2xl rounded-bl-none text-[11px] self-end max-w-[85%] animate-fade-in"
      : "bg-slate-800 text-slate-200 p-3 rounded-2xl rounded-tr-none text-[11px] self-start max-w-[85%] animate-fade-in";
  div.innerText = text;
  list.appendChild(div);
  list.scrollTop = list.scrollHeight;
  return div;
}
