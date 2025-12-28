// js/services/chat-service.js

const ChatService = {
  // 1. معرف المحادثة
  getChatId: (uid1, uid2) => {
    return [uid1, uid2].sort().join("_");
  },

  // 2. تحديث حالة الاتصال (نظام الحضور الحقيقي RTDB)
  setUserStatus: (userId) => {
    // نستخدم الـ Realtime Database لأنها تدعم onDisconnect
    const rtdb = firebase.database();
    const userStatusRef = rtdb.ref("/status/" + userId);
    const amOnline = rtdb.ref(".info/connected");

    amOnline.on("value", (snapshot) => {
      // إذا لم نكن متصلين بالخادم، لا تفعل شيئاً
      if (snapshot.val() === false) {
        return;
      }

      // إذا انقطع الاتصال، حول الحالة إلى أوفلاين
      userStatusRef
        .onDisconnect()
        .set({
          state: "offline",
          last_changed: firebase.database.ServerValue.TIMESTAMP,
        })
        .then(() => {
          // الآن نحن متصلون، حول الحالة إلى أونلاين
          userStatusRef.set({
            state: "online",
            last_changed: firebase.database.ServerValue.TIMESTAMP,
          });
        });
    });
  },

  // 3. مراقبة حالة الطرف الآخر (Read from RTDB)
  listenToUserStatus: (userId, callback) => {
    if (!userId) {
      console.warn("listenToUserStatus called with missing userId");
      callback(false);
      return () => { };
    }

    const rtdb = firebase.database();
    try {
      return rtdb.ref("/status/" + userId).on("value", (snapshot) => {
        if (!snapshot) {
          console.warn("Snapshot is undefined for user:", userId);
          callback(false);
          return;
        }
        const val = snapshot.val();
        const isOnline = val && val.state === "online";
        callback(isOnline);
      });
    } catch (e) {
      console.error("RTDB Error:", e);
      callback(false);
      return () => { };
    }
  },

  // 4. إرسال رسالة
  sendMessage: async (
    senderId,
    receiverId,
    content,
    senderName,
    type = "text",
    fileUrl = null
  ) => {
    const chatId = ChatService.getChatId(senderId, receiverId);
    const chatRef = db.collection("chats").doc(chatId);

    const msgData = {
      text: content || "",
      type: type,
      fileUrl: fileUrl,
      senderId: senderId,
      senderName: senderName,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      read: false, // الحالة المبدئية
    };

    await chatRef.collection("messages").add(msgData);

    let lastMsgPreview = content;
    if (type === "image") lastMsgPreview = "📷 صورة";
    if (type === "audio") lastMsgPreview = "🎤 رسالة صوتية";

    await chatRef.set(
      {
        participants: [senderId, receiverId],
        lastMessage: lastMsgPreview,
        lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
        userNames: { [senderId]: senderName },
      },
      { merge: true }
    );
  },

  // 5. الاستماع للرسائل (محدث)
  subscribeToChat: (currentUserId, otherUserId, callback) => {
    const chatId = ChatService.getChatId(currentUserId, otherUserId);

    // عند فتح الشات، نقوم بقراءة الرسائل غير المقروءة فوراً
    const markRead = async () => {
      const batch = db.batch();
      const unread = await db
        .collection("chats")
        .doc(chatId)
        .collection("messages")
        .where("read", "==", false)
        .where("senderId", "==", otherUserId)
        .get();
      unread.forEach((doc) => batch.update(doc.ref, { read: true }));
      if (!unread.empty) await batch.commit();
    };
    markRead();

    return db
      .collection("chats")
      .doc(chatId)
      .collection("messages")
      .orderBy("createdAt", "asc")
      .limit(50)
      .onSnapshot((snapshot) => {
        // إذا وصلت رسالة جديدة وأنا فاتح الشات، علم عليها مقروءة
        snapshot.docChanges().forEach((change) => {
          if (change.type === "added") {
            const msg = change.doc.data();
            if (msg.senderId === otherUserId && !msg.read) {
              change.doc.ref.update({ read: true });
            }
          }
        });

        const messages = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        callback(messages);
      });
  },

  checkUnreadMessages: (currentUserId, callback) => {
    return db
      .collection("chats")
      .where("participants", "array-contains", currentUserId)
      .onSnapshot((snapshot) => {
        callback(snapshot.size > 0);
      });
  },
};

window.ChatService = ChatService;
