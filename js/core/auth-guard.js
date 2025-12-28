// js/core/auth-guard.js

(function () {
  const path = window.location.pathname;
  const page = path.split("/").pop(); // اسم الصفحة الحالية

  // التحقق من حالة تسجيل الدخول
  auth.onAuthStateChanged(async (user) => {
    // 1. حماية الصفحات الداخلية
    if (
      !user &&
      page !== "login.html" &&
      page !== "index.html" &&
      page !== ""
    ) {
      window.location.href = "login.html";
      return;
    }

    // 2. توجيه المسجلين (إذا دخل صفحة اللوجن وهو مسجل)
    if (user && (page === "login.html" || page === "index.html" || page === "")) {
      // التوجيه المباشر دون إخفاء الصفحة
      redirectUser(user);
      return;
    }

    // 3. التحقق من صلاحية الصفحة (Role-Based Route Protection) 🔥
    if (user) {
      try {
        const token = await user.getIdTokenResult();
        // يمكننا استخدام الـ Claims إذا كانت موجودة، لكن سنعتمد على التوجيه المباشر للحماية القصوى
        // سننتظر حتى نتأكد من الدور من قاعدة البيانات في redirectUser أو هنا

        // التحقق السريع بناءً على اسم الصفحة
        if (page.includes("teacher") || page.includes("admin") || page.includes("parent")) {
          // نطلب التحقق من الدور حالاً
          checkPageAccess(user.uid, page);
        }
      } catch (e) {
        console.error(e);
      }
    }
  });

  // 4. دالة التحقق الصارم من الصلاحيات
  async function checkPageAccess(uid, currentPage) {
    try {
      // جلب بيانات المستخدم
      const userDoc = await db.collection("users").doc(uid).get();
      if (!userDoc.exists) {
        // إذا لم يكن في users، ربما هو طالب في students
        const stDoc = await db.collection("students").doc(uid).get();
        if (stDoc.exists) {
          // هو طالب.. ممنوع يدخل صفحات المعلم أو الأدمن
          if (currentPage.includes("teacher") || currentPage.includes("admin")) {
            window.location.href = "student.html";
          }
          return;
        }
        // ليس موجوداً أصلاً
        auth.signOut();
        window.location.href = "login.html";
        return;
      }

      const role = userDoc.data().role;

      // قواعد التوجيه الصارمة
      if (currentPage.includes("teacher") && role !== "teacher" && role !== "admin") {
        window.location.href = "login.html";
      }
      else if (currentPage.includes("admin") && role !== "admin") {
        window.location.href = "login.html";
      }
      else if (currentPage.includes("parent") && role !== "parent") {
        window.location.href = "login.html";
      }

    } catch (error) {
      console.error("Access Check Error:", error);
      // في حالة الشك، الوجهة الآمنة
      window.location.href = "login.html";
    }
  }

  // 🚨 مؤقت أمان "عالمي": إذا تعطل كل شيء، نظهر الصفحة بعد 2.5 ثانية
  setTimeout(() => {
    const main = document.querySelector("main");
    if (main && getComputedStyle(main).opacity === "0") {
      console.warn("Global Auth Guard Timeout - Forcing Visibility");
      main.style.transition = "opacity 0.5s ease";
      main.style.opacity = "1";
    }
  }, 2500);

  // دالة التوجيه (كما هي بدون تغيير)
  async function redirectUser(user) {
    console.log("🔄 Starting redirectUser for:", user.uid);
    try {
      console.log("🔍 Checking 'users' collection...");
      const userDoc = await db.collection("users").doc(user.uid).get();
      console.log("📄 userDoc exists?", userDoc.exists);

      if (userDoc.exists) {
        const role = userDoc.data().role;
        console.log("👤 User Role:", role);
        if (role === "admin") window.location.href = "admin.html";
        else if (role === "teacher") window.location.href = "teacher.html";
        else if (role === "parent") window.location.href = "parent.html";
        else if (role === "student") window.location.href = "student.html"; // ✅ إضافة توجيه الطالب هنا
        return;
      }

      console.log("🔍 Checking 'students' collection...");
      const stDoc = await db.collection("students").doc(user.uid).get();
      console.log("🎓 stDoc exists?", stDoc.exists);

      if (stDoc.exists) {
        console.log("✅ Student found, redirecting to student.html");
        window.location.href = "student.html";
        return;
      }

      console.warn("❌ No record found in users or students. Signing out.");
      // إذا لم نجد بيانات، نسجل الخروج
      await auth.signOut();
      window.location.href = "login.html";
    } catch (e) {
      console.error("🚨 Redirect Error:", e);
      // في حالة الخطأ، نظهر الصفحة
      const main = document.querySelector("main");
      if (main) main.style.opacity = "1";
    }
  }
})();
