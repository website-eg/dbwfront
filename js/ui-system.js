/* ==========================================
   💎 DarbwUI v3.0 - واجهة المستخدم الفاخرة
   ========================================== */

class DarbwUI {
    constructor() {
        this.initStyles();
        this.createContainers();
    }

    initStyles() {
        const style = document.createElement('style');
        style.innerHTML = `
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@500;700;800&display=swap');

            /* --- حاوية الإشعارات (أعلى اليمين) --- */
            #darbw-toast-container {
                position: fixed; top: 24px; right: 24px; z-index: 999999;
                display: flex; flex-direction: column; gap: 12px; pointer-events: none;
            }

            /* --- تصميم الإشعار (Toast) --- */
            .darbw-toast {
                position: relative; min-width: 320px; max-width: 400px;
                background: rgba(15, 23, 42, 0.95);
                backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: white; padding: 16px; border-radius: 16px;
                box-shadow: 0 10px 40px -10px rgba(0,0,0,0.5);
                display: flex; align-items: flex-start; gap: 14px;
                transform: translateX(120%); opacity: 0;
                transition: all 0.5s cubic-bezier(0.19, 1, 0.22, 1);
                pointer-events: auto; font-family: 'Cairo', sans-serif;
                overflow: hidden; direction: rtl;
            }
            .darbw-toast.show { transform: translateX(0); opacity: 1; }

            .darbw-icon-box {
                width: 38px; height: 38px; border-radius: 12px;
                display: flex; align-items: center; justify-content: center;
                font-size: 18px; flex-shrink: 0;
                background: rgba(255,255,255,0.05);
                border: 1px solid rgba(255,255,255,0.1);
            }
            .darbw-toast-content { flex: 1; }
            .darbw-toast-title { font-weight: 800; font-size: 14px; margin-bottom: 4px; }
            .darbw-toast-msg { font-size: 12px; color: #94a3b8; line-height: 1.6; }
            
            /* شريط الوقت */
            .darbw-progress {
                position: absolute; bottom: 0; right: 0; height: 3px;
                background: rgba(255,255,255,0.2); width: 100%;
                animation: darbw-progress 4s linear forwards;
            }
            @keyframes darbw-progress { to { width: 0%; } }

            /* ألوان الإشعارات */
            .toast-success .darbw-icon-box { color: #34d399; background: rgba(16, 185, 129, 0.1); box-shadow: 0 0 15px rgba(16, 185, 129, 0.2); }
            .toast-success .darbw-progress { background: #10b981; }
            .toast-error .darbw-icon-box { color: #f87171; background: rgba(239, 68, 68, 0.1); box-shadow: 0 0 15px rgba(239, 68, 68, 0.2); }
            .toast-error .darbw-progress { background: #ef4444; }

            /* --- تصميم النافذة المنبثقة (Modal) الجديد --- */
            .darbw-modal-overlay {
                position: fixed; inset: 0; background: rgba(0, 0, 0, 0.85);
                backdrop-filter: blur(8px); z-index: 100001;
                display: flex; align-items: center; justify-content: center;
                opacity: 0; visibility: hidden; transition: all 0.3s ease;
            }
            .darbw-modal-overlay.open { opacity: 1; visibility: visible; }

            .darbw-modal {
                background: #0f172a; 
                border: 1px solid rgba(255,255,255,0.1);
                padding: 0; border-radius: 24px;
                width: 90%; max-width: 400px;
                text-align: center; font-family: 'Cairo', sans-serif;
                transform: scale(0.9) translateY(20px);
                transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
                box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
                overflow: hidden;
            }
            .darbw-modal-overlay.open .darbw-modal { transform: scale(1) translateY(0); }

            .modal-header {
                padding: 30px 20px 10px;
                background: linear-gradient(to bottom, #1e293b, #0f172a);
            }
            
            .modal-icon-lg {
                width: 70px; height: 70px; margin: 0 auto 20px;
                background: linear-gradient(135deg, rgba(255,255,255,0.05), rgba(255,255,255,0.01));
                border: 1px solid rgba(255,255,255,0.1);
                border-radius: 50%;
                display: flex; align-items: center; justify-content: center;
                font-size: 32px;
                animation: floatIcon 3s ease-in-out infinite;
                box-shadow: 0 0 30px rgba(16, 185, 129, 0.1);
            }
            @keyframes floatIcon { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }

            .modal-title { color: white; margin-bottom: 10px; font-size: 18px; font-weight: 800; }
            .modal-desc { color: #94a3b8; font-size: 14px; line-height: 1.6; padding: 0 20px; margin-bottom: 25px; }

            /* --- تصميم الأزرار الجديد --- */
            .modal-actions {
                background: #1e293b;
                padding: 20px;
                display: grid; grid-template-columns: 1fr 1fr; gap: 15px;
                border-top: 1px solid rgba(255,255,255,0.05);
            }

            .d-btn {
                padding: 12px; border-radius: 12px; font-size: 14px; font-weight: 700;
                cursor: pointer; border: none; transition: all 0.2s;
                display: flex; align-items: center; justify-content: center; gap: 8px;
            }

            /* زر التأكيد (الجميل) */
            .btn-confirm {
                background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                color: white;
                box-shadow: 0 4px 15px rgba(16, 185, 129, 0.3), inset 0 1px 0 rgba(255,255,255,0.2);
                border: 1px solid #059669;
            }
            .btn-confirm:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 25px rgba(16, 185, 129, 0.4), inset 0 1px 0 rgba(255,255,255,0.2);
            }
            .btn-confirm:active { transform: translateY(0); }

            /* زر الإلغاء */
            .btn-cancel {
                background: transparent;
                color: #cbd5e1;
                border: 1px solid #475569;
            }
            .btn-cancel:hover {
                background: rgba(255,255,255,0.05);
                color: white; border-color: #94a3b8;
            }
        `;
        document.head.appendChild(style);
    }

    createContainers() {
        if (!document.getElementById('darbw-toast-container')) {
            const container = document.createElement('div');
            container.id = 'darbw-toast-container';
            document.body.appendChild(container);
        }
    }

    // 1. إشعار (Toast)
    toast(title, message, type = 'success') {
        const container = document.getElementById('darbw-toast-container');
        const toast = document.createElement('div');

        let icon = type === 'error' ? '✕' : (type === 'warning' ? '!' : '✓');
        toast.className = `darbw-toast toast-${type}`;

        toast.innerHTML = `
            <div class="darbw-icon-box">${icon}</div>
            <div class="darbw-toast-content">
                <div class="darbw-toast-title">${title}</div>
                <div class="darbw-toast-msg">${message}</div>
            </div>
            <div class="darbw-progress"></div>
        `;

        container.prepend(toast);
        this.playSound(type);

        requestAnimationFrame(() => setTimeout(() => toast.classList.add('show'), 10));
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(120%)';
            setTimeout(() => toast.remove(), 500);
        }, 4000);
    }

    // 2. نافذة التأكيد (المطورة)
    // في ملف js/ui-system.js

    // التعديل: أضفنا معامل جديد في النهاية اسمه icon
    confirm(title, message, onConfirm, onCancel, icon = '🚀') {
        const overlay = document.createElement('div');
        overlay.className = 'darbw-modal-overlay open';

        overlay.innerHTML = `
            <div class="darbw-modal">
                <div class="modal-header">
                    <div class="modal-icon-lg">${icon}</div> <h3 class="modal-title">${title}</h3>
                    <p class="modal-desc">${message}</p>
                </div>
                <div class="modal-actions">
                    <button class="d-btn btn-cancel" id="cancel-btn">إلغاء</button>
                    <button class="d-btn btn-confirm" id="confirm-btn">نعم، نفذ</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        const close = () => {
            overlay.classList.remove('open');
            setTimeout(() => overlay.remove(), 400);
        };

        // التعامل مع زر الإلغاء
        document.getElementById('cancel-btn').onclick = () => {
            close();
            if (onCancel) onCancel();
        };

        // التعامل مع زر التأكيد
        const confirmBtn = document.getElementById('confirm-btn');
        // تغيير لون الزر للأحمر إذا كان العنوان يحتوي على "حذف"
        if (title.includes("حذف") || title.includes("Delete")) {
            confirmBtn.style.background = "linear-gradient(135deg, #ef4444, #b91c1c)";
            confirmBtn.style.boxShadow = "0 4px 15px rgba(239, 68, 68, 0.3)";
            confirmBtn.style.border = "1px solid #b91c1c";
        }

        confirmBtn.onclick = () => {
            close();
            if (onConfirm) onConfirm();
        };

        this.playSound('popup');
    }

    playSound(type) {
        // مكان لإضافة الأصوات مستقبلاً
    }
}

// تهيئة النظام
window.ui = new DarbwUI();