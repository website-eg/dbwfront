// js/core/utils.js

const Utils = {
  // 1. دالة تعقيم النصوص (لحماية النظام من XSS)
  escapeHTML: (str) => {
    if (!str) return "";
    return String(str).replace(
      /[&<>'"]/g,
      (tag) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
      }[tag])
    );
  },

  // 2. دالة إظهار الإشعارات (Toast Notifications)
  showToast: (message, type = "success") => {
    let container = document.getElementById("toast-container");

    // إنشاء الحاوية إذا لم تكن موجودة
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      container.className =
        "fixed top-5 right-5 z-[100] flex flex-col gap-3 w-full max-w-xs pointer-events-none pl-5 sm:pl-0";
      document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    const colors =
      type === "success"
        ? "bg-emerald-600"
        : type === "error"
          ? "bg-red-600"
          : "bg-blue-600";
    const icon = type === "success" ? "✅" : type === "error" ? "⚠️" : "ℹ️";

    // تعقيم الرسالة قبل عرضها
    const safeMessage = Utils.escapeHTML(message);

    toast.className = `${colors} text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 mb-2 transition-all duration-300 transform translate-x-full opacity-0 pointer-events-auto`;
    toast.innerHTML = `<span class="text-lg">${icon}</span><span class="font-bold text-sm">${safeMessage}</span>`;

    container.appendChild(toast);

    // التحريك للدخول
    requestAnimationFrame(() =>
      toast.classList.remove("translate-x-full", "opacity-0")
    );

    // الإخفاء التلقائي بعد 3 ثوانٍ
    setTimeout(() => {
      toast.classList.add("translate-x-full", "opacity-0");
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  },

  // 3. الحصول على التاريخ المحلي بصيغة YYYY-MM-DD
  getLocalDate: () => {
    return new Date().toLocaleDateString("en-CA");
  },

  // 4. الحصول على اسم اليوم بالعربية
  getArabicDay: () => {
    const days = [
      "الأحد",
      "الاثنين",
      "الثلاثاء",
      "الأربعاء",
      "الخميس",
      "الجمعة",
      "السبت",
    ];
    return days[new Date().getDay()];
  },

  // 5. تحديد الفصل الدراسي الحالي
  getCurrentSemester: () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth() + 1;
    // الافتراض: الفصل الأول ينتهي بنهاية شهر 6
    if (month <= 6) return { key: `${year}_S1`, name: `الفصل الأول ${year}` };
    else return { key: `${year}_S2`, name: `الفصل الثاني ${year}` };
  },

  // 6. عرض تأثير التحميل (Skeleton Loading)
  showSkeleton: (containerId, count = 3) => {
    const cont = document.getElementById(containerId);
    if (!cont) return;
    let html = "";
    for (let i = 0; i < count; i++) {
      html += `
            <div class="bg-slate-900 p-4 rounded-xl border border-slate-800 mb-2 flex items-center gap-3 animate-pulse">
                <div class="w-10 h-10 rounded-full bg-slate-800"></div>
                <div class="flex-1 space-y-2">
                    <div class="h-4 w-1/3 bg-slate-800 rounded"></div>
                    <div class="h-3 w-1/4 bg-slate-800 rounded"></div>
                </div>
            </div>`;
    }
    cont.innerHTML = html;
  },

  // 7. دالة رفع الوسائط (صور/صوت) إلى Cloudinary 🔥
  uploadMedia: async (file) => {
    // التحقق من وجود الإعدادات
    if (!window.CLOUDINARY_CLOUD_NAME || !window.CLOUDINARY_UPLOAD_PRESET) {
      // محاولة استخدام القيم الافتراضية إذا لم تكن موجودة في window
      window.CLOUDINARY_CLOUD_NAME = "dhjtkag3x";
      window.CLOUDINARY_UPLOAD_PRESET = "darbw_preset";
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", window.CLOUDINARY_UPLOAD_PRESET);
    formData.append("resource_type", "auto"); // مهم جداً لقبول الصوت والفيديو

    try {
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${window.CLOUDINARY_CLOUD_NAME}/auto/upload`,
        { method: "POST", body: formData }
      );

      if (!response.ok) throw new Error("فشل الرفع إلى السيرفر");
      const data = await response.json();
      return data.secure_url;
    } catch (e) {
      console.error("Upload Error:", e);
      throw e;
    }
  },
  // 8. تهيئة الدردشة الذكية (AI Chat) 🤖
  initAIChat: () => {
    // 1. تعريف عناصر الدردشة
    const toggleBtn = document.querySelector("button[onclick='toggleAIChat()']");
    const chatWindow = document.getElementById("ai-chat-window");
    const form = document.getElementById("ai-form");
    const input = document.getElementById("ai-user-input");
    const sendBtn = document.getElementById("ai-send-btn");
    const msgList = document.getElementById("ai-messages-list");
    const closeBtn = chatWindow ? chatWindow.querySelector("button") : null;

    // دالة الفتح والإغلاق
    window.toggleAIChat = () => {
      if (chatWindow) chatWindow.classList.toggle("hidden");
    };

    // إذا لم تكن العناصر موجودة، نتوقف
    if (!form || !input || !msgList) return;

    // دالة إضافة رسالة للواجهة
    const appendMsg = (role, text) => {
      const div = document.createElement("div");
      div.className =
        role === "user"
          ? "bg-emerald-600 text-white p-3 rounded-2xl rounded-bl-none text-[11px] self-end max-w-[85%] animate-fade-in"
          : "bg-slate-800 text-slate-200 p-3 rounded-2xl rounded-tr-none text-[11px] self-start max-w-[85%] animate-fade-in";
      div.innerText = text;
      msgList.appendChild(div);
      msgList.scrollTop = msgList.scrollHeight;
      return div;
    };

    // معالجة الإرسال
    form.onsubmit = async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;

      // 1. عرض رسالة المستخدم
      appendMsg("user", text);
      input.value = "";
      if (sendBtn) sendBtn.disabled = true;

      // 2. إظهار "جاري التفكير"
      const typing = appendMsg("ai", "جاري التفكير... ⏳");

      // 3. جلب بيانات المستخدم الحالية
      const userRole = window.currentUserRole || "visitor";
      const userName = window.currentUserName || "زائر";

      // 4. الاتصال بـ Groq
      try {
        const response = await GroqService.ask(text, userRole, userName);
        typing.innerText = response; // تحديث الرسالة بالرد الحقيقي
      } catch (err) {
        typing.innerText = "عذراً، حدث خطأ في الاتصال بالذكاء الاصطناعي.";
        console.error(err);
      } finally {
        if (sendBtn) sendBtn.disabled = false;
        msgList.scrollTop = msgList.scrollHeight;
      }
    };
  },
};

// تصدير الكائن للنافذة العامة
window.Utils = Utils;
