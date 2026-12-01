const api = 'https://dummyjson.com/products';

function get(id) {
  return document.getElementById(id);
}

const list = get('products');
const status = get('status');
const search = get('search');
const category = get('category');
const sort = get('sort');
const onlyFavorites = get('favorites-only');
const more = get('more');
const modal = get('modal');
const details = get('details');
const form = get('add-form');

let products = [];
let added = readStorage('added');
let favorites = readStorage('favorites');
let skip = 0;
let total = 0;
let loading = false;
let requestId = 0;
let detailId = 0;

function readStorage(key) {
  try {
    const data = JSON.parse(localStorage.getItem('market2-' + key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveStorage() {
  localStorage.setItem('market2-added', JSON.stringify(added));
  localStorage.setItem('market2-favorites', JSON.stringify(favorites));
}

async function request(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error('Ошибка ' + response.status);
  return response.json();
}

function element(tag, text, parent) {
  const item = document.createElement(tag);
  if (text !== null) item.textContent = text;
  parent.append(item);
  return item;
}

function showError(box, retry) {
  box.textContent = 'Не удалось загрузить данные. ';
  const button = element('button', 'Повторить', box);
  button.type = 'button';
  button.addEventListener('click', retry);
}

async function loadCategories() {
  const box = get('categories-status');
  box.textContent = 'Загрузка категорий...';
  try {
    const categories = await request(api + '/category-list');
    for (const name of categories) {
      for (const select of [category, get('new-category')]) {
        const option = element('option', name, select);
        option.value = name;
      }
    }
    box.textContent = '';
  } catch {
    showError(box, loadCategories);
  }
}

async function loadProducts(reset = true) {
  const id = ++requestId;
  loading = true;
  if (reset) {
    skip = 0;
    total = 0;
    products = [];
    render();
  }
  status.textContent = 'Загрузка...';
  more.hidden = true;
  let url = api + '?limit=10&skip=' + skip;
  if (search.value.trim()) {
    url = api + '/search?q=' +
      encodeURIComponent(search.value.trim()) + '&limit=0';
  } else if (category.value) {
    url = api + '/category/' +
      encodeURIComponent(category.value) + '?limit=0';
  }
  try {
    const data = await request(url);
    if (id !== requestId) return;
    products = products.concat(data.products);
    skip += data.products.length;
    total = data.total;
    loading = false;
    status.textContent = '';
    render();
  } catch {
    if (id === requestId) {
      loading = false;
      showError(status, () => loadProducts(reset));
    }
  }
}

function visibleProducts() {
  let items = onlyFavorites.checked
    ? favorites.slice()
    : added.concat(products);
  const query = search.value.trim().toLowerCase();
  items = items.filter(p => p.title.toLowerCase().includes(query));
  if (category.value) {
    items = items.filter(p => p.category === category.value);
  }
  if (sort.value) {
    const parts = sort.value.split('-');
    const direction = parts[1] === 'up' ? 1 : -1;
    items.sort((a, b) => {
      const first = a[parts[0]] ?? -1;
      const second = b[parts[0]] ?? -1;
      return (first - second) * direction;
    });
  }
  return items;
}

function render() {
  list.replaceChildren();
  const items = visibleProducts();
  for (const product of items) {
    const card = element('article', null, list);
    card.className = 'product';
    card.dataset.id = product.id;
    if (product.thumbnail) {
      const img = element('img', null, card);
      img.src = product.thumbnail;
      img.alt = product.title;
    }
    element('h3', product.title, card);
    element('p', 'Категория: ' + product.category, card);
    element('p', 'Цена: $' + product.price, card);
    element('p', 'Рейтинг: ' + (product.rating ?? '—'), card);
    const selected = favorites.some(p => p.id === product.id);
    const text = selected ? 'Убрать из избранного' : 'В избранное';
    const button = element('button', text, card);
    button.dataset.favorite = 'true';
  }
  if (!items.length && !loading) {
    element('p', 'Ничего не найдено', list);
  }
  more.hidden = loading || onlyFavorites.checked ||
    !!search.value.trim() || !!category.value || skip >= total;
}

list.addEventListener('click', event => {
  const card = event.target.closest('.product');
  if (!card) return;
  const id = Number(card.dataset.id);
  if (event.target.closest('[data-favorite]')) {
    if (favorites.some(p => p.id === id)) {
      favorites = favorites.filter(p => p.id !== id);
    } else {
      const product = added.concat(products).find(p => p.id === id);
      favorites.push(product);
    }
    saveStorage();
    render();
  } else {
    openModal(id);
  }
});

async function openModal(id) {
  const current = ++detailId;
  modal.hidden = false;
  get('close').focus();
  details.textContent = 'Загрузка...';
  try {
    let product = added.find(p => p.id === id);
    if (!product) product = await request(api + '/' + id);
    if (current !== detailId) return;
    details.replaceChildren();
    element('h2', product.title, details);
    element('p', product.description, details);
    element('p', 'Бренд: ' + (product.brand || '—'), details);
    element('p', 'Остаток: ' + (product.stock ?? '—'), details);
    element('p', 'Цена: $' + product.price, details);
    element('p', 'Рейтинг: ' + (product.rating ?? '—'), details);
  } catch {
    if (current === detailId) {
      showError(details, () => openModal(id));
    }
  }
}

function closeModal() {
  modal.hidden = true;
  detailId++;
}

get('close').addEventListener('click', closeModal);
modal.addEventListener('click', event => {
  if (event.target === modal) closeModal();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeModal();
});

function resetFilters() {
  search.value = '';
  category.value = '';
  sort.value = '';
  onlyFavorites.checked = false;
}

get('search-form').addEventListener('submit', event => {
  event.preventDefault();
  category.value = '';
  loadProducts();
});
category.addEventListener('change', () => {
  search.value = '';
  loadProducts();
});
sort.addEventListener('change', render);
onlyFavorites.addEventListener('change', render);
get('reset').addEventListener('click', () => {
  resetFilters();
  loadProducts();
});
more.addEventListener('click', () => loadProducts(false));

function validate(product) {
  const errors = {
    title: product.title.length < 3 ? 'Минимум 3 символа' : '',
    price: product.price > 0 ? '' : 'Цена должна быть больше 0',
    category: product.category ? '' : 'Выберите категорию',
    description: product.description.length < 10
      ? 'Минимум 10 символов'
      : ''
  };
  for (const field in errors) {
    get(field + '-error').textContent = errors[field];
  }
  return Object.values(errors).every(text => text === '');
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const product = {
    title: form.elements.title.value.trim(),
    price: Number(form.elements.price.value),
    category: form.elements.category.value,
    description: form.elements.description.value.trim()
  };
  const box = get('add-status');
  box.textContent = '';
  if (!validate(product)) return;
  const button = get('add-button');
  button.disabled = true;
  box.textContent = 'Загрузка...';
  try {
    const result = await request(api + '/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product)
    });
    added.unshift({ ...result, ...product, id: Date.now() });
    saveStorage();
    form.reset();
    resetFilters();
    loadProducts();
    box.textContent = 'Товар добавлен';
  } catch {
    showError(box, () => form.requestSubmit());
  } finally {
    button.disabled = false;
  }
});

loadCategories();
loadProducts();
