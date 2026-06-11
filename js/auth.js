// auth.js — login / logout / session / role guard.

(function (global) {
  const { Store } = global.CE;

  const Auth = {
    // Look up by roll or by special "staff" string for admin.
    login(identifier, pin, role) {
      const users = Store.get("users", []);
      const u = users.find(
        (x) =>
          (x.roll.toLowerCase() === identifier.toLowerCase().trim() ||
            x.name.toLowerCase() === identifier.toLowerCase().trim()) &&
          x.pin === pin &&
          x.role === role
      );
      if (!u) return { ok: false, reason: "Invalid credentials for this role." };
      Store.set("session", { userId: u.id, loginAt: Date.now() });
      return { ok: true, user: u };
    },

    logout() {
      Store.remove("session");
    },

    currentUser() {
      const s = Store.get("session");
      if (!s) return null;
      const users = Store.get("users", []);
      return users.find((u) => u.id === s.userId) || null;
    },

    // Guard a page — redirect if not logged-in or wrong role.
    require(role) {
      const u = this.currentUser();
      if (!u) {
        location.href = "index.html";
        return null;
      }
      if (role && u.role !== role) {
        // Send them to the right shell.
        location.href = u.role === "admin" ? "admin.html" : "app.html";
        return null;
      }
      return u;
    },

    // Persist arbitrary fields on the current user (used by wallet top-ups).
    updateCurrentUser(patch) {
      const u = this.currentUser();
      if (!u) return null;
      const users = Store.get("users", []);
      const i = users.findIndex((x) => x.id === u.id);
      if (i < 0) return null;
      users[i] = { ...users[i], ...patch };
      Store.set("users", users);
      return users[i];
    },
  };

  global.CE.Auth = Auth;
})(window);
