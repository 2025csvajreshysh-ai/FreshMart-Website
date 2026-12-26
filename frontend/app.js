const popularProductContainer = document.getElementById("popularPicks");
const cartCount = document.getElementById("cart-count");
const cartLink = document.querySelector(".cart-nav");
let totalCartKg = 0;

function createPopularProduct(product) {
    const imageUrl = product.image_url.startsWith("/")
        ? product.image_url
        : `/${product.image_url}`;

    const column = document.createElement("div");
    column.className = "col-6 col-md-4 col-lg-3";
    column.innerHTML = `
        <article class="card product-card" data-product-id="${product.id}">
            <img src="${imageUrl}" alt="${product.name}" class="w-100" loading="lazy">
            <div class="d-flex justify-content-between p-3 align-items-center">
                <div>
                    <h5>${product.name}</h5>
                    <p>₹${product.price} / ${product.unit}</p>
                </div>
                <div>
                    <div class="cart" aria-label="Quantity in kilograms">
                        <button class="btn quantity-decrease" type="button" aria-label="Decrease ${product.name} quantity">−</button>
                        <span class="quantity-value" aria-live="polite">1</span>
                        <button class="btn quantity-increase" type="button" aria-label="Increase ${product.name} quantity">+</button>
                    </div>
                    <button class="btn btn-success w-100 add-to-cart" type="button">Add to cart</button>
                </div>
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
        totalCartKg += quantity;
        cartCount.textContent = totalCartKg;
        cartLink.setAttribute("aria-label", `Cart, ${totalCartKg} kilograms`);
        event.currentTarget.textContent = `Added ${quantity} kg`;
        window.setTimeout(() => {
            event.currentTarget.textContent = "Add to cart";
        }, 1200);
    });

    popularProductContainer.append(column);
}

fetch("/backend/popularPicks.json")
    .then((response) => {
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        return response.json();
    })
    .then((products) => {
        if (!Array.isArray(products)) throw new Error("Product data must be an array");
        products.forEach(createPopularProduct);
    })
    .catch((error) => console.error("Could not load popular picks:", error));
