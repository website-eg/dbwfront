/* ==========================================
   📖 خدمات القاعدة النورانية (QaidaService)
   - توحيد منطق العرض والحفظ
   - إدارة الاشتراكات
   ========================================== */

class QaidaService {
    constructor() {
        this.db = firebase.firestore();
    }

    /**
     * حساب ألوان مربعات الشبكة بناءً على التقدم
     * @param {Object} progression - حالة التقدم المخزنة في Firebase
     * @param {Number} lessonNum - رقم الدرس الحالي
     * @returns {Object} map of index -> color class
     */
    calculateGridColors(progression, lessonNum) {
        const doneFrom = parseInt(progression.doneFrom) || 0;
        const doneTo = parseInt(progression.doneTo) || 0;
        const nextFrom = parseInt(progression.nextFrom) || 0;
        const nextTo = parseInt(progression.nextTo) || 0;

        // جلب عدد العناصر في الدرس
        const lessonData = QAIDA_BOOK_DATA[lessonNum];
        const itemsCount = lessonData ? lessonData.content.length : 30;

        const gridState = {};

        for (let i = 1; i <= itemsCount; i++) {
            let status = 'none';
            if (i >= nextFrom && i <= nextTo && nextFrom > 0) {
                status = 'next';
            } else if (i >= doneFrom && i <= doneTo && doneFrom > 0) {
                status = 'done';
            }
            gridState[i] = status;
        }

        return gridState;
    }

    /**
     * حفظ تقدم الطالب اليومي (للمعلم)
     * @param {String} studentId 
     * @param {String} halaqaId 
     * @param {Object} inputData - البيانات المدخلة من المعلم
     */
    async saveDailyProgress(studentId, halaqaId, inputData) {
        try {
            const date = Utils.getLocalDate();
            const recordId = `${date}_${studentId}`;
            const semester = Utils.getCurrentSemester().key;

            // 1. تجهيز بيانات الشبكة
            const gridState = inputData.gridState || {};

            // 2. تحديث الحضور
            await this.db.collection("attendance").doc(recordId).set({
                studentId, halaqaId, date, semester,
                status: inputData.status,
                updatedAt: new Date()
            }, { merge: true });

            // 3. تحديث سجل التقدم اليومي
            await this.db.collection("progress").doc(recordId).set({
                isQaida: true,
                currentLevel: inputData.lessonNum,
                studentId, halaqaId, date, semester, status: inputData.status,
                scores: inputData.scores,
                grid: gridState,
                texts: inputData.texts,
                hasStar: inputData.hasStar,
                updatedAt: new Date()
            }, { merge: true });

            // 4. تحديث ملف الطالب (Profile)
            // ملاحظة: هنا تمت إزالة financialStatus: 'paid' بناءً على طلب المستخدم
            const updateObj = {
                currentLevel: inputData.lessonNum,
                qaidaProgression: {
                    ...gridState,
                    doneFrom: inputData.fromVal,
                    doneTo: inputData.toVal,
                    nextFrom: inputData.nextFromVal,
                    nextTo: inputData.nextToVal
                },
                lastQaidaUpdate: new Date()
            };

            if (inputData.hasStar) {
                updateObj.stars = firebase.firestore.FieldValue.increment(1);
            }

            // إدارة الاشتراك: إذا تم الدفع (يحددها المعلم أو النظام بشكل منفصل، هنا فقط نتحقق)
            // يمكن إضافة منطق هنا إذا كان هناك "زر دفع" خاص، لكن حالياً نترك الاشتراك كما هو

            await this.db.collection("students").doc(studentId).update(updateObj);

            return { success: true };

        } catch (error) {
            console.error("QaidaService Save Error:", error);
            throw error;
        }
    }

    /**
     * التحقق من صلاحية اشتراك الطالب (30 يوم من تاريخ الدفع)
     * @param {Object} studentData 
     * @returns {Boolean}
     */
    isSubscriptionActive(studentData) {
        if (!studentData.subscriptionStartDate) return false; // لم يدفع بعد

        const startDate = new Date(studentData.subscriptionStartDate.toDate());
        const today = new Date();

        // حساب فرق الأيام
        const diffTime = Math.abs(today - startDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        return diffDays <= 30;
    }

    /**
     * التحقق من هل هذا الدرس مفتوح للطالب؟
     * @param {Number} studentLevel 
     * @param {Number} targetLesson 
     * @returns {Boolean}
     */
    isLessonUnlocked(studentLevel, targetLesson) {
        return targetLesson <= (studentLevel || 1);
    }
}

// تصدير نسخة واحدة للاستخدام العام
window.qaidaService = new QaidaService(); // ✅ Renamed to avoid Class/Instance conflict
