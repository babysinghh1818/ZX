import { getProducts, addToWishlist, removeFromWishlist, isInWishlist, getWishlist, getCurrentUser } from './supabase.js';
import { formatPrice, renderStars, debounce, shareOutfit, showToast, observeIntersection } from './utils.js';
import { initAuth } from './auth.js';

let allProducts = [];
let wishlistItems = new Set();

initAuth();
loadInitialData();
setupEventListeners();

async function loadInitialData() {
  await loadProducts();
  await updateWishlistCount();
  startHeroCarousel();
  setupScrollAnimations();
}

async function loadProducts() {
  const { data, error } = await getProducts();

  if (error) {
    console.error('Error loading products:', error);
    showToast('Error loading products. Please refresh the page.');
    return;
  }

  allProducts = data || [];
  await loadWishlistStatus();

  renderNewArrivals();
  renderTrending();
  renderAllProducts();
}

async function loadWishlistStatus() {
  const user = await getCurrentUser();
  if (!user) {
    wishlistItems.clear();
    return;
  }

  const { data } = await getWishlist();
  wishlistItems = new Set(data?.map(item => item.product.id) || []);
}

function renderProductCard(product, container) {
  const discountedPrice = product.discounted_price || product.price;
  const hasDiscount = product.discount_percentage > 0;
  const inWishlist = wishlistItems.has(product.id);

  const card = document.createElement('div');
  card.className = 'card product-card fade-in-on-scroll cursor-pointer';
  card.innerHTML = `
    <div class="relative">
      <img src="${product.images[0] || '/assets/placeholder.jpg'}" alt="${product.name}" loading="lazy">
      <button class="wishlist-btn ${inWishlist ? 'active' : ''}" data-product-id="${product.id}" onclick="event.stopPropagation();">
        <svg fill="${inWishlist ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
      </button>
      ${product.is_new_arrival ? '<span class="badge badge-new absolute top-3 left-3">New</span>' : ''}
      ${product.is_festive ? '<span class="badge badge-festive absolute top-3 left-3">Festive</span>' : ''}
      ${product.is_trending ? '<span class="badge badge-trending absolute top-3 left-3">Trending</span>' : ''}
    </div>
    <div class="p-4">
      <p class="text-xs text-gray-500 uppercase mb-1">${product.category}</p>
      <h3 class="font-semibold text-sm mb-2 line-clamp-2">${product.name}</h3>
      <div class="flex items-center gap-1 mb-2 text-sm">
        ${renderStars(product.rating)}
        <span class="text-gray-500 text-xs ml-1">(${product.rating})</span>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-lg font-bold text-primary">${formatPrice(discountedPrice)}</span>
        ${hasDiscount ? `
          <span class="text-sm text-gray-400 line-through">${formatPrice(product.price)}</span>
          <span class="text-xs text-green-600 font-semibold">${product.discount_percentage}% OFF</span>
        ` : ''}
      </div>
    </div>
  `;

  card.addEventListener('click', () => openProductModal(product));
  container.appendChild(card);

  const wishlistBtn = card.querySelector('.wishlist-btn');
  wishlistBtn.addEventListener('click', () => toggleWishlist(product.id, wishlistBtn));
}

function renderNewArrivals() {
  const container = document.getElementById('newArrivalsContainer');
  container.innerHTML = '';

  const newArrivals = allProducts.filter(p => p.is_new_arrival).slice(0, 10);
  newArrivals.forEach(product => {
    const wrapper = document.createElement('div');
    wrapper.className = 'horizontal-scroll-item w-64';
    renderProductCard(product, wrapper);
    container.appendChild(wrapper);
  });
}

function renderTrending() {
  const container = document.getElementById('trendingContainer');
  container.innerHTML = '';

  const trending = allProducts.filter(p => p.is_trending).slice(0, 10);
  trending.forEach(product => {
    const wrapper = document.createElement('div');
    wrapper.className = 'horizontal-scroll-item w-64';
    renderProductCard(product, wrapper);
    container.appendChild(wrapper);
  });
}

function renderAllProducts(products = allProducts) {
  const container = document.getElementById('allProductsContainer');
  container.innerHTML = '';

  if (products.length === 0) {
    container.innerHTML = `
      <div class="col-span-full empty-state">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
        <p class="text-xl font-semibold text-gray-600 mb-2">No products found</p>
        <p class="text-gray-500">Try adjusting your search or filters</p>
      </div>
    `;
    return;
  }

  products.forEach(product => renderProductCard(product, container));
}

async function toggleWishlist(productId, button) {
  const user = await getCurrentUser();

  if (!user) {
    showToast('Please login to add items to wishlist');
    setTimeout(() => window.location.href = '/login.html', 1000);
    return;
  }

  const isInWishlistNow = wishlistItems.has(productId);

  if (isInWishlistNow) {
    const { error } = await removeFromWishlist(productId);
    if (error) {
      showToast('Error removing from wishlist');
      return;
    }
    wishlistItems.delete(productId);
    button.classList.remove('active');
    button.querySelector('svg').setAttribute('fill', 'none');
    showToast('Removed from wishlist');
  } else {
    const { error } = await addToWishlist(productId);
    if (error) {
      showToast('Error adding to wishlist');
      return;
    }
    wishlistItems.add(productId);
    button.classList.add('active');
    button.querySelector('svg').setAttribute('fill', 'currentColor');
    showToast('Added to wishlist');
  }

  await updateWishlistCount();
}

async function updateWishlistCount() {
  const user = await getCurrentUser();
  if (!user) return;

  const { data } = await getWishlist();
  const count = data?.length || 0;
  const countElement = document.getElementById('wishlistCount');
  if (countElement) {
    countElement.textContent = count;
    countElement.style.display = count > 0 ? 'flex' : 'none';
  }
}

function openProductModal(product) {
  const modal = document.getElementById('productModal');
  const modalContent = modal.querySelector('.modal-content');
  const discountedPrice = product.discounted_price || product.price;
  const hasDiscount = product.discount_percentage > 0;
  const inWishlist = wishlistItems.has(product.id);

  modalContent.innerHTML = `
    <div class="relative">
      <button id="closeModal" class="absolute top-4 left-4 z-10 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-lg">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      <div class="image-carousel flex overflow-x-auto">
        ${product.images.map(img => `
          <img src="${img}" alt="${product.name}" class="carousel-image w-full h-80 object-cover">
        `).join('')}
      </div>

      <div class="p-6">
        <div class="flex items-start justify-between mb-4">
          <div>
            <p class="text-sm text-gray-500 uppercase mb-1">${product.category}</p>
            <h2 class="text-2xl font-heading font-bold mb-2">${product.name}</h2>
            <div class="flex items-center gap-1 mb-3">
              ${renderStars(product.rating)}
              <span class="text-gray-500 text-sm ml-1">(${product.rating})</span>
            </div>
          </div>
          <button class="wishlist-btn ${inWishlist ? 'active' : ''}" data-product-id="${product.id}">
            <svg fill="${inWishlist ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        </div>

        <div class="flex items-center gap-3 mb-6">
          <span class="text-3xl font-bold text-primary">${formatPrice(discountedPrice)}</span>
          ${hasDiscount ? `
            <span class="text-xl text-gray-400 line-through">${formatPrice(product.price)}</span>
            <span class="badge badge-new">${product.discount_percentage}% OFF</span>
          ` : ''}
        </div>

        <div class="mb-6">
          <h3 class="font-semibold mb-3">Select Size</h3>
          <div class="size-selector">
            ${product.sizes.map(size => `
              <button class="size-btn">${size}</button>
            `).join('')}
          </div>
        </div>

        <div class="mb-6">
          <h3 class="font-semibold mb-3">Available Colors</h3>
          <div class="flex gap-2">
            ${product.colors.map(color => `
              <div class="color-swatch" style="background-color: ${getColorCode(color)}" title="${color}"></div>
            `).join('')}
          </div>
        </div>

        <details class="mb-6">
          <summary class="font-semibold cursor-pointer mb-2">Description</summary>
          <p class="text-gray-600 leading-relaxed">${product.description}</p>
        </details>

        ${product.fabric ? `
          <div class="mb-6">
            <span class="font-semibold">Fabric:</span>
            <span class="text-gray-600"> ${product.fabric}</span>
          </div>
        ` : ''}

        <button id="shareOutfit" class="btn-secondary w-full">
          <div class="flex items-center justify-center gap-2">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
            </svg>
            Share Outfit
          </div>
        </button>
      </div>
    </div>
  `;

  modal.classList.add('active');
  document.body.style.overflow = 'hidden';

  document.getElementById('closeModal').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  const sizeButtons = modalContent.querySelectorAll('.size-btn');
  sizeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      sizeButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  const colorSwatches = modalContent.querySelectorAll('.color-swatch');
  colorSwatches.forEach(swatch => {
    swatch.addEventListener('click', () => {
      colorSwatches.forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
    });
  });

  const wishlistBtn = modalContent.querySelector('.wishlist-btn');
  wishlistBtn.addEventListener('click', () => toggleWishlist(product.id, wishlistBtn));

  document.getElementById('shareOutfit').addEventListener('click', () => {
    shareOutfit(product.name, `/?product=${product.id}`);
  });
}

function closeModal() {
  const modal = document.getElementById('productModal');
  modal.classList.remove('active');
  document.body.style.overflow = '';
}

function getColorCode(colorName) {
  const colorMap = {
    'Red': '#DC2626',
    'Pink': '#EC4899',
    'Rani Pink': '#C2185B',
    'Royal Blue': '#1E40AF',
    'Navy Blue': '#1E3A8A',
    'Maroon': '#7F1D1D',
    'Yellow': '#EAB308',
    'Orange': '#F97316',
    'White': '#FFFFFF',
    'Black': '#000000',
    'Beige': '#D4B896',
    'Green': '#16A34A',
    'Emerald': '#059669',
    'Purple': '#9333EA',
    'Wine': '#881337',
    'Gold': '#D4AF37',
    'Silver': '#C0C0C0',
    'Rose Gold': '#B76E79',
    'Cream': '#FFFDD0',
    'Peach': '#FFE5B4',
    'Mint Green': '#98FF98'
  };
  return colorMap[colorName] || '#9CA3AF';
}

function setupEventListeners() {
  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', debounce((e) => {
    const query = e.target.value.toLowerCase();
    const filtered = allProducts.filter(p =>
      p.name.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query)
    );
    renderAllProducts(filtered);
  }, 300));

  document.querySelectorAll('.category-card').forEach(card => {
    card.addEventListener('click', () => {
      const category = card.dataset.category;
      const filtered = allProducts.filter(p => p.category === category);
      renderAllProducts(filtered);
      window.scrollTo({ top: document.getElementById('allProductsContainer').offsetTop - 100, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('.fabric-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.fabric-filter').forEach(b => b.classList.remove('border-primary', 'bg-primary', 'text-white'));
      btn.classList.add('border-primary', 'bg-primary', 'text-white');

      const fabric = btn.dataset.fabric;
      const filtered = allProducts.filter(p => p.fabric === fabric);
      renderAllProducts(filtered);
      window.scrollTo({ top: document.getElementById('allProductsContainer').offsetTop - 100, behavior: 'smooth' });
    });
  });

  document.getElementById('viewAllNewArrivals').addEventListener('click', () => {
    const filtered = allProducts.filter(p => p.is_new_arrival);
    renderAllProducts(filtered);
    window.scrollTo({ top: document.getElementById('allProductsContainer').offsetTop - 100, behavior: 'smooth' });
  });

  document.getElementById('viewAllTrending').addEventListener('click', () => {
    const filtered = allProducts.filter(p => p.is_trending);
    renderAllProducts(filtered);
    window.scrollTo({ top: document.getElementById('allProductsContainer').offsetTop - 100, behavior: 'smooth' });
  });

  document.getElementById('loginButton').addEventListener('click', () => {
    window.location.href = '/login.html';
  });

  document.getElementById('logoutButton').addEventListener('click', async () => {
    const { signOut } = await import('./supabase.js');
    await signOut();
    showToast('Logged out successfully');
    wishlistItems.clear();
    renderAllProducts();
    await updateWishlistCount();
  });

  document.getElementById('wishlistNavBtn').addEventListener('click', () => {
    window.location.href = '/wishlist.html';
  });
}

function startHeroCarousel() {
  const carousel = document.getElementById('heroCarousel');
  let currentSlide = 0;
  const slides = carousel.querySelectorAll('.hero-slide');

  setInterval(() => {
    currentSlide = (currentSlide + 1) % slides.length;
    carousel.scrollTo({
      left: currentSlide * carousel.offsetWidth,
      behavior: 'smooth'
    });
  }, 5000);
}

function setupScrollAnimations() {
  const elements = document.querySelectorAll('.fade-in-on-scroll');
  observeIntersection(elements, (el) => {
    el.classList.add('visible');
  });
}
