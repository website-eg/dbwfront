// js/services/report-service.js

const ReportService = {
    // جلب الاختبارات
    getStudentExams: async (studentId) => {
        try {
            const snap = await db.collection("exams")
                .where("studentId", "==", studentId)
                .orderBy("createdAt", "desc")
                .limit(10)
                .get();
            return snap.docs.map(doc => doc.data());
        } catch (e) {
            console.warn("Exams load warning:", e);
            return [];
        }
    },

    // جلب الشهادات
    getStudentCertificates: async (studentId) => {
        try {
            const snap = await db.collection("certificates")
                .where("studentId", "==", studentId)
                .orderBy("createdAt", "desc")
                .get();
            return snap.docs.map(doc => doc.data());
        } catch (e) {
            console.warn("Certs load warning:", e);
            return [];
        }
    },

    // 🔥 جلب التنويهات (تم التحديث ليقرأ من النظام الجديد)
    getGeneralAnnouncement: async () => {
        try {
            // القراءة من app_settings بدلاً من settings القديمة
            const doc = await db.collection("app_settings").doc("general_announcements").get();
            return doc.exists ? doc.data() : null;
        } catch (e) { return null; }
    },

    getLatestHalaqaAnnouncement: async (halaqaId) => {
        try {
            const snap = await db.collection("announcements")
                .where("halaqaId", "==", halaqaId)
                .orderBy("createdAt", "desc")
                .limit(1)
                .get();
            return snap.empty ? null : snap.docs[0].data();
        } catch (e) { 
            console.error("Announcements Error (Missing Index?):", e); 
            return null; 
        }
    }
};

window.ReportService = ReportService;