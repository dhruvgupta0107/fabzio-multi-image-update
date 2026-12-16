import { createClient } from '@supabase/supabase-js';

const config = window.FABZIO_CONFIG || {};
const whatsappUrl = config.whatsappUrl || 'https://tinyurl.com/8fjr29ct';
const isConfigured = Boolean(
  config.supabaseUrl && config.supabaseAnonKey &&
  !String(config.supabaseUrl).includes('YOUR_SUPABASE') &&
  !String(config.supabaseAnonKey).includes('YOUR_SUPABASE')
);
const supabase = isConfigured ? createClient(config.supabaseUrl, config.supabaseAnonKey) : null;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const state = { products: [], adminProducts: [], category: 'All', query: '', session: null, editing: null, imageFiles: [], imagePreviewUrls: [] };

const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: config.currency || 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
function normaliseImageList(value) {
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string' && item.trim());
  if (typeof value !== 'string' || !value.trim()) return [];

  // Supabase text[] normally arrives as an array. This also supports projects
  // where the column was created as JSON/JSONB or returned as serialized JSON.
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter((item) => typeof item === 'string' && item.trim());
  } catch (_) {
    // A plain URL is the legacy single-image format.
  }
  return [value.trim()];
}

function productImages(product) {
  const urls = normaliseImageList(product?.image_urls);
  // Keep compatibility with products created before multi-photo support.
  if (product?.image_url && !urls.includes(product.image_url)) urls.unshift(product.image_url);
  return [...new Set(urls)];
}

function productImagePaths(product) {
  const paths = Array.isArray(product?.image_paths) ? product.image_paths.filter(Boolean) : [];
  if (product?.image_path && !paths.includes(product.image_path)) paths.unshift(product.image_path);
  return [...new Set(paths)];
}

function productCardGallery(product) {
  const images = productImages(product);
  if (!images.length) {
    return '<div class="product-placeholder" role="img" aria-label="Decorative product placeholder"><div class="placeholder-shape"></div></div>';
  }

  return `<div class="card-gallery" data-card-gallery data-active-index="0" data-image-count="${images.length}">
    <div class="card-gallery-slides">${images.map((url, index) => `<img class="card-gallery-slide ${index === 0 ? 'active' : ''}" src="${escapeHTML(url)}" alt="${escapeHTML(product.name)} photo ${index + 1}" loading="lazy" />`).join('')}</div>
    ${images.length > 1 ? `<button class="card-gallery-arrow previous" type="button" data-gallery-step="-1" aria-label="Previous product photo">‹</button><button class="card-gallery-arrow next" type="button" data-gallery-step="1" aria-label="Next product photo">›</button><span class="card-gallery-count" aria-live="polite">1 / ${images.length}</span>` : ''}
  </div>`;
}

function changeGalleryImage(gallery, step) {
  if (!gallery) return;
  const slides = [...gallery.querySelectorAll('.card-gallery-slide')];
  if (slides.length < 2) return;
  const current = Number(gallery.dataset.activeIndex || 0);
  const next = (current + step + slides.length) % slides.length;
  gallery.dataset.activeIndex = String(next);
  slides.forEach((slide, index) => slide.classList.toggle('active', index === next));
  const count = gallery.querySelector('.card-gallery-count');
  if (count) count.textContent = `${next + 1} / ${slides.length}`;
}

function setWhatsAppLinks() {
  ['#headerWhatsapp', '.custom-copy .button', '.closing-note .round-arrow', '.footer-links a[href*="tinyurl"]'].forEach((selector) => {
    $$(selector).forEach((link) => { link.href = whatsappUrl; });
  });
  $('#modalOrder').href = whatsappUrl;
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2800);
}

function filteredProducts() {
  return state.products.filter((product) => {
    const matchesCategory = state.category === 'All' || product.category === state.category;
    const text = `${product.name || ''} ${product.category || ''} ${product.description || ''}`.toLowerCase();
    return matchesCategory && text.includes(state.query.toLowerCase());
  });
}

function renderFilters() {
  const filterContainer = $('#categoryFilters');
  // The filters are optional presentation elements; never let a missing node
  // prevent the product catalogue itself from rendering.
  if (!filterContainer) return;

  const categories = [...new Set(state.products.map((product) => product.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const counts = { All: state.products.length };
  categories.forEach((category) => { counts[category] = state.products.filter((product) => product.category === category).length; });
  if (state.category !== 'All' && !categories.includes(state.category)) state.category = 'All';

  // Keep the count inside the HTML we create. Replacing innerHTML removes the
  // original #allCount span from index.html, so updating it afterward caused
  // "Cannot set properties of null (setting 'textContent')".
  filterContainer.innerHTML = `<button class="filter-chip ${state.category === 'All' ? 'active' : ''}" data-category="All" type="button">All items <span id="allCount">${counts.All}</span></button>` +
    categories.map((category) => `<button class="filter-chip ${state.category === category ? 'active' : ''}" data-category="${escapeHTML(category)}" type="button">${escapeHTML(category)} <span>${counts[category]}</span></button>`).join('');

  filterContainer.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => {
    state.category = button.dataset.category;
    renderFilters();
    renderProducts();
  }));
}

function renderProducts() {
  const products = filteredProducts();
  const grid = $('#productGrid');
  if (!products.length) {
    const isSearch = state.query.trim().length > 0 || state.category !== 'All';
    grid.innerHTML = `<div class="empty-state"><div class="empty-mark">✳</div><h3>${isSearch ? 'Nothing found just yet.' : 'The first batch is on its way.'}</h3><p>${isSearch ? 'Try another search or choose a different category.' : 'We are getting the collection ready. Check back soon, or message us with an idea you would love to see.'}</p>${!isSearch ? `<a class="text-link" style="display:inline-block;margin-top:16px" href="${escapeHTML(whatsappUrl)}" target="_blank" rel="noopener">Ask about a custom print ↗</a>` : ''}</div>`;
    return;
  }
  grid.innerHTML = products.map((product) => `
    <article class="product-card" role="button" tabindex="0" data-product-id="${escapeHTML(product.id)}" aria-label="View ${escapeHTML(product.name)}">
      <div class="product-image">${productCardGallery(product)}${product.is_featured ? '<span class="product-badge">A favourite</span>' : ''}</div>
      <div class="product-info"><div><h3>${escapeHTML(product.name)}</h3><span class="product-category">${escapeHTML(product.category || 'Custom print')}</span></div><div class="product-price">${money(product.price)}<span class="product-arrow">↗</span></div></div>
    </article>`).join('');
  $$('.product-card').forEach((card) => {
    const open = () => openProduct(card.dataset.productId);
    card.addEventListener('click', (event) => {
      if (event.target.closest('[data-gallery-step]')) return;
      open();
    });
    card.addEventListener('keydown', (event) => { if (event.target.closest('button')) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
  });
  $$('[data-gallery-step]').forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation();
    changeGalleryImage(button.closest('[data-card-gallery]'), Number(button.dataset.galleryStep));
  }));
}

function openProduct(id) {
  const product = state.products.find((item) => item.id === id);
  if (!product) return;
  const images = productImages(product);
  const gallery = $('#modalProductImage');
  if (!images.length) {
    gallery.innerHTML = '<div class="product-placeholder"><div class="placeholder-shape"></div></div>';
  } else {
    gallery.innerHTML = `<div class="product-gallery" data-modal-gallery data-active-index="0">
      <div class="modal-gallery-main"><img id="modalGalleryMain" src="${escapeHTML(images[0])}" alt="${escapeHTML(product.name)} photo 1" />
        ${images.length > 1 ? `<button class="modal-gallery-arrow previous" type="button" data-modal-gallery-step="-1" aria-label="Previous photo">‹</button><button class="modal-gallery-arrow next" type="button" data-modal-gallery-step="1" aria-label="Next photo">›</button><span class="modal-gallery-count" id="modalGalleryCount">1 / ${images.length}</span>` : ''}
      </div>
      ${images.length > 1 ? `<div class="gallery-thumbs" aria-label="More product photos">${images.map((url, index) => `<button class="gallery-thumb ${index === 0 ? 'active' : ''}" type="button" data-gallery-image="${index}" aria-label="Show photo ${index + 1}" aria-pressed="${index === 0}"><img src="${escapeHTML(url)}" alt="" loading="lazy" /></button>`).join('')}</div>` : ''}
    </div>`;
    const showModalImage = (imageIndex) => {
      const safeIndex = (imageIndex + images.length) % images.length;
      const mainImage = $('#modalGalleryMain');
      const modalGallery = $('[data-modal-gallery]');
      if (mainImage && images[safeIndex]) {
        mainImage.src = images[safeIndex];
        mainImage.alt = `${product.name} photo ${safeIndex + 1}`;
      }
      if (modalGallery) modalGallery.dataset.activeIndex = String(safeIndex);
      const count = $('#modalGalleryCount');
      if (count) count.textContent = `${safeIndex + 1} / ${images.length}`;
      gallery.querySelectorAll('.gallery-thumb').forEach((thumb, index) => {
        const active = index === safeIndex;
        thumb.classList.toggle('active', active);
        thumb.setAttribute('aria-pressed', String(active));
        if (active) thumb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    };
    gallery.querySelectorAll('[data-gallery-image]').forEach((button) => button.addEventListener('click', () => showModalImage(Number(button.dataset.galleryImage))));
    gallery.querySelectorAll('[data-modal-gallery-step]').forEach((button) => button.addEventListener('click', () => {
      const currentIndex = Number($('[data-modal-gallery]')?.dataset.activeIndex || 0);
      showModalImage(currentIndex + Number(button.dataset.modalGalleryStep));
    }));
  }
  $('#modalProductCategory').textContent = product.category || 'Custom print';
  $('#modalProductName').textContent = product.name;
  $('#modalProductPrice').textContent = money(product.price);
  $('#modalProductDescription').textContent = product.description || 'Made to order with care. Message us on WhatsApp to check availability and discuss custom colours.';
  $('#modalOrder').href = whatsappUrl;
  $('#productModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = true;
  if ($$('.modal-backdrop:not([hidden])').length === 0) document.body.style.overflow = '';
}

function showCatalogueLoading() {
  $('#productGrid').innerHTML = '<div class="catalog-loading"><span class="loader"></span><span>Gathering the good stuff...</span></div>';
}

function showCatalogueError(error) {
  const grid = $('#productGrid');
  grid.innerHTML = `<div class="empty-state"><div class="empty-mark">✳</div><h3>We couldn't load the collection.</h3><p id="catalogueErrorText">Please check your connection and try again.</p><button class="button button-dark" id="retryCatalogue" type="button" style="margin-top:18px">Try again ↻</button></div>`;
  const details = error?.message || 'Unknown catalogue error';
  const detailNode = $('#catalogueErrorText');
  if (detailNode) detailNode.textContent = `Details: ${details}`;
  $('#retryCatalogue')?.addEventListener('click', () => loadProducts());
}

function withTimeout(request, milliseconds = 15000) {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`Supabase did not respond within ${Math.round(milliseconds / 1000)} seconds. Check the project URL, API availability and network connection.`)), milliseconds);
    Promise.resolve(request).then(
      (value) => { window.clearTimeout(timer); resolve(value); },
      (error) => { window.clearTimeout(timer); reject(error); }
    );
  });
}

async function loadProducts(options = {}) {
  const showLoading = options.showLoading !== false;
  if (showLoading) showCatalogueLoading();

  if (!supabase) {
    state.products = [];
    renderFilters();
    renderProducts();
    return;
  }

  try {
    // Keep the public query intentionally simple. Optional sort columns can differ
    // between older Supabase tables and should not prevent the catalogue loading.
    const request = supabase
      .from('products')
      .select('*')
      .eq('is_available', true)
      .order('created_at', { ascending: false });
    const { data, error } = await withTimeout(request, 15000);
    if (error) throw error;

    state.products = Array.isArray(data) ? data : [];
    renderFilters();
    renderProducts();
  } catch (error) {
    console.error('Fabzio public catalogue load failed:', error);
    state.products = [];
    renderFilters();
    showCatalogueError(error);
  }
}

function setAdminView() {
  const setupNotice = $('#adminSetupNotice');
  const loginForm = $('#loginForm');
  const dashboard = $('#adminDashboard');
  setupNotice.hidden = isConfigured;
  loginForm.hidden = !isConfigured || Boolean(state.session);
  dashboard.hidden = !isConfigured || !state.session;
  if (state.session) renderAdminProducts();
}

function renderAdminProducts() {
  const list = $('#adminProductList');
  const products = [...state.adminProducts].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  $('#adminProductCount').textContent = `${products.length} ${products.length === 1 ? 'item' : 'items'}`;
  if (!products.length) {
    list.innerHTML = '<div class="admin-empty">No products yet. Add your first product using the form.</div>';
    return;
  }
  list.innerHTML = products.map((product) => `<div class="admin-product-row">
    ${productImages(product).length ? `<img src="${escapeHTML(productImages(product)[0])}" alt="" />` : '<div class="admin-product-thumb"></div>'}
    <div><strong>${escapeHTML(product.name)}</strong><small>${money(product.price)} · ${escapeHTML(product.category || 'Uncategorised')} · ${product.is_available ? 'Visible' : 'Hidden'} · ${productImages(product).length} photo${productImages(product).length === 1 ? '' : 's'}</small></div>
    <div class="admin-product-actions"><button type="button" data-edit="${escapeHTML(product.id)}">Edit</button><button type="button" data-delete="${escapeHTML(product.id)}">Delete</button></div>
  </div>`).join('');
  $$('[data-edit]').forEach((button) => button.addEventListener('click', () => beginEdit(button.dataset.edit)));
  $$('[data-delete]').forEach((button) => button.addEventListener('click', () => deleteProduct(button.dataset.delete)));
}

function revokeSelectedImagePreviews() {
  state.imagePreviewUrls.forEach((url) => URL.revokeObjectURL(url));
  state.imagePreviewUrls = [];
}

function renderUploadPreview(urls, caption) {
  const preview = $('#uploadPreview');
  if (!urls.length) {
    preview.innerHTML = '<span class="upload-plus">＋</span><span>Upload product photos</span><small>Select up to 8 JPG, PNG or WEBP images · max 5 MB each</small>';
    return;
  }
  preview.innerHTML = `<div class="upload-preview-grid">${urls.map((url, index) => `<span class="upload-thumb"><img src="${escapeHTML(url)}" alt="Selected product photo ${index + 1}" /><small>${index + 1}</small></span>`).join('')}</div><span class="upload-preview-caption">${escapeHTML(caption)}</span>`;
}

function clearProductForm() {
  $('#productForm').reset();
  $('#editProductId').value = '';
  $('#productAvailable').checked = true;
  $('#productFormTitle').textContent = 'Add a product';
  $('#saveProduct').innerHTML = 'Save product <span>↗</span>';
  $('#resetProductForm').hidden = true;
  $('#productMessage').textContent = '';
  state.editing = null;
  state.imageFiles = [];
  revokeSelectedImagePreviews();
  renderUploadPreview([], '');
}

function beginEdit(id) {
  const product = state.adminProducts.find((item) => item.id === id);
  if (!product) return;
  state.editing = product;
  $('#editProductId').value = id;
  $('#productName').value = product.name || '';
  $('#productPrice').value = product.price || '';
  $('#productCategory').value = product.category || '';
  $('#productDescription').value = product.description || '';
  $('#productFeatured').checked = Boolean(product.is_featured);
  $('#productAvailable').checked = Boolean(product.is_available);
  $('#productFormTitle').textContent = 'Edit product';
  $('#saveProduct').innerHTML = 'Update product <span>↗</span>';
  $('#resetProductForm').hidden = false;
  $('#productMessage').textContent = '';
  state.imageFiles = [];
  revokeSelectedImagePreviews();
  renderUploadPreview(productImages(product), productImages(product).length ? 'Current photos · choose new photos to replace this gallery' : 'No photos yet');
  $('#productForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function uploadProductImage(file) {
  if (!file) return null;
  const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from('product-images').upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
  if (error) throw error;
  const { data } = supabase.storage.from('product-images').getPublicUrl(path);
  return { image_url: data.publicUrl, image_path: path };
}

async function saveProduct(event) {
  event.preventDefault();
  if (!supabase || !state.session) return;
  const submit = $('#saveProduct');
  const message = $('#productMessage');
  const editingId = $('#editProductId').value;
  const current = editingId ? state.adminProducts.find((item) => item.id === editingId) : null;
  const payload = {
    name: $('#productName').value.trim(),
    price: Number($('#productPrice').value),
    category: $('#productCategory').value.trim(),
    description: $('#productDescription').value.trim(),
    is_featured: $('#productFeatured').checked,
    is_available: $('#productAvailable').checked,
    updated_at: new Date().toISOString()
  };
  if (!payload.name || !payload.category || !Number.isFinite(payload.price) || payload.price < 0) {
    message.textContent = 'Please enter a product name, category and valid price.';
    return;
  }
  submit.disabled = true;
  submit.textContent = state.imageFiles.length ? `Uploading ${state.imageFiles.length} photo${state.imageFiles.length === 1 ? '' : 's'}...` : 'Saving...';
  message.textContent = '';
  const newlyUploaded = [];
  try {
    if (state.imageFiles.length) {
      for (const file of state.imageFiles) newlyUploaded.push(await uploadProductImage(file));
      const urls = newlyUploaded.map((item) => item.image_url);
      const paths = newlyUploaded.map((item) => item.image_path);
      // Keep image_url/image_path populated for older app versions and integrations.
      Object.assign(payload, {
        image_url: urls[0],
        image_path: paths[0],
        image_urls: urls,
        image_paths: paths
      });
    }

    const result = editingId
      ? await supabase.from('products').update(payload).eq('id', editingId).select().single()
      : await supabase.from('products').insert(payload).select().single();
    if (result.error) throw result.error;

    // Remove the old gallery only after the database has been updated successfully.
    if (editingId && newlyUploaded.length && current) {
      const oldPaths = productImagePaths(current);
      if (oldPaths.length) {
        const { error: removeError } = await supabase.storage.from('product-images').remove(oldPaths);
        if (removeError) console.warn('Old product images could not be cleaned up:', removeError);
      }
    }

    showToast(editingId ? 'Product updated.' : 'Product added to your store.');
    clearProductForm();
    await loadProducts();
    await loadAdminCatalogue();
  } catch (error) {
    console.error('Product save failed:', error);
    // Avoid leaving uploaded but unreferenced images in the storage bucket.
    const orphanPaths = newlyUploaded.map((item) => item.image_path);
    if (orphanPaths.length) await supabase.storage.from('product-images').remove(orphanPaths);
    message.textContent = error.message || 'Could not save this product. Please try again.';
  } finally {
    submit.disabled = false;
    submit.innerHTML = editingId ? 'Update product <span>↗</span>' : 'Save product <span>↗</span>';
  }
}

async function deleteProduct(id) {
  const product = state.adminProducts.find((item) => item.id === id);
  if (!product || !window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) { showToast(error.message || 'Could not delete this product.'); return; }
  const imagePaths = productImagePaths(product);
  if (imagePaths.length) await supabase.storage.from('product-images').remove(imagePaths);
  if (state.editing?.id === id) clearProductForm();
  showToast('Product deleted.');
  await loadProducts();
  await loadAdminCatalogue();
}

async function handleLogin(event) {
  event.preventDefault();
  if (!supabase) return;
  const button = $('#loginForm button[type="submit"]');
  $('#loginMessage').textContent = '';
  button.disabled = true;
  button.textContent = 'Signing in...';
  const { data, error } = await supabase.auth.signInWithPassword({ email: $('#loginEmail').value.trim(), password: $('#loginPassword').value });
  button.disabled = false;
  button.innerHTML = 'Sign in <span>↗</span>';
  if (error) { $('#loginMessage').textContent = error.message; return; }
  state.session = data.session;
  setAdminView();
  await loadAdminCatalogue();
}

async function loadAdminCatalogue() {
  if (!supabase || !state.session) return;
  const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
  if (error) { showToast(error.message); return; }
  state.adminProducts = data || [];
  renderAdminProducts();
}

async function restorePublicCatalogue() {
  await loadProducts({ showLoading: false });
}

function init() {
  $('#year').textContent = new Date().getFullYear();
  setWhatsAppLinks();
  loadProducts();
  $('#productSearch').addEventListener('input', (event) => { state.query = event.target.value; renderProducts(); });
  $('#adminOpen').addEventListener('click', async () => {
    $('#adminModal').hidden = false;
    document.body.style.overflow = 'hidden';
    setAdminView();
    if (state.session) await loadAdminCatalogue();
  });
  $$('.modal-close').forEach((button) => button.addEventListener('click', () => closeModal(button.dataset.close || 'adminModal')));
  $$('.modal-backdrop').forEach((backdrop) => backdrop.addEventListener('click', (event) => { if (event.target === backdrop) closeModal(backdrop.id); }));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') $$('.modal-backdrop:not([hidden])').forEach((modal) => closeModal(modal.id)); });
  $('#loginForm').addEventListener('submit', handleLogin);
  $('#productForm').addEventListener('submit', saveProduct);
  $('#resetProductForm').addEventListener('click', clearProductForm);
  $('#productImage').addEventListener('change', (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    if (files.length > 8) {
      showToast('Choose up to 8 photos per product.');
      event.target.value = '';
      return;
    }
    const invalidType = files.find((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type));
    if (invalidType) {
      showToast('Please choose JPG, PNG or WEBP images only.');
      event.target.value = '';
      return;
    }
    const oversized = files.find((file) => file.size > 5 * 1024 * 1024);
    if (oversized) {
      showToast(`${oversized.name} is over 5 MB. Each photo must be 5 MB or smaller.`);
      event.target.value = '';
      return;
    }
    state.imageFiles = files;
    revokeSelectedImagePreviews();
    state.imagePreviewUrls = files.map((file) => URL.createObjectURL(file));
    renderUploadPreview(state.imagePreviewUrls, `${files.length} photo${files.length === 1 ? '' : 's'} selected · these will ${state.editing ? 'replace the existing gallery' : 'be added to the product'}`);
  });
  $('#signOut').addEventListener('click', async () => {
    await supabase.auth.signOut();
    state.session = null;
    state.adminProducts = [];
    clearProductForm();
    setAdminView();
    await restorePublicCatalogue();
    showToast('Signed out.');
  });
  $('#menuToggle').addEventListener('click', () => {
    const nav = $('.desktop-nav');
    const isOpen = nav.classList.toggle('open');
    $('#menuToggle').setAttribute('aria-expanded', String(isOpen));
  });
  $$('.desktop-nav a').forEach((link) => link.addEventListener('click', () => { $('.desktop-nav').classList.remove('open'); $('#menuToggle').setAttribute('aria-expanded', 'false'); }));
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#productSearch').focus(); }
  });
  if (supabase) {
    supabase.auth.getSession().then(async ({ data }) => {
      state.session = data.session;
      setAdminView();
      if (state.session) await loadAdminCatalogue();
    });
    supabase.auth.onAuthStateChange((_event, session) => {
      state.session = session;
      setAdminView();
    });
  }
}

init();
