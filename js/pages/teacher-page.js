// js/pages/teacher-page.js

let currentHalaqaId = null;
let html5QrcodeScanner = null;
let currentStudentsList = [];
let scannedStudentId = null;
let activeChatUnsubscribe = null;
let recordedStudents = new Set(); // 🔥 تتبع الطلاب الذين تم تحضيرهم اليوم
let chatListeners = {}; // 🔥 تخزين مستمعي الدردشة لإيقافهم عند الحاجة
let mediaRecorder = null;
let audioChunks = [];
let statusListener = null;
let qaidaGrids = {}; // 🔥 { studentId: { boxIndex: 'done' | 'next' } }

// تحديد أيام الحضور المسموحة
const ALLOWED_ATTENDANCE_DAYS = [1, 3, 6]; // الإثنين، الأربعاء، السبت

// --- إعدادات برنامج القاعدة النورانية ---
const QAIDA_LESSONS = [
  "الدرس الأول: الحروف الهجائية المفردة",
  "الدرس الثاني: حروف الهجاء المركبة",
  "الدرس الثالث: الحروف المقطعة",
  "الدرس الرابع: الحروف المتحركة (الحركات)",
  "الدرس الخامس: الحروف المنونة (التنوين)",
  "الدرس السادس: تدريبات على الحركات والتنوين",
  "الدرس السابع: الألف الصغيرة والياء الصغيرة والواو الصغيرة",
  "الدرس الثامن: حروف المد واللين",
  "الدرس التاسع: تدريبات على حروف المد واللين والحركات والتنوين",
  "الدرس العاشر: السكون",
  "الدرس الحادي عشر: تدريبات على السكون",
  "الدرس الثاني عشر: الشدة",
  "الدرس الثالث عشر: تدريبات على الشدة",
  "الدرس الرابع عشر: الشدة مع السكون",
  "الدرس الخامس عشر: الشدة مع الشدة",
  "الدرس السادس عشر: الشدة بعد حرف المد",
  "الدرس السابع عشر: أحكام عامة (مراجعة)"
];

document.addEventListener("DOMContentLoaded", async () => {
  // طلب إذن الإشعارات فور الدخول
  if (Notification.permission !== "granted") {
    Notification.requestPermission();
  }

  document.getElementById("header-date-display").textContent =
    Utils.getLocalDate();
  try {
    document.getElementById("day-name-display").textContent =
      Utils.getArabicDay();
    if (document.getElementById("semester-display")) {
      document.getElementById("semester-display").textContent =
        Utils.getCurrentSemester().name;
    }
  } catch (e) {
    console.log(e);
  }

  loadGeneralAnnouncement();

  // 🔥 تعبئة دروس القاعدة في قائمة الاختبارات
  const examTitleSel = document.getElementById("tool-exam-title");
  if (examTitleSel) {
    QAIDA_LESSONS.forEach(lesson => {
      const opt = document.createElement("option");
      opt.value = lesson;
      opt.textContent = lesson;
      examTitleSel.appendChild(opt);
    });
  }

  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // 🔥 1. تعيين حالة المعلم إلى "متصل" بمجرد الدخول
      // 🔥 1. تفعيل نظام الحضور الذكي (RTDB Presence)
      ChatService.setUserStatus(user.uid);

      const profile = await AuthService.getCurrentUserProfile();
      if (profile && profile.role === "teacher") {
        document.getElementById("teacher-welcome-name").textContent =
          profile.fullName;
        await loadHalaqat(profile.uid);
      }
    }
    setTimeout(() => {
      const loader = document.getElementById("initial-loader");
      if (loader) loader.style.display = "none";
    }, 500);
  });
});

function isAllowedDay() {
  const today = new Date().getDay();
  return ALLOWED_ATTENDANCE_DAYS.includes(today);
}

async function loadHalaqat(teacherId) {
  const select = document.getElementById("teacher-halaqa-select");
  select.innerHTML = '<option value="">-- اختر الحلقة --</option>';

  const halaqat = await DataService.getHalaqat(teacherId);
  if (halaqat.length === 0) {
    select.innerHTML = '<option value="">لا توجد حلقات</option>';
    return;
  }
  halaqat.forEach(
    (h) => (select.innerHTML += `<option value="${h.id}">${h.name}</option>`)
  );

  select.addEventListener("change", (e) => {
    currentHalaqaId = e.target.value;
    if (currentHalaqaId) loadStudents(currentHalaqaId);
    else {
      document
        .getElementById("teacher-actions-wrapper")
        .classList.add("hidden");
      document
        .getElementById("teacher-halaqa-empty")
        .classList.remove("hidden");
    }
  });
}

async function loadStudents(halaqaId) {
  const container = document.getElementById("teacher-students-list");
  const wrapper = document.getElementById("teacher-actions-wrapper");
  const emptyState = document.getElementById("teacher-halaqa-empty");
  const examSel = document.getElementById("tool-exam-student");
  const certSel = document.getElementById("tool-cert-student");

  wrapper.classList.remove("hidden");
  emptyState.classList.add("hidden");
  container.innerHTML =
    '<div class="text-center py-8 text-slate-500">جاري التحميل...</div>';

  // 1. تنظيف المستمعين القدامى للدردشة لتجنب استهلاك الذاكرة
  Object.values(chatListeners).forEach((unsubscribe) => unsubscribe());
  chatListeners = {};
  recordedStudents.clear();

  // 2. جلب الطلاب
  currentStudentsList = await UserService.getStudents(halaqaId);
  qaidaGrids = {}; // إعادة تهيئة شبكات القاعدة

  // 🔥 3. جلب تقرير اليوم لمعرفة من تم تحضيره مسبقاً
  const todayReport = await DataService.getDailyReport(
    Utils.getLocalDate(),
    halaqaId
  );
  todayReport.forEach((record) => {
    if (record.attendance && record.attendance.studentId) {
      recordedStudents.add(record.attendance.studentId);
    }
  });

  container.innerHTML = "";
  if (examSel) examSel.innerHTML = "";
  if (certSel) certSel.innerHTML = "";

  if (currentStudentsList.length === 0) {
    container.innerHTML =
      '<div class="text-center py-8 text-slate-500">لا يوجد طلاب</div>';
    return;
  }

  // التحقق من الغياب التلقائي
  await checkAndAutoAbsent(halaqaId, currentStudentsList);

  // ترتيب الطلاب
  currentStudentsList.sort((a, b) => {
    const dateA = a.createdAt
      ? a.createdAt.seconds || new Date(a.createdAt).getTime()
      : 0;
    const dateB = b.createdAt
      ? b.createdAt.seconds || new Date(b.createdAt).getTime()
      : 0;
    return dateA - dateB;
  });

  // رسم الكروت
  currentStudentsList.forEach((s) => {
    const isRecorded = recordedStudents.has(s.id);
    container.innerHTML += renderStudentCard(s, isRecorded);

    // 🔥 استخدام escapeHTML لحماية القوائم المنسدلة
    const safeName = Utils.escapeHTML(s.fullName);
    const opt = `<option value="${s.id}">${safeName}</option>`;

    if (examSel) examSel.innerHTML += opt;
    if (certSel) certSel.innerHTML += opt;

    // 🔥 تشغيل مراقب الرسائل لكل طالب
    monitorStudentMessages(s.id, s.fullName);
  });

  if (!isAllowedDay()) {
    ui.toast(
      "⚠️ تنبيه: الرصد متاح فقط أيام السبت، الإثنين، والأربعاء.",
      "info"
    );
  }
}

// 🔥 دالة مراقبة الرسائل (تم التعديل لتجاهل خطأ الشات غير الموجود)
function monitorStudentMessages(studentId, studentName) {
  const teacherId = auth.currentUser.uid;
  const chatId = ChatService.getChatId(teacherId, studentId);

  // استماع للرسائل
  const unsubscribe = db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .where("read", "==", false)
    .where("senderId", "==", studentId)
    .onSnapshot(
      (snapshot) => {
        const count = snapshot.size;
        const badge = document.getElementById(`msg-badge-${studentId}`);

        if (badge) {
          if (count > 0) {
            badge.textContent = count;
            badge.classList.remove("hidden");

            // إشعار صوتي/بصري
            const chatWidget = document.getElementById("chat-widget");
            const isChatHidden = chatWidget.classList.contains("hidden");
            if (document.hidden || isChatHidden) {
              snapshot.docChanges().forEach((change) => {
                if (change.type === "added") {
                  sendSystemNotification(studentName, change.doc.data().text);
                }
              });
            }
          } else {
            badge.classList.add("hidden");
          }
        }
      },
      (error) => {
        // ✅ الإصلاح هنا: نتجاهل الخطأ إذا كان بسبب عدم وجود الشات
        if (error.code !== "permission-denied") {
          console.warn(`Chat monitor error for ${studentName}:`, error);
        }
      }
    );

  chatListeners[studentId] = unsubscribe;
}

// 🔥 دالة إرسال إشعار المتصفح
function sendSystemNotification(senderName, text) {
  if (Notification.permission === "granted") {
    new Notification(`رسالة جديدة من ${senderName}`, {
      body: text,
      icon: "/icons/icon-192.png", // تأكد من وجود أيقونة
      tag: "chat-msg",
    });
  }
}

async function checkAndAutoAbsent(halaqaId, students) {
  const datesToCheck = [];
  for (let i = 1; i <= 3; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    datesToCheck.push(d.toISOString().split("T")[0]);
  }

  for (const date of datesToCheck) {
    // 🔥 التحقق من أيام الدوام (السبت=6, الإثنين=1, الأربعاء=3)
    const dayOfWeek = new Date(date).getDay();
    if (![1, 3, 6].includes(dayOfWeek)) {
      continue; // تخطي الأيام التي ليست ضمن أيام الدوام
    }

    const snap = await db
      .collection("attendance")
      .where("halaqaId", "==", halaqaId)
      .where("date", "==", date)
      .get();

    if (!snap.empty && snap.size < students.length) {
      const presentIds = snap.docs.map((d) => d.data().studentId);
      const batch = db.batch();
      let count = 0;
      let sem = "Unknown";
      try {
        sem = Utils.getCurrentSemester().key;
      } catch (e) { }

      students.forEach((s) => {
        if (!presentIds.includes(s.id)) {
          const rid = `${date}_${s.id}`;
          batch.set(
            db.collection("attendance").doc(rid),
            {
              studentId: s.id,
              halaqaId,
              date,
              semester: sem,
              status: "absent",
              updatedAt: new Date(),
              recordedBy: "system_auto",
            },
            { merge: true }
          );
          batch.set(
            db.collection("progress").doc(rid),
            {
              studentId: s.id,
              halaqaId,
              date,
              semester: sem,
              status: "absent",
              updatedAt: new Date(),
              notes: "غياب تلقائي",
            },
            { merge: true }
          );
          count++;
        }
      });
      if (count > 0) await batch.commit();
    }
  }
}

// 🔥 تعديل كارت الطالب لإضافة العداد وحالة الزر + الحماية الأمنية
function renderStudentCard(s, isRecorded) {
  // 🔥 التمييز بين طالب القاعدة والطالب العادي
  const isQaida = s.courseType === 'qaida' || (s.halaqaName && (s.halaqaName.includes('نورانية') || s.halaqaName.includes('تأسيس')));

  if (isQaida) return renderQaidaStudentCard(s, isRecorded);

  const id = s.id;
  // التحقق من صلاحية الاشتراك
  const isExpired = s.subscriptionExpiry ? (new Date() > s.subscriptionExpiry.toDate()) : true;

  // 🔥🔥🔥 التصحيح الأمني: استخدام escapeHTML
  const safeName = Utils.escapeHTML(s.fullName);
  const safePhone = s.phone ? Utils.escapeHTML(s.phone) : "";
  const safeParentPhone = s.parentPhone ? Utils.escapeHTML(s.parentPhone) : "";

  let typeBadge =
    s.type === "reserve"
      ? '<span class="text-[9px] bg-blue-500/10 text-blue-400 px-2 rounded">احتياطي</span>'
      : "";

  // تغيير لون الزر إذا تم التحضير
  const btnClass = isRecorded
    ? "bg-slate-700 text-slate-400 cursor-not-allowed"
    : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20";

  const btnText = isRecorded ? "تم الرصد ✅" : "حفظ البيانات";

  return `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-3 hover:border-slate-600 transition-all group shadow-md" id="card-${id}">
        <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 pb-3 border-b border-slate-800">
            <div>
                <h3 class="font-bold text-white text-base flex items-center gap-2">${safeName} ${typeBadge}</h3>
                <div class="flex gap-2 mt-1 text-[10px] text-slate-400">
                    <span>${s.educationType === "azhari" ? "أزهري" : "عام"
    }</span>
                    ${safePhone ? `<span>| 📞 ${safePhone}</span>` : ""}
                </div>
            </div>
            
            <!-- Row 1: Communication Actions -->
            <div class="flex items-center gap-2 mb-3">
                <button type="button" onclick="sendWhatsApp('${safeParentPhone}', '${safeName}')" class="bg-green-600 hover:bg-green-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold" title="واتساب">📱 واتساب</button>
                
                <div class="relative flex-1">
                    <button type="button" onclick="openTeacherChat('${id}', '${safeName}')" class="w-full bg-slate-800 text-blue-400 hover:text-white px-3 py-1.5 rounded-lg text-xs border border-slate-700 flex items-center justify-center gap-1">
                        💬 محادثة
                    </button>
                    <span id="msg-badge-${id}" class="hidden absolute -top-2 -right-2 bg-red-600 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center border border-slate-900 animate-pulse">0</span>
                </div>

                <button type="button" onclick="startVideoCall('${id}')" class="bg-red-600/20 text-red-400 border border-red-600/50 hover:bg-red-600 hover:text-white px-3 py-1.5 rounded-lg text-xs transition">📹 فيديو</button>
            </div>

            <!-- Row 2: Recording & Attendance -->
            <div class="flex items-center gap-2">
                <button type="button" onclick="openStudentReport('${id}', '${safeName}')" class="bg-slate-800 text-slate-400 hover:text-white px-3 py-1.5 rounded-lg text-xs border border-slate-700 flex-1 text-center">📊 عرض التقرير</button>

                <div class="flex w-full sm:w-auto bg-slate-950 rounded-xl p-1 border border-slate-800 mt-2 sm:mt-0">
                    <label class="flex-1 cursor-pointer relative"><input type="radio" name="status-${id}" value="present" checked class="peer sr-only status-radio" onchange="toggleInputs('${id}', 'present', ${isExpired})"><div class="text-center px-1 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold text-slate-500 peer-checked:bg-emerald-600 peer-checked:text-white transition-all">حاضر</div></label>
                    <label class="flex-1 cursor-pointer relative"><input type="radio" name="status-${id}" value="excused" class="peer sr-only status-radio" onchange="toggleInputs('${id}', 'excused', ${isExpired})"><div class="text-center px-1 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold text-slate-500 peer-checked:bg-yellow-600 peer-checked:text-white transition-all">إذن</div></label>
                    <label class="flex-1 cursor-pointer relative"><input type="radio" name="status-${id}" value="absent" class="peer sr-only status-radio" onchange="toggleInputs('${id}', 'absent', ${isExpired})"><div class="text-center px-1 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold text-slate-500 peer-checked:bg-red-600 peer-checked:text-white transition-all">غائب</div></label>
                </div>
            </div>
        </div>

        <div id="inputs-${id}" class="transition-all duration-300">
            <div class="grid grid-cols-4 gap-2 mb-4">
                <div class="bg-slate-950 rounded-xl border border-slate-800 p-2 text-center"><span class="block text-[10px] text-emerald-400 mb-1">الدرس</span><input type="number" id="score-lesson-${id}" max="3" class="w-full bg-slate-900/50 rounded border-slate-700 text-center text-white font-bold text-lg outline-none" placeholder="-"></div>
                <div class="bg-slate-950 rounded-xl border border-slate-800 p-2 text-center"><span class="block text-[10px] text-blue-400 mb-1">المراجعة</span><input type="number" id="score-rev-${id}" max="3" class="w-full bg-slate-900/50 rounded border-slate-700 text-center text-white font-bold text-lg outline-none" placeholder="-"></div>
                <div class="bg-slate-950 rounded-xl border border-slate-800 p-2 text-center"><span class="block text-[10px] text-purple-400 mb-1">التلاوة</span><input type="number" id="score-tilawa-${id}" max="3" class="w-full bg-slate-900/50 rounded border-slate-700 text-center text-white font-bold text-lg outline-none" placeholder="-"></div>
                <div class="bg-slate-950 rounded-xl border border-slate-800 p-2 text-center"><span class="block text-[10px] text-amber-400 mb-1">الواجب</span><input type="number" id="score-hw-${id}" max="3" class="w-full bg-slate-900/50 rounded border-slate-700 text-center text-white font-bold text-lg outline-none" placeholder="-"></div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                <div><label class="block text-[9px] text-slate-400 mb-1">الدرس القادم</label><input type="text" id="next-lesson-${id}" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white placeholder-slate-600" placeholder="..."></div>
                <div><label class="block text-[9px] text-slate-400 mb-1">المراجعة القادمة</label><input type="text" id="next-rev-${id}" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white placeholder-slate-600" placeholder="..."></div>
                <div><label class="block text-[9px] text-slate-400 mb-1">الواجب القادم</label><input type="text" id="next-hw-${id}" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white placeholder-slate-600" placeholder="..."></div>
            </div>
            <div class="mb-3"><label class="block text-[9px] text-slate-400 mb-1">ملاحظات عامة</label><input type="text" id="notes-${id}" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white placeholder-slate-600" placeholder="سلوك الطالب / ملاحظة لولي الأمر..."></div>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-slate-800 mt-2">
            <label class="cursor-pointer group flex items-center gap-2 px-2 py-1 hover:bg-slate-800 rounded-lg select-none relative"><input type="checkbox" id="star-${id}" class="peer opacity-0 absolute w-0 h-0"><span class="text-xl grayscale peer-checked:grayscale-0 transition-all duration-300 transform peer-checked:scale-125">⭐</span><span class="text-xs text-slate-500 peer-checked:text-yellow-400 transition-colors">نجمة تميز</span></label>
            
            <button type="button" onclick="saveStudentData('${id}')" id="btn-save-${id}" ${isRecorded ? "disabled" : ""
    } class="${btnClass} text-xs font-bold px-6 py-2 rounded-xl flex items-center gap-2 active:scale-95 transition-transform">
                <span>${btnText}</span>
                <span id="loading-${id}" class="hidden w-3 h-3 border-2 border-white/50 border-t-transparent rounded-full animate-spin"></span>
            </button>
        </div>
    </div>`;
}

// 🔥 واجهة رصد الطالب النوراني (تصميم PDF المربعات + رصد مزدوج)
function renderQaidaStudentCard(s, isRecorded) {
  const id = s.id;
  const safeName = Utils.escapeHTML(s.fullName);
  const safeParentPhone = s.parentPhone ? Utils.escapeHTML(s.parentPhone) : "";

  // التحقق من صلاحية الاشتراك
  const isExpired = s.subscriptionExpiry ? (new Date() > s.subscriptionExpiry.toDate()) : true;
  const statusColor = isExpired ? 'red' : 'emerald';
  const statusText = isExpired ? '❌ اشتراك منتهي' : '✅ مشترك';

  const btnClass = isRecorded || isExpired
    ? "bg-slate-700 text-slate-400 cursor-not-allowed"
    : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20";

  const btnText = isRecorded ? "تم الرصد ✅" : (isExpired ? "الاشتراك منتهي" : "حفظ البيانات");

  // بناء قائمة الدروس
  let lessonOptions = QAIDA_LESSONS.map((name, idx) => `<option value="${idx + 1}" ${s.currentLevel == idx + 1 ? 'selected' : ''}>${name}</option>`).join('');

  return `
    <div class="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 mb-5 hover:border-emerald-500/30 transition-all group shadow-xl relative overflow-hidden" id="card-${id}">
        <!-- شريط الحالة المالية -->
        <div class="absolute top-0 right-0 left-0 h-1 bg-${statusColor}-500/20">
            <div class="h-full bg-${statusColor}-500 transition-all" style="width: 100%"></div>
        </div>

        <div class="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6 pb-4 border-b border-white/5">
            <div class="w-full lg:w-auto">
                <div class="flex flex-wrap items-center gap-2 sm:gap-3">
                    <h3 class="font-black text-white text-base sm:text-lg">${safeName}</h3>
                    <span class="text-[8px] sm:text-[9px] bg-emerald-500/10 text-emerald-400 px-2 sm:px-2.5 py-1 rounded-full border border-emerald-500/20 font-bold uppercase tracking-widest">القاعدة النورانية</span>
                    <span class="text-[8px] sm:text-[9px] bg-${statusColor}-500/10 text-${statusColor}-400 px-2 py-1 rounded-lg font-bold">${statusText}</span>
                </div>
                <p class="text-[10px] text-slate-500 font-bold mt-1">الكود: ${s.code || '---'}</p>
            </div>
            
            <div class="flex flex-col gap-3 w-full lg:w-auto">
                <!-- Row 1: Communication -->
                <div class="flex items-center gap-2">
                    <button type="button" onclick="sendWhatsApp('${safeParentPhone}', '${safeName}')" class="shrink-0 bg-emerald-600/10 text-emerald-500 hover:bg-emerald-600 hover:text-white w-9 h-9 rounded-xl flex items-center justify-center transition-all">📱</button>
                    <button type="button" onclick="openTeacherChat('${id}', '${safeName}')" class="flex-1 bg-blue-600/10 text-blue-500 hover:bg-blue-600 hover:text-white px-4 py-2 rounded-xl text-[10px] sm:text-[11px] font-black border border-blue-500/20">💬 دردشة</button>
                    <button type="button" onclick="startVideoCall('${id}')" class="flex-1 bg-red-600/10 text-red-500 hover:bg-red-600 hover:text-white px-4 py-2 rounded-xl text-[10px] sm:text-[11px] font-black border border-red-500/20">📹 فيديو</button>
                </div>
                
                <!-- Row 2: Attendance -->
                <div class="flex bg-slate-950 rounded-2xl p-1 border border-white/5 w-full">
                    <label class="flex-1 cursor-pointer"><input type="radio" name="status-${id}" value="present" checked class="peer sr-only" onchange="toggleInputs('${id}', 'present', ${isExpired})"><div class="text-center px-1 py-2 rounded-xl text-[10px] font-black text-slate-500 peer-checked:bg-emerald-600 peer-checked:text-white transition-all">حاضر</div></label>
                    <label class="flex-1 cursor-pointer"><input type="radio" name="status-${id}" value="excused" class="peer sr-only" onchange="toggleInputs('${id}', 'excused', ${isExpired})"><div class="text-center px-1 py-2 rounded-xl text-[10px] font-black text-slate-500 peer-checked:bg-amber-600 peer-checked:text-white transition-all">إذن</div></label>
                    <label class="flex-1 cursor-pointer"><input type="radio" name="status-${id}" value="absent" class="peer sr-only" onchange="toggleInputs('${id}', 'absent', ${isExpired})"><div class="text-center px-1 py-2 rounded-xl text-[10px] font-black text-slate-500 peer-checked:bg-red-600 peer-checked:text-white transition-all">غائب</div></label>
                </div>
            </div>
        </div>

        <div id="inputs-${id}" class="${isExpired ? 'opacity-40 pointer-events-none' : ''}">
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
                <!-- الجزء الخاص بمتابعة الدرس (Grid System) -->
                <div class="space-y-4">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest">📖 الدرس الحالي</label>
                        <select id="qaida-lesson-${id}" onchange="refreshQaidaGrid('${id}')" class="w-full sm:w-auto bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-[11px] font-bold text-emerald-400 outline-none focus:border-emerald-500">
                            ${lessonOptions}
                        </select>
                    </div>
                    
                    <div class="bg-slate-950/50 rounded-[1.5rem] sm:rounded-[2rem] p-4 sm:p-5 border border-white/5">
                        <div class="flex flex-col gap-4 mb-4">
                            <!-- المدى المنجز -->
                            <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-900/30 p-2 rounded-xl border border-white/5">
                                <span class="text-[9px] font-black text-emerald-500 uppercase">تم إنجازه</span>
                                <div class="flex items-center gap-2">
                                    <span class="text-[8px] text-slate-500 font-bold">من</span>
                                    <input type="number" id="qaida-from-${id}" placeholder="1" value="${s.qaidaProgression?.doneFrom || ''}" oninput="syncGridFromInputs('${id}')"
                                           class="w-10 h-7 bg-slate-950 border border-white/10 rounded text-center text-[10px] text-white outline-none focus:border-emerald-500">
                                    <span class="text-[8px] text-slate-500 font-bold">إلى</span>
                                    <input type="number" id="qaida-to-${id}" placeholder="10" value="${s.qaidaProgression?.doneTo || ''}" oninput="syncGridFromInputs('${id}')"
                                           class="w-10 h-7 bg-slate-950 border border-white/10 rounded text-center text-[10px] text-white outline-none focus:border-emerald-500">
                                </div>
                            </div>

                            <!-- المدى القادم -->
                            <div class="flex flex-wrap items-center justify-between gap-3 bg-amber-500/5 p-2 rounded-xl border border-amber-500/10">
                                <span class="text-[9px] font-black text-amber-500 uppercase">الدرس القادم</span>
                                <div class="flex items-center gap-2">
                                    <span class="text-[8px] text-amber-500/60 font-bold">من</span>
                                    <input type="number" id="qaida-next-from-${id}" placeholder="11" value="${s.qaidaProgression?.nextFrom || ''}" oninput="syncGridFromInputs('${id}')"
                                           class="w-10 h-7 bg-slate-950 border border-amber-500/30 rounded text-center text-[10px] text-amber-500 outline-none focus:border-amber-500">
                                    <span class="text-[8px] text-amber-500/60 font-bold">إلى</span>
                                    <input type="number" id="qaida-next-to-${id}" placeholder="15" value="${s.qaidaProgression?.nextTo || ''}" oninput="syncGridFromInputs('${id}')"
                                           class="w-10 h-7 bg-slate-950 border border-amber-500/30 rounded text-center text-[10px] text-amber-500 outline-none focus:border-amber-500">
                                </div>
                            </div>
                        </div>
                        
                        <div class="flex items-center justify-between mb-4 gap-2 opacity-50">
                            <span class="text-[9px] font-black text-slate-500 uppercase">معاينة الشبكة</span>
                            <div class="flex gap-3">
                                <span class="flex items-center gap-1 text-[8px] text-emerald-500 font-bold"><div class="w-2 h-2 bg-emerald-500 rounded-sm"></div> تم</span>
                                <span class="flex items-center gap-1 text-[8px] text-amber-500 font-bold"><div class="w-2 h-2 bg-amber-500 rounded-sm"></div> القادم</span>
                            </div>
                        </div>
                        
                        <!-- شبكة المربعات تفاعلية (متجاوبة - يتم تحديثها ديناميكياً) -->
                        <div id="qaida-grid-${id}" class="grid grid-cols-5 sm:grid-cols-10 gap-2">
                            ${generateDynamicGridHtml(id, s.currentLevel || 1, (s.qaidaProgression || {}))}
                        </div>
                    </div>
                </div>

                <!-- الجزء الخاص بالرصد المزدوج (Scoring) -->
                <div class="flex flex-col justify-between gap-4">
                    <div class="bg-gradient-to-br from-emerald-500/5 to-transparent rounded-[1.5rem] sm:rounded-[2rem] p-5 sm:p-6 border border-emerald-500/10 space-y-6">
                        <h4 class="text-xs font-black text-emerald-400 tracking-widest uppercase text-center sm:text-right">🎯 تقييم الأداء (من 12)</h4>
                        
                        <div class="grid grid-cols-2 gap-4 text-center">
                            <div class="space-y-2">
                                <label class="block text-[9px] font-black text-slate-500 uppercase">الدرس (6)</label>
                                <input type="number" id="qaida-score1-${id}" max="6" min="0" placeholder="0" oninput="if(this.value > 6) this.value = 6;"
                                       class="w-full h-12 sm:h-14 bg-slate-950 rounded-2xl border border-white/5 text-center text-xl font-black text-white focus:border-emerald-500 transition-all outline-none">
                            </div>
                            <div class="space-y-2">
                                <label class="block text-[9px] font-black text-slate-500 uppercase">المراجعة (6)</label>
                                <input type="number" id="qaida-score2-${id}" max="6" min="0" placeholder="0" oninput="if(this.value > 6) this.value = 6;"
                                       class="w-full h-12 sm:h-14 bg-slate-950 rounded-2xl border border-white/5 text-center text-xl font-black text-white focus:border-emerald-500 transition-all outline-none">
                            </div>
                        </div>

                        <div class="pt-4 space-y-2 text-center sm:text-right">
                            <label class="block text-[9px] font-black text-slate-500 uppercase">ملاحظات الدرس</label>
                            <input type="text" id="qaida-notes-${id}" placeholder="أداء الطالب اليوم..."
                                   class="w-full h-11 sm:h-12 bg-slate-950 rounded-xl px-4 text-xs font-bold text-white border border-white/5">
                        </div>
                    </div>

                    <div class="flex flex-col sm:flex-row items-center justify-between bg-slate-950/50 p-4 rounded-2xl border border-white/5 gap-4">
                         <label class="cursor-pointer group flex items-center gap-3 px-3 py-1 hover:bg-slate-800 rounded-xl select-none relative">
                            <input type="checkbox" id="star-${id}" class="peer opacity-0 absolute w-0 h-0">
                            <span class="text-2xl grayscale peer-checked:grayscale-0 transition-all duration-300 transform peer-checked:scale-125">⭐</span>
                            <span class="text-[10px] font-black text-slate-500 peer-checked:text-amber-400 transition-colors uppercase tracking-widest">تميز</span>
                        </label>
                        
                        <button type="button" onclick="saveQaidaData('${id}')" id="btn-save-${id}" ${isRecorded || isExpired ? "disabled" : ""} 
                                class="${btnClass} w-full sm:min-w-[160px] h-12 rounded-2xl font-black text-xs flex items-center justify-center gap-3 active:scale-95 transition-all">
                            <span>${btnText}</span>
                            <span id="loading-${id}" class="hidden w-4 h-4 border-2 border-white/40 border-t-transparent rounded-full animate-spin"></span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>`;
}

window.toggleInputs = (id, status, isExpired = false) => {
  const div = document.getElementById(`inputs-${id}`);
  if (!div) return;
  if (status === "absent" || status === "excused" || isExpired) {
    div.classList.add("opacity-40", "pointer-events-none", "grayscale");
  } else {
    div.classList.remove("opacity-40", "pointer-events-none", "grayscale");
  }
};

window.saveStudentData = async (studentId, showNotification = true) => {
  if (!currentHalaqaId) return;

  const student = currentStudentsList.find(s => s.id === studentId);
  if (student) {
    const isQaida = student.courseType === 'qaida' || (student.halaqaName && (student.halaqaName.includes('نورانية') || student.halaqaName.includes('تأسيس')));
    if (isQaida) return await saveQaidaData(studentId, showNotification);
  }

  // التحقق من صلاحية اليوم
  if (typeof isAllowedDay === "function" && !isAllowedDay()) {
    return ui.toast("عذراً", "الرصد غير متاح اليوم 📅", "error");
  }

  // 1. تعريف دالة الحفظ (لإعادة استخدامها)
  const executeSave = async () => {
    const loadingEl = document.getElementById(`loading-${studentId}`);
    if (loadingEl) loadingEl.classList.remove("hidden");

    try {
      // تجميع البيانات
      const radios = document.getElementsByName(`status-${studentId}`);
      let status = "present";
      for (const r of radios) if (r.checked) status = r.value;

      // منطق الاستئذان المكرر
      if (status === "excused") {
        const history = await DataService.getStudentHistory(studentId);
        const currentMonth = Utils.getLocalDate().substring(0, 7);
        const excuseCount = history.filter(
          (h) =>
            h.attendance.status === "excused" &&
            h.attendance.date.startsWith(currentMonth)
        ).length;

        if (excuseCount >= 2) {
          ui.toast(
            "تنبيه",
            `⚠️ استنفذ الطالب رصيد الاستئذان (مرتين).\nسيتم تسجيله "غائب".`,
            "warning"
          );
          status = "absent";

          // تحديث الواجهة لتكون غائب
          const absentRadio = document.querySelector(
            `input[name="status-${studentId}"][value="absent"]`
          );
          if (absentRadio) absentRadio.checked = true;
          if (typeof toggleInputs === "function")
            toggleInputs(studentId, "absent");
        }
      }

      const getVal = (eid) => {
        let v = parseFloat(document.getElementById(eid).value);
        return isNaN(v) ? 0 : v > 3 ? 3 : v;
      };

      const data = {
        scores: {
          lesson: getVal(`score-lesson-${studentId}`),
          revision: getVal(`score-rev-${studentId}`),
          tilawa: getVal(`score-tilawa-${studentId}`),
          homework: getVal(`score-hw-${studentId}`),
        },
        texts: {
          nextLesson: document
            .getElementById(`next-lesson-${studentId}`)
            .value.trim(),
          nextRevision: document
            .getElementById(`next-rev-${studentId}`)
            .value.trim(),
          nextHomework: document
            .getElementById(`next-hw-${studentId}`)
            .value.trim(),
          notes: document.getElementById(`notes-${studentId}`).value.trim(),
        },
        hasStar: document.getElementById(`star-${studentId}`).checked,
      };

      // الحفظ في قاعدة البيانات
      await DataService.saveDailyProgress(
        studentId,
        currentHalaqaId,
        status,
        data
      );

      // تحديث الحالة المحلية
      recordedStudents.add(studentId);

      // تحديث شكل الزر
      const btn = document.getElementById(`btn-save-${studentId}`);
      if (btn) {
        btn.innerHTML = "تم الرصد ✅";
        btn.className =
          "bg-slate-700 text-slate-400 cursor-not-allowed text-xs font-bold px-6 py-2 rounded-xl flex items-center gap-2";
      }

      if (showNotification)
        ui.toast("تم بنجاح", "تم حفظ بيانات الطالب ✅", "success");
    } catch (e) {
      console.error(e);
      if (showNotification) ui.toast("خطأ", "حدث مشكلة أثناء الحفظ", "error");
    } finally {
      if (loadingEl) loadingEl.classList.add("hidden");
    }
  };

  // 2. منطق التحقق من التكرار (Flow Logic)
  if (recordedStudents.has(studentId)) {
    // أ) الطالب مرصود -> نطلب تأكيد
    ui.confirm(
      "تعديل الرصد ✏️",
      "تم رصد درجة لهذا الطالب اليوم بالفعل. هل تريد تعديل الدرجة الحالية؟",
      () => {
        executeSave(); // تنفيذ الحفظ فقط عند الموافقة
      },
      null,
      "✏️"
    );
  } else {
    // ب) الطالب غير مرصود -> حفظ مباشر
    await executeSave();
  }
};

// ================================================================
// 🔥 وظائف برنامج القاعدة النورانية (Qaida Noorania Functions)
// ================================================================

// 1. تبديل حالة المربع في الشبكة
window.toggleQaidaBox = (studentId, index) => {
  if (!qaidaGrids[studentId]) qaidaGrids[studentId] = {};
  const currentState = qaidaGrids[studentId][index] || 'none';
  const box = document.getElementById(`qbox-${studentId}-${index}`);

  let newState = 'none';
  if (currentState === 'none') newState = 'done';
  else if (currentState === 'done') newState = 'next';
  else newState = 'none';

  qaidaGrids[studentId][index] = newState;

  // تحديث الشكل
  box.classList.remove('bg-emerald-600', 'text-white', 'bg-amber-500', 'text-slate-900', 'bg-slate-900', 'text-slate-700', 'border-emerald-500');

  if (newState === 'done') {
    box.classList.add('bg-emerald-600', 'text-white', 'border-emerald-500');
  } else if (newState === 'next') {
    box.classList.add('bg-amber-500', 'text-slate-900');
  }
};

// 1.1 توليد HTML للشبكة الديناميكية
// 1.1 توليد HTML للشبكة الديناميكية (باستخدام QaidaService)
function generateDynamicGridHtml(studentId, lessonNum, savedProgression = {}) {
  const lessonData = QAIDA_BOOK_DATA[lessonNum];
  const itemsCount = lessonData ? lessonData.content.length : 30;

  // استخدام الخدمة لحساب الألوان
  const calculatedColors = QaidaService.calculateGridColors(savedProgression, lessonNum);

  return Array.from({ length: itemsCount }).map((_, i) => {
    // دمج الحالة المحفوظة مع الحالة المؤقتة (إذا وجد)
    // لكن الأفضل الاعتماد على الحالة المحسوبة من الخدمة للاتساق
    const index = i + 1;
    const computedState = calculatedColors[index] || 'none';

    // التجاوز اليدوي من qaidaGrids (تفاعل المعلم اللحظي)
    const manualState = (qaidaGrids[studentId] && qaidaGrids[studentId][index]);
    const finalState = manualState || computedState;

    if (!qaidaGrids[studentId]) qaidaGrids[studentId] = {};
    qaidaGrids[studentId][index] = finalState;

    let bgClass = 'bg-slate-900 text-slate-700';
    if (finalState === 'done') bgClass = 'bg-emerald-600 text-white border-emerald-500';
    else if (finalState === 'next') bgClass = 'bg-amber-500 text-slate-900';

    return `
            <div onclick="toggleQaidaBox('${studentId}', ${index})" id="qbox-${studentId}-${index}" 
                 class="aspect-square ${bgClass} border border-white/5 rounded-lg flex items-center justify-center text-[13px] sm:text-[15px] font-black cursor-pointer hover:border-emerald-500/50 transition-all select-none shadow-inner">
                ${index}
            </div>
        `;
  }).join('');
}

// 1.2 تحديث الشبكة عند تغيير الدرس
window.refreshQaidaGrid = (studentId) => {
  const lessonNum = parseInt(document.getElementById(`qaida-lesson-${studentId}`).value);
  const container = document.getElementById(`qaida-grid-${studentId}`);
  if (!container) return;

  // إعادة ضبط التقدّم في الذاكرة للدرس الجديد لو رغب المعلم بذلك؟ 
  // حالياً سنبقي التقدّم القديم لو كان الطالب قد تم حفظ بياناته اليوم
  qaidaGrids[studentId] = {};

  container.innerHTML = generateDynamicGridHtml(studentId, lessonNum);
};

// 1.5 مزامنة الشبكة من المدخلات الرقمية
window.syncGridFromInputs = (studentId) => {
  const from = parseInt(document.getElementById(`qaida-from-${studentId}`).value) || 0;
  const to = parseInt(document.getElementById(`qaida-to-${studentId}`).value) || 0;
  const nextFrom = parseInt(document.getElementById(`qaida-next-from-${studentId}`).value) || 0;
  const nextTo = parseInt(document.getElementById(`qaida-next-to-${studentId}`).value) || 0;

  const lessonNum = parseInt(document.getElementById(`qaida-lesson-${studentId}`).value);
  const lessonData = QAIDA_BOOK_DATA[lessonNum];
  const itemsCount = lessonData ? lessonData.content.length : 30;

  if (!qaidaGrids[studentId]) qaidaGrids[studentId] = {};

  // تصفير الشبكة أولاً
  for (let i = 0; i < itemsCount; i++) {
    qaidaGrids[studentId][i] = 'none';

    // تطبيق "تم" على المدى المحدد
    if (from > 0 && to > 0 && (i + 1) >= from && (i + 1) <= to) {
      qaidaGrids[studentId][i] = 'done';
    }

    // تطبيق "القادم" على المدى المحدد
    if (nextFrom > 0 && nextTo > 0 && (i + 1) >= nextFrom && (i + 1) <= nextTo) {
      if (qaidaGrids[studentId][i] !== 'done') {
        qaidaGrids[studentId][i] = 'next';
      }
    }

    // تحديث الشكل بصرياً
    const box = document.getElementById(`qbox-${studentId}-${i}`);
    if (!box) continue;

    box.classList.remove('bg-emerald-600', 'text-white', 'bg-amber-500', 'text-slate-900', 'bg-slate-900', 'text-slate-700', 'border-emerald-500');

    const state = qaidaGrids[studentId][i];
    if (state === 'done') {
      box.classList.add('bg-emerald-600', 'text-white', 'border-emerald-500');
    } else if (state === 'next') {
      box.classList.add('bg-amber-500', 'text-slate-900');
    } else {
      box.classList.add('bg-slate-900', 'text-slate-700');
    }
  }
};

// 2. حفظ بيانات الطالب النوراني
window.saveQaidaData = async (studentId, showNotification = true) => {
  const loadingEl = document.getElementById(`loading-${studentId}`);
  if (loadingEl) loadingEl.classList.remove("hidden");

  try {
    const radios = document.getElementsByName(`status-${studentId}`);
    let status = "present";
    for (const r of radios) if (r.checked) status = r.value;

    let score1 = parseFloat(document.getElementById(`qaida-score1-${studentId}`).value) || 0;
    let score2 = parseFloat(document.getElementById(`qaida-score2-${studentId}`).value) || 0;

    // 🔥 تقييد الدرجات بـ 6 كحد أقصى
    if (score1 > 6) score1 = 6;
    if (score2 > 6) score2 = 6;
    const lessonNum = document.getElementById(`qaida-lesson-${studentId}`).value;
    const notes = document.getElementById(`qaida-notes-${studentId}`).value.trim();
    const hasStar = document.getElementById(`star-${studentId}`).checked;

    // تجهيز بيانات الشبكة المحفوظة لهذا الطالب
    // تجميع البيانات للخدمة
    const inputData = {
      lessonNum,
      scores: { total: score1 + score2, input1: score1, input2: score2 },
      texts: { notes: notes, lessonName: QAIDA_LESSONS[lessonNum - 1] },
      status: status,
      hasStar: hasStar,
      gridState: gridState,
      // بيانات النطاقات
      fromVal: document.getElementById(`qaida-from-${studentId}`).value,
      toVal: document.getElementById(`qaida-to-${studentId}`).value,
      nextFromVal: document.getElementById(`qaida-next-from-${studentId}`).value,
      nextToVal: document.getElementById(`qaida-next-to-${studentId}`).value
    };

    // استخدام الخدمة للحفظ (الأمن والنظيف)
    await QaidaService.saveDailyProgress(studentId, currentHalaqaId, inputData);

    // تحديث الواجهة
    recordedStudents.add(studentId);
    const btn = document.getElementById(`btn-save-${studentId}`);
    if (btn) {
      btn.innerHTML = "تم الرصد ✅";
      btn.className = "bg-slate-700 text-slate-400 cursor-not-allowed text-xs font-bold px-6 py-2 rounded-xl flex items-center gap-2";
      btn.disabled = true;
    }

    if (showNotification) ui.toast("تم بنجاح", "تم حفظ رصد الطالب النوراني ✅", "success");
  } catch (e) {
    console.error("Save Qaida Error:", e);
    if (showNotification) ui.toast("خطأ", "فشل في حفظ البيانات", "error");
  } finally {
    if (loadingEl) loadingEl.classList.add("hidden");
  }
};

window.sendWhatsApp = (phone, name) => {
  if (!phone) return ui.toast("لا يوجد رقم مسجل", "error");
  let p = phone.replace(/\D/g, "");
  if (p.startsWith("0")) p = "20" + p.substring(1);
  const msg = `السلام عليكم ولي أمر الطالب (${name}).\nنرجو المتابعة عبر المنصة.\nشكراً لتعاونكم.`;
  window.open(`https://wa.me/${p}?text=${encodeURIComponent(msg)}`, "_blank");
};

// باقي الدوال (التحضير السريع، التنويه، الباركود...) كما هي بدون تغيير جوهري
window.openQuickAttendance = () => {
  if (!isAllowedDay()) return ui.toast("الرصد غير متاح اليوم", "error");
  if (!currentStudentsList.length) return ui.toast("لا يوجد طلاب", "error");
  const modal = document.getElementById("quick-attendance-modal");
  const list = document.getElementById("quick-attendance-list");
  list.innerHTML = "";
  currentStudentsList.forEach((s) => {
    // إذا تم تحضيره مسبقاً لا نظهره في القائمة السريعة لتجنب اللخبطة
    if (recordedStudents.has(s.id)) return;
    const safeName = Utils.escapeHTML(s.fullName);

    list.innerHTML += `<label class="flex items-center justify-between bg-slate-800 p-3 rounded-xl border border-slate-700 cursor-pointer hover:bg-slate-700 transition-colors mb-2"><span class="text-sm font-bold text-slate-200">${safeName}</span><div class="flex items-center gap-2"><span class="text-[10px] text-slate-400">علم عليه لو غائب</span><input type="checkbox" class="w-5 h-5 rounded bg-slate-900 border-slate-500 text-red-500 focus:ring-0 quick-absent-check" value="${s.id}"></div></label>`;
  });

  if (list.innerHTML === "")
    list.innerHTML =
      '<div class="text-center text-slate-500 py-4">تم تحضير جميع الطلاب بالفعل</div>';

  modal.classList.remove("hidden");
};

window.applyQuickAttendance = () => {
  const checkboxes = document.querySelectorAll(".quick-absent-check");
  let absentCount = 0;
  checkboxes.forEach((chk) => {
    const sid = chk.value;
    const status = chk.checked ? "absent" : "present";
    const radio = document.querySelector(
      `input[name="status-${sid}"][value="${status}"]`
    );
    if (radio) {
      radio.checked = true;
      toggleInputs(sid, status);
    }
    if (chk.checked) absentCount++;
  });
  document.getElementById("quick-attendance-modal").classList.add("hidden");
  ui.toast(`تم التحديث. اضغط حفظ الكل للتأكيد.`, "info");
};

window.saveAllStudents = async () => {
  // 1. التحقق من الشروط الأولية
  if (typeof isAllowedDay === "function" && !isAllowedDay()) {
    return ui.toast("عذراً", "الرصد غير متاح في هذا اليوم 📅", "error");
  }

  if (!currentStudentsList || !currentStudentsList.length) return;

  // 2. فلترة الطلاب غير المرصودين
  const pendingStudents = currentStudentsList.filter(
    (s) => !recordedStudents.has(s.id)
  );

  if (pendingStudents.length === 0) {
    return ui.toast(
      "تنبيه",
      "تم تحضير جميع الطلاب في القائمة مسبقاً ✅",
      "info"
    );
  }

  // 3. طلب التأكيد (بالنظام الجديد)
  ui.confirm(
    "حفظ جماعي 💾",
    `سيتم حفظ درجات ${pendingStudents.length} طالب دفعة واحدة. هل أنت متأكد؟`,
    async () => {
      // --- كود التنفيذ (داخل الـ Callback) ---
      const spinner = document.getElementById("bulk-save-spinner");
      if (spinner) spinner.classList.remove("hidden");

      try {
        // 🔥 التصحيح الجوهري: استخدام allSettled بدلاً من all
        // لضمان استمرار العملية حتى لو فشل طالب واحد
        const results = await Promise.allSettled(
          pendingStudents.map((s) => saveStudentData(s.id, false))
        );

        // تحليل النتائج لمعرفة الناجح والفاشل
        const failedCount = results.filter(
          (r) => r.status === "rejected"
        ).length;
        const successCount = results.filter(
          (r) => r.status === "fulfilled"
        ).length;

        if (failedCount === 0) {
          // الحالة المثالية: الكل نجح
          ui.toast("تم بنجاح", "✅ تم حفظ المجموعة كاملة بنجاح!", "success");
        } else if (successCount === 0) {
          // فشل كامل
          ui.toast("خطأ", "❌ فشل حفظ جميع الطلاب، تحقق من الاتصال", "error");
        } else {
          // نجاح جزئي (الأخطر والأهم معالجته)
          ui.toast(
            "تم جزئياً",
            `⚠️ تم حفظ ${successCount} طالب، وفشل ${failedCount}.`,
            "warning"
          );
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "حدث مشكلة غير متوقعة أثناء الحفظ الجماعي", "error");
      } finally {
        if (spinner) spinner.classList.add("hidden");
      }
    },
    null,
    "💾" // أيقونة الحفظ
  );
};
window.submitAnnouncement = async () => {
  const textVal = document.getElementById("tool-ann-text").value;
  if (!currentHalaqaId) return ui.toast("اختر الحلقة أولاً", "error");
  if (!textVal) return ui.toast("أكتب نص التنويه", "error");
  try {
    await DataService.addAnnouncement({
      halaqaId: currentHalaqaId,
      teacherName: document.getElementById("teacher-welcome-name").textContent,
      text: textVal,
      date: Utils.getLocalDate(),
      createdAt: new Date(),
    });
    ui.toast("تم الإرسال بنجاح", "success");
    document.getElementById("tool-ann-text").value = "";
  } catch (e) {
    ui.toast("خطأ", "error");
  }
};

async function loadGeneralAnnouncement() {
  const data = await ReportService.getGeneralAnnouncement();
  if (data && data.isVisible && data.message) {
    const container = document.getElementById("general-announcement-container");
    const box = document.getElementById("general-announcement-box");
    const text = document.getElementById("general-announcement-text");
    if (container && text) {
      container.classList.remove("hidden");
      text.textContent = data.message;
      box.className = `rounded-2xl p-4 border flex items-start sm:items-center gap-4 shadow-lg relative overflow-hidden ${data.type || "bg-blue-900/50 border-blue-500"
        }`;
    }
  }
}

window.openQRScanner = () => {
  if (!isAllowedDay()) return ui.toast("الرصد غير متاح اليوم", "error");
  document.getElementById("qr-scanner-modal").classList.remove("hidden");
  html5QrcodeScanner = new Html5Qrcode("qr-reader");
  html5QrcodeScanner.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: 250 },
    onScanSuccess,
    (e) => { }
  );
};

window.closeQRScanner = () => {
  document.getElementById("qr-scanner-modal").classList.add("hidden");
  if (html5QrcodeScanner)
    html5QrcodeScanner.stop().then(() => html5QrcodeScanner.clear());
};

// دالة معالجة نجاح المسح الضوئي (معدلة لتعمل بدون تحديد حلقة مسبقاً)
async function onScanSuccess(decodedText, decodedResult) {
  // 1. إيقاف الماسح مؤقتاً لتجنب التكرار
  if (html5QrcodeScanner) {
    try {
      await html5QrcodeScanner.clear();
    } catch (e) { }
  }

  const scannedId = decodedText.trim();

  // 2. البحث عن الطالب في قائمة طلاب المعلم (كل الحلقات)
  // نفترض أن myStudents يحتوي على كل طلاب المعلم الذين تم تحميلهم عند البدء
  const student = currentStudentsList.find(
    (s) => s.id === scannedId || s.code === scannedId
  );

  if (student) {
    // ✅ الحالة الأولى: الطالب تابع لهذا المعلم

    scannedStudentId = student.id;
    document.getElementById("scan-student-name").textContent = student.fullName;
    document.getElementById("scan-result-modal").classList.remove("hidden");
    closeScanResult(false); // تجهيز المودال

    ui.toast(
      "تم التعرف على الطالب",
      `تم تحديد الطالب: ${student.fullName} ✅`,
      "success"
    );
  } else {
    // ❌ الحالة الثانية: الطالب غير موجود في قوائم هذا المعلم
    ui.toast("تنبيه", "هذا الطالب غير مسجل في الحلقة الحالية! 🚫", "error");

    // إعادة تشغيل الماسح بعد قليل (اختياري)
    setTimeout(() => openQRScanner(), 2000);
  }
}

window.closeScanResult = (hide = true) => {
  if (hide)
    document.getElementById("scan-result-modal").classList.add("hidden");
  document
    .querySelectorAll("#scan-result-modal input")
    .forEach((i) =>
      i.type === "checkbox" ? (i.checked = false) : (i.value = "")
    );
  document.getElementById("scan-notes").value = "";
};

window.confirmScanSave = async () => {
  if (!scannedStudentId) return;

  // 1. تجهيز دالة الحفظ (لإعادة استخدامها في الحالتين)
  const executeSave = async () => {
    // جلب البيانات من المودال
    const getModalVal = (id) => {
      let v = parseFloat(document.getElementById(id).value);
      return isNaN(v) ? 0 : v;
    };

    const data = {
      scores: {
        lesson: getModalVal("scan-lesson"),
        revision: getModalVal("scan-rev"),
        tilawa: getModalVal("scan-tilawa"),
        homework: getModalVal("scan-hw"),
      },
      texts: {
        nextLesson: document.getElementById("scan-next-lesson").value.trim(),
        nextRevision: document.getElementById("scan-next-rev").value.trim(),
        nextHomework: document.getElementById("scan-next-hw").value.trim(),
        notes: document.getElementById("scan-notes").value.trim(),
      },
      hasStar: document.getElementById("scan-star").checked,
    };

    try {
      // إرسال البيانات
      await DataService.saveDailyProgress(
        scannedStudentId,
        currentHalaqaId,
        "present",
        data
      );

      // تحديث الحالة المحلية
      recordedStudents.add(scannedStudentId);
      ui.toast("تم الحفظ", "تم رصد الدرجات بنجاح ✅", "success");

      // تحديث زر الكارت في الواجهة الخلفية
      const btn = document.getElementById(`btn-save-${scannedStudentId}`);
      if (btn) {
        btn.innerHTML = "تم الرصد ✅";
        btn.className =
          "bg-slate-700 text-slate-400 cursor-not-allowed text-xs font-bold px-6 py-2 rounded-xl flex items-center gap-2";
      }

      // إغلاق المودال
      document.getElementById("scan-result-modal").classList.add("hidden");
    } catch (e) {
      console.error(e);
      ui.toast("خطأ", "حدث مشكلة أثناء الحفظ", "error");
    }
  };

  // 2. منطق التحقق (Logic Flow)
  if (recordedStudents.has(scannedStudentId)) {
    // أ) الطالب مرصود سابقاً -> نطلب تأكيد التعديل
    ui.confirm(
      "تعديل الدرجة ✏️",
      "تم رصد درجة لهذا الطالب اليوم بالفعل. هل تريد تعديل البيانات السابقة واعتماد الدرجة الجديدة؟",
      () => {
        executeSave(); // تنفيذ الحفظ عند الضغط على نعم
      },
      null,
      "✏️"
    );
  } else {
    // ب) الطالب غير مرصود -> نحفظ فوراً
    await executeSave();
  }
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

  // 1. التحقق من الطول
  if (newPass.length < 6) {
    return ui.toast(
      "تنبيه",
      "كلمة المرور قصيرة جداً (6 أحرف على الأقل)",
      "warning"
    );
  }

  // 2. استخدام ui.confirm بالطريقة الصحيحة (Callback)
  ui.confirm(
    "تغيير كلمة المرور 🔐",
    "هل أنت متأكد من رغبتك في تغيير كلمة المرور الحالية؟",
    async () => {
      // --- هذا الكود ينفذ فقط عند الضغط على نعم ---
      try {
        await AuthService.changePassword(newPass);

        ui.toast("تم بنجاح", "تم تغيير كلمة المرور بنجاح ✅", "success");
        closePasswordModal();

        // تنظيف الحقل
        document.getElementById("new-password-input").value = "";
      } catch (error) {
        console.error(error);
        if (error.code === "auth/requires-recent-login") {
          ui.toast(
            "إجراء أمني",
            "يجب تسجيل الخروج والدخول مرة أخرى لتأكيد هويتك أولاً",
            "error"
          );
        } else {
          ui.toast("خطأ", "حدث خطأ غير متوقع، حاول مرة أخرى", "error");
        }
      }
    },
    null, // دالة الإلغاء
    "🔐" // الأيقونة
  );
};

window.submitCertificate = async () => {
  const sId = document.getElementById("tool-cert-student").value;
  const title = document.getElementById("tool-cert-title").value;
  if (!sId || !title) return ui.toast("أكمل البيانات", "error");
  try {
    await DataService.addCertificate({ studentId: sId, title });
    ui.toast("تم", "success");
  } catch (e) { }
};
window.submitExam = async () => {
  const sId = document.getElementById("tool-exam-student").value;
  const type = document.getElementById("tool-exam-type").value;
  let score = parseFloat(document.getElementById("tool-exam-score").value) || 0;

  // 🔥 تقييد درجة الاختبار بـ 50 كحد أقصى
  if (score > 50) score = 50;
  const title = document.getElementById("tool-exam-title").value;
  if (!sId || !score || !title) return ui.toast("أكمل البيانات", "error");
  const mk = Utils.getLocalDate().substring(0, 7);
  const ex = await DataService.checkExamExists(sId, type, mk);
  if (ex) return ui.toast("مرصود مسبقاً", "error");
  try {
    await DataService.addExam({ studentId: sId, type, score, title });
    ui.toast("تم", "success");
  } catch (e) { }
};

// دالة التقرير (نفس القديمة)
window.openStudentReport = async (studentId, name) => {
  const modal = document.getElementById("student-report-modal");
  const content = document.getElementById("student-report-content");
  document.querySelector(
    "#student-report-modal h3"
  ).textContent = `📊 تقرير: ${name}`;
  modal.classList.remove("hidden");
  content.innerHTML =
    '<div class="flex flex-col items-center py-10 space-y-4"><div class="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div><p class="text-slate-400">جاري التحليل...</p></div>';
  try {
    const [attSnap, progSnap, examSnap, rewardsSnap, sDoc] = await Promise.all([
      db.collection("attendance").where("studentId", "==", studentId).get(),
      db.collection("progress").where("studentId", "==", studentId).get(),
      db
        .collection("exams")
        .where("studentId", "==", studentId)
        .orderBy("createdAt", "desc")
        .get(),
      db
        .collection("redemptions")
        .where("studentId", "==", studentId)
        .where("status", "==", "approved")
        .orderBy("processedAt", "desc")
        .get(),
      db.collection("students").doc(studentId).get(),
    ]);
    // ... (نفس منطق التقرير السابق لعدم الإطالة) ...
    const sData = sDoc.data();
    const atts = attSnap.docs
      .map((d) => d.data())
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const pMap = {};
    progSnap.forEach((d) => (pMap[d.data().date] = d.data()));

    let historyHtml = '<div class="space-y-2">';
    atts.forEach((a) => {
      const p = pMap[a.date] || {};
      const isP = a.status === "present";
      historyHtml += `<div class="bg-slate-950 border border-slate-800 p-2 rounded flex justify-between text-xs"><span class="text-slate-400">${a.date
        }</span><span class="${isP ? "text-emerald-400" : "text-red-400"
        } font-bold">${isP ? "حاضر (" + (p.lessonScore || 0) + ")" : "غائب"
        }</span></div>`;
    });
    historyHtml += "</div>";

    content.innerHTML = `<div class="p-2 space-y-4">
            <div class="grid grid-cols-2 gap-2 text-center"><div class="bg-slate-800 p-2 rounded border border-slate-700"><span class="block text-xs text-slate-400">النجوم</span><span class="text-lg font-bold text-yellow-400">${sData.stars || 0
      }</span></div><div class="bg-slate-800 p-2 rounded border border-slate-700"><span class="block text-xs text-slate-400">الجوائز</span><span class="text-lg font-bold text-blue-400">${rewardsSnap.size
      }</span></div></div>
            <div class="bg-slate-900 border border-slate-800 p-3 rounded-xl"><h4 class="text-xs font-bold text-slate-300 mb-2">السجل:</h4>${historyHtml}</div>
        </div>`;
  } catch (e) {
    content.innerHTML = '<div class="text-center text-red-500">خطأ</div>';
  }
};
window.closeReportModal = () =>
  document.getElementById("student-report-modal").classList.add("hidden");

// الفيديو والدردشة (نفس المنطق السابق مع إضافة التحديثات الأخيرة)
window.startVideoCall = (studentId) => {
  // استخدام ui.confirm مع Callback
  ui.confirm(
    "بدء مكالمة فيديو 📹",
    "هل تريد بدء اجتماع فيديو مباشر مع هذا الطالب؟ سيصل إشعار للطالب بالانضمام.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        const roomName = `DarBW_${Date.now()}_${Math.floor(
          Math.random() * 1000
        )}`;

        // جلب اسم المعلم (تأكد من وجود العنصر في الصفحة)
        const teacherNameEl = document.getElementById("teacher-welcome-name");
        const teacherName = teacherNameEl
          ? teacherNameEl.textContent
          : "المعلم";

        ui.toast("جاري الاتصال...", "تم إرسال طلب المكالمة للطالب 📞", "info");

        // إرسال إشارة المكالمة عبر الفايربيس (ليظهر تنبيه عند الطالب)
        await DataService.signalCall(
          auth.currentUser.uid,
          studentId,
          "video",
          teacherName,
          roomName
        );

        // فتح نافذة الاجتماع للمعلم فوراً
        openJitsiMeeting(roomName, teacherName);
      } catch (e) {
        console.error(e);
        ui.toast("فشل الاتصال", "حدث خطأ أثناء بدء المكالمة", "error");
      }
    },
    null,
    "📹" // أيقونة الفيديو
  );
};

function openJitsiMeeting(roomName, displayName) {
  document.getElementById("meeting-modal").classList.remove("hidden");
  const domain = "meet.guifi.net";
  const options = {
    roomName: roomName,
    width: "100%",
    height: "100%",
    parentNode: document.querySelector("#meeting-container"),
    userInfo: { displayName: displayName },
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
  };
  window.jitsiApi = new JitsiMeetExternalAPI(domain, options);
  window.jitsiApi.addEventListeners({
    videoConferenceLeft: () => window.endVideoCall(),
  });
}
window.endVideoCall = async () => {
  if (window.jitsiApi) window.jitsiApi.dispose();
  document.getElementById("meeting-modal").classList.add("hidden");
};
// 🔥 النسخة المصححة (تحافظ على الاسم وزر الإغلاق)
window.openTeacherChat = async (studentId, studentName) => {
  const widget = document.getElementById("chat-widget");
  const header = document.getElementById("chat-header-name");
  const messagesArea = document.getElementById("chat-messages-area");
  const currentUser = auth.currentUser;

  if (!currentUser) return;

  // 1. إظهار النافذة وتحديث الاسم + حالة الاتصال 🔥
  widget.classList.remove("hidden");

  // نستخدم innerHTML بدلاً من textContent لإضافة سطر الحالة
  header.innerHTML = `
    <div class="flex flex-col">
        <span>${studentName}</span>
        <span id="chat-user-status" class="text-[9px] text-slate-400 font-normal">جاري الاتصال...</span>
    </div>
  `;

  messagesArea.innerHTML =
    '<div class="text-center text-xs text-slate-500 mt-4">جاري التحميل...</div>';

  const badge = document.getElementById(`msg-badge-${studentId}`);
  if (badge) badge.classList.add("hidden");

  let lastMessages = [];
  let isStudentOnline = false;

  // 🔥 مراقبة حالة الطالب (أونلاين/أوفلاين)
  if (statusListener) statusListener();
  statusListener = ChatService.listenToUserStatus(studentId, (isOnline) => {
    isStudentOnline = isOnline;
    const statusEl = document.getElementById("chat-user-status");
    if (statusEl) {
      statusEl.innerHTML = isOnline ? '<span class="text-emerald-400">● متصل الآن</span>' : "غير متصل";
    }
    if (lastMessages.length > 0) renderMessages(lastMessages);
  });

  const renderMessages = (messages) => {
    messagesArea.innerHTML = "";
    if (messages.length === 0)
      messagesArea.innerHTML = '<div class="text-center text-xs text-slate-500 mt-10 opacity-50">لا توجد رسائل</div>';

    messages.forEach((msg) => {
      const isMe = msg.senderId === currentUser.uid;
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
          tickColor = "text-cyan-300 drop-shadow-[0_0_3px_rgba(103,232,249,0.8)]";
          title = "تمت القراءة";
          iconHtml = `
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 -mr-2.5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
              `;
        } else if (isStudentOnline) {
          tickColor = "text-white/70";
          title = "تم الاستلام";
          iconHtml = `
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 -mr-2.5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>
              `;
        } else {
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

  if (activeChatUnsubscribe) activeChatUnsubscribe();
  activeChatUnsubscribe = ChatService.subscribeToChat(
    currentUser.uid,
    studentId,
    (messages) => {
      lastMessages = messages;
      renderMessages(messages);
    }
  );



  // 5. إعادة ربط الأحداث
  const form = document.getElementById("chat-form");
  const fileInput = document.getElementById("chat-file-input");
  const micBtn = document.getElementById("btn-mic");
  const attachBtn = document.getElementById("btn-attach");
  const myName = document.getElementById("teacher-welcome-name").textContent;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    await ChatService.sendMessage(
      currentUser.uid,
      studentId,
      text,
      myName,
      "text"
    );
  });

  attachBtn.onclick = () => fileInput.click();
  fileInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    ui.toast("جاري رفع الصورة... ⏳", "info");
    try {
      const url = await Utils.uploadMedia(file);
      await ChatService.sendMessage(
        currentUser.uid,
        studentId,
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
            currentUser.uid,
            studentId,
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
// ==========================================
// 🛠️ دوال التحكم في نافذة الشات (الإغلاق والفتح)
// ==========================================

// دالة إغلاق الشات
window.closeChatWindow = () => {
  const widget = document.getElementById("chat-widget");
  if (widget) widget.classList.add("hidden");

  // إيقاف الاستماع للرسائل لتوفير الإنترنت
  if (activeChatUnsubscribe) {
    activeChatUnsubscribe();
    activeChatUnsubscribe = null;
  }

  // إيقاف مراقبة حالة الاتصال
  if (typeof statusListener === "function") {
    // نتأكد أنها دالة أولاً
    statusListener();
    statusListener = null;
  }
};

// دالة تصغير/تكبير الشات (إذا كان الزر موجوداً)
window.toggleChatWindow = () => {
  const widget = document.getElementById("chat-widget");
  if (widget) widget.classList.toggle("hidden");
};

document
  .getElementById("logout-btn")
  .addEventListener("click", () => AuthService.logout());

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
