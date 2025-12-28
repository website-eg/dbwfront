// js/services/user-service.js

const UserService = {
    getStudents: async (halaqaId = null) => {
        try {
            let query = db.collection("students");
            if (halaqaId) query = query.where("halaqaId", "==", halaqaId);
            const snap = await query.get();
            return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (e) {
            console.error("Error getting students:", e);
            return [];
        }
    }
};

window.UserService = UserService;