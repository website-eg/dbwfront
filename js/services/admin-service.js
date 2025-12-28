// js/services/admin-service.js

// ✅ تعريف الامتداد
window.DOMAIN_SUFFIX = "@bar-parents.com";

const AdminService = {
  // 1. الإحصائيات (تم التحسين لتوفير الكوتة) 🔥
  getStats: async () => {
    try {
      // استخدام count() بدلاً من جلب البيانات كاملة
      const stSnap = await db.collection("students").count().get();
      const haSnap = await db.collection("halaqat").count().get();
      const msgSnap = await db.collection("messages").count().get();

      // للمعلمين (مع شرط البحث)
      const teQuery = db.collection("users").where("role", "==", "teacher");
      const teSnap = await teQuery.count().get();

      return {
        students: stSnap.data().count || 0,
        teachers: teSnap.data().count || 0,
        halaqat: haSnap.data().count || 0,
        messages: msgSnap.data().count || 0,
      };
    } catch (e) {
      console.error("Stats Error:", e);
      // في حالة حدوث خطأ أو عدم دعم النسخة لـ count
      return { students: "-", teachers: "-", halaqat: "-", messages: "-" };
    }
  },

  // 2. إدارة المستخدمين
  getUsersByRole: async (role) => {
    const snap = await db
      .collection("users")
      .where("role", "==", role)
      .orderBy("createdAt", "asc")
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  },

  createUser: async (userData) => {
    let secApp = firebase.initializeApp(window.firebaseConfig, "SecondaryApp");
    try {
      const email = userData.code + window.DOMAIN_SUFFIX;
      const cred = await secApp
        .auth()
        .createUserWithEmailAndPassword(email, "dbw2025");
      await db
        .collection("users")
        .doc(cred.user.uid)
        .set({
          ...userData,
          email,
          createdAt: new Date(),
        });
      return { success: true };
    } catch (e) {
      throw e;
    } finally {
      if (secApp) secApp.delete();
    }
  },

  // دالة الاتصال بالسيرفر لتحديث الإيميل
  updateUserEmailViaServer: async (uid, newEmail) => {
    const API_URL = "https://dbwback2.vercel.app/api/update-email";
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, newEmail }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      return true;
    } catch (e) {
      console.error("Email Update Error:", e);
      throw new Error("فشل تحديث الإيميل: " + e.message);
    }
  },

  // ✅ دالة تحديث الطالب
  updateStudent: async (id, data) => {
    // 1. التحقق: هل تغير الكود؟
    let codeChanged = false;
    let newEmail = "";

    if (data.code) {
      const currentDoc = await db.collection("students").doc(id).get();
      const currentData = currentDoc.data();

      // مقارنة الكود
      if (String(currentData.code) !== String(data.code)) {
        codeChanged = true;
        newEmail = data.code + window.DOMAIN_SUFFIX;
      }
    }

    // 2. تحديث الإيميل في السيرفر إذا تغير الكود
    if (codeChanged) {
      await AdminService.updateUserEmailViaServer(id, newEmail);
    }

    // 3. تحديث Firestore
    await db.collection("students").doc(id).update(data);

    // 4. تحديث سجل المستخدم
    if (data.fullName || data.code) {
      const updatePayload = { fullName: data.fullName };
      if (data.code) {
        updatePayload.code = data.code;
        updatePayload.email = data.code + window.DOMAIN_SUFFIX;
      }
      await db.collection("users").doc(id).update(updatePayload);
    }
  },

  // 🔥 دالة الحذف النهائي (Auth + Firestore)
  deleteUser: async (id, collection = "users") => {
    // 1. محاولة حذف الحساب من Auth عبر السيرفر
    try {
      await fetch("https://dbwback2.vercel.app/api/delete-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: id }),
      });
    } catch (e) {
      console.warn("Auth delete warning:", e);
    }

    // 2. حذف البيانات المرتبطة من Firestore
    const deleteChunks = async (coll, field) => {
      while (true) {
        const snap = await db
          .collection(coll)
          .where(field, "==", id)
          .limit(400)
          .get();
        if (snap.empty) break;
        const batch = db.batch();
        snap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      }
    };

    try {
      if (collection === "students") {
        await Promise.all([
          deleteChunks("attendance", "studentId"),
          deleteChunks("progress", "studentId"),
          deleteChunks("exams", "studentId"),
          deleteChunks("redemptions", "studentId"),
        ]);
        await db.collection("students").doc(id).delete();
      } else {
        await db.collection(collection).doc(id).delete();
      }
      // حذف من جدول المستخدمين
      await db.collection("users").doc(id).delete();
    } catch (e) {
      console.error("Delete Firestore Error:", e);
      throw new Error("حدث خطأ أثناء حذف البيانات.");
    }
  },

  // 3. إدارة الحلقات
  getHalaqat: async () => {
    const snap = await db
      .collection("halaqat")
      .orderBy("createdAt", "asc")
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  },

  saveHalaqa: async (data, id = null) => {
    if (id && id !== "") {
      await db.collection("halaqat").doc(id).update(data);
    } else {
      await db.collection("halaqat").add({ ...data, createdAt: new Date() });
    }
  },

  deleteHalaqa: async (id) => {
    await db.collection("halaqat").doc(id).delete();
  },

  // 4. إدارة الطلاب
  getAllStudents: async () => {
    const snap = await db
      .collection("students")
      .orderBy("createdAt", "asc")
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  },

  createStudent: async (sData) => {
    let secApp = firebase.initializeApp(
      window.firebaseConfig,
      "SecondaryApp_St"
    );
    try {
      const email = sData.code + window.DOMAIN_SUFFIX;
      const cred = await secApp
        .auth()
        .createUserWithEmailAndPassword(email, "dbw2025");
      const uid = cred.user.uid;
      const batch = db.batch();

      batch.set(db.collection("users").doc(uid), {
        fullName: sData.fullName,
        code: sData.code,
        role: "student",
        email: email,
        createdAt: new Date(),
      });

      batch.set(db.collection("students").doc(uid), {
        uid: uid,
        ...sData,
        stars: 0,
        sard: [],
        createdAt: new Date(),
      });

      await batch.commit();
      return { success: true };
    } catch (e) {
      throw e;
    } finally {
      if (secApp) secApp.delete();
    }
  },

  // 5. المتجر
  addStoreItem: async (data) => {
    await db.collection("store_items").add({ ...data, createdAt: new Date() });
  },

  getStoreItems: async () => {
    const snap = await db
      .collection("store_items")
      .orderBy("createdAt", "desc")
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  },

  deleteStoreItem: async (id) => {
    await db.collection("store_items").doc(id).delete();
  },

  getPendingRedemptions: async () => {
    const snap = await db
      .collection("redemptions")
      .where("status", "==", "pending")
      .orderBy("createdAt", "desc")
      .get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  approveRedemption: async (reqId, studentId, cost) => {
    await db
      .collection("redemptions")
      .doc(reqId)
      .update({ status: "approved", processedAt: new Date() });
  },

  rejectRedemption: async (reqId, studentId, cost) => {
    const batch = db.batch();
    batch.update(db.collection("redemptions").doc(reqId), {
      status: "rejected",
      processedAt: new Date(),
    });
    batch.update(db.collection("students").doc(studentId), {
      stars: firebase.firestore.FieldValue.increment(Number(cost)),
    });
    await batch.commit();
  },

  // 6. الترقية الآلية والجوائز
  getStudentRewards: async (studentId) => {
    try {
      const snap = await db
        .collection("redemptions")
        .where("studentId", "==", studentId)
        .where("status", "==", "approved")
        .orderBy("processedAt", "desc")
        .get();
      return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      return [];
    }
  },

  promoteReserveStudents: async () => {
    const batch = db.batch();
    const date = new Date();
    // تحديد نطاق الشهر الحالي
    const firstDay = new Date(date.getFullYear(), date.getMonth(), 1)
      .toISOString()
      .split("T")[0];
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0)
      .toISOString()
      .split("T")[0];

    const targetHalaqaSnap = await db
      .collection("halaqat")
      .where("name", "==", "أساسي جديد")
      .limit(1)
      .get();
    if (targetHalaqaSnap.empty)
      throw new Error("يرجى إنشاء حلقة باسم 'أساسي جديد' أولاً.");

    const targetHalaqaId = targetHalaqaSnap.docs[0].id;
    const targetHalaqaName = targetHalaqaSnap.docs[0].data().name;

    const reserveStudents = await db
      .collection("students")
      .where("type", "==", "reserve")
      .get();
    let count = 0;

    for (const doc of reserveStudents.docs) {
      const sid = doc.id;
      let eligible = true;

      // فحص الحضور والدرجات
      const progressSnap = await db
        .collection("progress")
        .where("studentId", "==", sid)
        .where("date", ">=", firstDay)
        .where("date", "<=", lastDay)
        .get();

      if (progressSnap.empty) eligible = false;

      progressSnap.forEach((p) => {
        const d = p.data();
        if (d.status === "present") {
          if (
            Number(d.lessonScore) < 3 ||
            Number(d.revisionScore) < 3 ||
            Number(d.tilawaScore) < 3 ||
            Number(d.homeworkScore) < 3
          ) {
            eligible = false;
          }
        }
      });

      // فحص الاختبارات
      if (eligible) {
        const exams = await db
          .collection("exams")
          .where("studentId", "==", sid)
          .where("date", ">=", firstDay)
          .where("date", "<=", lastDay)
          .get();

        if (exams.empty) eligible = false;

        exams.forEach((e) => {
          if (Number(e.data().score) < 45) eligible = false;
        });
      }

      // الترقية
      if (eligible) {
        batch.update(db.collection("students").doc(sid), {
          type: "main",
          halaqaId: targetHalaqaId,
          halaqaName: targetHalaqaName,
        });
        count++;
      }
    }

    if (count > 0) await batch.commit();
    return {
      count: count,
      message: `تم ترقية ${count} طالب بنجاح إلى 'أساسي جديد'`,
    };
  },

  // 7. إدارة الرسائل والتنويهات
  getMessages: async () => {
    const snap = await db
      .collection("messages")
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  },

  deleteMessage: async (id) => {
    await db.collection("messages").doc(id).delete();
  },

  getAllTeacherAnnouncements: async () => {
    try {
      const snap = await db
        .collection("announcements")
        .orderBy("createdAt", "desc")
        .limit(20)
        .get();
      return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      return [];
    }
  },

  deleteTeacherAnnouncement: async (id) => {
    await db.collection("announcements").doc(id).delete();
  },

  clearGeneralAnnouncement: async () => {
    await db.collection("app_settings").doc("general_announcements").set({
      message: "",
      isVisible: false,
      type: "bg-blue-900/50 border-blue-500",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  },

  // 8. المستودع
  saveWarehouseMetadata: async (metadata) => {
    try {
      await db
        .collection("warehouse_files")
        .add({ ...metadata, createdAt: new Date() });
      return { success: true };
    } catch (e) {
      console.error("Firestore Save Metadata Error:", e);
      throw new Error("فشل حفظ بيانات الملف في Firestore.");
    }
  },

  getWarehouseFiles: async () => {
    try {
      const snap = await db
        .collection("warehouse_files")
        .orderBy("createdAt", "desc")
        .get();
      return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      return [];
    }
  },

  deleteWarehouseFile: async (id) => {
    await db.collection("warehouse_files").doc(id).delete();
  },
};

window.AdminService = AdminService;
