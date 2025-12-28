// js/services/ai-service.js

const AIService = {
    /**
     * إرسال استفسار للذكاء الاصطناعي
     * @param {String} userPrompt السؤال
     * @param {String} role دور المستخدم (طالب، معلم، إلخ)
     * @param {String} userName اسم المستخدم
     * @returns {Promise<String|Object>} الرد (نص أو JSON)
     */
    async ask(userPrompt, role = "student", userName = "زائر") {
        try {
            const response = await fetch("/api/command-parser", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    messages: [
                        {
                            role: "user",
                            content: `المستخدم: ${userName}، الدور: ${role}. السؤال: ${userPrompt}`,
                        },
                    ],
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || "خطأ في السيرفر");
            }

            const data = await response.json();

            // محاولة معالجة الرد إذا كان JSON (للأوامر الإدارية) أو نصي (للاستفسارات)
            try {
                return JSON.parse(data.content);
            } catch (e) {
                return data.content;
            }
        } catch (error) {
            console.error("AIService Error:", error);
            throw error;
        }
    },

    /**
     * تحليل الصور (Vision)
     * @param {String} imageBase64 الصورة بصيغة Base64
     * @returns {Promise<Object>} نتيجة التحليل
     */
    async analyzeImage(imageBase64) {
        try {
            const response = await fetch("/api/analyze-image", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ imageBase64 }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || data.details || "خطأ غير معروف في تحليل الصورة");
            }

            return data;
        } catch (error) {
            console.error("AIService Vision Error:", error);
            throw error;
        }
    },
};

// تصدير النسخة عالمياً
window.AIService = AIService;
window.GroqService = AIService; // ⚠️ Backward Compatibility: الحفاظ على الاسم القديم مؤقتاً لمنع توقف الكود القديم
