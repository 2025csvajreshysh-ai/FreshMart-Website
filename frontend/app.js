const popularProductContainer = document.getElementById("popularPicks");
const todayDealsContainer = document.getElementById("todayDeals");
const popularPicksHeading = document.getElementById("popularPicksHeading");
const categoryButtons = document.querySelectorAll(".category-filters [data-category]");
const showPopularPicksLink = document.getElementById("showPopularPicks");
const cartCount = document.getElementById("cart-count");
const cartDrawerCount = document.getElementById("cartDrawerCount");
const cartLink = document.querySelector(".cart-nav");
const cartItemsContainer = document.getElementById("cartItems");
const cartEmptyState = document.getElementById("cartEmptyState");
const cartFooter = document.getElementById("cartFooter");
const cartSavingsRow = document.getElementById("cartSavingsRow");
const cartSavings = document.getElementById("cartSavings");
const cartTotal = document.getElementById("cartTotal");
const cartStatusMessage = document.getElementById("cartStatusMessage");
const clearCartBtn = document.getElementById("clearCartBtn");
const checkoutBtn = document.getElementById("checkoutBtn");
const cartStorageKey = "freshmart_cart_v1";
let cart = loadCart();
let activeRequest;
const minimumLoadingDuration = 1000;

const categoryTitles = {
    all: "All products",
    fruits: "Fresh fruits",
    vegetables: "Fresh vegetables",
    dairy: "Dairy & eggs",
    bakery: "Bakery",
    pantry: "Pantry",
    juices: "Juices",
};

function stripHtml(value) {
    return String(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function formatPrice(amount) {
    const rounded = Math.round(Number(amount) * 100) / 100;
    return Number.isInteger(rounded) ? `₹${rounded}` : `₹${rounded.toFixed(2)}`;
}

function normalizeImageUrl(imageUrl) {
    return imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`;
}

function loadCart() {
    try {
        const stored = window.localStorage.getItem(cartStorageKey);
        if (!stored) return {};
        const parsed = JSON.parse(stored);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function saveCart() {
    try {
        window.localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {
        // Ignore storage errors (private browsing/quota).
    }
}

function hideCartStatus() {
    cartStatusMessage.classList.add("d-none");
    cartStatusMessage.textContent = "";
}

function addToCart(product, quantity) {
    hideCartStatus();
    const existing = cart[product.id];
    const nextQty = (existing ? existing.quantity : 0) + quantity;
    cart[product.id] = {
        id: product.id,
        name: stripHtml(product.name),
        price: Number(product.price),
        original_price: product.original_price != null ? Number(product.original_price) : null,
        unit: product.unit,
        image_url: normalizeImageUrl(product.image_url),
        quantity: nextQty,
    };
    saveCart();
    renderCart();
}

function updateCartItemQuantity(productId, delta) {
    hideCartStatus();
    const item = cart[productId];
    if (!item) return;
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
        delete cart[productId];
    } else {
        item.quantity = nextQty;
    }
    saveCart();
    renderCart();
}

function removeCartItem(productId) {
    hideCartStatus();
    delete cart[productId];
    saveCart();
    renderCart();
}

function renderCart() {
    const items = Object.values(cart);
    const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalPrice = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const totalSavings = items.reduce((sum, item) => {
        if (item.original_price != null && item.original_price > item.price) {
            return sum + (item.original_price - item.price) * item.quantity;
        }
        return sum;
    }, 0);

    cartCount.textContent = totalCount;
    cartDrawerCount.textContent = totalCount;
    cartLink.setAttribute("aria-label", `Cart, ${totalCount} ${totalCount === 1 ? "item" : "items"}`);

    cartItemsContainer.replaceChildren();

    if (items.length === 0) {
        cartEmptyState.classList.remove("d-none");
        cartFooter.classList.add("d-none");
        return;
    }

    cartEmptyState.classList.add("d-none");
    cartFooter.classList.remove("d-none");

    items.forEach((item) => {
        const row = document.createElement("div");
        row.className = "cart-item";
        row.innerHTML = `
            <img src="${item.image_url}" alt="${item.name}">
            <div class="cart-item-info">
                <p class="cart-item-name">${item.name}</p>
                <p class="cart-item-meta">${formatPrice(item.price)} / ${item.unit}</p>
                <div class="cart-item-controls" aria-label="Update ${item.name} quantity">
                    <button class="btn quantity-decrease" type="button" aria-label="Decrease ${item.name} quantity">−</button>
                    <span class="quantity-value" aria-live="polite">${item.quantity}</span>
                    <button class="btn quantity-increase" type="button" aria-label="Increase ${item.name} quantity">+</button>
                </div>
            </div>
            <div class="cart-item-side">
                <span class="cart-item-subtotal">${formatPrice(item.price * item.quantity)}</span>
                <button class="cart-item-remove" type="button" aria-label="Remove ${item.name}">Remove</button>
            </div>
        `;

        row.querySelector(".quantity-decrease").addEventListener("click", () => {
            updateCartItemQuantity(item.id, -1);
        });
        row.querySelector(".quantity-increase").addEventListener("click", () => {
            updateCartItemQuantity(item.id, 1);
        });
        row.querySelector(".cart-item-remove").addEventListener("click", () => {
            removeCartItem(item.id);
        });

        cartItemsContainer.append(row);
    });

    if (totalSavings > 0) {
        cartSavingsRow.classList.remove("d-none");
        cartSavings.textContent = formatPrice(totalSavings);
    } else {
        cartSavingsRow.classList.add("d-none");
    }
    cartTotal.textContent = formatPrice(totalPrice);
}

function setActiveCategory(category) {
    categoryButtons.forEach((button) => {
        const isActive = button.dataset.category === category;
        button.classList.toggle("btn-success", isActive);
        button.classList.toggle("btn-outline-success", !isActive);
        button.setAttribute("aria-pressed", String(isActive));
    });

    const isPopularActive = category === null;
    showPopularPicksLink.classList.toggle("is-active", isPopularActive);
    if (isPopularActive) {
        showPopularPicksLink.setAttribute("aria-current", "true");
    } else {
        showPopularPicksLink.removeAttribute("aria-current");
    }
}

function createProductCard(product, container) {
    const imageUrl = normalizeImageUrl(product.image_url);
    const plainName = stripHtml(product.name);
    const hasDiscount = product.original_price != null && Number(product.original_price) > Number(product.price);
    const badgeMarkup = product.discount_label
        ? `<span class="deal-badge">${product.discount_label}</span>`
        : "";
    const originalPriceMarkup = hasDiscount
        ? `<span class="original-price">${formatPrice(product.original_price)}</span>`
        : "";

    const column = document.createElement("div");
    column.className = "col-6 col-md-4 col-lg-3 d-flex product-col";
    column.style.setProperty("--product-index", container.children.length);
    column.innerHTML = `
        <article class="product-card" data-product-id="${product.id}">
            <div class="product-image-wrap">
                <img src="${imageUrl}" alt="${plainName}" class="w-100" loading="lazy">
                ${badgeMarkup}
            </div>
            <div class="product-card-body">
                <div class="product-top align-items-center">
                    <div class="product-info">
                        <h6 class="product-name mb-1">${product.name}</h6>
                        <p class="m-0 product-price">${originalPriceMarkup}${formatPrice(product.price)} <span>/ ${product.unit}</span></p>
                    </div>
                    <div class="cart " aria-label="Quantity in ${product.unit}">
                        <button class="btn quantity-decrease" type="button" aria-label="Decrease ${plainName} quantity">−</button>
                        <span class="quantity-value" aria-live="polite">1</span>
                        <button class="btn quantity-increase" type="button" aria-label="Increase ${plainName} quantity">+</button>
                    </div>
                </div>
                <button class="btn btn-success w-100 add-to-cart" type="button">Add to cart</button>
            </div>
        </article>
    `;

    const quantityDisplay = column.querySelector(".quantity-value");
    let quantity = 1;

    column.querySelector(".quantity-decrease").addEventListener("click", () => {
        if (quantity > 1) quantity -= 1;
        quantityDisplay.textContent = quantity;
    });

    column.querySelector(".quantity-increase").addEventListener("click", () => {
        quantity += 1;
        quantityDisplay.textContent = quantity;
    });

    column.querySelector(".add-to-cart").addEventListener("click", (event) => {
        const button = event.currentTarget;
        addToCart(product, quantity);
        button.textContent = `Added ${quantity} ${product.unit}`;
        window.setTimeout(() => {
            button.textContent = "Add to cart";
        }, 1200);
    });

    container.append(column);
}

async function loadProducts(url, title) {
    if (activeRequest) activeRequest.abort();
    const requestController = new AbortController();
    activeRequest = requestController;
    const requestStartedAt = performance.now();
    popularProductContainer.replaceChildren();
    popularProductContainer.setAttribute("aria-busy", "true");
    popularPicksHeading.textContent = title;
    popularProductContainer.innerHTML = `
        <div class="col-12 d-flex justify-content-center align-items-center py-5 products-loading">
            <div class="spinner-border text-success" role="status">
                <span class="visually-hidden">Loading products...</span>
            </div>
        </div>
    `;

    try {
        const response = await fetch(url, { signal: requestController.signal });
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        const products = await response.json();
        const remainingLoadingTime = minimumLoadingDuration - (performance.now() - requestStartedAt);
        if (remainingLoadingTime > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, remainingLoadingTime));
        }
        if (requestController.signal.aborted) return;
        if (!Array.isArray(products)) throw new Error("Product data must be an array");
        popularProductContainer.replaceChildren();
        popularProductContainer.setAttribute("aria-busy", "false");
        if (products.length === 0) {
            const message = document.createElement("p");
            message.className = "col-12 text-muted";
            message.textContent = "No products are available in this category yet.";
            popularProductContainer.append(message);
            return;
        }
        products.forEach((product) => createProductCard(product, popularProductContainer));
    } catch (error) {
        if (error.name !== "AbortError") {
            console.error("Could not load products:", error);
            popularProductContainer.setAttribute("aria-busy", "false");
            popularProductContainer.textContent = "Products could not be loaded. Please try again.";
        }
    }
}

async function loadTodayDeals() {
    try {
        const response = await fetch("/api/today-deals");
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        const deals = await response.json();
        if (!Array.isArray(deals)) throw new Error("Deals data must be an array");
        todayDealsContainer.replaceChildren();
        if (deals.length === 0) {
            const message = document.createElement("p");
            message.className = "col-12 text-muted";
            message.textContent = "No deals are available right now. Check back soon!";
            todayDealsContainer.append(message);
            return;
        }
        deals.forEach((deal) => createProductCard(deal, todayDealsContainer));
    } catch (error) {
        console.error("Could not load today's deals:", error);
        todayDealsContainer.textContent = "Today's deals could not be loaded. Please try again.";
    }
}

function showCategory(category) {
    const normalizedCategory = categoryTitles[category] ? category : "all";
    setActiveCategory(normalizedCategory);
    const url = normalizedCategory === "all"
        ? "/api/products"
        : `/api/products?category=${encodeURIComponent(normalizedCategory)}`;
    loadProducts(url, categoryTitles[normalizedCategory]);
    document.getElementById("popular-picks").scrollIntoView({ behavior: "smooth" });
}

categoryButtons.forEach((button) => {
    button.addEventListener("click", () => {
        showCategory(button.dataset.category);
    });
});

showPopularPicksLink.addEventListener("click", (event) => {
    event.preventDefault();
    setActiveCategory(null);
    loadProducts("/api/popular-picks", "Popular picks");
    document.getElementById("popular-picks").scrollIntoView({ behavior: "smooth" });
});

clearCartBtn.addEventListener("click", () => {
    cart = {};
    saveCart();
    hideCartStatus();
    renderCart();
});

checkoutBtn.addEventListener("click", () => {
    const items = Object.values(cart);
    if (items.length === 0) return;
    const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalPrice = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    cart = {};
    saveCart();
    renderCart();
    cartStatusMessage.textContent = `Order placed! ${totalCount} ${totalCount === 1 ? "item" : "items"} for ${formatPrice(totalPrice)}.`;
    cartStatusMessage.classList.remove("d-none");
});

const newsletterForm = document.getElementById("newsletterForm");
const newsletterEmail = document.getElementById("newsletterEmail");
const newsletterMessage = document.getElementById("newsletterMessage");

if (newsletterForm) {
    newsletterForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const email = newsletterEmail.value.trim();
        if (!email || !newsletterEmail.checkValidity()) {
            newsletterEmail.reportValidity();
            return;
        }
        newsletterMessage.textContent = `Thanks for subscribing, ${email}!`;
        newsletterMessage.classList.remove("d-none");
        newsletterForm.reset();
    });
}

renderCart();
setActiveCategory(null);
loadProducts("/api/popular-picks", "Popular picks");
loadTodayDeals();
