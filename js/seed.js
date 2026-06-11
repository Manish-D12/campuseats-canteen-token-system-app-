// seed.js — first-run data + daily rollover of stock counts.
// Idempotent: calling Seed.ensure() multiple times is safe.

(function (global) {
  const { Store } = global.CE;

  const SEED_USERS = [
    {
      id: "u_student_main",
      name: "Manish S.",
      roll: "2520040121",
      section: "14",
      role: "student",
      pin: "1234",
      walletPaise: 50000, // ₹500
    },
    {
      id: "u_student_2",
      name: "Aarav K.",
      roll: "2520040055",
      section: "14",
      role: "student",
      pin: "1234",
      walletPaise: 22000,
    },
    {
      id: "u_admin",
      name: "Canteen Staff",
      roll: "staff",
      section: "—",
      role: "admin",
      pin: "admin1234",
      walletPaise: 0,
    },
  ];

  // Realistic Indian canteen menu, prices in paise.
  // dailyCap is per-item daily limit; soldToday rolls over at date change.
  const SEED_MENU = [
    // breakfast
    { id: "m_idli",      name: "Idli Sambar",        desc: "Soft steamed idlis with sambar & chutney", category: "breakfast", diet: "veg",    pricePaise: 4000,  dailyCap: 60, soldToday: 0, available: true },
    { id: "m_dosa",      name: "Masala Dosa",        desc: "Crisp dosa stuffed with spiced potato",     category: "breakfast", diet: "veg",    pricePaise: 6000,  dailyCap: 50, soldToday: 0, available: true },
    { id: "m_poha",      name: "Poha",               desc: "Flattened rice with peanuts & onion",       category: "breakfast", diet: "veg",    pricePaise: 3500,  dailyCap: 40, soldToday: 0, available: true },
    { id: "m_paratha",   name: "Aloo Paratha (2)",   desc: "Stuffed paratha with curd & pickle",        category: "breakfast", diet: "veg",    pricePaise: 5500,  dailyCap: 35, soldToday: 0, available: true },
    { id: "m_omelette",  name: "Bread Omelette",     desc: "Two-egg omelette with toast",               category: "breakfast", diet: "egg",    pricePaise: 5000,  dailyCap: 30, soldToday: 0, available: true },

    // lunch
    { id: "m_vegthali",  name: "Veg Thali",          desc: "Dal, sabzi, rice, roti, curd & sweet",      category: "lunch",     diet: "veg",    pricePaise: 9000,  dailyCap: 70, soldToday: 0, available: true },
    { id: "m_currypl",   name: "Chicken Curry Rice", desc: "Home-style chicken curry over rice",        category: "lunch",     diet: "nonveg", pricePaise: 12000, dailyCap: 50, soldToday: 0, available: true },
    { id: "m_paneer",    name: "Paneer Butter Masala + Roti (3)", desc: "Creamy paneer with hot rotis", category: "lunch",     diet: "veg",    pricePaise: 11000, dailyCap: 40, soldToday: 0, available: true },
    { id: "m_eggcurry",  name: "Egg Curry Rice",     desc: "Two eggs in spiced gravy with rice",        category: "lunch",     diet: "egg",    pricePaise: 9000,  dailyCap: 35, soldToday: 0, available: true },
    { id: "m_biryani",   name: "Veg Biryani",        desc: "Fragrant basmati with vegetables & raita",  category: "lunch",     diet: "veg",    pricePaise: 10000, dailyCap: 45, soldToday: 0, available: true },

    // snacks
    { id: "m_samosa",    name: "Samosa (2)",         desc: "Crisp pastry with spiced potato filling",   category: "snacks",    diet: "veg",    pricePaise: 3000,  dailyCap: 80, soldToday: 0, available: true },
    { id: "m_vadapav",   name: "Vada Pav",           desc: "Mumbai-style spiced potato fritter in bun", category: "snacks",    diet: "veg",    pricePaise: 3500,  dailyCap: 60, soldToday: 0, available: true },
    { id: "m_pakora",    name: "Onion Pakora",       desc: "Crispy fritters with mint chutney",         category: "snacks",    diet: "veg",    pricePaise: 4000,  dailyCap: 50, soldToday: 0, available: true },
    { id: "m_paneerroll",name: "Paneer Roll",        desc: "Grilled paneer wrap with mint mayo",        category: "snacks",    diet: "veg",    pricePaise: 7000,  dailyCap: 40, soldToday: 0, available: true },
    { id: "m_chickenroll", name: "Chicken Roll",     desc: "Grilled chicken wrap with onion masala",    category: "snacks",    diet: "nonveg", pricePaise: 8000,  dailyCap: 40, soldToday: 0, available: true },

    // drinks
    { id: "m_chai",      name: "Masala Chai",        desc: "Strong tea with cardamom & ginger",         category: "drinks",    diet: "veg",    pricePaise: 1500,  dailyCap: 150, soldToday: 0, available: true },
    { id: "m_filtercoff",name: "Filter Coffee",      desc: "South-Indian decoction with milk",          category: "drinks",    diet: "veg",    pricePaise: 2500,  dailyCap: 100, soldToday: 0, available: true },
    { id: "m_lassi",     name: "Sweet Lassi",        desc: "Chilled yogurt drink, lightly sweetened",   category: "drinks",    diet: "veg",    pricePaise: 4500,  dailyCap: 60, soldToday: 0, available: true },
    { id: "m_lemon",     name: "Fresh Lime Soda",    desc: "Sweet-salt mix with chilled soda",          category: "drinks",    diet: "veg",    pricePaise: 3000,  dailyCap: 80, soldToday: 0, available: true },
  ];

  const SEED_SETTINGS = {
    theme: "light",
    slotMinutes: 15,
    canteenOpen: "08:00",
    canteenClose: "20:00",
    expiryGraceMin: 30,
    rushThresholds: { medium: 8, high: 16 }, // pending+preparing count
    avgPrepMin: 6, // used by wait-time estimator
  };

  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}-${d.getDate().toString().padStart(2, "0")}`;
  };

  const Seed = {
    ensure() {
      // Schema gate — bump to wipe + re-seed on breaking changes.
      const schema = Store.get("schema");
      if (!schema || schema.version !== global.CE.SCHEMA_VERSION) {
        Store.set("schema", { version: global.CE.SCHEMA_VERSION });
        Store.set("users", SEED_USERS);
        Store.set("menu", SEED_MENU);
        Store.set("settings", SEED_SETTINGS);
        Store.set("orders", []);
        Store.set("tokens", {});
        Store.set("notifs", []);
        Store.set("favorites", {});
        Store.set("meta", { lastResetDate: todayKey() });
        return;
      }
      // Already seeded — just do the daily rollover check.
      this.rolloverIfNewDay();
    },

    // Roll soldToday back to 0 if the date changed, and expire stale tokens.
    rolloverIfNewDay() {
      const meta = Store.get("meta", { lastResetDate: null });
      const today = todayKey();
      if (meta.lastResetDate !== today) {
        const menu = Store.get("menu", []);
        menu.forEach((m) => (m.soldToday = 0));
        Store.set("menu", menu);
        Store.set("meta", { lastResetDate: today });
      }
    },

    // For the "Reset demo data" button.
    resetAll() {
      Store.clearAll();
      this.ensure();
    },

    todayKey,
  };

  global.CE.Seed = Seed;
})(window);
