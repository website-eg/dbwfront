// js/pages/admin/admin-main.js

document.addEventListener("DOMContentLoaded", async () => {
  // ضبط التاريخ الافتراضي
  const today = Utils.getLocalDate();
  if (document.getElementById("daily-filter-date")) {
    document.getElementById("daily-filter-date").value = today;
  }

  // 🔥 نظام الحماية: التحقق من الصلاحيات قبل عرض أي شيء
  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // 1. المستخدم مسجل دخول، نتحقق هل هو أدمن؟
      try {
        const profile = await AuthService.getCurrentUserProfile();

        if (profile && profile.role === "admin") {
          // ✅ نعم، هو أدمن:

          // 1. إظهار محتوى الصفحة الآن فقط
          document.body.style.display = "block";

          // 2. عرض الاسم
          document.getElementById("current-user-name").textContent =
            profile.fullName;

          // 3. تحميل البيانات
          initAdminDashboard();
        } else {
          // ❌ مسجل دخول لكن ليس أدمن
          ui.toast("⛔ غير مصرح لك بدخول هذه الصفحة");
          window.location.href = "login.html";
        }
      } catch (error) {
        console.error("Auth Error:", error);
        window.location.href = "login.html";
      }
    } else {
      // ❌ غير مسجل دخول نهائياً
      window.location.href = "login.html";
    }
  });
});

async function initAdminDashboard() {
  console.log("🚀 Starting Admin Dashboard...");

  // تحميل الإحصائيات والقوائم
  await loadStats();
  loadTeachers();
  loadParents();
  loadHalaqat();
  await loadStudents();
  loadTeacherDropdowns();
  loadStoreItems();
  loadStoreRequests();
  loadSardBookings();
  initSardSettings();

  if (typeof loadRegistrationRequests === "function") {
    loadRegistrationRequests();
  }

  // تشغيل الأنظمة الفرعية
  initAnnouncementSystem();
  loadIncomingMessages();
  loadTeacherAnnouncementsMonitor();

  // تشغيل المستودع
  loadWarehouseFiles();
  setupWarehouseForm();

  // تفعيل البحث
  const searchInput = document.getElementById("student-search");
  if (searchInput) {
    searchInput.addEventListener("keyup", (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = allStudents.filter(
        (s) =>
          s.fullName.toLowerCase().includes(term) ||
          s.code.toLowerCase().includes(term)
      );
      renderStudentsByHalaqa(filtered);
    });
  }
}

// ✅ هذه هي الدالة التي كانت ناقصة وتسبب الخطأ
// في ملف js/pages/admin/admin-main.js

async function loadStats() {
  try {
    // 1. جلب البيانات من السيرفر
    const [stSnap, haSnap, teSnap, visitDoc] = await Promise.all([
      db.collection("students").get(),
      db.collection("halaqat").get(),
      db.collection("users").where("role", "==", "teacher").get(),
      db.collection("app_settings").doc("site_stats").get(),
    ]);

    // 2. جلب البيانات الخاصة بالتنبيهات (العدادات)
    const [msgSnap, reqSnap, storeSnap, sardSnap] = await Promise.all([
      db.collection("messages").get(), // الرسائل
      db
        .collection("registration_requests")
        .where("status", "==", "pending")
        .get(), // طلبات التسجيل المعلقة
      db.collection("redemptions").where("status", "==", "pending").get(), // طلبات المتجر المعلقة
      db.collection("sard_bookings").get(), // حجوزات السرد
    ]);

    // --- تحديث إحصائيات الهيدر (المربعات الكبيرة) ---
    const visitors = visitDoc.exists ? visitDoc.data().visitors : 0;
    if (document.getElementById("stat-students"))
      document.getElementById("stat-students").textContent = stSnap.size || 0;
    if (document.getElementById("stat-teachers"))
      document.getElementById("stat-teachers").textContent = teSnap.size || 0;
    if (document.getElementById("stat-halaqat"))
      document.getElementById("stat-halaqat").textContent = haSnap.size || 0;
    if (document.getElementById("stat-messages"))
      document.getElementById("stat-messages").textContent = msgSnap.size || 0;
    if (document.getElementById("stat-visitors"))
      document.getElementById("stat-visitors").textContent = visitors;

    // --- تحديث الدوائر الحمراء (Badges) على الأزرار ---

    // 1. عدد الطلاب الكلي
    updateBadge("students-badge", stSnap.size);

    // 2. عدد حجوزات السرد
    updateBadge("sard-badge", sardSnap.size);

    // 3. عدد الرسائل
    updateBadge("msg-badge", msgSnap.size);

    // 4. طلبات التسجيل المعلقة
    updateBadge("req-badge", reqSnap.size);

    // 5. طلبات المتجر المعلقة
    updateBadge("store-badge", storeSnap.size);
  } catch (e) {
    console.error("Stats Error:", e);
  }
}

// ==========================================
//  1. دوال التنقل (Tabs) - المعدلة لإخفاء العدادات
// ==========================================

window.switchTab = (tab) => {
  // 1. إخفاء جميع المحتويات
  document
    .querySelectorAll(".tab-content")
    .forEach((e) => e.classList.add("hidden"));

  // 2. إعادة جميع الأزرار للوضع الرمادي (غير النشط)
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    // حذف ألوان النشاط (الأخضر والذهبي)
    btn.classList.remove(
      "bg-emerald-600",
      "bg-amber-600",
      "text-white",
      "border-emerald-500",
      "border-amber-500",
      "shadow-md"
    );

    // إضافة ألوان الخمول (الرمادي)
    btn.classList.add("bg-slate-800/50", "text-slate-300", "border-slate-800");
  });

  // 3. إظهار محتوى التبويب المختار
  const target = document.getElementById(`tab-${tab}`);
  if (target) target.classList.remove("hidden");

  // 4. تلوين الزر المختار (نشط)
  const btn = document.getElementById(`btn-tab-${tab}`);
  if (btn) {
    // حذف الرمادي
    btn.classList.remove(
      "bg-slate-800/50",
      "text-slate-300",
      "border-slate-800"
    );
    btn.classList.add("text-white", "shadow-md");

    // تخصيص اللون حسب نوع الزر
    if (tab === "finance") {
      // لون ذهبي للمالية
      btn.classList.add("bg-amber-600", "border-amber-500");
    } else {
      // لون أخضر للباقي
      btn.classList.add("bg-emerald-600", "border-emerald-500");
    }
  }

  // 5. منطق إخفاء العدادات الحمراء (Badges)
  const badgeMap = {
    requests: "req-badge",
    messages: "msg-badge",
    store: "store-badge",
    sard: "sard-badge",
    students: "students-badge",
  };

  if (badgeMap[tab]) {
    const badgeEl = document.getElementById(badgeMap[tab]);
    if (badgeEl) {
      badgeEl.classList.add("hidden");
      // badgeEl.textContent = "0"; // فَعّل هذا السطر لو أردت تصفير الرقم عند الفتح
    }
  }

  // 6. تحميل إعدادات النظام عند فتح تبويب الإعدادات
  if (tab === "settings" && typeof loadSystemSettingsUI === "function") {
    loadSystemSettingsUI();
  }
};

// ==========================================
//  2. دالة تحديث العدادات (معدلة لمنع الظهور والتبويب مفتوح)
// ==========================================

function updateBadge(elementId, count) {
  const el = document.getElementById(elementId);
  if (!el) return;

  // خريطة لربط العداد بمعرف التبويب الخاص به
  const badgeToTabMap = {
    "req-badge": "tab-requests",
    "msg-badge": "tab-messages",
    "store-badge": "tab-store",
    "sard-badge": "tab-sard",
    "students-badge": "tab-students",
  };

  const tabId = badgeToTabMap[elementId];
  // نتحقق: هل التبويب الخاص بهذا العداد مفتوح الآن؟
  const isTabOpen =
    tabId && !document.getElementById(tabId).classList.contains("hidden");

  // 🔥 الشرط: أظهر العداد فقط إذا كان العدد أكبر من صفر AND التبويب مغلق
  if (count > 0 && !isTabOpen) {
    el.textContent = count;
    el.classList.remove("hidden");
  } else {
    // إذا كان التبويب مفتوحاً، أبقِ العداد مخفياً حتى لو زاد العدد
    el.classList.add("hidden");
  }
}

window.switchUserSubTab = (type) => {
  document
    .getElementById("sub-view-teachers")
    .classList.toggle("hidden", type !== "teachers");
  document
    .getElementById("sub-view-parents")
    .classList.toggle("hidden", type !== "parents");

  const btnTe = document.getElementById("sub-btn-teachers");
  const btnPa = document.getElementById("sub-btn-parents");

  if (type === "teachers") {
    btnTe.classList.remove(
      "bg-blue-500/10",
      "text-blue-400",
      "border-blue-500/20"
    );
    btnTe.classList.add("bg-blue-600", "text-white");

    btnPa.classList.remove("bg-purple-600", "text-white");
    btnPa.classList.add("bg-purple-500/10", "text-purple-400");
  } else {
    btnPa.classList.add("bg-purple-600", "text-white");
    btnTe.classList.remove("bg-blue-600", "text-white");
    btnTe.classList.add("bg-blue-500/10", "text-blue-400");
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

// زر الخروج
document
  .getElementById("logout-btn")
  .addEventListener("click", () => AuthService.logout());
