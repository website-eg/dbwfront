// js/services/auth-service.js

const AuthService = {
    // تسجيل الدخول
    login: async (code, password) => {
        const suffix = (typeof DOMAIN_SUFFIX !== 'undefined') ? DOMAIN_SUFFIX : "@bar-parents.com";
        const email = code.trim() + suffix;
        try {
            await auth.signInWithEmailAndPassword(email, password);
            return { success: true };
        } catch (error) {
            // نكتفي بطباعة رسالة عامة للخطأ دون تفاصيل حساسة
            console.error("Login Failed");
            let msg = "بيانات الدخول غير صحيحة";
            if (error.code === 'auth/user-not-found') msg = "الكود غير مسجل";
            if (error.code === 'auth/wrong-password') msg = "كلمة المرور خاطئة";
            throw new Error(msg);
        }
    },

    // تسجيل الخروج
    logout: async () => {
        await auth.signOut();
        window.location.href = "login.html";
    },

    // جلب البيانات (نسخة نظيفة)
    getCurrentUserProfile: async () => {
        const user = auth.currentUser;
        if (!user) return null;

        try {
            // 1. جلب البيانات الأساسية
            let userDoc = await db.collection("users").doc(user.uid).get();
            let userData = userDoc.exists ? userDoc.data() : {};

            // 2. جلب البيانات الأكاديمية
            let studentDoc = await db.collection("students").doc(user.uid).get();
            let studentData = studentDoc.exists ? studentDoc.data() : {};

            // 3. دمج البيانات
            let fullProfile = { 
                uid: user.uid, 
                ...userData, 
                ...studentData 
            };

            // تحديد الرتبة
            if (!fullProfile.role && studentDoc.exists) fullProfile.role = 'student';

            return fullProfile;

        } catch(e) { 
            return null;
        }
    },

    changePassword: async (newPassword) => {
        const user = auth.currentUser;
        if (user) await user.updatePassword(newPassword);
    }
};

window.AuthService = AuthService;