import { useEffect, useMemo, useRef, useState } from "react";
import Chatbot from "./components/Chatbot";
import CheckoutPage from "./components/CheckoutPage";
import OrderTrackingPage from "./components/OrderTrackingPage";

const PRODUCT_IMAGES = {
  apples: "/products/apples.jpg",
  avocado: "/products/avocado.jpg",
  banana: "/products/banana.jpg",
  bread: "/products/bread.jpg",
  chips: "/products/chips.jpg",
  cookies: "/products/cookies.jpg",
  cucumber: "/products/cucumber.jpg",
  eggs: "/products/eggs.jpg",
  milk: "/products/milk.jpg",
  orange: "/products/orange.jpg",
  spinach: "/products/spinach.jpg",
  tomato: "/products/tomato.jpg",
  yogurt: "/products/yogurt.jpg",
};

const PRODUCTS = [
  { id: "milk", name: "Farm fresh milk", detail: "Full cream · 500 ml", price: 32, category: "Dairy", image: PRODUCT_IMAGES.milk, color: "blue", tag: "FRESH" },
  { id: "eggs", name: "Farm eggs", detail: "Pack of 6 · protein rich", price: 54, category: "Dairy", image: PRODUCT_IMAGES.eggs, color: "yellow", tag: "BESTSELLER" },
  { id: "bread", name: "Whole wheat bread", detail: "Soft & wholesome · 400 g", price: 45, category: "Bakery", image: PRODUCT_IMAGES.bread, color: "peach", tag: "FRESH" },
  { id: "banana", name: "Robusta banana", detail: "Naturally sweet · 6 pcs", price: 42, category: "Fruits", image: PRODUCT_IMAGES.banana, color: "yellow", tag: "DEAL" },
  { id: "avocado", name: "Fresh avocados", detail: "Ready to eat · 2 pcs", price: 119, category: "Fruits", image: PRODUCT_IMAGES.avocado, color: "green", tag: "PREMIUM" },
  { id: "tomato", name: "Local tomatoes", detail: "Farm picked · 500 g", price: 28, category: "Vegetables", image: PRODUCT_IMAGES.tomato, color: "pink", tag: "FARM FRESH" },
  { id: "spinach", name: "Baby spinach", detail: "Washed & ready · 100 g", price: 35, category: "Vegetables", image: PRODUCT_IMAGES.spinach, color: "green", tag: "FRESH" },
  { id: "chips", name: "Classic salted chips", detail: "Crunchy snack · 52 g", price: 20, category: "Snacks", image: PRODUCT_IMAGES.chips, color: "peach", tag: "DEAL" },
  { id: "yogurt", name: "Greek yogurt", detail: "High protein · Greek style", price: 65, category: "Dairy", image: PRODUCT_IMAGES.yogurt, color: "blue", tag: "NEW" },
  { id: "orange", name: "Nagpur oranges", detail: "Juicy & sweet · 4 pcs", price: 69, category: "Fruits", image: PRODUCT_IMAGES.orange, color: "peach", tag: "SEASONAL" },
  { id: "cucumber", name: "English cucumber", detail: "Crisp & cool · 2 pcs", price: 36, category: "Vegetables", image: PRODUCT_IMAGES.cucumber, color: "green", tag: "FARM FRESH" },
  { id: "cookies", name: "Choco chip cookies", detail: "Baked with love · 200 g", price: 89, category: "Snacks", image: PRODUCT_IMAGES.cookies, color: "yellow", tag: "TREAT YOURSELF" },
];

const CATEGORIES = [
  { name: "All", emoji: "🛍️" },
  { name: "Fruits", emoji: "🍎" },
  { name: "Vegetables", emoji: "🥦" },
  { name: "Dairy", emoji: "🥛" },
  { name: "Bakery", emoji: "🥐" },
  { name: "Snacks", emoji: "🍿" },
];

const money = (amount) => `₹${Number(amount).toFixed(0)}`;

function App() {
  const [products, setProducts] = useState(PRODUCTS);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [page, setPage] = useState("store");
  const [order, setOrder] = useState(null);
  const [notice, setNotice] = useState("");
  const [online, setOnline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [customer, setCustomer] = useState({ name: "", phone: "", address: "" });
  const searchInput = useRef(null);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/catalog/products")
      .then((response) => {
        if (!response.ok) throw new Error("Catalogue service is unavailable.");
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data.items) && data.items.length) {
          setProducts(data.items.map((product) => ({
            ...product,
            image: PRODUCT_IMAGES[product.id] || PRODUCT_IMAGES.tomato,
          })));
        }
        setOnline(true);
      })
      .catch(() => {
        if (active) {
          setOnline(false);
          setNotice("Showing the sample catalogue. Start the FastAPI services to enable live checkout.");
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    function focusSearch(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "All" || product.category === category;
    const matchesQuery = `${product.name} ${product.detail} ${product.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  }), [category, products, query]);

  const cartItems = useMemo(() => products.filter((product) => cart[product.id]).map((product) => ({
    ...product,
    quantity: cart[product.id],
  })), [cart, products]);
  const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = subtotal === 0 || subtotal >= 299 ? 0 : 25;
  const total = subtotal + deliveryFee;

  function changeQuantity(productId, delta) {
    setCart((current) => {
      const quantity = (current[productId] || 0) + delta;
      const updated = { ...current };
      if (quantity <= 0) delete updated[productId];
      else updated[productId] = Math.min(quantity, 50);
      return updated;
    });
  }

  async function placeOrder() {
    if (!cartItems.length) return;
    setLoading(true);
    setNotice("");
    const orderInput = {
      customer_name: customer.name.trim(),
      phone: customer.phone.trim(),
      address: customer.address.trim(),
      payment_method: "cash_on_delivery",
      items: cartItems.map(({ id, quantity }) => ({ product_id: id, quantity })),
    };

    try {
      const response = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderInput),
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(detail.detail || "Checkout could not be completed.");
      }
      const placedOrder = await response.json();
      setOrder(placedOrder);
      setCart({});
      setPage("tracking");
    } catch (error) {
      if (online) {
        setNotice(error.message || "The order service is unavailable. Your cart is unchanged.");
        return;
      }
      const demoOrder = {
        id: `QB-${Date.now().toString().slice(-6)}`,
        status: "confirmed",
        created_at: new Date().toISOString(),
        customer_name: customer.name.trim(),
        phone: customer.phone.trim(),
        address: customer.address.trim(),
        subtotal,
        delivery_fee: deliveryFee,
        total,
        items: cartItems.map((item) => ({
          product_id: item.id,
          name: item.name,
          quantity: item.quantity,
          unit_price: item.price,
        })),
      };
      setOrder(demoOrder);
      setCart({});
      setPage("tracking");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="store-app">
      <div className="announcement">
        <span>✦</span> Fresh groceries, delivered in minutes <span className="announcement-separator">·</span> Free delivery over ₹299
      </div>
      <header className="site-header">
        <a className="brand" href="#" onClick={() => setPage("store")} aria-label="DailyDash home">
          <span className="brand-mark">d</span>
          <span>daily<span className="brand-highlight">dash</span><small>YOUR EVERYDAY STORE</small></span>
        </a>
        <div className="delivery-location">
          <span className="location-icon">⌖</span>
          <div><small>DELIVERING TO</small><strong>Indiranagar, Bengaluru <span>⌄</span></strong></div>
        </div>
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input ref={searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search for milk, fruits, snacks..." aria-label="Search products" />
          <kbd>⌘ K</kbd>
        </label>
        <button className="cart-button" onClick={() => setCartOpen(true)} aria-label={`Open cart, ${itemCount} items`}>
          <span aria-hidden="true">▱</span><span className="cart-button-label">My cart</span>
          <span className="cart-count">{itemCount}</span>
        </button>
        {order && <button className="track-order-button" onClick={() => setPage("tracking")}>Track order <span>↗</span></button>}
      </header>

      <main>
        {page === "checkout" ? (
          <CheckoutPage
            cartItems={cartItems}
            itemCount={itemCount}
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            total={total}
            customer={customer}
            onCustomerChange={setCustomer}
            onPlaceOrder={placeOrder}
            onBackToStore={() => setPage("store")}
            loading={loading}
            error={online ? notice : ""}
          />
        ) : page === "tracking" && order ? (
          <OrderTrackingPage order={order} onBackToStore={() => setPage("store")} />
        ) : <>
        <section className="hero">
          <div className="hero-copy">
              <div className="hero-kicker"><span></span> YOUR NEIGHBOURHOOD, ON YOUR DOORSTEP</div>
              <h1>Groceries at your door<br /><span>in just 10 minutes.</span></h1>
              <p>Fresh picks, everyday essentials and little treats — all just a few taps away.</p>
            <button className="hero-cta" onClick={() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })}>
              Shop today's picks <span>↗</span>
            </button>
            <div className="hero-perks"><span>✓ Farm fresh</span><span>✓ Great prices</span><span>✓ Fast delivery</span></div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-sun"></div><div className="hero-circle"></div>
            <div className="floating-leaf leaf-one">✦</div><div className="floating-leaf leaf-two">✳</div>
            <div className="hero-bag"><div className="bag-handle"></div><div className="bag-label">d<span>♥</span></div></div>
            <img className="produce produce-apple" src={PRODUCT_IMAGES.apples} alt="" />
            <img className="produce produce-avocado" src={PRODUCT_IMAGES.avocado} alt="" />
            <img className="produce produce-orange" src={PRODUCT_IMAGES.orange} alt="" />
            <img className="produce produce-bread" src={PRODUCT_IMAGES.bread} alt="" />
            <div className="delivery-note"><span>⚡</span><strong>At your door in minutes</strong><small>Freshness, right on time.</small></div>
          </div>
          <div className="hero-stamp"><span>✦</span> A LITTLE<br />GOODNESS<br />GOES A LONG WAY</div>
        </section>

        <section className="trust-row" aria-label="Store promises">
          <div><span className="trust-icon mint">◷</span><span><strong>10-minute delivery</strong><small>Good things, right on time</small></span></div>
          <div><span className="trust-icon peach">✿</span><span><strong>Fresh, always</strong><small>Sourced close to home</small></span></div>
          <div><span className="trust-icon lilac">♡</span><span><strong>Prices you'll love</strong><small>Good quality, fair price</small></span></div>
          <div className="service-status"><span className={online ? "status-dot live" : "status-dot"}></span>{online ? "Catalogue connected" : "Sample store"}<span className="status-hint"> {online ? "· live catalogue" : "· demo mode"}</span></div>
        </section>

        <section className="category-section">
          <div className="section-heading"><div><p className="eyebrow">A good place to start</p><h2>Shop by category</h2></div><span className="heading-note">A few of the things you love, all in one place <span>↗</span></span></div>
          <div className="category-list">
            {CATEGORIES.map((item) => (
              <button key={item.name} className={`category-pill ${category === item.name ? "selected" : ""}`} onClick={() => setCategory(item.name)}>
                <span className="category-emoji">{item.emoji}</span><span>{item.name}</span><span className="category-arrow">↗</span>
              </button>
            ))}
          </div>
        </section>

        <section className="promo-strip">
          <div className="promo-card promo-green"><span className="promo-spark">✳</span><p>THE LITTLE THINGS</p><h3>Make everyday<br />a little greener.</h3><button className="promo-link" onClick={() => setCategory("Vegetables")}>Shop fresh produce <b>↗</b></button><img className="promo-art" src={PRODUCT_IMAGES.spinach} alt="" /></div>
          <div className="promo-card promo-peach"><span className="promo-spark">✳</span><p>A LITTLE TREAT</p><h3>Good snacks.<br />Better breaks.</h3><button className="promo-link" onClick={() => setCategory("Snacks")}>See snack-time picks <b>↗</b></button><img className="promo-art" src={PRODUCT_IMAGES.cookies} alt="" /></div>
          <div className="promo-side"><span>THIS WEEK'S LITTLE EXTRA</span><strong>Good things<br />come in small<br /><em>deliveries.</em></strong><div className="promo-side-bottom"><span>Fresh picks, every day</span><span className="side-asterisk">✳</span></div></div>
        </section>

        <section className="product-section" id="shop">
          <div className="section-heading product-heading"><div><p className="eyebrow">Handpicked for your everyday</p><h2>{category === "All" ? "Today's good finds" : `${category} you'll love`}</h2></div><span className="heading-note">{visibleProducts.length} lovely little finds <span>↗</span></span></div>
          <div className="product-grid">
            {visibleProducts.map((product) => (
              <article className="product-card" key={product.id}>
                <div className={`product-art ${product.color}`}>
                  <span className="product-tag">{product.tag}</span>
                  <img className="product-photo" src={product.image || PRODUCT_IMAGES.tomato} alt={product.name} loading="lazy" decoding="async" />
                </div>
                <div className="product-info"><p className="product-category">{product.category}</p><h3>{product.name}</h3><p className="product-detail">{product.detail}</p>
                  <div className="product-buy"><strong>{money(product.price)}</strong>
                    {cart[product.id] ? <div className="quantity-control"><button onClick={() => changeQuantity(product.id, -1)} aria-label={`Remove one ${product.name}`}>−</button><span>{cart[product.id]}</span><button onClick={() => changeQuantity(product.id, 1)} aria-label={`Add one ${product.name}`}>+</button></div>
                      : <button className="add-button" onClick={() => changeQuantity(product.id, 1)} aria-label={`Add ${product.name} to cart`}>ADD <span>+</span></button>}
                  </div>
                </div>
              </article>
            ))}
          </div>
          {!visibleProducts.length && <div className="empty-search"><span>🧺</span><h3>Nothing on this shelf just yet.</h3><p>Try another search or take a look at all our good finds.</p><button className="text-button" onClick={() => { setQuery(""); setCategory("All"); }}>Show me everything ↗</button></div>}
        </section>
        </>}
      </main>

      <footer className="site-footer"><a className="brand footer-brand" href="#"><span className="brand-mark">d</span><span>daily<span className="brand-highlight">dash</span><small>GOOD THINGS, EVERY DAY.</small></span></a><span>Thoughtful shopping for everyday living.</span><span>Made for your neighbourhood <b>✳</b></span></footer>

      {notice && <div className={`notice-bar ${online ? "notice-error" : "notice-demo"}`} role="status"><span>{online ? "!" : "✳"}</span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}

      {cartOpen && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
        <aside className="cart-drawer" aria-label="Your cart">
          <div className="drawer-heading"><div><p className="eyebrow">YOUR LITTLE BAG</p><h2>Your cart <span>({itemCount})</span></h2></div><button className="close-button" onClick={() => setCartOpen(false)} aria-label="Close cart">×</button></div>
          {cartItems.length ? <>
            <div className="drawer-items">{cartItems.map((item) => <div className="drawer-item" key={item.id}><img className="drawer-photo" src={item.image || PRODUCT_IMAGES.tomato} alt="" /><div className="drawer-item-copy"><strong>{item.name}</strong><small>{item.detail}</small><b>{money(item.price * item.quantity)}</b></div><div className="quantity-control"><button onClick={() => changeQuantity(item.id, -1)} aria-label={`Remove one ${item.name}`}>−</button><span>{item.quantity}</span><button onClick={() => changeQuantity(item.id, 1)} aria-label={`Add one ${item.name}`}>+</button></div></div>)}</div>
            <div className="cart-summary"><div className="free-delivery-note"><span>✳</span>{subtotal >= 299 ? "Lovely! You've unlocked free delivery." : `Add ${money(299 - subtotal)} more for free delivery.`}</div><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><div><span>Delivery</span><strong>{deliveryFee ? money(deliveryFee) : "FREE"}</strong></div><div className="cart-total"><span>Total</span><strong>{money(total)}</strong></div><button className="checkout-button" onClick={() => { setCartOpen(false); setPage("checkout"); }}>Continue to checkout <span>↗</span></button><p className="secure-note">♡ A little care in every delivery.</p></div>
          </> : <div className="empty-cart"><span>🛍️</span><h3>Your bag's taking a little break.</h3><p>Let's find a few good things to bring home.</p><button className="checkout-button" onClick={() => setCartOpen(false)}>Explore the store <span>↗</span></button></div>}
        </aside>
      </div>}

      <Chatbot
        products={products}
        cartItems={cartItems}
        itemCount={itemCount}
        total={total}
        onAddToCart={changeQuantity}
      />
    </div>
  );
}

export default App;
