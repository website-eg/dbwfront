// js/pages/login-page.js

let loginScanner = null;

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("login-form");
  const codeIn = document.getElementById("code");
  const passIn = document.getElementById("password");
  const btn = document.getElementById("login-submit");
  const errBox = document.getElementById("login-error");

  // زر إظهار/إخفاء كلمة المرور
  document.getElementById("toggle-password")?.addEventListener("click", (e) => {
    const type = passIn.type === "password" ? "text" : "password";
    passIn.type = type;
    e.target.textContent = type === "password" ? "إظهار" : "إخفاء";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    await performLogin(codeIn.value.trim(), passIn.value);
  });
});

// دالة تسجيل الدخول الموحدة
async function performLogin(code, password) {
  const btn = document.getElementById("login-submit");
  const errBox = document.getElementById("login-error");

  if (!code || !password) return;

  btn.disabled = true;
  btn.innerHTML = `<span class="animate-pulse">جاري التحقق...</span>`;
  errBox.classList.add("hidden");

  try {
    await window.AuthService.login(code, password);

    btn.innerHTML = "تم الدخول بنجاح! 🔓";
    btn.classList.remove("bg-emerald-500", "hover:bg-emerald-400");
    btn.classList.add("bg-green-600");

    setTimeout(() => {
      window.location.href = "features.html";
    }, 1000);
  } catch (error) {
    console.error(error);
    errBox.textContent = error.message;
    errBox.classList.remove("hidden");
    btn.disabled = false;
    btn.innerHTML = "دخول إلى لوحة المتابعة";
    btn.classList.add("bg-emerald-500", "hover:bg-emerald-400");
    btn.classList.remove("bg-green-600");
  }
}

// ==========================================
//  منطق ماسح QR Code (النسخة الأكثر استقراراً)
// ==========================================

let isScannerRunning = false;

window.startLoginScanner = () => {
  // 1. التأكد من أن المكتبة محملة
  if (typeof Html5Qrcode === "undefined") {
    ui.toast(
      "خطأ: مكتبة المسح غير موجودة. تأكد من إضافة السكربت في login.html"
    );
    return;
  }

  const modal = document.getElementById("qr-modal-overlay");
  modal.classList.remove("hidden");

  if (isScannerRunning) return;

  // تنظيف العنصر
  document.getElementById("qr-reader").innerHTML = "";

  loginScanner = new Html5Qrcode("qr-reader");

  // إعدادات مبسطة جداً لضمان العمل على كل الأجهزة
  const config = {
    fps: 10,
    qrbox: 250, // مربع المسح
    // تم إزالة aspectRatio لأنه يسبب مشاكل في بعض الهواتف
  };

  // محاولة التشغيل
  loginScanner
    .start(
      { facingMode: "environment" }, // الكاميرا الخلفية
      config,
      onLoginScanSuccess,
      (errorMessage) => {
        // نتجاهل أخطاء المسح المستمرة (scanning...)
      }
    )
    .then(() => {
      isScannerRunning = true;
      console.log("✅ الكاميرا تعمل بنجاح");
    })
    .catch((err) => {
      console.error("Camera Error:", err);

      // 🔥 تحليل وعرض سبب الخطأ للمستخدم
      let msg = "تعذر تشغيل الكاميرا.";
      if (err.name === "NotAllowedError") {
        msg =
          "تم رفض إذن الكاميرا. يرجى السماح للموقع باستخدام الكاميرا من إعدادات المتصفح.";
      } else if (err.name === "NotFoundError") {
        msg = "لا توجد كاميرا في هذا الجهاز.";
      } else if (err.name === "NotReadableError") {
        msg = "الكاميرا مشغولة ببرنامج آخر أو يوجد خلل في النظام.";
      } else if (
        location.protocol !== "https:" &&
        location.hostname !== "localhost"
      ) {
        msg = "الكاميرا لا تعمل إلا على اتصال آمن (HTTPS).";
      }

      ui.toast("⚠️ " + msg + "\n\n(" + err + ")");
      forceStopScanner();
    });
};

window.forceStopScanner = async () => {
  const modal = document.getElementById("qr-modal-overlay");
  if (modal) modal.classList.add("hidden");

  if (loginScanner && isScannerRunning) {
    try {
      await loginScanner.stop();
    } catch (e) {
      console.warn("Stop error:", e);
    }
    try {
      loginScanner.clear();
    } catch (e) {}

    isScannerRunning = false;
    loginScanner = null;
  }
};

function onLoginScanSuccess(decodedText) {
  // إيقاف وتشغيل صوت (اختياري)
  forceStopScanner();

  const parts = decodedText.split(":::");
  const codeInput = document.getElementById("code");
  const passInput = document.getElementById("password");

  if (parts.length === 2) {
    codeInput.value = parts[0];
    passInput.value = parts[1];
    ui.toast("جاري الدخول... 🔓", "success");
    performLogin(parts[0], parts[1]);
  } else {
    codeInput.value = decodedText;
    passInput.value = "dbw2025";
    ui.toast("تم قراءة الكود", "info");
    performLogin(decodedText, "dbw2025");
  }
}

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
