// js/pages/admin/admin-comms.js

// ==========================================
//  1. التنويهات العامة (General Announcements)
// ==========================================

window.initAnnouncementSystem = () => {
  const docRef = db.collection("app_settings").doc("general_announcements");
  docRef.get().then((doc) => {
    if (doc.exists) {
      const data = doc.data();
      if (document.getElementById("announcementMessage")) {
        document.getElementById("announcementMessage").value =
          data.message || "";
        document.getElementById("announcementType").value =
          data.type || "bg-blue-900/50 border-blue-500";
        document.getElementById("toggleAnnouncement").checked =
          data.isVisible || false;
      }
    }
  });

  // مراقبة التغييرات للعرض الحي (اختياري في لوحة الأدمن)
  docRef.onSnapshot((doc) => {
    const container = document.getElementById("globalAlertContainer");
    const box = document.getElementById("globalAlertBox");
    const text = document.getElementById("globalAlertText");
    if (!container) return;
    if (doc.exists) {
      const data = doc.data();
      if (data.isVisible && data.message) {
        text.innerText = data.message;
        box.className = `rounded-2xl p-4 border flex items-start sm:items-center gap-4 shadow-lg relative overflow-hidden transition-colors duration-300 ${data.type}`;
        container.classList.remove("hidden");
      } else {
        container.classList.add("hidden");
      }
    } else {
      container.classList.add("hidden");
    }
  });
};

window.saveAnnouncement = async () => {
  const message = document.getElementById("announcementMessage").value;
  const type = document.getElementById("announcementType").value;
  const isVisible = document.getElementById("toggleAnnouncement").checked;
  if (isVisible && !message.trim()) {
    ui.toast("⚠️ الرجاء كتابة نص الرسالة قبل النشر!");
    return;
  }
  const btn = document.querySelector("button[onclick='saveAnnouncement()']");
  const originalText = btn.innerHTML;
  btn.innerHTML = "⏳ جاري الحفظ...";
  btn.disabled = true;
  try {
    await db.collection("app_settings").doc("general_announcements").set({
      message: message,
      type: type,
      isVisible: isVisible,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    ui.toast("✅ تم تحديث الرسالة بنجاح!");
  } catch (error) {
    console.error("Error:", error);
    ui.toast("❌ حدث خطأ أثناء الحفظ");
  } finally {
    btn.innerHTML = originalText;
    btn.disabled = false;
  }
};

window.deleteGeneralAnnouncement = () => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف التنويه العام 🗑️",
    "هل أنت متأكد من حذف التنويه العام؟ سيختفي من شريط الأخبار لدى جميع المستخدمين.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await AdminService.clearGeneralAnnouncement();

        // تصفير الحقول في الواجهة
        document.getElementById("announcementMessage").value = "";
        document.getElementById("toggleAnnouncement").checked = false;

        ui.toast("تم الحذف", "تم حذف التنويه العام بنجاح ✅", "success");
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف التنويه", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};

// ==========================================
//  2. رسائل الوارد (Inbox)
// ==========================================

window.loadIncomingMessages = async () => {
  const container = document.getElementById("messages-inbox-list");
  container.innerHTML =
    '<div class="text-center text-slate-500 py-4">جاري التحميل...</div>';
  try {
    const msgs = await AdminService.getMessages();
    container.innerHTML = "";
    if (msgs.length === 0) {
      container.innerHTML =
        '<div class="text-center text-slate-500 py-10">لا توجد رسائل جديدة</div>';
      return;
    }
    msgs.forEach((m) => {
      let phone = m.phone ? m.phone.replace(/\D/g, "") : "";
      if (phone.startsWith("0")) phone = "20" + phone.substring(1);
      const date = m.createdAt
        ? new Date(m.createdAt.seconds * 1000).toLocaleDateString("ar-EG")
        : "-";
      container.innerHTML += `
            <div class="bg-slate-950 p-4 rounded-xl border border-slate-800 hover:border-slate-700 transition-colors group">
                <div class="flex justify-between items-start mb-2">
                    <div><h4 class="font-bold text-white text-sm">${m.name}</h4><span class="text-[10px] text-slate-500 font-mono">${m.phone} | ${date}</span></div>
                    <div class="flex gap-2"> <a href="https://wa.me/${phone}?text=وعليكم السلام، بخصوص استفسارك على منصة دار بر الوالدين..." target="_blank" class="bg-green-600 hover:bg-green-500 text-white p-1.5 rounded-lg text-xs" title="رد واتساب">💬</a>
                        <button onclick="deleteInboxMessage('${m.id}')" class="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white p-1.5 rounded-lg text-xs" title="حذف">🗑️</button>
                    </div>
                </div>
                <p class="text-xs text-slate-300 bg-slate-900/50 p-2 rounded border border-slate-800/50 leading-relaxed">${m.text}</p>
            </div>`;
    });
  } catch (e) {
    console.error(e);
    container.innerHTML =
      '<div class="text-center text-red-400">خطأ في التحميل</div>';
  }
};

window.deleteInboxMessage = (id) => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف الرسالة 🗑️",
    "هل أنت متأكد من حذف هذه الرسالة نهائياً؟",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await AdminService.deleteMessage(id);

        ui.toast("تم الحذف", "تم حذف الرسالة بنجاح ✅", "success");

        // تحديث صندوق الوارد
        if (typeof loadIncomingMessages === "function") {
          loadIncomingMessages();
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف الرسالة", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};

// ==========================================
//  3. مراقبة تنويهات المعلمين
// ==========================================

window.loadTeacherAnnouncementsMonitor = async () => {
  const container = document.getElementById("teacher-announcements-list");
  container.innerHTML =
    '<div class="text-center text-slate-500 py-4">جاري التحميل...</div>';
  try {
    const anns = await AdminService.getAllTeacherAnnouncements();
    container.innerHTML = "";
    if (anns.length === 0) {
      container.innerHTML =
        '<div class="text-center text-slate-500 py-10">لا توجد تنويهات معلمين</div>';
      return;
    }
    anns.forEach((a) => {
      const date = a.createdAt
        ? new Date(a.createdAt.seconds * 1000).toLocaleDateString("ar-EG")
        : a.date;
      container.innerHTML += `<div class="bg-slate-950 p-3 rounded-xl border border-slate-800 hover:border-purple-500/30 transition-colors group"><div class="flex justify-between items-center mb-2"><div class="flex items-center gap-2"><span class="text-xs font-bold text-purple-400">${
        a.teacherName || "معلم"
      }</span><span class="text-[10px] text-slate-500">(${date})</span></div><button onclick="deleteTeacherAnn('${
        a.id
      }')" class="text-[10px] text-red-400 hover:text-red-200">حذف 🗑️</button></div><p class="text-xs text-slate-300">${
        a.text
      }</p></div>`;
    });
  } catch (e) {
    console.error(e);
    container.innerHTML =
      '<div class="text-center text-red-400">خطأ (تأكد من الفهرس)</div>';
  }
};

window.deleteTeacherAnn = (id) => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف التنويه 🗑️",
    "هل أنت متأكد من حذف هذا التنويه؟ لن يظهر للمعلم أو الطلاب بعد الآن.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await AdminService.deleteTeacherAnnouncement(id);

        ui.toast("تم الحذف", "تم حذف التنويه بنجاح ✅", "success");

        // تحديث القائمة
        if (typeof loadTeacherAnnouncementsMonitor === "function") {
          loadTeacherAnnouncementsMonitor();
        }
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "فشل حذف التنويه", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};

// ==========================================
//  4. أدوات واتساب العامة
// ==========================================

window.sendWhatsAppReport = (phone, name, reportType) => {
  if (!phone) return ui.toast("لا يوجد رقم", "error");
  let p = phone.replace(/\D/g, "");
  if (p.startsWith("0")) p = "20" + p.substring(1);
  window.open(
    `https://wa.me/${p}?text=${encodeURIComponent(
      `تقرير ${reportType} للطالب ${name} - دار بر الوالدين`
    )}`,
    "_blank"
  );
};

window.loadFeedbacksAdmin = async () => {
  const container = document.getElementById("feedbacks-admin-container");
  if (!container) return;

  // مؤشر تحميل بسيط
  container.innerHTML = `
    <div class="col-span-full flex flex-col items-center justify-center py-12 space-y-3 opacity-60 animate-pulse">
        <div class="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin"></div>
        <span class="text-slate-400 text-sm font-bold">جاري تحميل الآراء...</span>
    </div>`;

  try {
    const snapshot = await db
      .collection("feedbacks")
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();

    if (snapshot.empty) {
      container.innerHTML = `
        <div class="col-span-full flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-2xl border border-slate-800 border-dashed">
            <div class="text-5xl mb-4 opacity-20 grayscale">📭</div>
            <p class="text-slate-500 font-bold text-sm">لا توجد آراء مسجلة حتى الآن</p>
        </div>`;
      return;
    }

    container.innerHTML = ""; // تنظيف

    snapshot.forEach((doc) => {
      const data = doc.data();
      const date = data.createdAt
        ? new Date(data.createdAt.toDate()).toLocaleDateString("ar-EG")
        : "---";

      // تحديد الألوان والنصوص بناءً على الدور (بدون خلفيات مزعجة)
      let roleText = "زائر";
      let roleColor = "text-slate-400";
      let icon = "👤";

      if (data.role === "student") {
        roleText = "طالب";
        roleColor = "text-blue-400";
        icon = "🎓";
      } else if (data.role === "parent") {
        roleText = "ولي أمر";
        roleColor = "text-purple-400";
        icon = "👨‍👩‍👧‍👦";
      }

      const card = document.createElement("div");
      // تصميم الكارت: خلفية موحدة، حدود ناعمة، تأثير هوفر بسيط
      card.className =
        "relative group bg-slate-900 border border-slate-800 rounded-2xl p-6 transition-all duration-300 hover:border-emerald-500/30 hover:shadow-lg hover:shadow-emerald-900/10 hover:-translate-y-1";

      card.innerHTML = `
        <button onclick="deleteFeedback('${doc.id}')" 
                class="absolute top-4 left-4 text-slate-600 hover:text-red-500 hover:bg-red-500/10 p-2 rounded-lg transition-all opacity-0 group-hover:opacity-100 z-10"
                title="حذف">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
        </button>

        <div class="flex items-start justify-between mb-4">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-lg font-bold text-emerald-500 border border-slate-700 shadow-sm">
                    ${data.name.charAt(0)}
                </div>
                <div>
                    <h4 class="font-bold text-slate-100 text-sm sm:text-base">${
                      data.name
                    }</h4>
                    <div class="flex items-center gap-2 text-[11px] font-medium">
                        <span class="${roleColor} flex items-center gap-1">${icon} ${roleText}</span>
                        <span class="text-slate-600">•</span>
                        <span class="text-slate-500 font-mono">${date}</span>
                    </div>
                </div>
            </div>
        </div>

        <div class="relative">
            <span class="absolute -top-2 right-0 text-6xl text-slate-800 font-serif opacity-20 pointer-events-none select-none">"</span>
            
            <p class="text-slate-300 text-sm leading-relaxed relative z-0 pr-2">
                ${data.message}
            </p>
        </div>
      `;
      container.appendChild(card);
    });
  } catch (e) {
    console.error(e);
    container.innerHTML =
      '<div class="col-span-full text-center py-8 text-red-400 bg-slate-900 rounded-xl border border-red-900/20">❌ حدث خطأ أثناء تحميل البيانات</div>';
  }
};

window.deleteFeedback = (id) => {
  // استخدام النظام الجديد
  ui.confirm(
    "حذف التعليق 🗑️",
    "هل أنت متأكد من حذف هذا الرأي؟ هذا الإجراء لا يمكن التراجع عنه.",
    async () => {
      // --- كود التنفيذ عند الموافقة ---
      try {
        await db.collection("feedbacks").doc(id).delete();

        ui.toast("تم الحذف", "تمت إزالة التعليق المسيء بنجاح 🗑️", "success");

        // تحديث القائمة فوراً
        loadFeedbacksAdmin();
      } catch (e) {
        console.error(e);
        ui.toast("خطأ", "حدثت مشكلة أثناء الحذف", "error");
      }
    },
    null, // دالة الإلغاء
    "🗑️" // أيقونة السلة
  );
};
// ==========================================
//  5. محرك الأوامر الذكي (AI Smart Commands)
// ==========================================

/**
 * دالة معالجة الأوامر الذكية:
 * 1. ترسل النص للتحليل (Parser)
 * 2. تأخذ الـ JSON وتنفذه (Executor)
 */
window.handleSmartCommand = async () => {
  const input = document.getElementById("aiChatInput");
  const btn = document.getElementById("aiSendBtn");
  const text = input.value.trim();

  if (!text) return;

  // تأثيرات بصرية أثناء المعالجة
  btn.disabled = true;
  btn.innerHTML = "⏳";
  ui.toast("جاري تحليل الأمر...", "info");

  try {
    // المرحلة الأولى: تحليل الكلام وتحويله لـ JSON آلي
    const parserResponse = await fetch("/api/command-parser", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text,
        adminName: auth.currentUser?.displayName || "مدير الأكاديمية",
      }),
    });

    const aiCommand = await parserResponse.json();

    if (aiCommand.action === "error") {
      throw new Error(
        aiCommand.warning || "لم أفهم الأمر، حاول صياغته بشكل أوضح."
      );
    }

    // المرحلة الثانية: تنفيذ الأمر برمجياً في قاعدة البيانات
    const executeResponse = await fetch("/api/execute-command", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: aiCommand }),
    });

    const result = await executeResponse.json();

    if (result.success) {
      ui.toast(
        "✅ تم التنفيذ",
        aiCommand.warning || "تمت العملية بنجاح",
        "success"
      );
      input.value = ""; // تصفير الحقل بعد النجاح

      // تحديث القوائم تلقائياً بناءً على نوع العملية
      if (
        aiCommand.action === "move_to_reserve" &&
        typeof loadStudents === "function"
      )
        loadStudents();
      if (aiCommand.action === "notify_parent")
        ui.toast("تم إرسال الإشعار لولي الأمر 🔔");
    } else {
      throw new Error(result.error || "فشل التنفيذ في الخادم");
    }
  } catch (error) {
    console.error("AI Error:", error);
    ui.toast("❌ خطأ", error.message, "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = "🚀";
  }
};
