// router.js — minimal hash router.
// Routes are registered with handlers that receive (params, container).

(function (global) {
  const Router = {
    routes: {},
    container: null,
    notFound: null,

    init(containerSel, routes, opts = {}) {
      this.container = document.querySelector(containerSel);
      this.routes = routes;
      this.notFound = opts.notFound || ((c) => (c.innerHTML = "<p>Not found</p>"));
      window.addEventListener("hashchange", () => this.handle());
      this.handle();
    },

    navigate(hash) {
      if (location.hash === hash) {
        // Re-fire even if same hash, in case data changed.
        this.handle();
      } else {
        location.hash = hash;
      }
    },

    handle() {
      const raw = location.hash.replace(/^#/, "") || "/";
      // Highlight matching nav links.
      document.querySelectorAll("[data-route]").forEach((a) => {
        a.classList.toggle("active", a.dataset.route === raw);
      });

      const handler = this.routes[raw] || this.routes[raw.split("?")[0]];
      if (handler) {
        this.container.scrollTo?.(0, 0);
        window.scrollTo(0, 0);
        handler(this.container);
      } else {
        // pass the raw hash so the fallback can do its own pattern matching.
        window.scrollTo(0, 0);
        this.notFound(this.container, raw);
      }
    },
  };

  global.CE.Router = Router;
})(window);
