/* ==========================================================================
   ModuDesk - shared script
   Cart storage, header count, and per-page behaviour.
   ========================================================================== */

/* ---------- Product catalogue (ids match data-id in product.html) ---------- */
const ITEMS = {
  1:  { name: "Base Desk",         price: 289 },
  2:  { name: "Drawer Module",     price: 119 },
  3:  { name: "Monitor Riser",     price: 79 },
  4:  { name: "Cable Tray",        price: 39 },
  5:  { name: "Side Shelf",        price: 99 },
  6:  { name: "Desk Mat",          price: 49 },
  7:  { name: "Corner Extension",  price: 159 },
  8:  { name: "Monitor Arm",       price: 129 },
  9:  { name: "Keyboard Tray",     price: 69 },
  10: { name: "Pegboard Panel",    price: 59 },
  11: { name: "Headphone Hook",    price: 19 },
  12: { name: "Lamp Clip",         price: 54 }
};

const CART_KEY = "moduCart";


/* ---------- Cart helpers (all pages) ---------- */

function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || {};
  } catch (e) {
    return {};
  }
}

function saveCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch (e) {
    /* storage unavailable: cart simply won't persist */
  }
  syncCartToSupabase(cart);
  updateCount();
}

function updateCount() {
  const total = Object.values(getCart()).reduce((sum, qty) => sum + qty, 0);
  document.querySelectorAll(".count").forEach(el => {
    el.textContent = total;
  });
}


/* ---------- Products page ---------- */

function initProducts() {
  const list = document.getElementById("list");
  if (!list) return;

  const msg = document.getElementById("msg");

  /* Add to cart */
  list.addEventListener("click", e => {
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;

    const cart = getCart();
    const id = btn.dataset.id;
    cart[id] = (cart[id] || 0) + 1;
    saveCart(cart);

    msg.textContent = `${btn.dataset.name} added to cart (${cart[id]} in cart).`;

    btn.textContent = "Added \u2713";
    btn.classList.add("done");
    setTimeout(() => {
      btn.textContent = "Add to cart";
      btn.classList.remove("done");
    }, 1200);
  });

  /* Category filter */
  const filters = document.querySelector(".filters");
  if (!filters) return;

  filters.addEventListener("click", e => {
    const chip = e.target.closest("[data-filter]");
    if (!chip) return;

    const category = chip.dataset.filter;
    let shown = 0;

    filters.querySelectorAll(".chip").forEach(c => {
      c.classList.toggle("on", c === chip);
    });

    list.querySelectorAll(".product").forEach(card => {
      const visible = category === "All" || card.dataset.cat === category;
      card.hidden = !visible;
      if (visible) shown++;
    });

    document.getElementById("found").textContent =
      `${shown} ${shown === 1 ? "product" : "products"}`;
  });
}


/* ---------- Cart page ---------- */

function renderCart() {
  const box = document.getElementById("cart");
  if (!box) return;

  const cart = getCart();
  const ids = Object.keys(cart).filter(id => cart[id] > 0 && ITEMS[id]);

  if (!ids.length) {
    box.innerHTML = '<p>Your cart is empty. <a href="product.html">Browse products</a></p>';
    return;
  }

  let total = 0;
  const rows = ids.map(id => {
    const item = ITEMS[id];
    const subtotal = item.price * cart[id];
    total += subtotal;

    return `
      <tr>
        <td>${item.name}</td>
        <td>$${item.price}</td>
        <td class="qty">
          <button data-a="-" data-id="${id}" aria-label="Decrease">-</button>
          ${cart[id]}
          <button data-a="+" data-id="${id}" aria-label="Increase">+</button>
        </td>
        <td>$${subtotal}</td>
      </tr>`;
  }).join("");

  box.innerHTML = `
    <table>
      <tr><th>Item</th><th>Price</th><th>Qty</th><th>Subtotal</th></tr>
      ${rows}
    </table>
    <p class="total">Total: <strong>$${total}</strong></p>
    <p class="total"><button class="btn" id="co">Checkout</button></p>
    <p class="note" id="msg" role="status"></p>`;

  document.getElementById("co").onclick = () => {
    saveCart({});
    box.innerHTML = '<p class="note">Thanks! Your order is placed (demo).</p>';
  };
}

function initCart() {
  const box = document.getElementById("cart");
  if (!box) return;

  /* + / - quantity buttons */
  box.addEventListener("click", e => {
    const { a, id } = e.target.dataset;
    if (!a) return;

    const cart = getCart();
    cart[id] = (cart[id] || 0) + (a === "+" ? 1 : -1);
    if (cart[id] <= 0) delete cart[id];

    saveCart(cart);
    renderCart();
  });

  renderCart();
}


/* ---------- Contact page ---------- */

function initContact() {
  const form = document.getElementById("f");
  if (!form) return;

  form.addEventListener("submit", e => {
    e.preventDefault();
    document.getElementById("ok").textContent = "Message sent. Thanks for reaching out.";
    e.target.reset();
  });
}


/* ---------- Supabase sign up / log in / database ---------- */

let supabaseClient = null;

function initSupabase() {
  const config = window.MODUDESK_SUPABASE;
  if (!config || !config.url || !config.anonKey || !window.supabase) return null;
  supabaseClient = window.supabase.createClient(config.url, config.anonKey);
  return supabaseClient;
}

async function syncCartToSupabase(cart) {
  if (!supabaseClient) return;
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;
  await supabaseClient.from("carts").upsert({
    user_id: user.id,
    items: cart,
    updated_at: new Date().toISOString()
  });
}

async function loadCartFromSupabase() {
  if (!supabaseClient) return;
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;

  const { data } = await supabaseClient
    .from("carts")
    .select("items")
    .eq("user_id", user.id)
    .maybeSingle();

  if (data && data.items) {
    localStorage.setItem(CART_KEY, JSON.stringify(data.items));
  }
  updateCount();
  if (typeof renderCart === "function") renderCart();
}

function initAuth() {
  const nav = document.querySelector("nav");
  if (!nav) return;
  const client = initSupabase();

  const accountLink = document.createElement("button");
  accountLink.type = "button";
  accountLink.className = "account-link";
  accountLink.id = "account-link";
  accountLink.style.cssText = "color:#fff;background:transparent;border-radius:6px;padding:6px 12px;font:600 0.95rem 'IBM Plex Sans',sans-serif;cursor:pointer";
  nav.insertBefore(accountLink, nav.querySelector('a[href="cart.html"]'));

  const dialog = document.createElement("dialog");
  dialog.className = "account-dialog";
  dialog.id = "account-dialog";
  dialog.innerHTML = `
    <div class="account-panel">
      <button class="account-close" type="button" aria-label="Close">&times;</button>
      <h2 id="account-title">Your account</h2>
      <div id="account-content"></div>
    </div>`;
  document.body.appendChild(dialog);

  async function renderAccount() {
    let user = null;
    if (client) {
      const result = await client.auth.getUser();
      user = result.data.user;
    }
    const content = document.getElementById("account-content");

    if (user) {
      const name = user.user_metadata?.name || user.email || "Account";
      accountLink.textContent = name;
      content.innerHTML = `
        <div class="auth-user">
          <p>Signed in as <strong></strong></p>
          <button class="btn alt" id="sign-out" type="button">Sign out</button>
        </div>`;
      content.querySelector("strong").textContent = user.email;
      document.getElementById("sign-out").addEventListener("click", async () => {
        await client.auth.signOut();
        renderAccount();
        dialog.close();
      });
    } else {
      accountLink.textContent = "Sign in";
      content.innerHTML = `
        <div class="auth-tabs" role="tablist" aria-label="Account options">
          <button class="auth-tab on" type="button" role="tab" aria-selected="true" data-tab="login">Log in</button>
          <button class="auth-tab" type="button" role="tab" aria-selected="false" data-tab="signup">Sign up</button>
        </div>
        <form class="auth-form" id="login-form" data-auth="login">
          <label>Email
            <input type="email" name="email" autocomplete="email" required>
          </label>
          <label>Password
            <input type="password" name="password" autocomplete="current-password" minlength="6" required>
          </label>
          <button class="btn" type="submit">Log in</button>
        </form>
        <form class="auth-form" id="signup-form" data-auth="signup" hidden>
          <label>Name
            <input name="name" autocomplete="name" required>
          </label>
          <label>Email
            <input type="email" name="email" autocomplete="email" required>
          </label>
          <label>Password
            <input type="password" name="password" autocomplete="new-password" minlength="6" required>
          </label>
          <button class="btn" type="submit">Create account</button>
        </form>
        <p class="auth-message" id="auth-message" role="status"></p>`;

      content.querySelectorAll(".auth-tab").forEach(tab => {
        tab.addEventListener("click", () => {
          content.querySelectorAll(".auth-tab").forEach(t => {
            const selected = t === tab;
            t.classList.toggle("on", selected);
            t.setAttribute("aria-selected", String(selected));
          });
          const login = tab.dataset.tab === "login";
          content.querySelector("#login-form").hidden = !login;
          content.querySelector("#signup-form").hidden = login;
          content.querySelector("#auth-message").textContent = "";
        });
      });

      content.querySelector("#signup-form").addEventListener("submit", async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const message = content.querySelector("#auth-message");
        const name = data.get("name").trim();
        const email = data.get("email").trim();
        const password = data.get("password");

        if (!client) {
          message.textContent = "Supabase is not configured yet.";
          message.classList.add("error");
          return;
        }

        const submitButton = event.currentTarget.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        message.classList.remove("error");

        try {
          const { data: result, error } = await client.auth.signUp({
            email,
            password,
            options: { data: { name } }
          });

          if (error) {
            message.textContent = error.message;
            message.classList.add("error");
            return;
          }

          if (result.session) {
            message.textContent = "Account created. You are now signed in.";
            await loadCartFromSupabase();
            await renderAccount();
            dialog.close();
            return;
          }

          message.textContent = "Account created. Check your email to confirm your account, then log in.";
        } catch (error) {
          message.textContent = "Unable to create your account. Please try again.";
          message.classList.add("error");
          console.error("Supabase sign-up failed:", error);
        } finally {
          submitButton.disabled = false;
        }
      });

      content.querySelector("#login-form").addEventListener("submit", async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const email = data.get("email").trim().toLowerCase();
        const password = data.get("password");
        const message = content.querySelector("#auth-message");

        if (!client) {
          message.textContent = "Supabase is not configured yet.";
          message.classList.add("error");
          return;
        }

        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) {
          message.textContent = error.message;
          message.classList.add("error");
          return;
        }

        message.classList.remove("error");
        await loadCartFromSupabase();
        await renderAccount();
        dialog.close();
      });
    }
  }

  accountLink.addEventListener("click", () => {
    renderAccount();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  });

  dialog.querySelector(".account-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });

  if (client) {
    client.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_IN" && session) {
        await loadCartFromSupabase();
      }
      await renderAccount();
    });
  }

  renderAccount();
}


/* ---------- Init ---------- */

document.addEventListener("DOMContentLoaded", () => {
  updateCount();
  initProducts();
  initCart();
  initContact();
  initAuth();
});
