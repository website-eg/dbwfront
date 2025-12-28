// js/services/data-service.js

const DataService = {
  // 1. جلب الحلقات
  getHalaqat: async (teacherId = null) => {
    try {
      let query = db.collection("halaqat");
      if (teacherId) query = query.where("teacherId", "==", teacherId);
      const snap = await query.get();
      return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      console.error("Halaqat Error:", e);
      return [];
    }
  },

  // 2. حفظ البيانات اليومية
  saveDailyProgress: async (studentId, halaqaId, status, data) => {
    const batch = db.batch();
    const date = Utils.getLocalDate();

    let semester = "Unknown";
    try {
      semester = Utils.getCurrentSemester().key;
    } catch (e) { }

    const recordId = `${date}_${studentId}`;

    // تنظيف البيانات
    const isAbsent = status === "absent" || status === "excused";
    const safeScore = (val) => {
      if (isAbsent) return 0;
      let n = Number(val);
      if (isNaN(n) || n < 0) return 0;
      if (n > 3) return 3;
      return n;
    };

    const lessonScore = safeScore(data.scores.lesson);
    const revisionScore = safeScore(data.scores.revision);
    const tilawaScore = safeScore(data.scores.tilawa);
    const homeworkScore = safeScore(data.scores.homework);

    const attRef = db.collection("attendance").doc(recordId);
    const progRef = db.collection("progress").doc(recordId);
    const studentRef = db.collection("students").doc(studentId);

    let shouldIncrementStar = false;
    if (!isAbsent && data.hasStar) {
      try {
        const docSnap = await progRef.get();
        const alreadyHadStar =
          docSnap.exists && docSnap.data().hasStar === true;
        if (!alreadyHadStar) {
          shouldIncrementStar = true;
        }
      } catch (e) {
        console.warn("Star check skipped");
      }
    }

    batch.set(
      attRef,
      {
        studentId,
        halaqaId,
        date,
        semester,
        status,
        updatedAt: new Date(),
      },
      { merge: true }
    );

    batch.set(
      progRef,
      {
        studentId,
        halaqaId,
        date,
        semester,
        status,
        lessonScore,
        revisionScore,
        tilawaScore,
        homeworkScore,
        nextLesson: data.texts.nextLesson || "",
        nextRevision: data.texts.nextRevision || "",
        nextHomework: data.texts.nextHomework || "",
        notes: data.texts.notes || "",
        hasStar: isAbsent ? false : data.hasStar || false,
        updatedAt: new Date(),
      },
      { merge: true }
    );

    if (shouldIncrementStar) {
      batch.update(studentRef, {
        stars: firebase.firestore.FieldValue.increment(1),
      });
    }

    await batch.commit();
  },

  // 3. جلب التقرير اليومي
  getDailyReport: async (date, halaqaId = null) => {
    try {
      let attQuery = db.collection("attendance").where("date", "==", date);
      if (halaqaId) attQuery = attQuery.where("halaqaId", "==", halaqaId);
      const attSnap = await attQuery.get();

      if (attSnap.empty) return [];

      let progQuery = db.collection("progress").where("date", "==", date);
      if (halaqaId) progQuery = progQuery.where("halaqaId", "==", halaqaId);
      const progSnap = await progQuery.get();

      const progMap = {};
      progSnap.forEach((doc) => {
        progMap[doc.data().studentId] = doc.data();
      });

      return attSnap.docs.map((doc) => {
        const att = doc.data();
        return { attendance: att, progress: progMap[att.studentId] || {} };
      });
    } catch (e) {
      return [];
    }
  },

  // 4. أدوات المعلم
  checkExamExists: async (studentId, type, monthKey) => {
    const snap = await db
      .collection("exams")
      .where("studentId", "==", studentId)
      .where("type", "==", type)
      .where("monthKey", "==", monthKey)
      .get();
    return !snap.empty;
  },

  addExam: async (d) => {
    let semester = "Unknown";
    try {
      semester = Utils.getCurrentSemester().key;
    } catch (e) { }
    return await db
      .collection("exams")
      .add({
        ...d,
        date: Utils.getLocalDate(),
        monthKey: Utils.getLocalDate().substring(0, 7),
        semester: semester,
        createdAt: new Date(),
      });
  },

  addAnnouncement: async (d) => {
    return await db
      .collection("announcements")
      .add({ ...d, date: Utils.getLocalDate(), createdAt: new Date() });
  },

  addCertificate: async (d) => {
    return await db
      .collection("certificates")
      .add({ ...d, date: Utils.getLocalDate(), createdAt: new Date() });
  },

  // 5. تقرير الطالب الشامل
  getStudentHistory: async (studentId) => {
    try {
      const attSnap = await db
        .collection("attendance")
        .where("studentId", "==", studentId)
        .limit(20)
        .get();
      if (attSnap.empty) return [];
      let docs = attSnap.docs.map((doc) => doc.data());
      docs.sort((a, b) => new Date(b.date) - new Date(a.date));
      const progSnap = await db
        .collection("progress")
        .where("studentId", "==", studentId)
        .orderBy("date", "desc")
        .limit(20)
        .get();
      let progMap = {};
      progSnap.forEach((d) => (progMap[d.data().date] = d.data()));
      return docs.map((att) => {
        return { attendance: att, progress: progMap[att.date] || {} };
      });
    } catch (e) {
      return [];
    }
  },

  // 6. إرسال رسالة
  sendMessage: async (name, phone, text) => {
    return await db.collection("messages").add({
      name,
      phone,
      text,
      createdAt: new Date(),
      read: false,
    });
  },

  // 🔥 7. إشارات المكالمات (Updated for Jitsi) 🔥
  signalCall: async (senderId, receiverId, callType, senderName, roomName) => {
    // إرسال إشارة "رنين" تحتوي على اسم الغرفة
    return await db.collection("call_signals").doc(receiverId).set(
      {
        callerId: senderId,
        callerName: senderName,
        callType: callType, // 'voice' or 'video'
        roomName: roomName, // ✅ مهم جداً لربط المكالمة
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        status: "ringing",
      },
      { merge: true }
    );
  },

  clearCallSignal: async (userId) => {
    await db.collection("call_signals").doc(userId).delete();
  },

  // 🔥 8. إعدادات النظام (جديد)
  getSystemSettings: async () => {
    try {
      const doc = await db.collection("app_settings").doc("rules").get();
      if (doc.exists) return doc.data();
      // القيم الافتراضية
      return {
        resident: { maxAbsence: 12, requiredDays: ["Sat", "Mon", "Wed"] },
        expat: { maxAbsence: 20, requiredDays: [] },
      };
    } catch (e) {
      console.error("Settings Error:", e);
      return null;
    }
  },

  saveSystemSettings: async (settings) => {
    return await db.collection("app_settings").doc("rules").set(settings, { merge: true });
  },

  // 🔥 9. حفظ بيانات الطالب (مركزي)
  saveStudent: async (studentId, data) => {
    const studentRef = studentId
      ? db.collection("students").doc(studentId)
      : db.collection("students").doc();

    const payload = {
      ...data,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };

    if (!studentId) {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      payload.stars = 0;
    }

    await studentRef.set(payload, { merge: true });
    return studentRef.id;
  },
};

window.DataService = DataService;
