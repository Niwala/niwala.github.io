const CURRENCY = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' });
const CART_STORAGE_KEY = 'shop-cart';

const tabButtons = document.querySelectorAll('[data-tab]');
const panels = document.querySelectorAll('.panel');
const lightbox = document.getElementById('lightbox');
const lightboxImage = lightbox.querySelector('img');
const orderForm = document.getElementById('order-form');
const relayFields = document.getElementById('relay-fields');
const addressFields = document.getElementById('address-fields');
const statusLine = document.getElementById('status');

let cart = loadCart();

// ---------- Tabs ----------

function showTab(id) {
  const panelIds = [...panels].map((panel) => panel.id);
  if (!panelIds.includes(id)) id = 'home';
  panels.forEach((panel) => { panel.hidden = panel.id !== id; });
  tabButtons.forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.tab === id));
  });
}

tabButtons.forEach((button) => {
  button.addEventListener('click', () => { location.hash = button.dataset.tab; });
});
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));

// ---------- Products ----------

async function loadProducts() {
  const sections = document.querySelectorAll('[data-category]');
  try {
    const response = await fetch('products.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const catalog = await response.json();
    sections.forEach((section) => {
      renderCategory(section, catalog[section.dataset.category] || []);
    });
  } catch (error) {
    console.error('Could not load products.json', error);
    sections.forEach((section) => {
      section.querySelector('.grid').textContent = 'Impossible de charger les produits.';
    });
  }
}

function formatPrice(price) {
  return price == null ? '' : CURRENCY.format(price);
}

function renderCategory(section, products) {
  const grid = section.querySelector('.grid');
  grid.replaceChildren();
  if (products.length === 0) {
    grid.textContent = 'Aucun produit pour le moment.';
    return;
  }

  for (const product of products) {
    const card = document.createElement('article');
    card.className = 'card';

    const thumb = document.createElement('button');
    thumb.type = 'button';
    thumb.className = 'thumb';
    thumb.setAttribute('aria-label', `Agrandir ${product.name}`);
    const image = document.createElement('img');
    image.src = encodeURI(product.image);
    image.alt = product.name;
    image.loading = 'lazy';
    thumb.append(image);
    thumb.addEventListener('click', () => {
      lightboxImage.src = image.src;
      lightboxImage.alt = product.name;
      lightbox.showModal();
    });

    const info = document.createElement('div');
    info.className = 'info';
    const name = document.createElement('strong');
    name.textContent = product.name;
    const price = document.createElement('span');
    price.textContent = formatPrice(product.price);
    info.append(name, price);

    const addButton = document.createElement('button');
    addButton.type = 'button';
    addButton.className = 'add';
    addButton.textContent = '+';
    addButton.setAttribute('aria-label', `Ajouter ${product.name} au panier`);
    addButton.addEventListener('click', () => {
      addToCart(product);
      addButton.textContent = '✓';
      setTimeout(() => { addButton.textContent = '+'; }, 700);
    });

    card.append(thumb, info, addButton);
    grid.append(card);
  }
}

lightbox.addEventListener('click', () => lightbox.close());

// ---------- Cart ----------

function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_STORAGE_KEY));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Storage unavailable or corrupted: start with an empty cart
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Storage unavailable: the cart simply will not persist across reloads
  }
}

function addToCart(product) {
  const existing = cart.find((item) => item.id === product.image);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id: product.image, name: product.name, price: product.price, qty: 1 });
  }
  saveCart();
  renderCart();
}

function changeQuantity(id, delta) {
  const item = cart.find((entry) => entry.id === id);
  if (!item) return;
  item.qty += delta;
  cart = cart.filter((entry) => entry.qty > 0);
  saveCart();
  renderCart();
}

function makeCartButton(label, ariaLabel, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', ariaLabel);
  button.addEventListener('click', onClick);
  return button;
}

function cartTotal() {
  return cart.reduce((sum, item) => sum + (item.price ?? 0) * item.qty, 0);
}

function renderCart() {
  const list = document.getElementById('cart-items');
  list.replaceChildren();
  let count = 0;

  for (const item of cart) {
    count += item.qty;
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = item.name;
    const quantity = document.createElement('span');
    quantity.textContent = item.qty;
    const lineTotal = document.createElement('span');
    lineTotal.textContent = formatPrice(item.price == null ? null : item.price * item.qty);
    row.append(
      name,
      makeCartButton('−', `Retirer un ${item.name}`, () => changeQuantity(item.id, -1)),
      quantity,
      makeCartButton('+', `Ajouter un ${item.name}`, () => changeQuantity(item.id, 1)),
      lineTotal
    );
    list.append(row);
  }

  document.getElementById('cart-empty').hidden = cart.length > 0;
  document.getElementById('cart-total').textContent =
    cart.length > 0 ? `Total : ${CURRENCY.format(cartTotal())}` : '';
  document.getElementById('cart-count').textContent = count > 0 ? `(${count})` : '';
}

function buildOrderSummary() {
  const lines = cart.map((item) => {
    const unit = item.price == null ? 'prix à définir' : CURRENCY.format(item.price);
    return `${item.qty} x ${item.name} (${unit})`;
  });
  lines.push(`Total : ${CURRENCY.format(cartTotal())}`);
  return lines.join('\n');
}

// ---------- Delivery fields ----------

function setFieldsetActive(fieldset, active) {
  // A disabled fieldset is skipped by validation and by FormData
  fieldset.hidden = !active;
  fieldset.disabled = !active;
}

function updateDeliveryFields() {
  const checked = orderForm.querySelector('input[name="delivery"]:checked');
  const mode = checked ? checked.dataset.mode : null;
  setFieldsetActive(relayFields, mode === 'relay');
  setFieldsetActive(addressFields, mode === 'post-fr' || mode === 'post-int');
}

orderForm.addEventListener('change', (event) => {
  if (event.target.name === 'delivery') updateDeliveryFields();
});
orderForm.addEventListener('reset', () => setTimeout(updateDeliveryFields));

// ---------- Submission ----------

function setStatus(message, type) {
  statusLine.textContent = message;
  statusLine.className = type || '';
}

orderForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (cart.length === 0) {
    setStatus('Ajoutez au moins un produit au panier avant d\'envoyer la commande.', 'error');
    return;
  }

  document.getElementById('order-field').value = buildOrderSummary();
  const submitButton = orderForm.querySelector('.submit');
  submitButton.disabled = true;
  setStatus('Envoi en cours…');

  try {
    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(orderForm)
    });
    const result = await response.json();
    if (!result.success) throw new Error(result.message || 'Submission refused');

    cart = [];
    saveCart();
    renderCart();
    orderForm.reset();
    if (window.hcaptcha) window.hcaptcha.reset();
    setStatus('Commande envoyée ! Vous recevrez une réponse par e-mail.', 'success');
  } catch (error) {
    console.error('Order submission failed', error);
    setStatus('L\'envoi a échoué. Vérifiez le captcha et réessayez.', 'error');
  } finally {
    submitButton.disabled = false;
  }
});

// ---------- Init ----------

renderCart();
updateDeliveryFields();
showTab(location.hash.slice(1));
loadProducts();
