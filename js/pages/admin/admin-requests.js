// js/pages/admin/admin-requests.js

// ==========================================
//  إدارة طلبات الالتحاق
// ==========================================

async function loadRegistrationRequests() {
  const container = document.getElementById("requests-grid");
  const badge = document.getElementById("req-badge");

  if (!container) return;

  container.innerHTML =
    '<div class="col-span-full text-center text-slate-500 py-8">⏳ جاري تحميل الطلبات...</div>';

  try {
    // جلب الطلبات المعلقة فقط
    const snap = await db
      .collection("registration_requests")
      .where("status", "==", "pending")
      .orderBy("timestamp", "desc")
      .get();

    if (snap.empty) {
      container.innerHTML =
        '<div class="col-span-full text-center text-slate-500 py-10 flex flex-col items-center"><span class="text-4xl mb-2">📭</span><span>لا توجد طلبات جديدة</span></div>';
      if (badge) badge.classList.add("hidden");
      return;
    }

    // تحديث العداد الأحمر
    if (badge) {
      badge.textContent = snap.size;
      badge.classList.remove("hidden");
    }

    container.innerHTML = "";

    snap.forEach((doc) => {
      const data = doc.data();
      const date = data.timestamp
        ? new Date(data.timestamp.seconds * 1000).toLocaleDateString("ar-EG")
        : "-";
      const typeLabel =
        data.type === "dar" ? "🕌 دار التحفيظ" : "📖 القاعدة النورانية";
      const typeColor =
        data.type === "dar" ? "text-emerald-400" : "text-yellow-400";

      // تجهيز بيانات إضافية للعرض
      const extraInfo =
        data.type === "dar"
          ? `<div class="text-[10px] text-slate-400 mt-1">العنوان: ${data.address || "-"
          }</div>`
          : `<div class="text-[10px] text-slate-400 mt-1">تاريخ الميلاد: ${data.birthDate || "-"
          }</div>`;

      container.innerHTML += `
            <div class="bg-slate-950 border border-slate-800 hover:border-slate-600 transition-all p-4 rounded-2xl relative group">
                <div class="flex justify-between items-start mb-3">
                    <div>
                        <h4 class="font-bold text-white text-sm">${data.studentName
        }</h4>
                        <span class="text-[10px] ${typeColor} font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-800 mt-1 inline-block">${typeLabel}</span>
                    </div>
                    <span class="text-[10px] text-slate-500 font-mono">${date}</span>
                </div>

                <div class="bg-slate-900/50 p-2 rounded-lg border border-slate-800 mb-3">
                    <div class="flex items-center gap-2 text-xs text-slate-300 mb-1">
                        <span>📱</span> <a href="https://wa.me/2${data.phone
        }" target="_blank" class="hover:text-emerald-400 transition">${data.phone
        }</a>
                    </div>
                    ${data.nationalId
          ? `<div class="text-[10px] text-slate-500 font-mono">ID: ${data.nationalId}</div>`
          : ""
        }
                    ${extraInfo}
                </div>

                <div class="flex gap-2 mt-2">
                    <a href="${data.birthCertURL
        }" target="_blank" class="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 py-2 rounded-lg text-xs font-bold text-center transition">
                        📄 الشهادة
                    </a>
                    <button onclick="acceptRequest('${doc.id
        }')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-2 rounded-lg text-xs font-bold transition shadow-lg shadow-emerald-900/20">
                        قبول ✅
                    </button>
                    <button onclick="rejectRequest('${doc.id
        }')" class="w-8 flex items-center justify-center bg-red-900/20 hover:bg-red-600 text-red-400 hover:text-white rounded-lg transition border border-red-900/30">
                        ✕
                    </button>
                </div>
            </div>`;
    });
  } catch (e) {
    console.error("Error loading requests:", e);
    container.innerHTML =
      '<div class="col-span-full text-center text-red-400">حدث خطأ في التحميل</div>';
  }
}

// دالة القبول (نقل الطالب إلى جدول الطلاب)
window.acceptRequest = (reqId) => {
  // استخدام النظام الجديد
  ui.confirm(
    "قبول الطالب ✅",
    "هل أنت متأكد من قبول طلب التسجيل هذا؟\nسيتم إضافة الطالب إلى قائمة 'الاحتياط' (بدون حلقة) حتى يتم تسكينه لاحقاً.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        ui.toast("جاري العمل...", "يتم الآن إنشاء ملف الطالب ⏳", "info");

        // 1. جلب بيانات الطلب
        const docRef = db.collection("registration_requests").doc(reqId);
        const docSnap = await docRef.get();

        if (!docSnap.exists) {
          ui.toast("خطأ", "الطلب غير موجود أو تم حذفه", "error");
          return;
        }

        const reqData = docSnap.data();

        // 2. إنشاء كود مؤقت
        const tempCode = "S" + Math.floor(1000 + Math.random() * 9000);

        // 3. تجهيز بيانات الطالب الجديد
        const newStudentData = {
          fullName: reqData.studentName,
          code: tempCode,
          nationalId: reqData.nationalId || "",
          birthDate: reqData.birthDate || "",
          studentPhone: "",
          parentPhone: reqData.phone,
          address: reqData.address || "",

          // إعدادات افتراضية
          type: "reserve", // يدخل كاحتياطي
          halaqaId: "",
          halaqaName: "قائمة الانتظار (جديد)",
          educationType: "general",
          residency: "resident",
          stars: 0,
          receivedMushaf: false,
          receivedPlan: false,

          // روابط المستندات
          documents: {
            birthCert: reqData.birthCertURL || "",
          },

          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        };

        // 4. الحفظ في Students
        await db.collection("students").add(newStudentData);

        // 5. تحديث حالة الطلب
        await docRef.update({ status: "approved" });

        ui.toast(
          "تم القبول",
          `تم قبول الطالب (${reqData.studentName}) بنجاح 🎉`,
          "success"
        );

        // تحديث القوائم
        if (typeof loadRegistrationRequests === "function")
          loadRegistrationRequests();
        if (typeof loadStudents === "function") loadStudents();
        if (typeof loadStats === "function") loadStats();
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "حدث مشكلة أثناء عملية القبول", "error");
      }
    },
    null, // دالة الإلغاء
    "✅" // أيقونة القبول
  );
};

// دالة الرفض
window.rejectRequest = (reqId) => {
  // استخدام النظام الجديد
  ui.confirm(
    "رفض الطلب ❌",
    "هل أنت متأكد من رفض وحذف طلب التسجيل هذا نهائياً؟",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await db.collection("registration_requests").doc(reqId).delete();

        ui.toast("تم الحذف", "تم رفض وحذف الطلب بنجاح 🗑️", "success");

        // تحديث القائمة
        if (typeof loadRegistrationRequests === "function") {
          loadRegistrationRequests();
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف الطلب", "error");
      }
    },
    null, // دالة الإلغاء
    "❌" // أيقونة الرفض
  );
};

async function loadDemotionAlerts() {
  const container = document.getElementById("demotion-alerts-grid");
  if (!container) return;

  try {
    const snap = await db
      .collection("demotion_alerts")
      .where("status", "==", "pending")
      .get();
    if (snap.empty) {
      container.innerHTML =
        '<p class="col-span-full text-center text-slate-500 text-xs py-4">لا توجد إنذارات حالية ✅</p>';
      return;
    }

    container.innerHTML = "";
    snap.forEach((doc) => {
      const data = doc.data();
      container.innerHTML += `
                <div class="bg-slate-900 border border-amber-500/30 p-4 rounded-2xl">
                    <div class="flex justify-between items-start mb-2">
                        <h4 class="font-bold text-white text-sm">${data.studentName}</h4>
                        <span class="text-[9px] bg-amber-500/10 text-amber-400 px-2 py-0.5 rounded">${data.absenceDays} يوم غياب</span>
                    </div>
                    <p class="text-[10px] text-slate-400 mb-3">الحلقة: ${data.halaqaName}</p>
                    <div class="flex gap-2">
                        <button onclick="approveDemotion('${doc.id}', '${data.studentId}')" class="flex-1 bg-red-600 hover:bg-red-500 text-white py-1.5 rounded-lg text-[10px] font-bold transition">نقل للاحتياطي</button>
                        <button onclick="ignoreDemotion('${doc.id}')" class="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 py-1.5 rounded-lg text-[10px] font-bold transition">تجاهل</button>
                    </div>
                </div>`;
    });
  } catch (e) {
    console.error(e);
  }
}

// 2. تحميل طلبات الاستئذان
async function loadLeaveRequests() {
  const container = document.getElementById("leave-requests-grid");
  if (!container) return;

  try {
    const snap = await db
      .collection("leave_requests")
      .where("status", "==", "pending")
      .get();
    if (snap.empty) {
      container.innerHTML =
        '<p class="col-span-full text-center text-slate-500 text-xs py-4">لا توجد طلبات استئذان معلقة</p>';
      return;
    }

    container.innerHTML = "";
    snap.forEach((doc) => {
      const data = doc.data();
      container.innerHTML += `
                <div class="bg-slate-900 border border-blue-500/30 p-4 rounded-2xl">
                    <h4 class="font-bold text-white text-sm mb-2">${data.studentName}</h4>
                    <a href="${data.fileUrl}" target="_blank" class="block w-full bg-slate-800 text-blue-400 py-2 rounded-lg text-xs text-center mb-3 border border-blue-500/20">👁️ عرض مستند العذر</a>
                    <div class="flex gap-2">
                        <button onclick="handleLeave('${doc.id}', '${data.studentId}', 'approved')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-1.5 rounded-lg text-[10px] font-bold">قبول العذر</button>
                        <button onclick="handleLeave('${doc.id}', '${data.studentId}', 'rejected')" class="flex-1 bg-red-900/20 text-red-400 py-1.5 rounded-lg text-[10px] font-bold">رفض</button>
                    </div>
                </div>`;
    });
  } catch (e) {
    console.error(e);
  }
}



// 4. تنفيذ النقل الفعلي للاحتياطي
window.approveDemotion = async (alertId, studentId) => {
  ui.confirm(
    "تأكيد النقل",
    "سيتم نقل الطالب الآن إلى حلقة الاحتياطي، هل أنت متأكد؟",
    async () => {
      try {
        const batch = db.batch();
        batch.update(db.collection("students").doc(studentId), {
          type: "reserve",
          halaqaName: "احتياطي",
          notes: "نقل يدوي من الأدمن بسبب الغياب",
        });
        batch.update(db.collection("demotion_alerts").doc(alertId), {
          status: "processed",
        });
        await batch.commit();
        ui.toast("تم النقل", "تم تحويل الطالب للاحتياطي بنجاح", "success");
        loadDemotionAlerts();
      } catch (e) {
        ui.toast("خطأ", "فشل تنفيذ العملية", "error");
      }
    }
  );
};

// 5. معالجة طلب الاستئذان (قبول/رفض)
window.handleLeave = async (reqId, studentId, status) => {
  try {
    const batch = db.batch();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30); // عذر لمدة شهر تلقائياً عند القبول

    batch.update(db.collection("leave_requests").doc(reqId), {
      status: status,
      endDate: status === "approved" ? endDate : null,
    });

    // إذا تم القبول، نحذف أي إنذار حالي للطالب
    if (status === "approved") {
      batch.delete(db.collection("demotion_alerts").doc(studentId));
    }

    await batch.commit();
    ui.toast(status === "approved" ? "تم قبول العذر" : "تم الرفض", "success");
    loadLeaveRequests();
    loadDemotionAlerts();
  } catch (e) {
    ui.toast("خطأ", "حدث خطأ", "error");
  }
};

// تحديث التابع الرئيسي للتحميل
const originalInit = window.loadRegistrationRequests;
window.loadRegistrationRequests = function () {
  originalInit();
  loadDemotionAlerts();
  loadLeaveRequests();
};

async function updateTabBadgeTotal() {
  const badge = document.getElementById("req-badge");
  if (!badge) return;

  try {
    // 1. جلب عدد طلبات التسجيل
    const regSnap = await db
      .collection("registration_requests")
      .where("status", "==", "pending")
      .get();

    // 2. جلب عدد إنذارات الغياب
    const alertSnap = await db
      .collection("demotion_alerts")
      .where("status", "==", "pending")
      .get();

    // 3. جلب عدد طلبات الاستئذان
    const leaveSnap = await db
      .collection("leave_requests")
      .where("status", "==", "pending")
      .get();

    const total = regSnap.size + alertSnap.size + leaveSnap.size;

    if (total > 0) {
      badge.textContent = total;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  } catch (e) {
    console.error("Badge Update Error:", e);
  }
}
